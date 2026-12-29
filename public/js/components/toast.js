import { esc, icon } from '../config.js';

export function showToast(message, type = 'info', duration = 3600) {
  const root = document.getElementById('toast-root');
  if (!root) return;

  const el = document.createElement('div');
  el.className = `toast-item ${type}`;
  const ic = type === 'success' ? icon('check') : type === 'error' ? icon('alert') : icon('bridge');
  el.innerHTML = `<span style="width:16px;height:16px;display:inline-flex;flex-shrink:0">${ic}</span><span>${esc(message)}</span>`;
  root.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'opacity 0.2s, transform 0.2s';
    setTimeout(() => el.remove(), 220);
  }, duration);
}
