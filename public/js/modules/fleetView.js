import { api } from '../api.js';
import { MARITIME_RANKS, VESSEL_TYPES, esc, fmtDate, icon } from '../config.js';
import { openModal, closeModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';
import { setState } from '../state.js';
import { t, lang } from '../i18n.js';

const CORRIDOR_PORTS = [
  { id: 'maracaibo', label: 'MARACAIBO', match: /maracaibo|zulia/i, x: 56, y: 56, lx: 56, ly: 80 },
  { id: 'pcabello', label: 'PTO. CABELLO', match: /cabello/i, x: 176, y: 45, lx: 176, ly: 26 },
  { id: 'laguaira', label: 'LA GUAIRA', match: /guaira|margarita/i, x: 244, y: 44, lx: 242, ly: 72 },
  { id: 'placruz', label: 'PTO. LA CRUZ / PARIA', match: /cruz|jose|guanta|paria/i, x: 326, y: 66, lx: 368, ly: 44 },
  { id: 'orinoco', label: 'ORINOCO · PTO. ORDAZ', match: /orinoco|ordaz|guayana/i, x: 422, y: 132, lx: 386, ly: 156 }
];

function matchPortId(portStr = '') {
  for (const p of CORRIDOR_PORTS) {
    if (p.match.test(portStr)) return p.id;
  }
  return 'orinoco';
}

export async function renderFleetView(root, { navigate }) {
  const es = lang() === 'es';
  let activePortFilter = 'all';

  root.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-kicker mono">AVANTE FLEET &amp; RELIEF OPERATIONS</div>
        <h2 class="view-title">${esc(t('fleetTitle'))}</h2>
        <p class="view-subtitle">${esc(t('fleetSubtitle'))}</p>
      </div>
    </div>
    <div class="skeleton-box"></div>
  `;

  let vessels = [];
  let crewList = [];

  async function load() {
    [vessels, crewList] = await Promise.all([
      api.listVessels(),
      api.listCrew().catch(() => [])
    ]);
  }

  function render() {
    const portCounts = {};
    const portUrgent = {};
    let nearestVessel = null;
    let nearestDays = Infinity;

    for (const v of vessels) {
      const pid = matchPortId(v.portOfOperation || '');
      portCounts[pid] = (portCounts[pid] || 0) + 1;
      const d = v.daysToRelief ?? v.nextReliefDays;
      if (d != null && Number(d) <= 15) portUrgent[pid] = true;
      if (d != null && Number(d) < nearestDays) {
        nearestDays = Number(d);
        nearestVessel = v;
      }
    }

    const filteredVessels = activePortFilter === 'all'
      ? vessels
      : vessels.filter((v) => matchPortId(v.portOfOperation || '') === activePortFilter);

    root.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-kicker mono">AVANTE FLEET &amp; RELIEF OPERATIONS</div>
          <h2 class="view-title">${esc(t('fleetTitle'))}</h2>
          <p class="view-subtitle">${esc(t('fleetSubtitle'))}</p>
        </div>
        <div class="view-actions">
          <button type="button" class="btn btn-primary" id="add-vessel-btn">${icon('plus')} ${esc(t('addVessel'))}</button>
        </div>
      </div>

      <!-- Interactive Architectural Venezuela Maritime Corridor Map -->
      <section class="chart-panel fleet-corridor-panel">
        <div class="corridor-meta">
          <div class="corridor-kicker mono">${es ? 'CORREDOR MARÍTIMO AVANTE · VENEZUELA' : 'AVANTE MARITIME CORRIDOR · VENEZUELA'}</div>
          <h3 class="corridor-heading">${es ? 'Cobertura operativa en 5 puertos clave' : 'Live operational coverage across 5 ports'}</h3>
          <p class="corridor-sub">
            ${nearestVessel
              ? (es
                ? `Próximo relevo prioritario: <strong>${esc(nearestVessel.name)}</strong> en <span class="mono" style="color:var(--crimson);font-weight:600;">${nearestDays} días</span>. Selecciona un puerto en el mapa para filtrar la flota.`
                : `Nearest priority relief: <strong>${esc(nearestVessel.name)}</strong> in <span class="mono" style="color:var(--crimson);font-weight:600;">${nearestDays} days</span>. Click a port on the chart to filter vessels.`)
              : (es ? 'Haz clic en cualquier puerto del corredor para filtrar los buques asignados.' : 'Click any corridor port to filter assigned vessels.')}
          </p>
          <div class="corridor-pills">
            <button type="button" class="corridor-pill mono ${activePortFilter === 'all' ? 'is-active' : ''}" data-port-filter="all">
              ${es ? 'TODA LA FLOTA' : 'ALL FLEET'} (${vessels.length})
            </button>
            ${CORRIDOR_PORTS.map((p) => {
              const cnt = portCounts[p.id] || 0;
              if (cnt === 0) return '';
              return `<button type="button" class="corridor-pill mono ${activePortFilter === p.id ? 'is-active' : ''}" data-port-filter="${esc(p.id)}">${esc(p.label.split('·')[0].trim())} (${cnt})</button>`;
            }).join('')}
          </div>
        </div>

        <div class="corridor-map-box">
          <svg viewBox="0 0 490 166" class="corridor-svg" fill="none" role="img" aria-label="${es ? 'Mapa del corredor marítimo AVANTE en Venezuela' : 'AVANTE Venezuela maritime corridor chart'}">
            <!-- Hydrographic chart grid -->
            <line x1="0" y1="42" x2="490" y2="42" stroke="var(--border-hairline)" stroke-dasharray="3 5"/>
            <line x1="0" y1="92" x2="490" y2="92" stroke="var(--border-hairline)" stroke-dasharray="3 5"/>
            <line x1="0" y1="140" x2="490" y2="140" stroke="var(--border-hairline)" stroke-dasharray="3 5"/>
            <line x1="125" y1="0" x2="125" y2="166" stroke="var(--border-hairline)" stroke-dasharray="3 5"/>
            <line x1="275" y1="0" x2="275" y2="166" stroke="var(--border-hairline)" stroke-dasharray="3 5"/>
            <line x1="410" y1="0" x2="410" y2="166" stroke="var(--border-hairline)" stroke-dasharray="3 5"/>

            <!-- Minimalist Venezuelan Caribbean + Orinoco delta contour -->
            <path d="M18 48 C 46 38, 72 70, 98 68 C 132 65, 162 49, 208 53 C 258 57, 314 59, 372 69 C 414 78, 444 94, 474 120" stroke="var(--border-strong)" stroke-width="1.5" fill="none"/>
            <path d="M18 48 C 46 38, 72 70, 98 68 C 132 65, 162 49, 208 53 C 258 57, 314 59, 372 69 C 414 78, 444 94, 474 120 L 474 166 L 18 166 Z" fill="var(--cerulean-soft)" opacity="0.55"/>

            <!-- Animated AVANTE Sea & Orinoco Corridor Route -->
            <path class="corridor-route-line" d="M422 132 C 392 108, 362 84, 326 66 C 284 46, 232 38, 176 45 C 128 50, 92 38, 56 56" stroke="var(--cerulean)" stroke-width="2.4" stroke-linecap="round"/>

            <!-- Interactive Port Beacons -->
            ${CORRIDOR_PORTS.map((p) => {
              const cnt = portCounts[p.id] || 0;
              const isSel = activePortFilter === p.id;
              const isUrg = Boolean(portUrgent[p.id]);
              const fill = isUrg ? '#DA0202' : isSel ? '#007CA3' : cnt > 0 ? '#007CA3' : '#667085';
              const lblCls = isUrg ? 'corridor-lbl corridor-lbl-urgent' : isSel ? 'corridor-lbl corridor-lbl-active' : 'corridor-lbl';
              return `
                <g class="corridor-port-btn" data-port-filter="${esc(p.id)}">
                  ${isUrg ? `<circle class="corridor-beacon-ring" cx="${p.x}" cy="${p.y}" r="11" stroke="#DA0202" stroke-width="1.5"/>` : ''}
                  ${isSel ? `<circle cx="${p.x}" cy="${p.y}" r="10" stroke="var(--cerulean)" stroke-width="1.5" opacity="0.6"/>` : ''}
                  <circle class="port-dot" cx="${p.x}" cy="${p.y}" r="${cnt > 0 ? 5.2 : 3.8}" fill="${fill}" stroke="var(--bg-panel)" stroke-width="1.8"/>
                  <text x="${p.lx}" y="${p.ly}" text-anchor="middle" class="${lblCls}">${esc(p.label)}${cnt > 0 ? ` (${cnt})` : ''}</text>
                </g>
              `;
            }).join('')}
          </svg>
        </div>
      </section>

      <div class="cards-grid">
        ${filteredVessels.length === 0
          ? `<div class="chart-panel panel-pad">${esc(t('noData'))}</div>`
          : filteredVessels.map((v) => {
              const onboard = Array.isArray(v.onboardCrew) ? v.onboardCrew : (v.crew || []);
              const days = v.daysToRelief ?? v.nextReliefDays;
              const barPct = days != null ? Math.max(8, Math.min(100, Math.round(((120 - Math.max(0, days)) / 120) * 100))) : 25;
              const barCls = days != null && days <= 15 ? 'urgent' : days != null && days <= 35 ? 'warning' : '';
              const cardUrgCls = barCls ? `is-${barCls}` : '';

              return `
                <article class="chart-panel panel-pad fleet-card ${cardUrgCls}" style="display:flex;flex-direction:column;gap:14px;">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                    <div>
                      <div class="mono" style="font-size:11px;color:var(--text-muted);">IMO ${esc(v.imoNumber || '9XXXXXX')} · ${esc(v.flag || 'VEN')}</div>
                      <h3 style="font-size:16px;font-weight:600;margin-top:2px;">${esc(v.name)}</h3>
                      <div style="font-size:12.5px;color:var(--text-secondary);">${esc(v.vesselType)} · ${esc(v.portOfOperation || 'Puerto Ordaz')}</div>
                    </div>
                    <span class="badge ${v.status === 'operational' || !v.status ? 'badge-valid' : 'badge-warning'} mono">${esc(String(v.status || 'OPERATIONAL').toUpperCase())}</span>
                  </div>

                  <div style="display:flex;gap:16px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary);padding:9px 0;border-top:1px solid var(--border-hairline);border-bottom:1px solid var(--border-hairline);">
                    <span class="mono">DWT: <strong style="color:var(--text-primary);">${esc(v.dwt || '—')}</strong></span>
                    <span class="mono">BHP: <strong style="color:var(--text-primary);">${esc(v.enginePower || '—')}</strong></span>
                    <span class="mono">${es ? 'A bordo' : 'Onboard'}: <strong style="color:var(--text-primary);">${onboard.length}</strong></span>
                  </div>

                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12px;">
                      <span style="color:var(--text-secondary);">${es ? 'Próximo Relevo' : 'Next Relief'}</span>
                      <strong class="mono" style="color:${barCls === 'urgent' ? 'var(--crimson)' : 'var(--text-primary)'};">${days != null ? `${days} ${es ? 'días' : 'days'}` : (es ? 'Sin relevo próximo' : 'No relief due')}</strong>
                    </div>
                    <div class="countdown-bar"><div class="countdown-fill ${barCls}" style="width:${barPct}%;"></div></div>
                  </div>

                  <div>
                    <div style="font-size:12px;font-weight:600;margin-bottom:4px;color:var(--text-primary);">${es ? 'Manifiesto a Bordo' : 'Onboard Manifest'}</div>
                    ${onboard.length === 0
                      ? `<div style="font-size:12px;color:var(--text-muted);">${es ? 'Sin tripulación asignada' : 'No crew assigned'}</div>`
                      : `<div class="hairline-list">
                          ${onboard.map((m) => `
                            <div class="hairline-row" style="padding:7px 0;font-size:12px;">
                              <div>
                                <strong style="font-weight:600;">${esc(m.fullName || m.seafarerName)}</strong>
                                <div style="font-size:11px;color:var(--text-secondary);">${esc(m.rankOnboard || m.rank)}</div>
                              </div>
                              <div class="mono" style="font-size:10.5px;color:var(--text-muted);text-align:right;white-space:nowrap;flex-shrink:0;">
                                ${es ? 'Desemb:' : 'Off:'} ${fmtDate(m.disembarkDate)}
                              </div>
                            </div>
                          `).join('')}
                        </div>`
                    }
                  </div>

                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:auto;padding-top:10px;border-top:1px solid var(--border-hairline);">
                    <button type="button" class="btn btn-outline btn-sm" data-assign-vessel="${esc(v.id)}">${icon('plus')} ${esc(t('embarkCrew'))}</button>
                    <button type="button" class="btn btn-ghost btn-sm" data-relief-vessel="${esc(v.id)}" style="color:var(--danger);">${icon('castNet')} ${esc(t('urgentRelief'))}</button>
                  </div>
                </article>
              `;
            }).join('')}
      </div>
    `;

    root.querySelector('#add-vessel-btn')?.addEventListener('click', openAddVesselModal);
    root.querySelectorAll('[data-port-filter]').forEach((el) => {
      el.addEventListener('click', () => {
        const chosen = el.dataset.portFilter;
        activePortFilter = activePortFilter === chosen && chosen !== 'all' ? 'all' : chosen;
        render();
      });
    });
    root.querySelectorAll('[data-assign-vessel]').forEach((btn) => {
      btn.addEventListener('click', () => openAssignModal(Number(btn.dataset.assignVessel)));
    });
    root.querySelectorAll('[data-relief-vessel]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const vesselId = Number(btn.dataset.reliefVessel);
          const v = vessels.find((x) => Number(x.id) === vesselId);
          const firstCrew = (v?.onboardCrew || v?.crew || [])[0];
          const res = await api.createReliefVacancy(vesselId, {
            rankRequired: firstCrew?.rankOnboard || firstCrew?.rank || MARITIME_RANKS[0],
            urgency: 'critical'
          });
          const vacId = res?.vacancy?.id || res?.id;
          showToast(es ? 'Vacante de relevo urgente abierta — redirigiendo a Lanzar Red' : 'Urgent relief vacancy opened — launching Cast a Net', 'success');
          if (vacId) setState({ selectedVacancyId: Number(vacId) });
          navigate('castNet');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
  }

  function openAddVesselModal() {
    openModal({
      title: es ? 'Agregar Buque a la Flota AVANTE' : 'Add Vessel to AVANTE Fleet',
      bodyHtml: `
        <form id="add-vessel-form">
          <div class="form-grid">
            <div class="field"><label>${es ? 'Nombre del Buque' : 'Vessel Name'}</label><input class="input" name="name" required placeholder="M/V GUAYANA PRIDE" /></div>
            <div class="field"><label>${es ? 'Número IMO' : 'IMO Number'}</label><input class="input mono" name="imoNumber" required placeholder="9482710" /></div>
            <div class="field"><label>${es ? 'Bandera' : 'Flag'}</label><input class="input" name="flag" value="Venezuela" /></div>
            <div class="field">
              <label>${es ? 'Tipo de Buque' : 'Vessel Type'}</label>
              <select class="select" name="vesselType">${VESSEL_TYPES.map((vt) => `<option value="${esc(vt)}">${esc(vt)}</option>`).join('')}</select>
            </div>
            <div class="field"><label>DWT</label><input class="input mono" name="dwt" placeholder="32,000 MT" /></div>
            <div class="field"><label>${es ? 'Potencia Máquina' : 'Engine Power'}</label><input class="input mono" name="enginePower" placeholder="8,200 kW" /></div>
            <div class="field"><label>${es ? 'Puerto Base' : 'Port of Operation'}</label><input class="input" name="portOfOperation" value="Puerto Ordaz / Orinoco" /></div>
            <div class="field">
              <label>${es ? 'Estado' : 'Status'}</label>
              <select class="select" name="status">
                <option value="operational">${es ? 'Operativo' : 'Operational'}</option>
                <option value="drydock">${es ? 'Dique Seco' : 'Drydock'}</option>
                <option value="standby">${es ? 'En Espera (Standby)' : 'Standby'}</option>
              </select>
            </div>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">${icon('check')} ${es ? 'Registrar Buque' : 'Register Vessel'}</button>
          </div>
        </form>
      `,
      onMount: (body) => {
        body.querySelector('#add-vessel-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await api.createVessel(Object.fromEntries(new FormData(e.target).entries()));
            closeModal();
            showToast(es ? 'Buque registrado en la flota' : 'Vessel added to fleet', 'success');
            await load();
            render();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      }
    });
  }

  function openAssignModal(vesselId) {
    const available = crewList.filter((c) => (c.availabilityStatus || c.status) !== 'onboard');
    openModal({
      title: es ? 'Embarcar Tripulante en Buque' : 'Sign On Seafarer to Vessel',
      bodyHtml: `
        <form id="assign-crew-form">
          <div class="form-grid">
            <div class="field">
              <label>${es ? 'Tripulante' : 'Seafarer'}</label>
              <select class="select" name="seafarerId" required>
                ${(available.length ? available : crewList).map((c) => `<option value="${esc(c.id)}">${esc(c.fullName)} — ${esc(c.rank)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Cargo a Bordo' : 'Rank Onboard'}</label>
              <select class="select" name="rankOnboard">
                ${MARITIME_RANKS.map((r) => `<option value="${esc(r)}">${esc(r)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label>${es ? 'Fecha de Embarque' : 'Embark Date'}</label>
              <input class="input" type="date" name="embarkDate" required value="${new Date().toISOString().slice(0, 10)}" />
            </div>
            <div class="field">
              <label>${es ? 'Fecha Estimada Desembarque' : 'Disembark Date'}</label>
              <input class="input" type="date" name="disembarkDate" required value="${new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)}" />
            </div>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">${icon('check')} ${es ? 'Confirmar Embarque' : 'Confirm Sign-On'}</button>
          </div>
        </form>
      `,
      onMount: (body) => {
        body.querySelector('#assign-crew-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            const payload = Object.fromEntries(new FormData(e.target).entries());
            payload.seafarerId = Number(payload.seafarerId);
            await api.assignCrewToVessel(Number(vesselId), payload);
            closeModal();
            showToast(es ? 'Tripulante embarcado exitosamente' : 'Seafarer signed on', 'success');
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
