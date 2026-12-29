import { esc, icon } from '../config.js';

export function openModal({ title, bodyHtml, wide = false, onMount = null }) {
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.hidden = false;
  root.innerHTML = `
    <div class="modal-dialog ${wide ? 'modal-wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal-head">
        <h3 class="modal-title">${esc(title)}</h3>
        <button type="button" class="btn btn-ghost btn-sm" id="modal-close-btn" aria-label="Cerrar">${icon('close')}</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
    </div>
  `;

  const closeBtn = document.getElementById('modal-close-btn');
  closeBtn?.addEventListener('click', closeModal);
  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };

  if (typeof onMount === 'function') {
    onMount(root.querySelector('.modal-body'));
  }
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.hidden = true;
  root.innerHTML = '';
}
