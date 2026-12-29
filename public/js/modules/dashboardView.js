import { api } from '../api.js';
import { esc, fmtDate, icon, PIPELINE_STAGES } from '../config.js';
import { renderSonarGauge } from '../components/gauge.js';
import { t, lang } from '../i18n.js';
import { setState } from '../state.js';

function animateKpiCounters(container) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const nodes = container.querySelectorAll('[data-count-to]');
  if (!nodes.length) return;
  const duration = 680;
  const t0 = performance.now();

  const tick = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    nodes.forEach((el) => {
      const target = Number(el.dataset.countTo || 0);
      const suffix = el.dataset.countSuffix || '';
      el.textContent = `${Math.round(target * eased)}${suffix}`;
    });
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

export async function renderDashboardView(root, { navigate }) {
  const es = lang() === 'es';

  const renderMasthead = () => `
    <section class="dashboard-masthead">
      <div>
        <div class="view-kicker mono">AVANTE BUREAU SHIPPING · ${es ? 'RÍO ORINOCO · OPERACIONES DE FLOTA' : 'ORINOCO RIVER · FLEET OPERATIONS'}</div>
        <h2 class="dashboard-masthead-title">${esc(t('bridgeTitle'))}</h2>
        <p class="view-subtitle" style="max-width:520px;">${esc(t('bridgeSubtitle'))}</p>
        <div class="view-actions" style="margin-top:16px;">
          <button type="button" class="btn btn-cerulean" id="dash-cast-net">${icon('castNet')} ${esc(t('quickCastNet'))}</button>
          <button type="button" class="btn btn-primary" id="dash-reg-crew">${icon('plus')} ${esc(t('quickRegisterCrew'))}</button>
          <button type="button" class="btn btn-outline" id="dash-matrix">${icon('matrix')} ${esc(t('quickMatrix'))}</button>
        </div>
      </div>
      <div class="masthead-photo-wrap">
        <div class="masthead-photo-frame">
          <div class="masthead-bow-rule" aria-hidden="true"><span class="r-cr"></span><span class="r-ce"></span></div>
          <img src="./assets/media/avante-real-2.jpg" alt="${es ? 'Inspección operativa AVANTE Bureau Shipping en el Río Orinoco' : 'AVANTE Bureau Shipping operational vessel inspection'}" class="masthead-photo" />
          <div class="masthead-photo-scrim" aria-hidden="true"></div>
          <div class="masthead-photo-hud mono">
            <span class="masthead-hud-pill"><span class="status-dot status-dot-live"></span> 08°21'N 62°43'W · ORINOCO</span>
            <span class="masthead-hud-pill">${es ? 'FLOTA ACTIVA' : 'ACTIVE FLEET'}</span>
          </div>
        </div>
        <div class="masthead-caption mono">${es ? 'RÍO ORINOCO · INSPECCIÓN Y RELEVO DE FLOTA AVANTE' : 'ORINOCO RIVER · AVANTE FLEET INSPECTION & RELIEF'}</div>
      </div>
    </section>
  `;

  root.innerHTML = `
    ${renderMasthead()}
    <div class="kpi-grid">
      <div class="skeleton-box"></div><div class="skeleton-box"></div>
      <div class="skeleton-box"></div><div class="skeleton-box"></div>
    </div>
  `;

  root.querySelector('#dash-cast-net')?.addEventListener('click', () => navigate('castNet'));
  root.querySelector('#dash-matrix')?.addEventListener('click', () => navigate('matrix'));
  root.querySelector('#dash-reg-crew')?.addEventListener('click', () => navigate('register'));

  try {
    const [summary, crewList] = await Promise.all([
      api.dashboardSummary(),
      api.listCrew().catch(() => [])
    ]);

    const total = summary.totalSeafarers || 0;
    const readyCount = summary.readyToBoardCount || 0;
    const readinessPct = total > 0 ? Math.round((readyCount / total) * 100) : 0;
    setState({ readinessPercent: readinessPct });

    const topbarReady = document.getElementById('topbar-readiness-text');
    if (topbarReady) topbarReady.textContent = `READY ${readinessPct}%`;

    const reliefs = Array.isArray(summary.upcomingReliefs) ? summary.upcomingReliefs : [];
    const pipelineCounts = summary.pipelineCounts || {};
    const totalPipe = Object.values(pipelineCounts).reduce((a, b) => a + Number(b || 0), 0) || 1;

    const docAlerts = [];
    for (const c of Array.isArray(crewList) ? crewList : []) {
      const comp = c.complianceSummary || {};
      if ((comp.expired || 0) > 0 || (comp.expiring || 0) > 0 || (comp.missing || 0) > 0) {
        docAlerts.push({
          id: c.id,
          name: c.fullName,
          rank: c.rank,
          expired: comp.expired || 0,
          expiring: comp.expiring || 0,
          missing: comp.missing || 0,
          percent: comp.percent ?? 0
        });
      }
    }

    const alertsTotal = (summary.expiringDocsCount || 0) + (summary.expiredDocsCount || 0);

    root.innerHTML = `
      ${renderMasthead()}

      <section class="kpi-grid">
        <article class="kpi-card kpi-accent-navy">
          <div class="kpi-top"><span>${esc(t('kpiTotalCrew'))}</span></div>
          <div class="kpi-value" data-count-to="${total}">${total}</div>
          <div class="kpi-foot mono">${summary.availableCount || 0} ${es ? 'Disponibles' : 'Available'} · ${summary.onboardCount || 0} ${es ? 'Embarcados' : 'Onboard'}</div>
        </article>
        <article class="kpi-card kpi-accent-emerald">
          <div class="kpi-top"><span>${esc(t('kpiReadyBoard'))}</span></div>
          <div class="kpi-value" style="color:var(--emerald);" data-count-to="${readinessPct}" data-count-suffix="%">${readinessPct}%</div>
          <div class="kpi-foot mono">${readyCount} / ${total} ${es ? 'cumplen STCW + INEA' : 'STCW + INEA compliant'}</div>
        </article>
        <article class="kpi-card kpi-accent-cerulean">
          <div class="kpi-top"><span>${esc(t('kpiActiveVacancies'))}</span></div>
          <div class="kpi-value" style="color:var(--cerulean);" data-count-to="${summary.activeVacancies || 0}">${summary.activeVacancies || 0}</div>
          <div class="kpi-foot mono">${summary.vesselsCount || 0} ${es ? 'buques en operación' : 'active vessels'}</div>
        </article>
        <article class="kpi-card kpi-accent-crimson">
          <div class="kpi-top"><span>${esc(t('kpiAlertsDocs'))}</span></div>
          <div class="kpi-value" style="color:var(--danger);" data-count-to="${alertsTotal}">${alertsTotal}</div>
          <div class="kpi-foot mono">${summary.expiringDocsCount || 0} ${es ? 'por vencer' : 'expiring'} · ${summary.expiredDocsCount || 0} ${es ? 'vencidos' : 'expired'}</div>
        </article>
      </section>

      <section class="two-col-grid">
        <div style="display:flex;flex-direction:column;gap:18px;">
          <!-- Fleet Readiness + Pipeline Distribution -->
          <article class="chart-panel panel-pad">
            <div class="panel-head">
              <h3 class="panel-title">${icon('bridge')} ${esc(t('fleetReadiness'))}</h3>
              <span class="badge badge-info mono">INEA · STCW-78/10</span>
            </div>
            <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
              ${renderSonarGauge(readinessPct, 96, 'READY')}
              <div style="flex:1;min-width:220px;">
                <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">
                  ${es
                    ? 'Porcentaje de marinos con Cédula INEA, Certificado Médico y cursos OMI vigentes para embarque inmediato.'
                    : 'Percentage of seafarers with valid INEA Seaman Book, Medical Certificate and IMO courses for immediate embarkation.'}
                </div>
                <div style="font-size:12px;font-weight:600;margin-bottom:6px;color:var(--text-primary);">${esc(t('pipelineDist'))}</div>
                <div style="display:flex;height:6px;border-radius:3px;overflow:hidden;background:var(--bg-elevated);gap:2px;">
                  ${PIPELINE_STAGES.map((st, idx) => {
                    const count = Number(pipelineCounts[st.id] || 0);
                    const w = Math.max(count > 0 ? 6 : 0, Math.round((count / totalPipe) * 100));
                    const colors = ['#667085', '#007CA3', '#B54708', 'var(--btn-primary-bg)', '#067647'];
                    return `<div title="${esc(es ? st.labelEs : st.labelEn)}: ${count}" style="width:${w}%;background:${colors[idx % colors.length]};"></div>`;
                  }).join('')}
                </div>
                <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:8px;font-size:11px;color:var(--text-secondary);">
                  ${PIPELINE_STAGES.map((st) => `<span class="mono">${esc(es ? st.labelEs : st.labelEn)}: <strong style="color:var(--text-primary);">${pipelineCounts[st.id] || 0}</strong></span>`).join('')}
                </div>
              </div>
            </div>
          </article>

          <!-- Upcoming Vessel Reliefs -->
          <article class="chart-panel panel-pad">
            <div class="panel-head">
              <h3 class="panel-title">${icon('fleet')} ${esc(t('upcomingReliefs'))}</h3>
              <button type="button" class="btn btn-ghost btn-sm" id="dash-goto-fleet">${es ? 'Ver Flota →' : 'View Fleet →'}</button>
            </div>
            ${reliefs.length === 0
              ? `<p style="color:var(--text-secondary);font-size:13px;">${esc(t('noData'))}</p>`
              : `<div class="table-wrap"><table class="naval-table">
                  <thead>
                    <tr>
                      <th>${es ? 'Buque' : 'Vessel'}</th>
                      <th>${es ? 'Tripulante / Rango' : 'Crew / Rank'}</th>
                      <th>${es ? 'Desembarque' : 'Disembark'}</th>
                      <th>${es ? 'Días' : 'Days'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${reliefs.map((r) => {
                      const days = Number(r.daysRemaining ?? r.daysToRelief ?? 0);
                      const cls = days <= 15 ? 'badge-danger' : days <= 35 ? 'badge-warning' : 'badge-valid';
                      return `<tr>
                        <td><strong>${esc(r.vesselName)}</strong><div class="mono" style="font-size:11px;color:var(--text-muted);">${esc(r.portOfOperation || '')}</div></td>
                        <td>${esc(r.seafarerName || r.fullName || r.vesselType || '—')}<div style="font-size:11.5px;color:var(--text-secondary);">${esc(r.rankOnboard || r.rank || r.portOfOperation || '')}</div></td>
                        <td class="mono">${fmtDate(r.disembarkDate || r.nextReliefDate)}</td>
                        <td><span class="badge ${cls} mono">${days}d</span></td>
                      </tr>`;
                    }).join('')}
                  </tbody>
                </table></div>`
            }
          </article>
        </div>

        <!-- Right Column: STCW / INEA Expiries & Recent Log -->
        <div style="display:flex;flex-direction:column;gap:18px;">
          <article class="chart-panel panel-pad">
            <div class="panel-head">
              <h3 class="panel-title">${icon('alert')} ${esc(t('expiryRadar'))}</h3>
              <span class="badge ${docAlerts.length ? 'badge-warning' : 'badge-valid'} mono">${docAlerts.length} ${es ? 'PENDIENTES' : 'PENDING'}</span>
            </div>
            ${docAlerts.length === 0
              ? `<p style="color:var(--emerald);font-size:13px;">${es ? 'Toda la flota tiene documentación vigente.' : 'All crew documentation is up to date.'}</p>`
              : `<div class="hairline-list">
                  ${docAlerts.slice(0, 6).map((d) => `
                    <div class="hairline-row">
                      <div style="min-width:0;">
                        <div style="font-weight:600;font-size:13px;color:var(--text-primary);">${esc(d.name)}</div>
                        <div style="font-size:11.5px;color:var(--text-secondary);">${esc(d.rank)}</div>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                        ${d.expired ? `<span class="badge badge-danger mono">${d.expired} VENC</span>` : ''}
                        ${d.expiring ? `<span class="badge badge-warning mono">${d.expiring} &lt;60d</span>` : ''}
                        ${d.missing ? `<span class="badge badge-muted mono">${d.missing} FALTA</span>` : ''}
                        <button type="button" class="btn btn-ghost btn-sm" data-open-crew="${esc(d.id)}">${es ? 'Ficha' : 'Dossier'}</button>
                      </div>
                    </div>
                  `).join('')}
                </div>`
            }
          </article>

          <article class="chart-panel panel-pad">
            <div class="panel-head">
              <h3 class="panel-title">${icon('pipeline')} ${es ? 'Bitácora Operativa' : 'Operations Log'}</h3>
            </div>
            <div class="hairline-list" style="font-size:12.5px;">
              ${(summary.recentActivity || []).slice(0, 6).map((a) => `
                <div class="hairline-row" style="flex-direction:column;align-items:flex-start;gap:2px;">
                  <div style="font-weight:500;color:var(--text-primary);">${esc(a.summary || a.title || a.message || a.action || 'Evento operacional')}</div>
                  <div class="mono" style="font-size:11px;color:var(--text-muted);">${esc(a.meta || `${a.actor ? `${a.actor} · ` : ''}${fmtDate(a.createdAt || a.timestamp)}`)}</div>
                </div>
              `).join('') || `<p style="color:var(--text-secondary);">${esc(t('noData'))}</p>`}
            </div>
          </article>
        </div>
      </section>
    `;

    animateKpiCounters(root);

    root.querySelector('#dash-cast-net')?.addEventListener('click', () => navigate('castNet'));
    root.querySelector('#dash-matrix')?.addEventListener('click', () => navigate('matrix'));
    root.querySelector('#dash-goto-fleet')?.addEventListener('click', () => navigate('fleet'));
    root.querySelector('#dash-reg-crew')?.addEventListener('click', () => navigate('register'));
    root.querySelectorAll('[data-open-crew]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ activeSeafarerId: Number(btn.dataset.openCrew), crewPortalTab: 'dossier' });
        navigate('crewPortal');
      });
    });
  } catch (err) {
    root.innerHTML += `<div class="chart-panel panel-pad" style="border-color:var(--danger-border);color:var(--danger);">${esc(err.message)}</div>`;
  }
}
