import { esc } from '../config.js';

export function renderSonarGauge(percent, size = 72, label = '') {
  const pct = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
  const r = 28;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;

  let strokeColor = 'var(--danger)';
  if (pct >= 80) strokeColor = 'var(--emerald)';
  else if (pct >= 55) strokeColor = 'var(--cerulean)';
  else if (pct >= 35) strokeColor = 'var(--amber)';

  return `
    <div class="sonar-gauge" style="position:relative;width:${size}px;height:${size}px;display:inline-grid;place-items:center;flex-shrink:0;">
      <svg viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
        <circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--border-hairline)" stroke-width="2.6"></circle>
        <circle class="sonar-gauge-arc" cx="32" cy="32" r="${r}" fill="none" stroke="${strokeColor}" stroke-width="2.8"
          stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(1)}"
          style="--gauge-circ:${circ.toFixed(1)};--gauge-offset:${offset.toFixed(1)};"
          stroke-dashoffset="${offset.toFixed(1)}"
          transform="rotate(-90 32 32)"></circle>
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;">
        <span class="mono" style="font-size:${size >= 90 ? '18px' : '12.5px'};font-weight:600;color:var(--text-primary);">${pct}%</span>
        ${label ? `<span class="mono" style="font-size:8px;letter-spacing:0.06em;color:var(--text-muted);margin-top:3px;">${esc(label)}</span>` : ''}
      </div>
    </div>
  `;
}
