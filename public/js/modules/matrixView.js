import { api } from '../api.js';
import { MARITIME_RANKS, VESSEL_TYPES, esc, icon } from '../config.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { t, lang } from '../i18n.js';

export async function renderMatrixView(root) {
  const es = lang() === 'es';
  let filterRank = '';
  let filterVessel = '';

  root.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-kicker mono">INEA · SINEA · OMI STCW-78/10</div>
        <h2 class="view-title">${esc(t('matrixTitle'))}</h2>
        <p class="view-subtitle">${esc(t('matrixSubtitle'))}</p>
      </div>
    </div>
    <div class="skeleton-box"></div>
  `;

  let matrix = { catalog: [], rules: [], ineaGuide: null };

  async function load() {
    matrix = await api.getMatrix();
  }

  function render() {
    const catalog = Array.isArray(matrix.catalog) ? matrix.catalog : [];
    const rules = Array.isArray(matrix.rules) ? matrix.rules : [];

    const filteredRules = rules.filter((r) => {
      if (filterRank && r.rank !== filterRank && r.rank !== 'ALL' && r.rank !== 'Todos') return false;
      if (filterVessel && r.vesselType !== filterVessel && r.vesselType !== 'ALL' && r.vesselType !== 'Todos') return false;
      return true;
    });

    const catalogMap = new Map(catalog.map((c) => [c.code, c]));

    root.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-kicker mono">INEA · SINEA · OMI STCW-78/10</div>
          <h2 class="view-title">${esc(t('matrixTitle'))}</h2>
          <p class="view-subtitle">${esc(t('matrixSubtitle'))}</p>
        </div>
        <div class="view-actions">
          <button type="button" class="btn btn-outline" id="add-cert-btn">${icon('plus')} ${esc(t('addCertBtn'))}</button>
          <button type="button" class="btn btn-primary" id="add-rule-btn">${icon('plus')} ${esc(t('addRuleBtn'))}</button>
        </div>
      </div>

      <div class="matrix-grid">
        <div>
          <section class="chart-panel panel-pad" style="margin-bottom:16px;">
            <div class="form-grid">
              <div class="field">
                <label>${es ? 'Filtrar por Rango' : 'Filter by Rank'}</label>
                <select class="select" id="matrix-rank-filter">
                  <option value="">${es ? 'Todos los rangos' : 'All ranks'}</option>
                  ${MARITIME_RANKS.map((r) => `<option value="${esc(r)}" ${filterRank === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>${es ? 'Filtrar por Tipo de Buque' : 'Filter by Vessel Type'}</label>
                <select class="select" id="matrix-vessel-filter">
                  <option value="">${es ? 'Todos los buques' : 'All vessel types'}</option>
                  ${VESSEL_TYPES.map((vt) => `<option value="${esc(vt)}" ${filterVessel === vt ? 'selected' : ''}>${esc(vt)}</option>`).join('')}
                </select>
              </div>
            </div>
          </section>

          <section class="chart-panel panel-pad">
            <div class="panel-head">
              <h3 class="panel-title">${icon('matrix')} ${es ? 'Reglas Activas de Cumplimiento' : 'Active Compliance Rules'}</h3>
              <span class="badge badge-neutral mono">${filteredRules.length} ${es ? 'REGLAS' : 'RULES'}</span>
            </div>
            <div class="table-wrap">
              <table class="naval-table">
                <thead>
                  <tr>
                    <th style="min-width:190px;">${es ? 'Código / Documento' : 'Code / Document'}</th>
                    <th>${es ? 'Rango' : 'Rank'}</th>
                    <th>${es ? 'Buque' : 'Vessel'}</th>
                    <th>${es ? 'Autoridad' : 'Authority'}</th>
                    <th>${es ? 'Vigencia' : 'Validity'}</th>
                    <th>${es ? 'Exigencia' : 'Requirement'}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${filteredRules.map((r) => {
                    const cert = catalogMap.get(r.certCode) || {};
                    const authCls = r.authority === 'INEA' ? 'badge-info' : r.authority === 'OMI/STCW' ? 'badge-valid' : 'badge-muted';
                    return `
                      <tr>
                        <td>
                          <strong class="mono">${esc(r.certCode)}</strong>
                          <div style="font-size:12px;color:var(--text-secondary);">${esc(es ? (cert.nameEs || r.certCode) : (cert.nameEn || cert.nameEs || r.certCode))}</div>
                        </td>
                        <td>${esc(r.rank)}</td>
                        <td>${esc(r.vesselType)}</td>
                        <td><span class="badge ${authCls} mono">${esc(r.authority || cert.authority || 'INEA')}</span></td>
                        <td class="mono">${r.validityMonths || cert.defaultValidityMonths || 60}m</td>
                        <td><span class="badge ${r.mandatory ? 'badge-neutral' : 'badge-muted'}">${r.mandatory ? (es ? 'OBLIGATORIO' : 'MANDATORY') : (es ? 'RECOMENDADO' : 'RECOMMENDED')}</span></td>
                        <td><button type="button" class="btn btn-ghost btn-sm" data-del-rule="${esc(r.id)}" aria-label="Eliminar">${icon('trash')}</button></td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <!-- Guía Rápida INEA / SINEA Venezuela + Catálogo -->
        <div style="display:flex;flex-direction:column;gap:16px;">
          <aside class="chart-panel panel-pad" style="border-left:2px solid var(--cerulean);">
            <div class="panel-head">
              <h3 class="panel-title">${icon('bridge')} ${es ? 'Guía Rápida INEA / SINEA Venezuela' : 'Venezuela INEA / SINEA Quick Guide'}</h3>
              <span class="badge badge-info mono">REF. OFICIAL</span>
            </div>
            <div style="font-size:13px;color:var(--text-secondary);display:flex;flex-direction:column;gap:10px;">
              <p><strong style="color:var(--text-primary);">1. SINEA (Sistema Integrado INEA):</strong> Toda gestión de Cédula de Marino Mercante, Refrendo de Títulos (Regla II/1, II/2, III/1, III/2 STCW) y Certificado Médico Marítimo se valida digitalmente ante el INEA.</p>
              <p><strong style="color:var(--text-primary);">2. Cursos Básicos OMI Obligatorios:</strong> OMI 1.13 (Primeros Auxilios), OMI 1.19 (Supervivencia en la Mar), OMI 1.20 (Prevención y Lucha Contra Incendios), OMI 1.21 (Seguridad Personal y Responsabilidades Sociales) y OMI 1.38 (Sensibilización Protección Marítima).</p>
              <p><strong style="color:var(--text-primary);">3. Especialidades por Tipo de Buque:</strong> Tanqueros exigen OMI 1.01–1.06 (Familiarización y Avanzado Petrolero/Quimiquero/Gasero); Oficiales de Puente exigen GMDSS, Radar/ARPA/ECDIS (OMI 1.27) y SSO (OMI 3.19).</p>
              <p><strong style="color:var(--text-primary);">4. Validación Automática AVANTE:</strong> Cada regla definida en esta matriz habilita o bloquea el estado <em>READY TO BOARD</em> del tripulante y alimenta el puntaje de selección.</p>
            </div>
          </aside>

          <aside class="chart-panel panel-pad">
            <div class="panel-head">
              <h3 class="panel-title">${icon('pdf')} ${es ? 'Catálogo Maestro de Certificados' : 'Master Certificate Catalog'}</h3>
              <span class="badge badge-neutral mono">${catalog.length}</span>
            </div>
            <div class="hairline-list" style="max-height:360px;overflow-y:auto;">
              ${catalog.map((c) => `
                <div class="hairline-row">
                  <div>
                    <span class="mono" style="font-weight:600;font-size:12px;color:var(--cerulean);">${esc(c.code)}</span>
                    <div style="font-size:12.5px;color:var(--text-primary);">${esc(es ? c.nameEs : (c.nameEn || c.nameEs))}</div>
                  </div>
                  <span class="badge badge-muted mono">${esc(c.authority || 'STCW')} · ${c.defaultValidityMonths || 60}m</span>
                </div>
              `).join('')}
            </div>
          </aside>
        </div>
      </div>
    `;

    root.querySelector('#matrix-rank-filter')?.addEventListener('change', (e) => {
      filterRank = e.target.value;
      render();
    });
    root.querySelector('#matrix-vessel-filter')?.addEventListener('change', (e) => {
      filterVessel = e.target.value;
      render();
    });
    root.querySelector('#add-cert-btn')?.addEventListener('click', openAddCertModal);
    root.querySelector('#add-rule-btn')?.addEventListener('click', () => openAddRuleModal(catalog));
    root.querySelectorAll('[data-del-rule]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.deleteMatrixRule(Number(btn.dataset.delRule));
          showToast(es ? 'Regla eliminada' : 'Rule deleted', 'info');
          await load();
          render();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function openAddCertModal() {
    openModal({
      title: es ? 'Nuevo Certificado / Curso OMI-INEA' : 'New IMO/INEA Certificate Definition',
      bodyHtml: `
        <form id="add-cert-form">
          <div class="form-grid">
            <div class="field"><label>${es ? 'Código' : 'Code'}</label><input class="input mono" name="code" required placeholder="OMI-1.27" /></div>
            <div class="field"><label>${es ? 'Autoridad' : 'Authority'}</label>
              <select class="select" name="authority"><option value="OMI/STCW">OMI/STCW</option><option value="INEA">INEA</option><option value="Empresa">Empresa</option></select>
            </div>
            <div class="field"><label>${es ? 'Nombre (Español)' : 'Name (Spanish)'}</label><input class="input" name="nameEs" required placeholder="ECDIS Operacional" /></div>
            <div class="field"><label>${es ? 'Nombre (Inglés)' : 'Name (English)'}</label><input class="input" name="nameEn" required placeholder="Operational ECDIS" /></div>
            <div class="field"><label>${es ? 'Categoría' : 'Category'}</label><input class="input" name="category" value="STCW" /></div>
            <div class="field"><label>${es ? 'Vigencia (meses)' : 'Default Validity (months)'}</label><input class="input mono" type="number" name="defaultValidityMonths" value="60" min="6" max="120" /></div>
          </div>
          <div class="field" style="margin-top:10px;"><label>${es ? 'Notas' : 'Notes'}</label><input class="input" name="notes" /></div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">${icon('check')} ${es ? 'Guardar Certificado' : 'Save Certificate'}</button>
          </div>
        </form>
      `,
      onMount: (body) => {
        body.querySelector('#add-cert-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.defaultValidityMonths = Number(fd.defaultValidityMonths || 60);
          try {
            await api.createCatalogCert(fd);
            closeModal();
            showToast(es ? 'Certificado añadido al catálogo' : 'Certificate added to catalog', 'success');
            await load();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  }

  function openAddRuleModal(catalog) {
    openModal({
      title: es ? 'Nueva Regla de Cumplimiento' : 'New Compliance Requirement Rule',
      bodyHtml: `
        <form id="add-rule-form">
          <div class="form-grid">
            <div class="field">
              <label>${es ? 'Rango' : 'Rank'}</label>
              <select class="select" name="rank">
                <option value="ALL">${es ? 'Todos los rangos (ALL)' : 'All Ranks (ALL)'}</option>
                ${MARITIME_RANKS.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Tipo de Buque' : 'Vessel Type'}</label>
              <select class="select" name="vesselType">
                <option value="ALL">${es ? 'Todos los buques (ALL)' : 'All Vessel Types (ALL)'}</option>
                ${VESSEL_TYPES.map((vt) => `<option value="${esc(vt)}">${esc(vt)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Certificado' : 'Certificate'}</label>
              <select class="select" name="certCode" required>
                ${catalog.map((c) => `<option value="${esc(c.code)}">${esc(c.code)} — ${esc(es ? c.nameEs : (c.nameEn || c.nameEs))}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Autoridad' : 'Authority'}</label>
              <select class="select" name="authority"><option value="INEA">INEA</option><option value="OMI/STCW">OMI/STCW</option><option value="Empresa">Empresa</option></select>
            </div>
            <div class="field">
              <label>${es ? 'Vigencia (meses)' : 'Validity (months)'}</label>
              <input class="input mono" type="number" name="validityMonths" value="60" />
            </div>
            <div class="field">
              <label>${es ? 'Exigencia' : 'Requirement'}</label>
              <select class="select" name="mandatory">
                <option value="true">${es ? 'Obligatorio (Bloquea Ready-to-Board)' : 'Mandatory'}</option>
                <option value="false">${es ? 'Recomendado' : 'Recommended'}</option>
              </select>
            </div>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">${icon('check')} ${es ? 'Agregar Regla' : 'Add Rule'}</button>
          </div>
        </form>
      `,
      onMount: (body) => {
        body.querySelector('#add-rule-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          fd.mandatory = fd.mandatory === 'true';
          fd.validityMonths = Number(fd.validityMonths || 60);
          try {
            await api.saveMatrixRule(fd);
            closeModal();
            showToast(es ? 'Regla guardada en la matriz' : 'Rule saved to matrix', 'success');
            await load();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  }

  try {
    await load();
    render();
  } catch (err) {
    root.innerHTML += `<div class="chart-panel panel-pad">${esc(err.message)}</div>`;
  }
}
