import { api } from '../api.js';
import { MARITIME_RANKS, VESSEL_TYPES, DEPARTMENTS, ENGLISH_LEVELS, esc, fmtDate, icon, buildWhatsappUrl } from '../config.js';
import { renderSonarGauge } from '../components/gauge.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { state, setState } from '../state.js';
import { t, lang } from '../i18n.js';

export async function renderCastNetView(root, { navigate }) {
  const es = lang() === 'es';
  root.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-kicker mono">${es ? 'MOTOR DE SELECCIÓN · CAST A NET' : 'SELECTION ENGINE · CAST A NET'}</div>
        <h2 class="view-title">${esc(t('castNetTitle'))}</h2>
        <p class="view-subtitle">${esc(t('castNetSubtitle'))}</p>
      </div>
      <div class="view-actions">
        <button type="button" class="btn btn-primary" id="new-vacancy-btn">${icon('plus')} ${esc(t('newVacancy'))}</button>
      </div>
    </div>
    <div class="skeleton-box"></div>
  `;

  let vacancies = [];
  let vessels = [];
  try {
    [vacancies, vessels] = await Promise.all([
      api.listVacancies(),
      api.listVessels().catch(() => [])
    ]);
  } catch (err) {
    root.innerHTML += `<div class="chart-panel panel-pad">${esc(err.message)}</div>`;
    return;
  }

  if (!state.selectedVacancyId && vacancies.length > 0) {
    setState({ selectedVacancyId: Number(vacancies[0].id) });
  }

  function renderScaffold() {
    root.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-kicker mono">${es ? 'MOTOR DE SELECCIÓN · CAST A NET' : 'SELECTION ENGINE · CAST A NET'}</div>
          <h2 class="view-title">${esc(t('castNetTitle'))}</h2>
          <p class="view-subtitle">${esc(t('castNetSubtitle'))}</p>
        </div>
        <div class="view-actions">
          <button type="button" class="btn btn-primary" id="new-vacancy-btn">${icon('plus')} ${esc(t('newVacancy'))}</button>
        </div>
      </div>

      <div class="split-workbench">
        <section class="chart-panel panel-pad" style="padding:16px 14px;">
          <div class="panel-head" style="padding:0 4px;">
            <h3 class="panel-title">${icon('fleet')} ${es ? 'Vacantes y Relevos' : 'Vacancies & Reliefs'}</h3>
            <span class="badge badge-neutral mono">${vacancies.length}</span>
          </div>
          <div id="vacancy-list-col" class="vacancy-list">
            ${vacancies.length === 0
              ? `<p style="color:var(--text-secondary);font-size:13px;padding:6px;">${esc(t('noData'))}</p>`
              : vacancies.map((v) => {
                  const selected = Number(v.id) === Number(state.selectedVacancyId);
                  const urgCls = v.urgency === 'critical' ? 'badge-danger' : v.urgency === 'urgent' ? 'badge-warning' : 'badge-muted';
                  return `
                    <div class="vacancy-item ${selected ? 'is-selected' : ''}" data-vac-id="${esc(v.id)}">
                      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                        <strong style="font-size:13.5px;color:var(--text-primary);">${esc(v.title)}</strong>
                        <span class="badge ${urgCls} mono">${esc(String(v.urgency || 'normal').toUpperCase())}</span>
                      </div>
                      <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">
                        ${esc(v.vesselName || '')} · ${esc(v.vesselType)}
                      </div>
                      <div class="mono" style="font-size:11px;color:var(--text-muted);margin-top:5px;">
                        ${esc(v.rankRequired)} · ${esc(v.embarkPort || '')} · ${fmtDate(v.embarkDate)}
                      </div>
                      <div style="margin-top:8px;display:flex;justify-content:flex-end;">
                        <button type="button" class="btn btn-ghost btn-sm" data-cast-id="${esc(v.id)}" style="color:var(--cerulean);font-weight:600;">${esc(t('launchNetBtn'))}</button>
                      </div>
                    </div>
                  `;
                }).join('')}
          </div>
        </section>

        <section id="cast-net-results-stage">
          <div class="chart-panel panel-pad">
            <p style="color:var(--text-secondary);">${es ? 'Selecciona una vacante para evaluar candidatos compatibles.' : 'Select a vacancy to evaluate matching seafarers.'}</p>
          </div>
        </section>
      </div>
    `;

    root.querySelector('#new-vacancy-btn')?.addEventListener('click', openNewVacancyModal);
    root.querySelectorAll('[data-vac-id]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-cast-id]')) return;
        const vacId = Number(el.dataset.vacId);
        setState({ selectedVacancyId: vacId, compareIds: [] });
        renderScaffold();
        runCastNet(vacId);
      });
    });
    root.querySelectorAll('[data-cast-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vacId = Number(btn.dataset.castId);
        setState({ selectedVacancyId: vacId, compareIds: [] });
        renderScaffold();
        runCastNet(vacId);
      });
    });
  }

  async function runCastNet(rawVacancyId) {
    const vacancyId = Number(rawVacancyId);
    const stage = root.querySelector('#cast-net-results-stage');
    if (!stage || !vacancyId) return;

    stage.innerHTML = `<div class="skeleton-box"></div><div class="skeleton-box" style="margin-top:10px;"></div>`;
    try {
      const results = await api.castNet(vacancyId);
      const list = Array.isArray(results) ? results : (results.candidates || results.matches || []);
      const activeVac = vacancies.find((v) => Number(v.id) === vacancyId);

      if (list.length === 0) {
        stage.innerHTML = `<div class="chart-panel panel-pad"><p style="color:var(--text-secondary);">${esc(t('noData'))}</p></div>`;
        return;
      }

      stage.innerHTML = `
        <div class="chart-panel panel-pad" style="margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <div class="mono" style="font-size:11px;color:var(--text-muted);letter-spacing:0.05em;">${es ? 'SELECCIÓN DE CANDIDATOS' : 'CANDIDATE SELECTION'} · ${esc(activeVac?.rankRequired || '')}</div>
              <h3 style="font-size:16px;font-weight:600;margin-top:2px;">${esc(activeVac?.title || '')}</h3>
            </div>
            <div style="display:flex;gap:8px;align-items:center;">
              <span class="badge badge-valid mono">${list.length} ${es ? 'CANDIDATOS RANKEADOS' : 'RANKED SEAFARERS'}</span>
            </div>
          </div>
        </div>

        <div id="cast-net-cards">
          ${list.map((item) => {
            const c = item.seafarer || item;
            const bd = item.breakdown || {};
            const comp = item.complianceSummary || c.complianceSummary || {};
            const checked = state.compareIds.includes(Number(c.id));
            const availStatus = c.availabilityStatus || c.status || 'available';
            const waUrl = item.whatsappUrl || buildWhatsappUrl(c.phone, `Hola ${c.fullName}, te contacta AVANTE Bureau Shipping por la vacante ${activeVac?.title || ''}.`);
            const missing = item.missingDocs || [];
            const expiring = item.expiringDocs || [];

            const factors = [
              { label: es ? 'Rango' : 'Rank', val: Number(bd.rankScore ?? 0), max: 25 },
              { label: 'STCW / INEA', val: Number(bd.complianceScore ?? 0), max: 30 },
              { label: es ? 'Tipo Buque' : 'Vessel Type', val: Number(bd.vesselTypeScore ?? 0), max: 15 },
              { label: es ? 'Meses Mar' : 'Sea Months', val: Number(bd.seaServiceScore ?? 0), max: 12 },
              { label: es ? 'Inglés' : 'English', val: Number(bd.englishScore ?? 0), max: 8 },
              { label: es ? 'Disponibilidad' : 'Availability', val: Number(bd.availabilityScore ?? 0), max: 10 }
            ];

            return `
              <article class="chart-panel candidate-card ${comp.readyToBoard && Number(item.matchScore) >= 90 ? 'is-top-match' : ''}">
                <div class="candidate-head">
                  <div class="candidate-identity">
                    ${renderSonarGauge(item.matchScore, 68, 'MATCH')}
                    <div style="min-width:0;">
                      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                        <strong style="font-size:15px;font-weight:600;">${esc(c.fullName)}</strong>
                        <span class="badge ${comp.readyToBoard ? 'badge-valid' : 'badge-warning'} mono">
                          ${comp.readyToBoard ? 'READY TO BOARD' : `${comp.percent ?? 0}% STCW`}
                        </span>
                        <span class="badge badge-muted mono">${esc(availStatus)}</span>
                      </div>
                      <div style="font-size:13px;color:var(--text-secondary);margin-top:2px;">
                        ${esc(c.rank)} · ${esc(c.nationality || 'VEN')} · <span class="mono">${c.totalSeaMonths || 0} ${es ? 'meses navegados' : 'sea months'}</span>
                      </div>
                      <div class="mono" style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                        ${esc(c.homePort || c.city || 'Venezuela')} · ${esc(c.email || '')}
                      </div>
                    </div>
                  </div>

                  <label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;font-weight:500;cursor:pointer;padding:6px 10px;border-radius:var(--radius-sm);background:var(--bg-slate);border:1px solid var(--border-hairline);">
                    <input type="checkbox" class="compare-checkbox" data-compare-id="${esc(c.id)}" ${checked ? 'checked' : ''} />
                    <span>${es ? 'Comparar' : 'Compare'}</span>
                  </label>
                </div>

                <div class="breakdown-grid">
                  ${factors.map((f) => {
                    const val = Number.isFinite(f.val) ? f.val : 0;
                    const pct = Math.max(0, Math.min(100, Math.round((val / f.max) * 100)));
                    return `
                      <div class="factor-bar-wrap">
                        <div class="factor-bar-head"><span>${esc(f.label)}</span><strong class="mono">${val}/${f.max}</strong></div>
                        <div class="factor-track"><div class="factor-fill" style="width:${pct}%;"></div></div>
                      </div>
                    `;
                  }).join('')}
                </div>

                ${(missing.length > 0 || expiring.length > 0) ? `
                  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                    ${missing.map((m) => `<span class="badge badge-danger mono">${es ? 'FALTA:' : 'MISSING:'} ${esc(m.certCode || m.code || m.docName || m.name || String(m))}</span>`).join('')}
                    ${expiring.map((ex) => `<span class="badge badge-warning mono">${es ? 'POR VENCER:' : 'EXPIRING:'} ${esc(ex.certCode || ex.code || ex.docName || ex.name || String(ex))}</span>`).join('')}
                  </div>
                ` : ''}

                <div style="display:flex;flex-wrap:wrap;gap:8px;padding-top:4px;">
                  <button type="button" class="btn btn-primary btn-sm" data-shortlist="${esc(c.id)}">${icon('plus')} ${esc(t('shortlistBtn'))}</button>
                  <button type="button" class="btn btn-outline btn-sm" data-view-crew="${esc(c.id)}">${icon('user')} ${esc(t('viewDossierBtn'))}</button>
                  <a class="btn btn-ghost btn-sm" href="${api.cvPdfUrl(c.id, lang())}" target="_blank" rel="noopener">${icon('pdf')} PDF (${lang().toUpperCase()})</a>
                  ${waUrl ? `<a class="btn btn-whatsapp btn-sm" href="${esc(waUrl)}" target="_blank" rel="noopener">${icon('whatsapp')} WhatsApp</a>` : ''}
                </div>
              </article>
            `;
          }).join('')}
        </div>

        <div id="compare-tray-slot"></div>
      `;

      bindResultEvents(stage, vacancyId);
      renderCompareTray(stage, vacancyId);
    } catch (err) {
      stage.innerHTML = `<div class="chart-panel panel-pad" style="color:var(--danger);">${esc(err.message)}</div>`;
    }
  }

  function bindResultEvents(stage, rawVacancyId) {
    const vacancyId = Number(rawVacancyId);
    stage.querySelectorAll('.compare-checkbox').forEach((cb) => {
      cb.addEventListener('change', () => {
        const id = Number(cb.dataset.compareId);
        let ids = [...state.compareIds];
        if (cb.checked) {
          if (ids.length >= 3) {
            cb.checked = false;
            showToast(es ? 'Máximo 3 candidatos para comparar lado a lado' : 'Maximum 3 candidates for side-by-side comparison', 'info');
            return;
          }
          if (!ids.includes(id)) ids.push(id);
        } else {
          ids = ids.filter((x) => x !== id);
        }
        setState({ compareIds: ids });
        renderCompareTray(stage, vacancyId);
      });
    });

    stage.querySelectorAll('[data-shortlist]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.addToPipeline({ vacancyId: Number(vacancyId), seafarerId: Number(btn.dataset.shortlist), stage: 'revision_documental', notes: 'Preseleccionado desde Lanzar Red' });
          showToast(es ? 'Candidato añadido al Pipeline de Selección' : 'Candidate shortlisted to Selection Pipeline', 'success');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    stage.querySelectorAll('[data-view-crew]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ activeSeafarerId: Number(btn.dataset.viewCrew), crewPortalTab: 'dossier' });
        navigate('crewPortal');
      });
    });
  }

  function renderCompareTray(stage, vacancyId) {
    const slot = stage.querySelector('#compare-tray-slot');
    if (!slot) return;
    if (state.compareIds.length < 2) {
      slot.innerHTML = '';
      return;
    }
    slot.innerHTML = `
      <div class="compare-tray">
        <div style="font-size:13px;font-weight:500;display:flex;align-items:center;gap:8px;">
          ${icon('compare')} <span class="mono">${state.compareIds.length}/3</span> ${es ? 'candidatos seleccionados para comparar' : 'candidates ready to compare'}
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-ghost btn-sm" id="clear-compare-btn">${es ? 'Limpiar' : 'Clear'}</button>
          <button type="button" class="btn btn-cerulean btn-sm" id="open-compare-btn">${icon('compare')} ${esc(t('compareSelectedBtn'))}</button>
        </div>
      </div>
    `;

    slot.querySelector('#clear-compare-btn')?.addEventListener('click', () => {
      setState({ compareIds: [] });
      stage.querySelectorAll('.compare-checkbox').forEach((c) => { c.checked = false; });
      renderCompareTray(stage, vacancyId);
    });

    slot.querySelector('#open-compare-btn')?.addEventListener('click', () => openCompareModal(vacancyId));
  }

  async function openCompareModal(rawVacancyId) {
    const vacancyId = Number(rawVacancyId);
    try {
      const data = await api.compareCandidates({ seafarerIds: state.compareIds.map(Number), vacancyId });
      const cols = Array.isArray(data) ? data : (data.candidates || data.comparison || []);

      openModal({
        title: es ? 'Comparador de Candidatos · AVANTE' : 'Side-by-Side Candidate Comparison · AVANTE',
        wide: true,
        bodyHtml: `
          <div class="table-wrap">
            <table class="naval-table">
              <thead>
                <tr>
                  <th>${es ? 'Criterio Marítimo' : 'Maritime Criterion'}</th>
                  ${cols.map((c) => `<th><strong>${esc(c.fullName || c.seafarer?.fullName)}</strong><div class="mono" style="font-size:10px;color:var(--cerulean);">${esc(c.rank || c.seafarer?.rank)}</div></th>`).join('')}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>${es ? 'Compatibilidad' : 'Match Score'}</strong></td>
                  ${cols.map((c) => `<td><span class="badge badge-info mono">${c.matchScore ?? '—'}%</span></td>`).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Cumplimiento INEA/STCW' : 'INEA/STCW Compliance'}</strong></td>
                  ${cols.map((c) => {
                    const comp = c.complianceSummary || c.seafarer?.complianceSummary || {};
                    return `<td><span class="badge ${comp.readyToBoard ? 'badge-valid' : 'badge-warning'} mono">${comp.percent ?? 0}% (${comp.readyToBoard ? 'READY' : 'PEND'})</span></td>`;
                  }).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Meses Navegados' : 'Sea Service'}</strong></td>
                  ${cols.map((c) => `<td class="mono">${c.totalSeaMonths ?? c.seafarer?.totalSeaMonths ?? 0} m</td>`).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Nivel de Inglés' : 'English Level'}</strong></td>
                  ${cols.map((c) => `<td>${esc(c.englishLevel || c.marlinsScore || '—')}</td>`).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Disponibilidad' : 'Availability'}</strong></td>
                  ${cols.map((c) => `<td class="mono">${esc(c.availabilityStatus || c.status || c.seafarer?.availabilityStatus || c.seafarer?.status || 'available')}</td>`).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Docs Faltantes' : 'Missing Docs'}</strong></td>
                  ${cols.map((c) => {
                    const miss = c.missingDocs || [];
                    return `<td>${miss.length ? miss.map((m) => `<span class="badge badge-danger mono">${esc(m.certCode || m.code || m.docName || m.name || String(m))}</span>`).join(' ') : `<span class="badge badge-valid">0</span>`}</td>`;
                  }).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Habilidades Clave' : 'Key Skills'}</strong></td>
                  ${cols.map((c) => `<td style="font-size:12px;">${esc((c.skills || c.seafarer?.skills || []).slice(0, 4).join(', ') || '—')}</td>`).join('')}
                </tr>
                <tr>
                  <td><strong>${es ? 'Acción Rápida' : 'Quick Action'}</strong></td>
                  ${cols.map((c) => {
                    const id = c.id || c.seafarer?.id;
                    return `<td><button type="button" class="btn btn-primary btn-sm" data-pick-id="${esc(id)}">${es ? 'Enviar a Terna' : 'Move to Shortlist'}</button></td>`;
                  }).join('')}
                </tr>
              </tbody>
            </table>
          </div>
        `,
        onMount: (body) => {
          body.querySelectorAll('[data-pick-id]').forEach((btn) => {
            btn.addEventListener('click', async () => {
              try {
                await api.addToPipeline({ vacancyId: Number(vacancyId), seafarerId: Number(btn.dataset.pickId), stage: 'terna_final', notes: 'Seleccionado desde Comparador' });
                showToast(es ? 'Enviado a Terna Final' : 'Moved to Final Shortlist', 'success');
                closeModal();
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
          });
        }
      });
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function openNewVacancyModal() {
    openModal({
      title: es ? 'Nueva Vacante / Relevo Marítimo' : 'New Maritime Vacancy / Relief',
      bodyHtml: `
        <form id="new-vacancy-form">
          <div class="form-grid">
            <div class="field">
              <label>${es ? 'Título de la Vacante' : 'Vacancy Title'}</label>
              <input class="input" name="title" required placeholder="Ej. Primer Oficial de Cubierta — Relevo" />
            </div>
            <div class="field">
              <label>${es ? 'Buque' : 'Vessel'}</label>
              <select class="select" name="vesselId">
                <option value="">${es ? '— Seleccionar buque —' : '— Select vessel —'}</option>
                ${vessels.map((v) => `<option value="${esc(v.id)}" data-vname="${esc(v.name)}" data-vtype="${esc(v.vesselType)}">${esc(v.name)} (${esc(v.vesselType)})</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Nombre del Buque' : 'Vessel Name'}</label>
              <input class="input" name="vesselName" required placeholder="M/V ORINOCO AVANTE" />
            </div>
            <div class="field">
              <label>${es ? 'Tipo de Buque' : 'Vessel Type'}</label>
              <select class="select" name="vesselType">
                ${VESSEL_TYPES.map((vt) => `<option value="${esc(vt)}">${esc(vt)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Rango Requerido' : 'Required Rank'}</label>
              <select class="select" name="rankRequired">
                ${MARITIME_RANKS.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Departamento' : 'Department'}</label>
              <select class="select" name="department">
                ${DEPARTMENTS.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Puerto de Embarque' : 'Embark Port'}</label>
              <input class="input" name="embarkPort" value="Puerto Ordaz / Río Orinoco" />
            </div>
            <div class="field">
              <label>${es ? 'Fecha de Embarque' : 'Embark Date'}</label>
              <input class="input" type="date" name="embarkDate" />
            </div>
            <div class="field">
              <label>${es ? 'Duración Contrato (meses)' : 'Contract Months'}</label>
              <input class="input" type="number" name="contractMonths" value="4" min="1" max="12" />
            </div>
            <div class="field">
              <label>${es ? 'Urgencia' : 'Urgency'}</label>
              <select class="select" name="urgency">
                <option value="normal">Normal</option>
                <option value="urgent">${es ? 'Urgente' : 'Urgent'}</option>
                <option value="critical">${es ? 'Crítica (Relevo Inmediato)' : 'Critical'}</option>
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Salario / Rango USD' : 'Salary Range'}</label>
              <input class="input" name="salaryRange" placeholder="$4,500 - $5,800 USD/mes" />
            </div>
            <div class="field">
              <label>${es ? 'Inglés Mínimo' : 'Minimum English'}</label>
              <select class="select" name="minEnglishLevel">
                ${ENGLISH_LEVELS.map((lvl) => `<option value="${esc(lvl.value)}" ${lvl.value === 'B1' ? 'selected' : ''}>${esc(lvl.label)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field" style="margin-top:12px;">
            <label>${es ? 'Notas Operativas / Requisitos' : 'Operational Notes'}</label>
            <textarea class="textarea" name="description" placeholder="Maniobras fluviales en el Orinoco, auditoría SIRE..."></textarea>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;gap:8px;">
            <button type="submit" class="btn btn-cerulean">${icon('castNet')} ${es ? 'Publicar y Lanzar Red' : 'Publish & Cast Net'}</button>
          </div>
        </form>
      `,
      onMount: (body) => {
        const form = body.querySelector('#new-vacancy-form');
        const vesselSel = form.querySelector('[name="vesselId"]');
        vesselSel?.addEventListener('change', () => {
          const opt = vesselSel.selectedOptions[0];
          if (opt?.dataset.vname) form.querySelector('[name="vesselName"]').value = opt.dataset.vname;
          if (opt?.dataset.vtype) form.querySelector('[name="vesselType"]').value = opt.dataset.vtype;
        });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(form).entries());
          fd.contractMonths = Number(fd.contractMonths || 4);
          fd.vesselId = fd.vesselId ? Number(fd.vesselId) : null;
          try {
            const created = await api.createVacancy(fd);
            closeModal();
            showToast(es ? 'Vacante creada — evaluando candidatos...' : 'Vacancy created — matching candidates...', 'success');
            vacancies = [created, ...vacancies];
            const createdId = Number(created.id);
            setState({ selectedVacancyId: createdId });
            renderScaffold();
            runCastNet(createdId);
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  }

  renderScaffold();
  if (state.selectedVacancyId) {
    runCastNet(state.selectedVacancyId);
  }
}
