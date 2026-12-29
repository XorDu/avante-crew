export const API_BASE = '/api';

export const MARITIME_RANKS = [
  'Capitán de Altura',
  'Primer Oficial de Navegación',
  'Segundo Oficial de Cubierta',
  'Jefe de Máquinas',
  'Primer Oficial de Máquinas',
  'Segundo Ingeniero',
  'Oficial Electrotécnico (ETO)',
  'Contramaestre (Bosun)',
  'Motorista de Primera',
  'Marinero de Guardia (AB)'
];

export const VESSEL_TYPES = [
  'Bulk Carrier',
  'Oil Tanker',
  'Chemical Tanker',
  'Ro-Ro',
  'General Cargo',
  'Tug / Offshore',
  'LPG/LNG Carrier'
];

export const DEPARTMENTS = ['Cubierta', 'Máquinas', 'Electrotecnia', 'Cámara / Catering'];

export const ENGLISH_LEVELS = [
  { value: 'A1', label: 'A1 — Principiante / Beginner' },
  { value: 'A2', label: 'A2 — Básico / Basic' },
  { value: 'B1', label: 'B1 — Intermedio / Intermediate' },
  { value: 'B2', label: 'B2 — Intermedio Alto / Upper-Int.' },
  { value: 'C1', label: 'C1 — Avanzado / Advanced' },
  { value: 'C2', label: 'C2 — Maestría / Proficient' }
];

export const VENEZUELA_PORTS = [
  { id: 'orinoco', label: "08°21'N 62°43'W · RÍO ORINOCO", name: 'Puerto Ordaz / Orinoco' },
  { id: 'pcabello', label: "10°29'N 68°00'W · PTO. CABELLO", name: 'Puerto Cabello' },
  { id: 'laguaira', label: "10°36'N 66°56'W · LA GUAIRA", name: 'La Guaira' },
  { id: 'placruz', label: "10°13'N 64°38'W · PTO. LA CRUZ", name: 'Puerto La Cruz / Jose' },
  { id: 'maracaibo', label: "10°38'N 71°36'W · MARACAIBO", name: 'Maracaibo / El Tablazo' }
];

export const PIPELINE_STAGES = [
  { id: 'postulado', labelEs: 'Postulado', labelEn: 'Applied' },
  { id: 'revision_documental', labelEs: 'Revisión INEA/STCW', labelEn: 'INEA/STCW Review' },
  { id: 'entrevista', labelEs: 'Entrevista', labelEn: 'Interview' },
  { id: 'terna_final', labelEs: 'Terna Final', labelEn: 'Final Shortlist' },
  { id: 'embarcado', labelEs: 'Embarcado', labelEn: 'Signed On' }
];

export const SAMPLE_DEMO_CV_TEXT = `CAPITÁN CARLOS EDUARDO MENDOZA RIVAS
Nacionalidad: Venezolana | Ciudad Guayana, Edo. Bolívar | Tel: +58 414 882 4190
Email: c.mendoza.capt@marina-orinoco.ve
Rango: Capitán de Altura (Master Mariner Unlimited) | Sector: Marina Mercante
Alma Mater: Universidad Marítima del Caribe (UMC), Catia La Mar (2011)

RESUMEN EJECUTIVO:
Capitán de Altura con 12 años de experiencia en buques graneleros (Bulk Carrier), tanqueros costeros y remolcadores OSV en el Río Orinoco, Caribe y Atlántico Sur. Sólida trayectoria en maniobras de atraque sin remolcadores, gestión ISM/ISPS, auditorías PSC y liderazgo de tripulaciones multinacionales.

IDIOMAS:
- Español: Nativo
- Inglés: Avanzado (Marlins Test 92% - Cumple OMI SMCP)

EXPERIENCIA DE EMBARQUE (SEA SERVICE):
1. M/V ORINOCO TRADER | Bulk Carrier | 38,500 DWT | Capitán | 2023-02-01 a 2024-11-15 | Naviera Suramericana
2. M/T CARIBE STAR | Oil/Chemical Tanker | 18,200 DWT | Primer Oficial | 2021-05-10 a 2022-12-20 | Flota Petrolera Caribe
3. M/V GUAYANA EXPRESS | General Cargo | 12,400 DWT | Primer Oficial | 2019-03-01 a 2021-01-15 | Transporte Fluvial Orinoco

CURSOS Y DOCUMENTACIÓN OMI / INEA:
- Cédula de Marino Mercante INEA (Vigente hasta 2027-08-15)
- Certificado Médico Marítimo INEA (Vigente hasta 2026-11-30)
- Refrendo Título Capitán de Altura INEA (Vigente hasta 2027-06-20)
- Basic Safety Training STCW (OMI 1.13 / 1.19 / 1.20 / 1.21) - Vigente 2027-09-01
- Radar / ARPA / ECDIS Operacional OMI 1.27 - Vigente 2027-04-12
- GMDSS General Operator Certificate (GOC) - Vigente 2026-08-10
- Ship Security Officer (SSO - OMI 3.19 / 1.30) - Vigente 2028-01-15
- Advanced Fire Fighting (OMI 2.03) - Vigente 2027-03-18

REFERENCIAS:
- Capt. Rafael Bolívar — Superintendente de Operaciones, Naviera Suramericana (+58 412 550 1122)
- Ing. Elena Salcedo — DPA / Gerente QHSE, Flota Petrolera Caribe (+58 414 320 9981)`;

export function esc(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function buildWhatsappUrl(phone, text = '') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${digits}${query}`;
}

export const ICONS = {
  bridge: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>`,
  castNet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/></svg>`,
  pipeline: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="14" rx="1"/></svg>`,
  fleet: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20c2 1.2 4 1.2 6 0s4-1.2 6 0 4 1.2 6 0"/><path d="M4 17l-1-5 9-3 9 3-1 5"/><path d="M8 10V5h8v5"/><path d="M12 5V2"/></svg>`,
  matrix: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l7 3v6c0 5-3.2 9.2-7 11-3.8-1.8-7-6-7-11V5l7-3z"/><path d="m9 12 2 2 4-4"/></svg>`,
  crew: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2.5"/><path d="M12 7.5v13"/><path d="M5 13a7 7 0 0 0 14 0"/><path d="M8 10h8"/></svg>`,
  helm: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.2 2.2M16.9 16.9l2.2 2.2M19.1 4.9l-2.2 2.2M7.1 16.9l-2.2 2.2"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  upload: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  pdf: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M8 14h8M8 18h5"/></svg>`,
  whatsapp: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-12.7 7.4L3 20l1.2-4.8A8.5 8.5 0 1 1 21 11.5z"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  compare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M8 3H3v5M3 16v5h5M16 21h5v-5M9 12h6"/></svg>`,
  alert: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
  check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>`
};

export function icon(name) {
  return ICONS[name] || '';
}
