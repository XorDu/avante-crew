import { api } from '../api.js';
import { DEPARTMENTS, MARITIME_RANKS, VESSEL_TYPES, ENGLISH_LEVELS, SAMPLE_DEMO_CV_TEXT, esc, fmtDate, icon } from '../config.js';
import { renderSonarGauge } from '../components/gauge.js';
import { showToast } from '../components/toast.js';
import { state, setState } from '../state.js';
import { t, lang } from '../i18n.js';

function computeSeaMonths(startDate, endDate, fallbackMonths = 0) {
  if (startDate && endDate) {
    const sDate = new Date(`${String(startDate).slice(0, 10)}T00:00:00Z`);
    const eDate = new Date(`${String(endDate).slice(0, 10)}T00:00:00Z`);
    if (!Number.isNaN(sDate.getTime()) && !Number.isNaN(eDate.getTime()) && eDate >= sDate) {
      const diffDays = (eDate.getTime() - sDate.getTime()) / 86_400_000;
      return Math.max(0.5, Math.round((diffDays / 30.4375) * 10) / 10);
    }
  }
  return Number(fallbackMonths || 0);
}

export async function renderCrewPortalView(root, ctx = {}) {
  const { navigate } = ctx;
  const es = lang() === 'es';
  root.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-kicker mono">AVANTE SEAFARER HUB · INEA / STCW BUILDER</div>
        <h2 class="view-title">${esc(t('crewPortalTitle'))}</h2>
        <p class="view-subtitle">${esc(t('crewPortalSubtitle'))}</p>
      </div>
    </div>
    <div class="skeleton-box"></div>
  `;

  let crewList = [];
  let profile = null;
  let lastParseResult = null;
  let vacanciesWithMatch = [];
  const openBuilderSteps = new Set([1, 8]);

  async function loadAll() {
    crewList = await api.listCrew().catch(() => []);
    if (!state.activeSeafarerId && crewList.length > 0) {
      setState({ activeSeafarerId: Number(crewList[0].id) });
    }
    if (state.activeSeafarerId) {
      const activeId = Number(state.activeSeafarerId);
      profile = await api.getCrew(activeId).catch(() => null);
      if (!profile && crewList.length > 0) {
        const firstId = Number(crewList[0].id);
        setState({ activeSeafarerId: firstId });
        profile = await api.getCrew(firstId).catch(() => null);
      }
      vacanciesWithMatch = await api.listVacancies({ seafarerId: Number(state.activeSeafarerId) }).catch(() => []);
    }
  }

  function renderTopBarControls() {
    const comp = profile?.complianceSummary || {};
    const ready = Boolean(comp.readyToBoard);
    return `
      <section class="portal-masthead">
        <img src="./assets/media/avante-real-1.jpg" alt="${es ? 'Tripulación AVANTE Bureau Shipping a bordo' : 'AVANTE Bureau Shipping crew onboard'}" class="portal-masthead-img" />
        <div class="portal-masthead-scrim" aria-hidden="true"></div>
        <div class="portal-masthead-inner">
          <div>
            <div class="view-kicker mono">AVANTE SEAFARER HUB · INEA / STCW</div>
            <h2 class="view-title">${esc(t('crewPortalTitle'))}</h2>
            <p class="view-subtitle">${esc(t('crewPortalSubtitle'))}</p>
          </div>
          <div class="view-actions">
            <select id="crew-profile-switcher" class="select" style="min-width:220px;" aria-label="${es ? 'Seleccionar Tripulante' : 'Select Seafarer'}">
              ${crewList.map((c) => `<option value="${esc(c.id)}" ${Number(c.id) === Number(state.activeSeafarerId) ? 'selected' : ''}>${esc(c.fullName)} · ${esc(c.rank)}</option>`).join('')}
            </select>
            ${profile ? `
              <span class="badge ${ready ? 'badge-valid' : 'badge-warning'} mono">${ready ? esc(t('readyToBoard')) : esc(t('notReadyToBoard'))}</span>
            ` : ''}
          </div>
        </div>
      </section>

      <div class="filter-strip" id="crew-portal-tabs">
        <button type="button" class="pill-tab ${state.crewPortalTab === 'upload' ? 'is-active' : ''}" data-ptab="upload">${icon('upload')} ${esc(t('tabUploadCv'))}</button>
        <button type="button" class="pill-tab ${state.crewPortalTab === 'builder' ? 'is-active' : ''}" data-ptab="builder">${icon('matrix')} ${esc(t('tabBuilder'))}</button>
        <button type="button" class="pill-tab ${state.crewPortalTab === 'dossier' ? 'is-active' : ''}" data-ptab="dossier">${icon('user')} ${esc(t('tabDossier'))}</button>
        <button type="button" class="pill-tab ${state.crewPortalTab === 'jobs' ? 'is-active' : ''}" data-ptab="jobs">${icon('castNet')} ${esc(t('tabJobs'))} (${vacanciesWithMatch.length})</button>
      </div>
    `;
  }

  function renderUploadTab() {
    const ext = lastParseResult?.extracted;
    const stats = lastParseResult?.stats || {};
    const translations = lastParseResult?.technicalTranslations || [];

    return `
      <div class="two-col-grid">
        <section class="chart-panel panel-pad" style="display:flex;flex-direction:column;gap:14px;">
          <div class="panel-head">
            <h3 class="panel-title">${icon('upload')} ${es ? 'Cargar CV (PDF, DOCX o TXT)' : 'Upload CV (PDF, DOCX, or TXT)'}</h3>
            <button type="button" class="btn btn-outline btn-sm" id="load-demo-cv-btn">${es ? 'Cargar CV de Prueba' : 'Load Demo CV'}</button>
          </div>

          <div id="cv-dropzone" class="dropzone">
            <div style="width:28px;height:28px;margin:0 auto 8px;color:var(--cerulean);">${icon('upload')}</div>
            <div style="font-weight:600;font-size:14px;">${es ? 'Arrastra tu CV aquí o haz clic para seleccionar archivo' : 'Drag & drop your CV or click to browse'}</div>
            <div class="mono" style="font-size:11.5px;color:var(--text-muted);margin-top:4px;">PDF · DOCX · TXT</div>
            <input type="file" id="cv-file-input" accept=".pdf,.docx,.txt,application/pdf,text/plain" hidden />
          </div>

          <div class="field">
            <label>${es ? 'O pega el texto del currículum directamente' : 'Or paste CV text directly'}</label>
            <textarea id="cv-raw-textarea" class="textarea" style="min-height:150px;" placeholder="${es ? 'Pega aquí el CV de marino...' : 'Paste seafarer CV text here...'}"></textarea>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-cerulean" id="parse-cv-text-btn">${icon('castNet')} ${es ? 'Extraer y Estandarizar OMI/STCW' : 'Extract & IMO/STCW Standardize'}</button>
          </div>
        </section>

        <section class="chart-panel panel-pad" style="display:flex;flex-direction:column;gap:14px;">
          <div class="panel-head">
            <h3 class="panel-title">${icon('matrix')} ${es ? 'Reporte de Mapeo & Estandarización OMI' : 'Mapping & IMO Standardization Report'}</h3>
          </div>

          ${!lastParseResult ? `
            <p style="font-size:13px;color:var(--text-secondary);">
              ${es
                ? 'Sube un archivo o presiona "Cargar CV de Prueba" para observar cómo AVANTE extrae contratos de embarque, traduce cursos libres a códigos OMI/STCW/INEA y los prepara para fusionar en la planilla de 8 pasos.'
                : 'Upload a file or click "Load Demo CV" to watch AVANTE extract sea service contracts, standardize courses into IMO/STCW/INEA codes, and merge into the 8-step builder.'}
            </p>
          ` : `
            <div class="kpi-grid" style="margin-bottom:4px;">
              <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Contratos' : 'Contracts'}</span></div><div class="kpi-value">${stats.contracts ?? ext?.seaService?.length ?? 0}</div></div>
              <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Documentos' : 'Documents'}</span></div><div class="kpi-value">${stats.documents ?? ext?.documents?.length ?? 0}</div></div>
              <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Idiomas' : 'Languages'}</span></div><div class="kpi-value">${stats.languages ?? ext?.languages?.length ?? 0}</div></div>
              <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Referencias' : 'References'}</span></div><div class="kpi-value">${stats.references ?? ext?.references?.length ?? 0}</div></div>
            </div>

            <div>
              <div style="font-size:12.5px;font-weight:600;margin-bottom:6px;">${es ? 'Registro de Estandarización Técnica OMI/STCW' : 'IMO/STCW Technical Standardization Log'}</div>
              <div class="hairline-list" style="max-height:220px;overflow-y:auto;">
                ${translations.length === 0
                  ? `<div style="font-size:12px;color:var(--text-muted);">${es ? 'Sin traducciones pendientes' : 'No translations logged'}</div>`
                  : translations.map((tr) => {
                    const rawTerm = tr.rawTerm || tr.raw || tr.original || tr.from || '';
                    const stdCode = tr.standardizedCode || tr.standardized || tr.code || tr.to || '';
                    const stdName = tr.standardizedName || tr.name || '';
                    return `
                    <div class="hairline-row" style="padding:8px 0;font-size:12px;justify-content:flex-start;gap:8px;flex-wrap:wrap;">
                      <span style="color:var(--text-secondary);">${esc(rawTerm)}</span>
                      <span style="color:var(--cerulean);font-weight:600;">→</span>
                      <strong class="mono">${esc(stdCode)}${stdName ? ` — ${esc(stdName)}` : ''}</strong>
                    </div>
                  `;
                  }).join('')}
              </div>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:6px;border-top:1px solid var(--border-hairline);">
              <button type="button" class="btn btn-primary" id="merge-extracted-btn">${icon('check')} ${es ? 'Fusionar en Planilla (Merge into Builder)' : 'Merge into Builder'}</button>
            </div>
          `}
        </section>
      </div>
    `;
  }

  function renderBuilderTab() {
    if (!profile) return `<div class="chart-panel panel-pad"><p style="margin-bottom:10px;">${esc(t('noData'))}</p><button type="button" class="btn btn-primary btn-sm" data-goto-register>${icon('plus')} ${es ? 'Crear perfil / Registrar Marino' : 'Create profile / Register Seafarer'}</button></div>`;
    const docs = Array.isArray(profile.documents) ? profile.documents : [];
    const sea = Array.isArray(profile.seaService) ? profile.seaService : [];
    const langs = Array.isArray(profile.languages) ? profile.languages : [];
    const refs = Array.isArray(profile.references) ? profile.references : [];
    const skills = Array.isArray(profile.skills) ? profile.skills : [];
    const comp = profile.complianceSummary || {};
    const edu0 = Array.isArray(profile.education) ? (profile.education[0] || {}) : (profile.education || {});
    const legacyEngMap = { Basico: 'A2', Básico: 'A2', Intermedio: 'B1', Avanzado: 'C1', Nativo: 'C2' };
    const currentEng = legacyEngMap[profile.englishLevel] || profile.englishLevel || 'B1';

    return `
      <form id="crew-builder-form">
        <!-- Step 1 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="1">
            <span><span class="step-card-num mono">1</span>${es ? 'Datos Personales, Rango & Sector' : 'Personal Info, Rank & Sector'}</span>
            <span class="mono" style="font-size:11px;color:var(--cerulean);">${esc(profile.rank)}</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(1) ? '' : 'hidden'}>
            <div class="form-grid">
              <div class="field"><label>${es ? 'Nombre Completo' : 'Full Name'}</label><input class="input" name="fullName" value="${esc(profile.fullName)}" required /></div>
              <div class="field"><label>${es ? 'Rango' : 'Rank'}</label>
                <select class="select" name="rank">${MARITIME_RANKS.map((r) => `<option value="${esc(r)}" ${profile.rank === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>
              </div>
              <div class="field"><label>${es ? 'Departamento' : 'Department'}</label>
                <select class="select" name="department">${DEPARTMENTS.map((d) => `<option value="${esc(d)}" ${profile.department === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}</select>
              </div>
              <div class="field"><label>${es ? 'Sector' : 'Sector'}</label>
                <select class="select" name="sector">
                  <option value="merchant" ${profile.sector !== 'yacht' ? 'selected' : ''}>${es ? 'Marina Mercante' : 'Merchant Marine'}</option>
                  <option value="yacht" ${profile.sector === 'yacht' ? 'selected' : ''}>Yachting / Superyacht</option>
                </select>
              </div>
              <div class="field"><label>${es ? 'Nacionalidad' : 'Nationality'}</label><input class="input" name="nationality" value="${esc(profile.nationality || 'Venezolana')}" /></div>
              <div class="field"><label>${es ? 'Puerto Base / Ciudad' : 'Home Port / City'}</label><input class="input" name="homePort" value="${esc(profile.homePort || profile.city || 'Puerto Ordaz')}" /></div>
              <div class="field"><label>${es ? 'Teléfono / WhatsApp' : 'Phone / WhatsApp'}</label><input class="input mono" name="phone" value="${esc(profile.phone || '')}" /></div>
              <div class="field"><label>Email</label><input class="input" type="email" name="email" value="${esc(profile.email || '')}" /></div>
            </div>
            <div class="field" style="margin-top:10px;">
              <label>${es ? 'Resumen Ejecutivo Profesional' : 'Executive Summary'}</label>
              <textarea class="textarea" name="summary">${esc(profile.summary || '')}</textarea>
            </div>
          </div>
        </div>

        <!-- Step 2 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="2">
            <span><span class="step-card-num mono">2</span>${es ? 'Idiomas & Resultado Marlins Test' : 'Languages & Marlins Test'}</span>
            <span class="mono" style="font-size:11px;color:var(--text-muted);">${langs.length} ${es ? 'idiomas' : 'languages'}</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(2) ? '' : 'hidden'}>
            <div class="form-grid" style="margin-bottom:10px;">
              <div class="field"><label>${es ? 'Nivel de Inglés General' : 'English Level'}</label>
                <select class="select" name="englishLevel">
                  ${ENGLISH_LEVELS.map((lvl) => `<option value="${esc(lvl.value)}" ${currentEng === lvl.value ? 'selected' : ''}>${esc(lvl.label)}</option>`).join('')}
                </select>
              </div>
              <div class="field"><label>Marlins English Test (%)</label><input class="input mono" type="number" name="marlinsScore" min="0" max="100" value="${esc(profile.marlinsScore ?? 80)}" /></div>
            </div>
            <div id="builder-langs-list" style="display:flex;flex-direction:column;gap:8px;">
              ${langs.map((l, idx) => `
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;" data-lang-row="${idx}">
                  <input class="input" style="flex:1;min-width:140px;" data-lang-name value="${esc(l.language || l.name)}" placeholder="Español / English" />
                  <input class="input" style="flex:1;min-width:140px;" data-lang-level value="${esc(l.level || l.proficiency)}" placeholder="Nativo / Avanzado" />
                  <button type="button" class="btn btn-ghost btn-sm" data-rm-lang="${idx}">${icon('trash')}</button>
                </div>
              `).join('')}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="add-lang-btn" style="margin-top:8px;">${icon('plus')} ${es ? 'Agregar Idioma' : 'Add Language'}</button>
          </div>
        </div>

        <!-- Step 3 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="3">
            <span><span class="step-card-num mono">3</span>${es ? 'Matriz de Embarques (Sea Service Matrix)' : 'Sea Service Matrix'}</span>
            <span class="mono" style="font-size:11px;color:var(--text-muted);">${sea.length} ${es ? 'contratos' : 'contracts'}</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(3) ? '' : 'hidden'}>
            <div id="builder-sea-list" class="hairline-list">
              ${sea.map((s, idx) => `
                <div style="padding:12px 0;border-bottom:1px solid var(--border-hairline);" data-sea-row="${idx}" data-sea-imo="${esc(s.imoNumber || '')}" data-sea-gt="${esc(s.grossTonnage || '')}" data-sea-bhp="${esc(s.enginePower || '')}" data-sea-months="${esc(s.months ?? 0)}">
                  <div class="form-grid">
                    <div class="field"><label>${es ? 'Buque' : 'Vessel'}</label><input class="input" data-sea-vessel value="${esc(s.vesselName)}" /></div>
                    <div class="field"><label>${es ? 'Tipo Buque' : 'Vessel Type'}</label>
                      <select class="select" data-sea-vtype>${VESSEL_TYPES.map((vt) => `<option value="${esc(vt)}" ${s.vesselType === vt ? 'selected' : ''}>${esc(vt)}</option>`).join('')}</select>
                    </div>
                    <div class="field"><label>${es ? 'Rango' : 'Rank'}</label><input class="input" data-sea-rank value="${esc(s.rankServed || s.rank || profile.rank)}" /></div>
                    <div class="field"><label>${es ? 'Naviera' : 'Company'}</label><input class="input" data-sea-company value="${esc(s.company || '')}" /></div>
                    <div class="field"><label>${es ? 'Inicio' : 'Start'}</label><input class="input" type="date" data-sea-start value="${s.startDate ? fmtDate(s.startDate) : ''}" /></div>
                    <div class="field"><label>${es ? 'Fin' : 'End'}</label><input class="input" type="date" data-sea-end value="${s.endDate ? fmtDate(s.endDate) : ''}" /></div>
                  </div>
                  <div style="margin-top:6px;text-align:right;">
                    <button type="button" class="btn btn-ghost btn-sm" data-rm-sea="${idx}">${icon('trash')} ${es ? 'Quitar' : 'Remove'}</button>
                  </div>
                </div>
              `).join('')}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="add-sea-btn" style="margin-top:10px;">${icon('plus')} ${es ? 'Agregar Embarque' : 'Add Contract'}</button>
          </div>
        </div>

        <!-- Step 4 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="4">
            <span><span class="step-card-num mono">4</span>${es ? 'Habilidades & Equipos por Rango' : 'Skills & Vessel Equipment'}</span>
            <span class="mono" style="font-size:11px;color:var(--text-muted);">${skills.length}</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(4) ? '' : 'hidden'}>
            <div class="field">
              <label>${es ? 'Separadas por coma (ej. ECDIS, ARPA, ISM/ISPS, DP Basic, Maniobra Orinoco)' : 'Comma-separated skills'}</label>
              <input class="input" name="skillsCsv" value="${esc(skills.join(', '))}" />
            </div>
          </div>
        </div>

        <!-- Step 5 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="5">
            <span><span class="step-card-num mono">5</span>${es ? 'Documentos Regulatorios & STCW' : 'Regulatory & STCW Documents'}</span>
            <span class="badge ${comp.readyToBoard ? 'badge-valid' : 'badge-warning'} mono">${comp.percent ?? 0}%</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(5) ? '' : 'hidden'}>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
              <span class="badge badge-valid mono">${es ? 'Vigentes:' : 'Valid:'} ${comp.valid ?? 0}</span>
              <span class="badge badge-warning mono">${es ? 'Por vencer:' : 'Expiring:'} ${comp.expiring ?? 0}</span>
              <span class="badge badge-danger mono">${es ? 'Vencidos:' : 'Expired:'} ${comp.expired ?? 0}</span>
              <span class="badge badge-muted mono">${es ? 'Faltantes:' : 'Missing:'} ${comp.missing ?? 0}</span>
            </div>
            <div id="builder-docs-list" class="hairline-list">
              ${docs.map((d, idx) => {
                const stCls = d.status === 'valid' ? 'badge-valid' : d.status === 'expiring' ? 'badge-warning' : 'badge-danger';
                return `
                  <div style="padding:10px 0;border-bottom:1px solid var(--border-hairline);" data-doc-row="${idx}" data-doc-authority="${esc(d.authority || 'INEA')}">
                    <div class="form-grid">
                      <div class="field"><label>${es ? 'Código' : 'Code'}</label><input class="input mono" data-doc-code value="${esc(d.certCode || d.code || '')}" /></div>
                      <div class="field"><label>${es ? 'Documento / Curso' : 'Document / Course'}</label><input class="input" data-doc-name value="${esc(d.docName || d.name || '')}" /></div>
                      <div class="field"><label>${es ? 'N° Certificado' : 'Cert Number'}</label><input class="input mono" data-doc-num value="${esc(d.docNumber || d.number || '')}" /></div>
                      <div class="field"><label>${es ? 'Vencimiento' : 'Expiry Date'}</label><input class="input" type="date" data-doc-exp value="${d.expiryDate ? fmtDate(d.expiryDate) : ''}" /></div>
                    </div>
                    <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;">
                      <span class="badge ${stCls} mono">${esc(String(d.status || 'valid').toUpperCase())} ${d.daysRemaining != null ? `(${d.daysRemaining}d)` : ''}</span>
                      <button type="button" class="btn btn-ghost btn-sm" data-rm-doc="${idx}">${icon('trash')}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="add-doc-btn" style="margin-top:10px;">${icon('plus')} ${es ? 'Agregar Certificado / Documento' : 'Add Certificate'}</button>
          </div>
        </div>

        <!-- Step 6 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="6">
            <span><span class="step-card-num mono">6</span>${es ? 'Educación & Alma Mater' : 'Education & Alma Mater'}</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(6) ? '' : 'hidden'}>
            <div class="form-grid">
              <div class="field"><label>${es ? 'Institución / Alma Mater' : 'Institution / Alma Mater'}</label><input class="input" name="educationInstitution" value="${esc(edu0.institution || profile.almaMater || 'Universidad Marítima del Caribe (UMC)')}" /></div>
              <div class="field"><label>${es ? 'Título / Año' : 'Degree / Year'}</label><input class="input" name="educationDegree" value="${esc(edu0.degree || 'Ingeniero Marítimo')}" /></div>
            </div>
          </div>
        </div>

        <!-- Step 7 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="7">
            <span><span class="step-card-num mono">7</span>${es ? 'Referencias Marítimas' : 'Maritime References'}</span>
            <span class="mono" style="font-size:11px;color:var(--text-muted);">${refs.length}</span>
          </button>
          <div class="step-card-body" ${openBuilderSteps.has(7) ? '' : 'hidden'}>
            <div id="builder-refs-list" style="display:flex;flex-direction:column;gap:8px;">
              ${refs.map((r, idx) => `
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;" data-ref-row="${idx}">
                  <input class="input" style="flex:1;min-width:140px;" data-ref-name value="${esc(r.name)}" placeholder="Nombre / Cargo" />
                  <input class="input" style="flex:1;min-width:140px;" data-ref-company value="${esc(r.company || '')}" placeholder="Naviera" />
                  <input class="input mono" style="flex:1;min-width:130px;" data-ref-contact value="${esc(r.phone || r.contact || '')}" placeholder="+58 ..." />
                  <button type="button" class="btn btn-ghost btn-sm" data-rm-ref="${idx}">${icon('trash')}</button>
                </div>
              `).join('')}
            </div>
            <button type="button" class="btn btn-outline btn-sm" id="add-ref-btn" style="margin-top:8px;">${icon('plus')} ${es ? 'Agregar Referencia' : 'Add Reference'}</button>
          </div>
        </div>

        <!-- Step 8 -->
        <div class="step-card">
          <button type="button" class="step-card-header" data-toggle-step="8">
            <span><span class="step-card-num mono">8</span>${es ? 'Guardar Cambios & Descargar CV Profesional PDF' : 'Save Changes & Download Professional PDF CV'}</span>
          </button>
          <div class="step-card-body" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;" ${openBuilderSteps.has(8) ? '' : 'hidden'}>
            <button type="submit" class="btn btn-primary">${icon('check')} ${esc(t('saveProfile'))}</button>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <a class="btn btn-outline" href="${api.cvPdfUrl(profile.id, 'es')}" target="_blank" rel="noopener">${icon('pdf')} ${esc(t('downloadPdfEs'))}</a>
              <a class="btn btn-outline" href="${api.cvPdfUrl(profile.id, 'en')}" target="_blank" rel="noopener">${icon('pdf')} ${esc(t('downloadPdfEn'))}</a>
            </div>
          </div>
        </div>
      </form>
    `;
  }

  function renderDossierTab() {
    if (!profile) return `<div class="chart-panel panel-pad"><p style="margin-bottom:10px;">${esc(t('noData'))}</p><button type="button" class="btn btn-primary btn-sm" data-goto-register>${icon('plus')} ${es ? 'Crear perfil / Registrar Marino' : 'Create profile / Register Seafarer'}</button></div>`;
    const comp = profile.complianceSummary || {};
    const docs = Array.isArray(profile.documents) ? profile.documents : [];
    const sea = Array.isArray(profile.seaService) ? profile.seaService : [];
    const availStatus = profile.availabilityStatus || profile.status || 'available';

    return `
      <div style="display:flex;flex-direction:column;gap:18px;">
        ${profile.currentAssignment ? `
          <div class="chart-panel panel-pad" style="border-left:2px solid var(--cerulean);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <div class="mono" style="font-size:11px;color:var(--cerulean);">EMBARCADO ACTUALMENTE</div>
              <strong>${esc(profile.currentAssignment.vesselName)}</strong> · ${esc(profile.currentAssignment.rankOnboard)}
            </div>
            <div class="mono" style="font-size:12px;color:var(--text-secondary);">${es ? 'Desembarque est.:' : 'Est. disembark:'} ${fmtDate(profile.currentAssignment.disembarkDate)}</div>
          </div>
        ` : ''}

        <section class="chart-panel panel-pad">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
            <div style="display:flex;align-items:center;gap:16px;">
              ${renderSonarGauge(comp.percent ?? 0, 84, 'STCW')}
              <div>
                <h3 style="font-size:18px;font-weight:600;">${esc(profile.fullName)}</h3>
                <div style="color:var(--cerulean);font-weight:600;font-size:13.5px;">${esc(profile.rank)} · ${esc(profile.department)}</div>
                <div class="mono" style="font-size:12px;color:var(--text-secondary);margin-top:3px;">${esc(profile.nationality)} · ${esc(profile.homePort || 'Venezuela')} · ${esc(profile.phone || '')}</div>
              </div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <select id="avail-status-select" class="select" style="min-width:170px;">
                <option value="available" ${availStatus === 'available' ? 'selected' : ''}>${esc(t('available'))}</option>
                <option value="onboard" ${availStatus === 'onboard' ? 'selected' : ''}>${esc(t('onboard'))}</option>
                <option value="unavailable" ${availStatus === 'unavailable' ? 'selected' : ''}>${esc(t('unavailable'))}</option>
              </select>
              <a class="btn btn-primary btn-sm" href="${api.cvPdfUrl(profile.id, lang())}" target="_blank" rel="noopener">${icon('pdf')} CV PDF</a>
            </div>
          </div>
        </section>

        <section class="kpi-grid" style="margin-bottom:0;">
          <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Meses Navegados' : 'Sea Months'}</span></div><div class="kpi-value">${profile.totalSeaMonths ?? 0}</div></div>
          <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Contratos' : 'Contracts'}</span></div><div class="kpi-value">${sea.length}</div></div>
          <div class="kpi-card"><div class="kpi-top"><span>${es ? 'Documentos' : 'Documents'}</span></div><div class="kpi-value">${docs.length}</div></div>
          <div class="kpi-card"><div class="kpi-top"><span>Marlins / Inglés</span></div><div class="kpi-value">${profile.marlinsScore ?? '—'}%</div></div>
        </section>

        <section class="chart-panel panel-pad">
          <div class="panel-head"><h3 class="panel-title">${icon('matrix')} ${es ? 'Matriz de Cumplimiento Documental' : 'Documentary Compliance Matrix'}</h3></div>
          <div class="table-wrap">
            <table class="naval-table">
              <thead><tr><th>Código</th><th>Documento</th><th>N°</th><th>Vencimiento</th><th>Estado</th></tr></thead>
              <tbody>
                ${docs.map((d) => {
                  const cls = d.status === 'valid' ? 'badge-valid' : d.status === 'expiring' ? 'badge-warning' : 'badge-danger';
                  return `<tr><td class="mono">${esc(d.certCode || d.code)}</td><td>${esc(d.docName || d.name)}</td><td class="mono">${esc(d.docNumber || d.number || '—')}</td><td class="mono">${fmtDate(d.expiryDate)}</td><td><span class="badge ${cls} mono">${esc(d.status || 'valid')}</span></td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    `;
  }

  function renderJobsTab() {
    if (vacanciesWithMatch.length === 0) return `<div class="chart-panel panel-pad">${esc(t('noData'))}</div>`;
    return `
      <div class="cards-grid">
        ${vacanciesWithMatch.map((v) => `
          <article class="chart-panel panel-pad" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div class="mono" style="font-size:11px;color:var(--text-muted);">${esc(v.vesselName)} · ${esc(v.vesselType)}</div>
                <h3 style="font-size:15.5px;font-weight:600;margin-top:2px;">${esc(v.title)}</h3>
              </div>
              ${renderSonarGauge(v.matchScore ?? 75, 56, 'MATCH')}
            </div>
            <div class="mono" style="font-size:11.5px;color:var(--text-secondary);">
              ${esc(v.rankRequired)} · ${esc(v.embarkPort || '')} · ${v.contractMonths || 4}m
            </div>
            <p style="font-size:12.5px;color:var(--text-secondary);">${esc(v.description || '')}</p>
            <div style="margin-top:auto;padding-top:10px;border-top:1px solid var(--border-hairline);display:flex;justify-content:flex-end;">
              <button type="button" class="btn btn-primary btn-sm" data-apply-vac="${esc(v.id)}">${icon('check')} ${esc(t('applyWithCv'))}</button>
            </div>
          </article>
        `).join('')}
      </div>
    `;
  }

  function render() {
    let tabContent = '';
    if (state.crewPortalTab === 'upload') tabContent = renderUploadTab();
    else if (state.crewPortalTab === 'builder') tabContent = renderBuilderTab();
    else if (state.crewPortalTab === 'dossier') tabContent = renderDossierTab();
    else tabContent = renderJobsTab();

    root.innerHTML = `${renderTopBarControls()}${tabContent}`;
    bindEvents();
  }

  function bindEvents() {
    root.querySelectorAll('[data-goto-register]').forEach((btn) => {
      btn.addEventListener('click', () => navigate?.('register'));
    });
    root.querySelector('#crew-profile-switcher')?.addEventListener('change', async (e) => {
      setState({ activeSeafarerId: Number(e.target.value) });
      lastParseResult = null;
      await loadAll();
      render();
    });

    root.querySelectorAll('[data-ptab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ crewPortalTab: btn.dataset.ptab });
        render();
      });
    });

    const dropzone = root.querySelector('#cv-dropzone');
    const fileInput = root.querySelector('#cv-file-input');
    dropzone?.addEventListener('click', () => fileInput?.click());
    dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
    dropzone?.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('is-dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) await handleFileParse(file);
    });
    fileInput?.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (file) await handleFileParse(file);
    });

    root.querySelector('#load-demo-cv-btn')?.addEventListener('click', () => {
      const ta = root.querySelector('#cv-raw-textarea');
      if (ta) ta.value = SAMPLE_DEMO_CV_TEXT;
    });

    root.querySelector('#parse-cv-text-btn')?.addEventListener('click', async () => {
      const rawText = root.querySelector('#cv-raw-textarea')?.value?.trim();
      if (!rawText || !state.activeSeafarerId) {
        showToast(es ? 'Pega el texto de un CV primero' : 'Paste CV text first', 'info');
        return;
      }
      try {
        lastParseResult = await api.parseCvText(Number(state.activeSeafarerId), rawText);
        showToast(es ? 'CV extraído y estandarizado OMI/STCW' : 'CV extracted and IMO/STCW standardized', 'success');
        render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelector('#merge-extracted-btn')?.addEventListener('click', async () => {
      if (!lastParseResult?.extracted || !profile) return;
      const ext = lastParseResult.extracted;
      const merged = {
        ...profile,
        fullName: ext.fullName || profile.fullName,
        rank: ext.rank || profile.rank,
        summary: ext.summary || profile.summary,
        marlinsScore: ext.marlinsScore ?? profile.marlinsScore,
        seaService: ext.seaService?.length ? ext.seaService : profile.seaService,
        documents: ext.documents?.length ? ext.documents : profile.documents,
        languages: ext.languages?.length ? ext.languages : profile.languages,
        references: ext.references?.length ? ext.references : profile.references
      };
      try {
        profile = await api.updateCrew(Number(profile.id), merged);
        setState({ crewPortalTab: 'builder' });
        showToast(es ? 'Datos fusionados en la planilla de 8 pasos' : 'Merged into 8-step builder', 'success');
        render();
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    const form = root.querySelector('#crew-builder-form');
    if (form && profile) {
      function syncDraftFromDom() {
        const fd = new FormData(form);
        profile.fullName = fd.get('fullName') || profile.fullName;
        profile.rank = fd.get('rank') || profile.rank;
        profile.department = fd.get('department') || profile.department;
        profile.sector = fd.get('sector') || profile.sector;
        profile.nationality = fd.get('nationality') || profile.nationality;
        profile.homePort = fd.get('homePort') || profile.homePort;
        profile.phone = fd.get('phone') || profile.phone;
        profile.email = fd.get('email') || profile.email;
        profile.summary = fd.get('summary') ?? profile.summary;
        profile.englishLevel = fd.get('englishLevel') || profile.englishLevel;
        if (fd.get('marlinsScore') !== '') profile.marlinsScore = Number(fd.get('marlinsScore'));
        profile.skills = String(fd.get('skillsCsv') || '').split(',').map((s) => s.trim()).filter(Boolean);
        const edu0 = Array.isArray(profile.education) ? (profile.education[0] || {}) : (profile.education || {});
        profile.education = [{
          institution: fd.get('educationInstitution') || edu0.institution || '',
          degree: fd.get('educationDegree') || edu0.degree || '',
          year: edu0.year || ''
        }];
        profile.languages = [...form.querySelectorAll('[data-lang-row]')].map((row) => ({
          language: row.querySelector('[data-lang-name]').value,
          level: row.querySelector('[data-lang-level]').value
        }));
        profile.seaService = [...form.querySelectorAll('[data-sea-row]')].map((row) => {
          const startDate = row.querySelector('[data-sea-start]').value;
          const endDate = row.querySelector('[data-sea-end]').value;
          return {
            vesselName: row.querySelector('[data-sea-vessel]').value,
            vesselType: row.querySelector('[data-sea-vtype]').value,
            rankServed: row.querySelector('[data-sea-rank]').value,
            company: row.querySelector('[data-sea-company]').value,
            imoNumber: row.dataset.seaImo || '',
            grossTonnage: row.dataset.seaGt || '',
            enginePower: row.dataset.seaBhp || '',
            startDate,
            endDate,
            months: computeSeaMonths(startDate, endDate, row.dataset.seaMonths)
          };
        });
        profile.documents = [...form.querySelectorAll('[data-doc-row]')].map((row, i) => ({
          ...(profile.documents?.[i] || {}),
          certCode: row.querySelector('[data-doc-code]').value,
          docName: row.querySelector('[data-doc-name]').value,
          docNumber: row.querySelector('[data-doc-num]').value,
          authority: row.dataset.docAuthority || 'INEA',
          expiryDate: row.querySelector('[data-doc-exp]').value
        }));
        profile.references = [...form.querySelectorAll('[data-ref-row]')].map((row) => ({
          name: row.querySelector('[data-ref-name]').value,
          company: row.querySelector('[data-ref-company]').value,
          phone: row.querySelector('[data-ref-contact]').value
        }));
      }

      form.addEventListener('invalid', (e) => {
        const body = e.target.closest('.step-card-body');
        if (body) {
          body.hidden = false;
          const hdr = body.previousElementSibling;
          const num = Number(hdr?.dataset?.toggleStep);
          if (num) openBuilderSteps.add(num);
        }
      }, true);

      form.querySelectorAll('[data-toggle-step]').forEach((hdr) => {
        hdr.addEventListener('click', () => {
          const body = hdr.nextElementSibling;
          const stepNum = Number(hdr.dataset.toggleStep);
          if (body) {
            body.hidden = !body.hidden;
            if (stepNum) {
              if (body.hidden) openBuilderSteps.delete(stepNum);
              else openBuilderSteps.add(stepNum);
            }
          }
        });
      });

      form.querySelector('#add-lang-btn')?.addEventListener('click', () => {
        syncDraftFromDom();
        openBuilderSteps.add(2);
        profile.languages = [...(profile.languages || []), { language: 'English', level: 'Intermedio' }];
        render();
      });
      form.querySelectorAll('[data-rm-lang]').forEach((b) => {
        b.addEventListener('click', () => {
          syncDraftFromDom();
          openBuilderSteps.add(2);
          profile.languages.splice(Number(b.dataset.rmLang), 1);
          render();
        });
      });

      form.querySelector('#add-sea-btn')?.addEventListener('click', () => {
        syncDraftFromDom();
        openBuilderSteps.add(3);
        profile.seaService = [...(profile.seaService || []), { vesselName: 'M/V NUEVO BUQUE', vesselType: VESSEL_TYPES[0], rankServed: profile.rank, company: '', imoNumber: '', grossTonnage: '', enginePower: '', startDate: '2024-01-01', endDate: '2024-06-01', months: 5 }];
        render();
      });
      form.querySelectorAll('[data-rm-sea]').forEach((b) => {
        b.addEventListener('click', () => {
          syncDraftFromDom();
          openBuilderSteps.add(3);
          profile.seaService.splice(Number(b.dataset.rmSea), 1);
          render();
        });
      });

      form.querySelector('#add-doc-btn')?.addEventListener('click', () => {
        syncDraftFromDom();
        openBuilderSteps.add(5);
        profile.documents = [...(profile.documents || []), { certCode: 'OMI 1.19', docName: 'Supervivencia en la Mar', docNumber: '', authority: 'OMI/STCW', expiryDate: '2027-12-31' }];
        render();
      });
      form.querySelectorAll('[data-rm-doc]').forEach((b) => {
        b.addEventListener('click', () => {
          syncDraftFromDom();
          openBuilderSteps.add(5);
          profile.documents.splice(Number(b.dataset.rmDoc), 1);
          render();
        });
      });

      form.querySelector('#add-ref-btn')?.addEventListener('click', () => {
        syncDraftFromDom();
        openBuilderSteps.add(7);
        profile.references = [...(profile.references || []), { name: '', company: '', phone: '' }];
        render();
      });
      form.querySelectorAll('[data-rm-ref]').forEach((b) => {
        b.addEventListener('click', () => {
          syncDraftFromDom();
          openBuilderSteps.add(7);
          profile.references.splice(Number(b.dataset.rmRef), 1);
          render();
        });
      });

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const languages = [...form.querySelectorAll('[data-lang-row]')].map((row) => ({
          language: row.querySelector('[data-lang-name]').value.trim(),
          level: row.querySelector('[data-lang-level]').value.trim()
        })).filter((x) => x.language);

        const seaService = [...form.querySelectorAll('[data-sea-row]')].map((row) => {
          const startDate = row.querySelector('[data-sea-start]').value;
          const endDate = row.querySelector('[data-sea-end]').value;
          return {
            vesselName: row.querySelector('[data-sea-vessel]').value.trim(),
            vesselType: row.querySelector('[data-sea-vtype]').value,
            rankServed: row.querySelector('[data-sea-rank]').value.trim() || fd.get('rank'),
            company: row.querySelector('[data-sea-company]').value.trim(),
            imoNumber: row.dataset.seaImo || '',
            grossTonnage: row.dataset.seaGt || '',
            enginePower: row.dataset.seaBhp || '',
            startDate,
            endDate,
            months: computeSeaMonths(startDate, endDate, row.dataset.seaMonths)
          };
        }).filter((x) => x.vesselName);

        const documents = [...form.querySelectorAll('[data-doc-row]')].map((row) => ({
          certCode: row.querySelector('[data-doc-code]').value.trim(),
          docName: row.querySelector('[data-doc-name]').value.trim(),
          docNumber: row.querySelector('[data-doc-num]').value.trim(),
          authority: row.dataset.docAuthority || 'INEA',
          expiryDate: row.querySelector('[data-doc-exp]').value
        })).filter((x) => x.certCode || x.docName);

        const references = [...form.querySelectorAll('[data-ref-row]')].map((row) => ({
          name: row.querySelector('[data-ref-name]').value.trim(),
          company: row.querySelector('[data-ref-company]').value.trim(),
          phone: row.querySelector('[data-ref-contact]').value.trim()
        })).filter((x) => x.name);

        const edu0 = Array.isArray(profile.education) ? (profile.education[0] || {}) : (profile.education || {});
        const payload = {
          fullName: fd.get('fullName'),
          rank: fd.get('rank'),
          department: fd.get('department'),
          sector: fd.get('sector'),
          nationality: fd.get('nationality'),
          homePort: fd.get('homePort'),
          phone: fd.get('phone'),
          email: fd.get('email'),
          summary: fd.get('summary'),
          englishLevel: fd.get('englishLevel'),
          marlinsScore: Number(fd.get('marlinsScore') || 0),
          skills: String(fd.get('skillsCsv') || '').split(',').map((s) => s.trim()).filter(Boolean),
          education: [{
            institution: fd.get('educationInstitution'),
            degree: fd.get('educationDegree'),
            year: edu0.year || ''
          }],
          languages,
          seaService,
          documents,
          references
        };

        try {
          profile = await api.updateCrew(Number(profile.id), payload);
          showToast(es ? 'Planilla actualizada y validada contra Matriz INEA/STCW' : 'Profile saved & validated against INEA/STCW Matrix', 'success');
          render();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }

    root.querySelector('#avail-status-select')?.addEventListener('change', async (e) => {
      try {
        const status = e.target.value;
        await api.updateAvailability(Number(profile.id), { availableForHire: status === 'available', status });
        profile.availabilityStatus = status;
        profile.status = status;
        showToast(es ? 'Disponibilidad actualizada' : 'Availability updated', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      }
    });

    root.querySelectorAll('[data-apply-vac]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.applyVacancy(Number(btn.dataset.applyVac), {
            seafarerId: Number(state.activeSeafarerId),
            coverNote: `Postulación enviada con CV estandarizado AVANTE (${profile?.rank || ''})`
          });
          showToast(es ? 'Postulación enviada al Pipeline de AVANTE' : 'Application submitted to AVANTE Pipeline', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  async function handleFileParse(file) {
    if (!state.activeSeafarerId) return;
    try {
      lastParseResult = await api.parseCvFile(Number(state.activeSeafarerId), file);
      showToast(es ? `Archivo "${file.name}" procesado y estandarizado` : `File "${file.name}" parsed & standardized`, 'success');
      render();
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  try {
    await loadAll();
    render();
  } catch (err) {
    root.innerHTML += `<div class="chart-panel panel-pad">${esc(err.message)}</div>`;
  }
}
