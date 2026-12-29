import { api } from '../api.js';
import { PIPELINE_STAGES, esc, fmtDate, icon, buildWhatsappUrl } from '../config.js';
import { showToast } from '../components/toast.js';
import { openModal, closeModal } from '../components/modal.js';
import { setState } from '../state.js';
import { t, lang } from '../i18n.js';

export async function renderPipelineView(root, { navigate }) {
  const es = lang() === 'es';
  let filterVacancyId = null;
  let mobileActiveStage = PIPELINE_STAGES[0].id;

  root.innerHTML = `
    <div class="view-header">
      <div>
        <div class="view-kicker mono">AVANTE SELECTION PIPELINE</div>
        <h2 class="view-title">${esc(t('pipelineTitle'))}</h2>
        <p class="view-subtitle">${esc(t('pipelineSubtitle'))}</p>
      </div>
    </div>
    <div class="skeleton-box"></div>
  `;

  let vacancies = [];
  let items = [];

  async function loadData() {
    [vacancies, items] = await Promise.all([
      api.listVacancies().catch(() => []),
      api.listPipeline(filterVacancyId ? { vacancyId: Number(filterVacancyId) } : {})
    ]);
  }

  function renderCardsForStage(stageId) {
    const stageItems = items.filter((it) => it.stage === stageId);
    if (stageItems.length === 0) {
      return `<div style="font-size:12px;color:var(--text-muted);padding:14px 4px;text-align:center;">${es ? 'Sin candidatos en esta etapa' : 'No candidates here'}</div>`;
    }

    return stageItems.map((it) => {
      const s = it.seafarer || {};
      const comp = s.complianceSummary || it.complianceSummary || {};
      const rating = Number(it.rating || 0);
      const wa = buildWhatsappUrl(s.phone, `Hola ${s.fullName || ''}, seguimiento de selección AVANTE Crew para ${it.vacancyTitle || ''}.`);

      return `
        <div class="kanban-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
            <strong style="font-size:13px;font-weight:600;">${esc(s.fullName || it.seafarerName || 'Marino')}</strong>
            <span class="badge badge-info mono">${it.matchScore ?? comp.percent ?? '--'}%</span>
          </div>
          <div style="font-size:11.5px;color:var(--text-secondary);">${esc(s.rank || '')}</div>
          <div class="mono" style="font-size:10.5px;color:var(--cerulean);">${esc(it.vacancyTitle || '')}</div>

          <div class="star-row" title="${es ? 'Calificación del reclutador' : 'Recruiter rating'}">
            ${[1, 2, 3, 4, 5].map((n) => `
              <button type="button" class="star-btn ${n <= rating ? 'is-lit' : ''}" data-rate-id="${esc(it.id)}" data-rate-val="${n}" aria-label="${n} estrellas">★</button>
            `).join('')}
          </div>

          <div class="field">
            <select class="select" style="min-height:32px;font-size:12px;padding:4px 8px;" data-stage-id="${esc(it.id)}">
              ${PIPELINE_STAGES.map((st) => `<option value="${esc(st.id)}" ${it.stage === st.id ? 'selected' : ''}>${esc(es ? st.labelEs : st.labelEn)}</option>`).join('')}
              <option value="descartado" ${it.stage === 'descartado' ? 'selected' : ''}>${es ? 'Descartado' : 'Discarded'}</option>
            </select>
          </div>

          ${it.interviewDate ? `<div class="mono" style="font-size:11px;color:var(--amber);">${es ? 'Entrevista:' : 'Interview:'} ${fmtDate(it.interviewDate)}</div>` : ''}
          ${it.notes ? `<div style="font-size:11.5px;color:var(--text-secondary);padding-top:6px;border-top:1px solid var(--border-hairline);">${esc(it.notes)}</div>` : ''}

          <div style="display:flex;gap:6px;flex-wrap:wrap;padding-top:6px;border-top:1px solid var(--border-hairline);">
            <button type="button" class="btn btn-ghost btn-sm" data-edit-pipe="${esc(it.id)}">${es ? 'Notas / Cita' : 'Notes / Date'}</button>
            <button type="button" class="btn btn-outline btn-sm" data-open-dossier="${esc(it.seafarerId || s.id)}">${es ? 'Ficha' : 'Dossier'}</button>
            ${wa ? `<a class="btn btn-whatsapp btn-sm" href="${esc(wa)}" target="_blank" rel="noopener">WA</a>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderBoard() {
    const isMobile = window.innerWidth < 960;

    root.innerHTML = `
      <div class="view-header">
        <div>
          <div class="view-kicker mono">AVANTE SELECTION PIPELINE</div>
          <h2 class="view-title">${esc(t('pipelineTitle'))}</h2>
          <p class="view-subtitle">${esc(t('pipelineSubtitle'))}</p>
        </div>
        <div class="view-actions">
          <select id="pipe-vac-filter" class="select" style="min-width:220px;">
            <option value="">${es ? 'Todas las vacantes' : 'All vacancies'}</option>
            ${vacancies.map((v) => `<option value="${esc(v.id)}" ${Number(filterVacancyId) === Number(v.id) ? 'selected' : ''}>${esc(v.title)}</option>`).join('')}
          </select>
        </div>
      </div>

      ${isMobile ? `
        <div class="filter-strip" id="mobile-stage-tabs">
          ${PIPELINE_STAGES.map((st) => {
            const count = items.filter((i) => i.stage === st.id).length;
            return `<button type="button" class="pill-tab ${mobileActiveStage === st.id ? 'is-active' : ''}" data-mstage="${esc(st.id)}">${esc(es ? st.labelEs : st.labelEn)} (${count})</button>`;
          }).join('')}
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${renderCardsForStage(mobileActiveStage)}
        </div>
      ` : `
        <div class="kanban-board">
          ${PIPELINE_STAGES.map((st) => {
            const count = items.filter((i) => i.stage === st.id).length;
            return `
              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>${esc(es ? st.labelEs : st.labelEn)}</span>
                  <span class="badge badge-neutral mono">${count}</span>
                </div>
                ${renderCardsForStage(st.id)}
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    root.querySelector('#pipe-vac-filter')?.addEventListener('change', async (e) => {
      filterVacancyId = e.target.value ? Number(e.target.value) : null;
      await loadData();
      renderBoard();
    });

    root.querySelectorAll('[data-mstage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mobileActiveStage = btn.dataset.mstage;
        renderBoard();
      });
    });

    root.querySelectorAll('[data-stage-id]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await api.updatePipeline(Number(sel.dataset.stageId), { stage: sel.value });
          showToast(es ? 'Etapa actualizada' : 'Stage updated', 'success');
          await loadData();
          renderBoard();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-rate-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.updatePipeline(Number(btn.dataset.rateId), { rating: Number(btn.dataset.rateVal) });
          await loadData();
          renderBoard();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    root.querySelectorAll('[data-open-dossier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setState({ activeSeafarerId: Number(btn.dataset.openDossier), crewPortalTab: 'dossier' });
        navigate('crewPortal');
      });
    });

    root.querySelectorAll('[data-edit-pipe]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const record = items.find((i) => Number(i.id) === Number(btn.dataset.editPipe));
        if (!record) return;
        openModal({
          title: es ? 'Entrevista & Notas del Reclutador' : 'Interview & Recruiter Notes',
          bodyHtml: `
            <form id="pipe-notes-form">
              <div class="field">
                <label>${es ? 'Fecha de Entrevista' : 'Interview Date'}</label>
                <input class="input" type="date" name="interviewDate" value="${record.interviewDate ? esc(fmtDate(record.interviewDate)) : ''}" />
              </div>
              <div class="field" style="margin-top:12px;">
                <label>${es ? 'Notas de Evaluación' : 'Evaluation Notes'}</label>
                <textarea class="textarea" name="notes">${esc(record.notes || '')}</textarea>
              </div>
              <div style="margin-top:14px;display:flex;justify-content:flex-end;">
                <button type="submit" class="btn btn-primary">${icon('check')} ${es ? 'Guardar' : 'Save'}</button>
              </div>
            </form>
          `,
          onMount: (body) => {
            body.querySelector('#pipe-notes-form').addEventListener('submit', async (e) => {
              e.preventDefault();
              const fd = Object.fromEntries(new FormData(e.target).entries());
              try {
                await api.updatePipeline(Number(record.id), fd);
                closeModal();
                showToast(es ? 'Evaluación guardada' : 'Evaluation saved', 'success');
                await loadData();
                renderBoard();
              } catch (err) {
                showToast(err.message, 'error');
              }
            });
          }
        });
      });
    });
  }

  try {
    await loadData();
    renderBoard();
  } catch (err) {
    root.innerHTML += `<div class="chart-panel panel-pad">${esc(err.message)}</div>`;
  }
}
