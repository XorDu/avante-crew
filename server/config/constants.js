/**
 * AVANTE Crew — Domain & Brand Constants
 * AVANTE Bureau Shipping Corporación, C.A. (Venezuela)
 */

export const BRAND = {
  company: 'AVANTE Bureau Shipping Corporación, C.A.',
  product: 'AVANTE Crew',
  slogan: 'Go Avante Full Ahead',
  tagline: 'Cast a Net & Choose — Reclutamiento y Cumplimiento Marítimo INEA / STCW',
  colors: {
    abyssNavy: '#0A182B',
    bridgeSlate: '#112540',
    cerulean: '#007CA3',
    ceruleanHover: '#0A93BE',
    crimson: '#DA0202',
    steelGrey: '#7E8080',
    chartPaper: '#F4F6F8',
    white: '#FFFFFF',
    emerald: '#0F9D6E',
    amber: '#D98A16',
    borderLight: '#D8E0E8',
    textDark: '#102033',
    textMuted: '#5A6B7D',
  },
  ports: [
    'Puerto Ordaz (Orinoco)',
    'Puerto Cabello',
    'La Guaira',
    'Puerto La Cruz / Jose',
    'Maracaibo',
    'Guanta / Paria',
  ],
};

export const RANKS = [
  'Capitán de Altura',
  'Primer Oficial de Navegación',
  'Segundo Oficial de Cubierta',
  'Jefe de Máquinas',
  'Primer Oficial de Máquinas',
  'Segundo Ingeniero',
  'Oficial Electrotécnico (ETO)',
  'Contramaestre (Bosun)',
  'Motorista de Primera',
  'Marinero de Guardia (AB)',
];

export const DEPARTMENTS = ['Cubierta', 'Máquinas', 'Electrotecnia', 'Cámara / Catering'];

export const VESSEL_TYPES = [
  'Bulk Carrier',
  'Oil Tanker',
  'Chemical Tanker',
  'Ro-Ro',
  'General Cargo',
  'Tug / Offshore',
  'LPG/LNG Carrier',
];

export const PIPELINE_STAGES = [
  'postulado',
  'revision_documental',
  'entrevista',
  'terna_final',
  'embarcado',
  'descartado',
];

export const ENGLISH_LEVELS = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
  Básico: 2,
  Intermedio: 3,
  Avanzado: 5,
  Nativo: 6,
};

export const EXPIRING_THRESHOLD_DAYS = 60;

export const TOKEN_SECRET =
  process.env.AVANTE_AUTH_SECRET || 'avante-bureau-shipping-venezuela-2026-hmac-key';

export const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export const AVANTE_RECRUITER_CODE = process.env.AVANTE_RECRUITER_CODE || 'AVANTE-2026';

export const INEA_REFERENCE = {
  authority: 'Instituto Nacional de los Espacios Acuáticos (INEA) — República Bolivariana de Venezuela',
  portal: 'SINEA (Sistema Integral de Gestión de Espacios Acuáticos)',
  legalFramework: [
    'Ley General de Marinas y Actividades Conexas',
    'Convenio Internacional STCW 1978, enmendado (Manila 2010)',
    'Reglamento de Certificación y Titulación de la Gente de Mar (INEA)',
    'Convenio sobre el Trabajo Marítimo (MLC 2006)',
  ],
  mandatoryNationalDocs: [
    { code: 'INEA-CM', name: 'Cédula de Marino (Seaman’s Book)', validityYears: 5 },
    { code: 'INEA-TIT', name: 'Título / Refrendo de Competencia INEA', validityYears: 5 },
    { code: 'INEA-MED', name: 'Certificado Médico Marítimo INEA (MLC/STCW)', validityYears: 2 },
  ],
};
