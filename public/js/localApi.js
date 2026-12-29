/**
 * AVANTE Crew — Complete In-Browser Engine for Static GitHub Pages Hosting
 * Mirrors server/db/seed.js, complianceService.js, matchingEngine.js,
 * cvParserService.js, seafarerService.js, and all REST routes 1:1.
 */

import { buildMaritimeCvPdfBlob } from './localPdf.js';

const STORAGE_KEY = 'avante_static_db_v1';
const EXPIRING_THRESHOLD_DAYS = 60;
const AVANTE_RECRUITER_CODE = 'AVANTE-2026';

const PIPELINE_STAGES = [
  'postulado',
  'revision_documental',
  'entrevista',
  'terna_final',
  'embarcado',
  'descartado',
];

const ENGLISH_LEVELS = {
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

const RANK_GROUPS = [
  ['Capitán de Altura', 'Primer Oficial de Navegación', 'Segundo Oficial de Cubierta'],
  ['Jefe de Máquinas', 'Primer Oficial de Máquinas', 'Segundo Ingeniero'],
  ['Oficial Electrotécnico (ETO)'],
  ['Contramaestre (Bosun)', 'Marinero de Guardia (AB)'],
  ['Motorista de Primera'],
];

const INEA_REFERENCE = {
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

function addDays(daysFromNow) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function daysAgo(days) {
  return addDays(-days);
}

function nowIso() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function encodeToken(payload) {
  const json = JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + 604800 });
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return `avante-static.${btoa(bin)}`;
}

function decodeToken(token) {
  if (!token || typeof token !== 'string' || !token.startsWith('avante-static.')) return null;
  try {
    const bin = atob(token.slice('avante-static.'.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (!payload || !payload.sub) return null;
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function createInitialDb() {
  let nextCatalogId = 1;
  let nextRuleId = 1;
  let nextSeafarerId = 1;
  let nextSeaServiceId = 1;
  let nextDocId = 1;
  let nextUserId = 1;
  let nextVesselId = 1;
  let nextAssignId = 1;
  let nextVacancyId = 1;
  let nextPipeId = 1;
  let nextLogId = 1;

  const catalogRaw = [
    ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'Seaman’s Book (INEA)', 'Identidad Marítima', 60, 'INEA', 1, 'Documento nacional obligatorio emitido por SINEA/INEA'],
    ['INEA-TIT', 'Título / Refrendo de Competencia INEA', 'Certificate of Competency / Endorsement', 'Titulación', 60, 'INEA', 1, 'Título profesional o refrendo STCW II/1, II/2, III/1, III/2, II/4, III/4'],
    ['INEA-MED', 'Certificado Médico Marítimo INEA', 'Seafarer Medical Fitness Certificate', 'Salud', 24, 'INEA', 1, 'Aptitud psicofísica conforme MLC 2006 / STCW I/9'],
    ['PASAPORTE', 'Pasaporte Vigente', 'Valid Passport', 'Viaje', 60, 'INEA', 1, 'Vigencia mínima recomendada 6 meses para embarques internacionales'],
    ['FIEBRE-AMARILLA', 'Certificado Internacional Fiebre Amarilla', 'Yellow Fever International Vaccination', 'Salud', 120, 'INEA', 1, 'Requerido en rutas Caribe, Orinoco y Sudamérica'],
    ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'Elementary First Aid (IMO 1.13)', 'STCW Básico', 60, 'OMI/STCW', 1, 'STCW VI/1-3'],
    ['OMI 1.19', 'Suficiencia en Técnicas de Supervivencia Personal (OMI 1.19)', 'Personal Survival Techniques (IMO 1.19)', 'STCW Básico', 60, 'OMI/STCW', 1, 'STCW VI/1-1'],
    ['OMI 1.20', 'Prevención y Lucha Contra Incendios (OMI 1.20)', 'Fire Prevention & Fire Fighting (IMO 1.20)', 'STCW Básico', 60, 'OMI/STCW', 1, 'STCW VI/1-2'],
    ['OMI 1.21', 'Seguridad Personal y Responsabilidad Social (OMI 1.21)', 'Personal Safety & Social Responsibilities (IMO 1.21)', 'STCW Básico', 60, 'OMI/STCW', 1, 'STCW VI/1-4'],
    ['OMI 1.38', 'Sensibilización sobre Protección Marítima (OMI 1.38 / PSA)', 'Security Awareness (IMO 1.38)', 'Protección PBIP', 60, 'OMI/STCW', 1, 'STCW VI/6-1'],
    ['OMI 1.23', 'Suficiencia en Embarcaciones de Supervivencia y Botes de Rescate (OMI 1.23)', 'Proficiency in Survival Craft (PSC & RB)', 'STCW Avanzado', 60, 'OMI/STCW', 0, 'STCW VI/2-1'],
    ['OMI 1.25', 'Botes de Rescate Rápidos (OMI 1.25)', 'Fast Rescue Boats (IMO 1.25)', 'STCW Avanzado', 60, 'OMI/STCW', 0, 'STCW VI/2-2 para Offshore / AHTS'],
    ['OMI 1.30', 'Oficial de Protección del Buque (OMI 1.30 / SSO)', 'Ship Security Officer (SSO)', 'Protección PBIP', 60, 'OMI/STCW', 0, 'STCW VI/5'],
    ['OMI 2.03', 'Lucha Contra Incendios Avanzado (OMI 2.03)', 'Advanced Fire Fighting (IMO 2.03)', 'STCW Avanzado', 60, 'OMI/STCW', 0, 'STCW VI/3'],
    ['OMI 2.07', 'Gestión de Recursos de Sala de Máquinas (OMI 2.07 / ERM)', 'Engine Room Resource Management (ERM)', 'Especialización', 60, 'OMI/STCW', 0, 'STCW III/1 - III/2'],
    ['OMI 1.01', 'Formación Básica en Buques Tanque Petroleros y Quimiqueros (OMI 1.01)', 'Basic Oil & Chemical Tanker Cargo Operations', 'Tanqueros', 60, 'OMI/STCW', 0, 'STCW V/1-1-1'],
    ['OMI 1.02', 'Formación Avanzada en Buques Tanque Petroleros (OMI 1.02)', 'Advanced Oil Tanker Cargo Operations', 'Tanqueros', 60, 'OMI/STCW', 0, 'STCW V/1-1-2'],
    ['OMI 1.03', 'Formación Avanzada en Buques Quimiqueros (OMI 1.03)', 'Advanced Chemical Tanker Cargo Operations', 'Tanqueros', 60, 'OMI/STCW', 0, 'STCW V/1-1-3'],
    ['OMI 1.05', 'Formación Avanzada en Buques Gaseros (OMI 1.05)', 'Advanced Liquefied Gas Tanker Operations', 'Tanqueros', 60, 'OMI/STCW', 0, 'STCW V/1-2-2'],
    ['GMDSS', 'Operador General GMDSS (SMSSM)', 'GMDSS General Operator Certificate', 'Comunicaciones', 60, 'OMI/STCW', 0, 'STCW IV/2'],
    ['ECDIS', 'Sistema de Visualización de Cartas Electrónicas (OMI 1.27 / ECDIS)', 'ECDIS Generic & Type Specific', 'Navegación', 60, 'OMI/STCW', 0, 'STCW II/1 - II/2'],
    ['MARLINS', 'Evaluación de Inglés Marítimo Marlins', 'Marlins English Language Test', 'Idiomas', 36, 'Empresa', 0, 'Estándar internacional de comunicación a bordo'],
  ];

  const requirementCatalog = catalogRaw.map((c) => ({
    id: nextCatalogId++,
    code: c[0],
    name_es: c[1],
    name_en: c[2],
    category: c[3],
    default_validity_months: c[4],
    authority: c[5],
    mandatory_all: c[6],
    notes: c[7],
  }));

  const rulesRaw = [
    ['Capitán de Altura', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Capitán de Altura', 'ALL', 'OMI 2.03', 1, 60, 'OMI/STCW'],
    ['Capitán de Altura', 'ALL', 'OMI 1.30', 1, 60, 'OMI/STCW'],
    ['Capitán de Altura', 'ALL', 'GMDSS', 1, 60, 'OMI/STCW'],
    ['Capitán de Altura', 'ALL', 'ECDIS', 1, 60, 'OMI/STCW'],
    ['Capitán de Altura', 'ALL', 'MARLINS', 1, 36, 'Empresa'],

    ['Primer Oficial de Navegación', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'ALL', 'OMI 2.03', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'ALL', 'OMI 1.30', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'ALL', 'GMDSS', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'ALL', 'ECDIS', 1, 60, 'OMI/STCW'],

    ['Segundo Oficial de Cubierta', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Segundo Oficial de Cubierta', 'ALL', 'GMDSS', 1, 60, 'OMI/STCW'],
    ['Segundo Oficial de Cubierta', 'ALL', 'ECDIS', 1, 60, 'OMI/STCW'],

    ['Jefe de Máquinas', 'ALL', 'OMI 2.03', 1, 60, 'OMI/STCW'],
    ['Jefe de Máquinas', 'ALL', 'OMI 2.07', 1, 60, 'OMI/STCW'],
    ['Jefe de Máquinas', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Jefe de Máquinas', 'ALL', 'MARLINS', 1, 36, 'Empresa'],

    ['Primer Oficial de Máquinas', 'ALL', 'OMI 2.03', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Máquinas', 'ALL', 'OMI 2.07', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Máquinas', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],

    ['Segundo Ingeniero', 'ALL', 'OMI 2.03', 1, 60, 'OMI/STCW'],
    ['Segundo Ingeniero', 'ALL', 'OMI 2.07', 1, 60, 'OMI/STCW'],

    ['Oficial Electrotécnico (ETO)', 'ALL', 'OMI 2.03', 1, 60, 'OMI/STCW'],
    ['Oficial Electrotécnico (ETO)', 'ALL', 'OMI 2.07', 1, 60, 'OMI/STCW'],

    ['Contramaestre (Bosun)', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Motorista de Primera', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Marinero de Guardia (AB)', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],

    ['Capitán de Altura', 'Oil Tanker', 'OMI 1.01', 1, 60, 'OMI/STCW'],
    ['Capitán de Altura', 'Oil Tanker', 'OMI 1.02', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'Oil Tanker', 'OMI 1.01', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'Oil Tanker', 'OMI 1.02', 1, 60, 'OMI/STCW'],
    ['Jefe de Máquinas', 'Oil Tanker', 'OMI 1.01', 1, 60, 'OMI/STCW'],
    ['Jefe de Máquinas', 'Oil Tanker', 'OMI 1.02', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Máquinas', 'Oil Tanker', 'OMI 1.01', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Máquinas', 'Oil Tanker', 'OMI 1.02', 1, 60, 'OMI/STCW'],
    ['Segundo Ingeniero', 'Oil Tanker', 'OMI 1.01', 1, 60, 'OMI/STCW'],
    ['Marinero de Guardia (AB)', 'Oil Tanker', 'OMI 1.01', 1, 60, 'OMI/STCW'],

    ['Capitán de Altura', 'Tug / Offshore', 'OMI 1.25', 1, 60, 'OMI/STCW'],
    ['Primer Oficial de Navegación', 'Tug / Offshore', 'OMI 1.25', 1, 60, 'OMI/STCW'],
    ['Contramaestre (Bosun)', 'Tug / Offshore', 'OMI 1.25', 1, 60, 'OMI/STCW'],
  ];

  const requirementRules = rulesRaw.map((r) => ({
    id: nextRuleId++,
    rank: r[0],
    vessel_type: r[1],
    cert_code: r[2],
    mandatory: r[3],
    validity_months: r[4],
    authority: r[5],
  }));

  const seafarersData = [
    {
      full_name: 'Cap. Rafael Antonio Bolívar',
      email: 'r.bolivar@avantecrew.ve',
      phone: '+58 412 884 1120',
      nationality: 'Venezolana',
      home_port: 'Puerto Cabello',
      date_of_birth: '1978-05-14',
      passport_number: 'VE-88412091',
      seamans_book_number: 'INEA-CM-04119',
      rank: 'Capitán de Altura',
      department: 'Cubierta',
      sector: 'merchant',
      vessel_types: ['Bulk Carrier', 'Oil Tanker', 'General Cargo'],
      english_level: 'C1',
      marlins_score: 94,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Capitán de Altura egresado de la UMC con más de 14 años de mando en graneleros Panamax, tanqueros costeros y navegación por el Canal del Orinoco y Caribe.',
      education: [{ institution: 'Universidad Marítima del Caribe (UMC)', degree: 'Ingeniero Marítimo — Mención Operaciones (Capitán de Altura)', year: '2003' }],
      skills: ['Navegación Canal del Orinoco', 'Maniobra en Puertos Restringidos', 'Auditoría ISM / ISPS', 'SIRE 2.0 & RightShip', 'ECDIS Furuno / Transas'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'C1 — Avanzado (Marlins 94%)' }],
      references: [{ name: 'Cap. Ernesto Salcedo', role: 'Gerente de Operaciones Flota', company: 'Naviera Orinoco', phone: '+58 414 220 9910' }],
      avatar_initials: 'RB',
      sea_service: [
        { vessel_name: 'M/V ORINOCO AVANTE', imo_number: '9482710', company: 'AVANTE Bureau Shipping', flag: 'Panamá', vessel_type: 'Bulk Carrier', gross_tonnage: '32,400 GT', engine_power: '9,480 kW', rank_served: 'Capitán de Altura', start_date: '2023-03-01', end_date: '2025-11-15', months: 32.5, trading_area: 'Puerto Ordaz - Caribe - Europa' },
        { vessel_name: 'M/T CARIBE VANGUARD', imo_number: '9531842', company: 'Petrocaribe Logistics', flag: 'Venezuela', vessel_type: 'Oil Tanker', gross_tonnage: '24,100 GT', engine_power: '7,800 kW', rank_served: 'Capitán de Altura', start_date: '2020-06-10', end_date: '2022-12-20', months: 30.3, trading_area: 'Jose - Amuay - Curazao' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-04119', daysAgo(400), addDays(980)],
        ['INEA-TIT', 'Título de Capitán de Altura INEA', 'INEA', 'TIT-CA-1182', daysAgo(350), addDays(1100)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-882', daysAgo(120), addDays(540)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-88412091', daysAgo(500), addDays(1200)],
        ['FIEBRE-AMARILLA', 'Certificado Internacional Fiebre Amarilla', 'MPPS', 'FA-99210', daysAgo(900), addDays(2500)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-401', daysAgo(300), addDays(1100)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-401', daysAgo(300), addDays(1100)],
        ['OMI 1.20', 'Prevención y Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-401', daysAgo(300), addDays(1100)],
        ['OMI 1.21', 'Seguridad Personal y Resp. Social (OMI 1.21)', 'OMI/STCW', 'STCW-121-401', daysAgo(300), addDays(1100)],
        ['OMI 1.38', 'Sensibilización Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-401', daysAgo(300), addDays(1100)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-401', daysAgo(300), addDays(1100)],
        ['OMI 2.03', 'Lucha Contra Incendios Avanzado (OMI 2.03)', 'OMI/STCW', 'STCW-203-401', daysAgo(300), addDays(1100)],
        ['OMI 1.30', 'Oficial de Protección del Buque (OMI 1.30 / SSO)', 'OMI/STCW', 'STCW-SSO-401', daysAgo(300), addDays(1100)],
        ['GMDSS', 'Operador General GMDSS', 'OMI/STCW', 'GMDSS-9021', daysAgo(300), addDays(1100)],
        ['ECDIS', 'ECDIS Genérico OMI 1.27', 'OMI/STCW', 'ECDIS-3120', daysAgo(300), addDays(1100)],
        ['OMI 1.01', 'Básico Buques Tanque (OMI 1.01)', 'OMI/STCW', 'TANK-101-88', daysAgo(300), addDays(1100)],
        ['OMI 1.02', 'Avanzado Buques Tanque Petroleros (OMI 1.02)', 'OMI/STCW', 'TANK-102-88', daysAgo(300), addDays(1100)],
        ['MARLINS', 'Marlins English Test (94%)', 'Empresa', 'MAR-94211', daysAgo(150), addDays(900)],
      ],
    },
    {
      full_name: '1er Of. Valeria Sofía Marcano',
      email: 'v.marcano@avantecrew.ve',
      phone: '+58 414 319 4502',
      nationality: 'Venezolana',
      home_port: 'La Guaira',
      date_of_birth: '1989-11-22',
      passport_number: 'VE-77231044',
      seamans_book_number: 'INEA-CM-09821',
      rank: 'Primer Oficial de Navegación',
      department: 'Cubierta',
      sector: 'merchant',
      vessel_types: ['Oil Tanker', 'Chemical Tanker', 'Bulk Carrier'],
      english_level: 'C1',
      marlins_score: 91,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Primer Oficial de Navegación (Chief Mate) egresada de la UMC con sólida experiencia en operaciones de carga en tanqueros petroleros y quimiqueros, planificación de estiba y estabilidad.',
      education: [{ institution: 'Universidad Marítima del Caribe (UMC)', degree: 'Ingeniero Marítimo — Operaciones', year: '2012' }],
      skills: ['Carga y Descarga Tanqueros', 'Cálculo de Estabilidad / Draft Survey', 'Gestión de Guardia de Puente', 'ISPS / PBIP', 'ECDIS JRC'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'C1 — Avanzado (Marlins 91%)' }],
      references: [{ name: 'Cap. Douglas Rondón', role: 'Capitán', company: 'Naviera Caribe', phone: '+58 412 501 2344' }],
      avatar_initials: 'VM',
      sea_service: [
        { vessel_name: 'M/T CARIBE VANGUARD', imo_number: '9531842', company: 'AVANTE Bureau Shipping', flag: 'Venezuela', vessel_type: 'Oil Tanker', gross_tonnage: '24,100 GT', engine_power: '7,800 kW', rank_served: 'Primer Oficial de Navegación', start_date: '2024-01-10', end_date: '2025-12-01', months: 22.7, trading_area: 'Terminal Jose - Caribe' },
        { vessel_name: 'M/T MORROCOY STAR', imo_number: '9341208', company: 'Tankers del Sur', flag: 'Panamá', vessel_type: 'Chemical Tanker', gross_tonnage: '14,800 GT', engine_power: '5,400 kW', rank_served: 'Segundo Oficial de Cubierta', start_date: '2021-04-01', end_date: '2023-09-15', months: 29.5, trading_area: 'Caribe - Golfo de México' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-09821', daysAgo(200), addDays(1100)],
        ['INEA-TIT', 'Título Primer Oficial de Navegación', 'INEA', 'TIT-1O-4412', daysAgo(200), addDays(1100)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-441', daysAgo(90), addDays(600)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-77231044', daysAgo(400), addDays(1400)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-77231', daysAgo(600), addDays(2200)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-552', daysAgo(180), addDays(1200)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-552', daysAgo(180), addDays(1200)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-552', daysAgo(180), addDays(1200)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-552', daysAgo(180), addDays(1200)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-552', daysAgo(180), addDays(1200)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-552', daysAgo(180), addDays(1200)],
        ['OMI 2.03', 'Incendios Avanzado (OMI 2.03)', 'OMI/STCW', 'STCW-203-552', daysAgo(180), addDays(1200)],
        ['OMI 1.30', 'Oficial de Protección del Buque (OMI 1.30)', 'OMI/STCW', 'STCW-SSO-552', daysAgo(180), addDays(1200)],
        ['GMDSS', 'Operador General GMDSS', 'OMI/STCW', 'GMDSS-552', daysAgo(180), addDays(1200)],
        ['ECDIS', 'ECDIS Genérico OMI 1.27', 'OMI/STCW', 'ECDIS-552', daysAgo(180), addDays(1200)],
        ['OMI 1.01', 'Básico Tanqueros (OMI 1.01)', 'OMI/STCW', 'TANK-101-552', daysAgo(180), addDays(1200)],
        ['OMI 1.02', 'Avanzado Tanqueros Petroleros (OMI 1.02)', 'OMI/STCW', 'TANK-102-552', daysAgo(180), addDays(1200)],
      ],
    },
    {
      full_name: '2do Of. Luis Miguel Bastidas',
      email: 'l.bastidas@avantecrew.ve',
      phone: '+58 424 812 7731',
      nationality: 'Venezolana',
      home_port: 'Puerto La Cruz / Jose',
      date_of_birth: '1994-03-08',
      passport_number: 'VE-61920411',
      seamans_book_number: 'INEA-CM-14209',
      rank: 'Segundo Oficial de Cubierta',
      department: 'Cubierta',
      sector: 'merchant',
      vessel_types: ['Bulk Carrier', 'General Cargo', 'Ro-Ro'],
      english_level: 'B2',
      marlins_score: 84,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Segundo Oficial de Cubierta (Oficial de Derrota), especialista en actualización de cartas ECDIS, publicaciones náuticas y equipos GMDSS.',
      education: [{ institution: 'Universidad Marítima del Caribe (UMC)', degree: 'Ingeniero Marítimo — Operaciones', year: '2018' }],
      skills: ['Planificación de Derrota (Passage Planning)', 'GMDSS & Equipos Puente', 'Inspección Equipos LSA/FFA', 'Carga General & Graneles'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'B2 — Intermedio Alto (Marlins 84%)' }],
      references: [{ name: '1er Of. Hernán Figueroa', role: 'Primer Oficial', company: 'Naviera Oriental', phone: '+58 414 800 3311' }],
      avatar_initials: 'LB',
      sea_service: [
        { vessel_name: 'M/V CACIQUE TORONOIMA', imo_number: '9394125', company: 'AVANTE Bureau Shipping', flag: 'Venezuela', vessel_type: 'General Cargo', gross_tonnage: '11,200 GT', engine_power: '4,200 kW', rank_served: 'Segundo Oficial de Cubierta', start_date: '2024-02-01', end_date: '2025-10-15', months: 20.5, trading_area: 'Puerto Cabello - La Guaira - Trinidad' },
        { vessel_name: 'M/V PARIA EXPRESS', imo_number: '9418890', company: 'Ferrys & Carga Paria', flag: 'Venezuela', vessel_type: 'Ro-Ro', gross_tonnage: '8,900 GT', engine_power: '5,100 kW', rank_served: 'Tercer Oficial de Cubierta', start_date: '2022-05-01', end_date: '2023-11-30', months: 19.0, trading_area: 'La Guaira - Margarita - Guanta' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-14209', daysAgo(500), addDays(900)],
        ['INEA-TIT', 'Título Segundo Oficial de Cubierta', 'INEA', 'TIT-2O-8812', daysAgo(450), addDays(1000)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2024-119', daysAgo(690), addDays(35)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-61920411', daysAgo(300), addDays(1400)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-61920', daysAgo(400), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-812', daysAgo(400), addDays(1000)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-812', daysAgo(400), addDays(1000)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-812', daysAgo(400), addDays(1000)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-812', daysAgo(400), addDays(1000)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-812', daysAgo(400), addDays(1000)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-812', daysAgo(400), addDays(1000)],
        ['GMDSS', 'Operador General GMDSS', 'OMI/STCW', 'GMDSS-812', daysAgo(1780), addDays(42)],
        ['ECDIS', 'ECDIS Genérico OMI 1.27', 'OMI/STCW', 'ECDIS-812', daysAgo(400), addDays(1000)],
      ],
    },
    {
      full_name: 'Jefe Máq. Carlos Eduardo Mendoza',
      email: 'c.mendoza@avantecrew.ve',
      phone: '+58 414 889 2210',
      nationality: 'Venezolana',
      home_port: 'Puerto Ordaz (Orinoco)',
      date_of_birth: '1976-08-19',
      passport_number: 'VE-55102938',
      seamans_book_number: 'INEA-CM-03218',
      rank: 'Jefe de Máquinas',
      department: 'Máquinas',
      sector: 'merchant',
      vessel_types: ['Bulk Carrier', 'Oil Tanker', 'Tug / Offshore'],
      english_level: 'B2',
      marlins_score: 88,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Jefe de Máquinas egresado de la UMC con más de 16 años liderando departamentos de máquinas en motores MAN B&W, Wärtsilä y Caterpillar de alta potencia.',
      education: [{ institution: 'Universidad Marítima del Caribe (UMC)', degree: 'Ingeniero Marítimo — Mención Instalaciones Marinas', year: '2001' }],
      skills: ['Motores Principales MAN B&W / Wärtsilä', 'Mantenimiento Predictivo & Dique Seco', 'Gestión de Combustible y Bunkering', 'Automatización & Control de Máquinas', 'Auditorías PSC / Clase'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'B2 — Intermedio Alto (Marlins 88%)' }],
      references: [{ name: 'Ing. Roberto Palacios', role: 'Superintendente Técnico', company: 'AVANTE Bureau Shipping', phone: '+58 412 990 1122' }],
      avatar_initials: 'CM',
      sea_service: [
        { vessel_name: 'M/V ORINOCO AVANTE', imo_number: '9482710', company: 'AVANTE Bureau Shipping', flag: 'Panamá', vessel_type: 'Bulk Carrier', gross_tonnage: '32,400 GT', engine_power: '9,480 kW', rank_served: 'Jefe de Máquinas', start_date: '2023-01-15', end_date: '2025-11-20', months: 34.2, trading_area: 'Puerto Ordaz - Atlántico' },
        { vessel_name: 'AHTS GUAYANA FORCE', imo_number: '9620418', company: 'Offshore Guayana', flag: 'Venezuela', vessel_type: 'Tug / Offshore', gross_tonnage: '3,200 GT', engine_power: '6,400 kW', rank_served: 'Jefe de Máquinas', start_date: '2020-02-01', end_date: '2022-10-01', months: 32.0, trading_area: 'Golfo de Paria - Plataforma Deltana' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-03218', daysAgo(250), addDays(1100)],
        ['INEA-TIT', 'Título Jefe de Máquinas INEA', 'INEA', 'TIT-JM-2011', daysAgo(250), addDays(1100)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-201', daysAgo(80), addDays(620)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-55102938', daysAgo(300), addDays(1400)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-55102', daysAgo(700), addDays(2300)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-201', daysAgo(250), addDays(1100)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-201', daysAgo(250), addDays(1100)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-201', daysAgo(250), addDays(1100)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-201', daysAgo(250), addDays(1100)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-201', daysAgo(250), addDays(1100)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-201', daysAgo(250), addDays(1100)],
        ['OMI 2.03', 'Lucha Contra Incendios Avanzado (OMI 2.03)', 'OMI/STCW', 'STCW-203-201', daysAgo(250), addDays(1100)],
        ['OMI 2.07', 'Gestión de Recursos de Máquinas (OMI 2.07 / ERM)', 'OMI/STCW', 'STCW-ERM-201', daysAgo(250), addDays(1100)],
        ['MARLINS', 'Marlins English Test (88%)', 'Empresa', 'MAR-88201', daysAgo(200), addDays(850)],
      ],
    },
    {
      full_name: '1er Of. Máq. José Gregorio Villarroel',
      email: 'j.villarroel@avantecrew.ve',
      phone: '+58 414 662 4401',
      nationality: 'Venezolana',
      home_port: 'Maracaibo',
      date_of_birth: '1986-01-30',
      passport_number: 'VE-44109283',
      seamans_book_number: 'INEA-CM-08114',
      rank: 'Primer Oficial de Máquinas',
      department: 'Máquinas',
      sector: 'merchant',
      vessel_types: ['Oil Tanker', 'Chemical Tanker', 'General Cargo'],
      english_level: 'B2',
      marlins_score: 82,
      available_for_hire: 0,
      availability_status: 'onboard',
      summary: 'Primer Oficial de Máquinas especialista en calderas auxiliares, sistemas de gas inerte (IGS) en tanqueros y bombas de carga hidráulicas Framo.',
      education: [{ institution: 'Universidad Marítima del Caribe (UMC)', degree: 'Ingeniero Marítimo — Instalaciones Marinas', year: '2009' }],
      skills: ['Sistemas Gas Inerte (IGS)', 'Bombas de Carga Framo', 'Calderas Auxiliares Aalborg', 'Refrigeración y HVAC Marino'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'B2 — Intermedio Alto (Marlins 82%)' }],
      references: [{ name: 'Jefe Máq. Luis Paredes', role: 'Jefe de Máquinas', company: 'Flota Occidental', phone: '+58 414 600 9121' }],
      avatar_initials: 'JV',
      sea_service: [
        { vessel_name: 'M/T CARIBE VANGUARD', imo_number: '9531842', company: 'AVANTE Bureau Shipping', flag: 'Venezuela', vessel_type: 'Oil Tanker', gross_tonnage: '24,100 GT', engine_power: '7,800 kW', rank_served: 'Primer Oficial de Máquinas', start_date: '2025-10-01', end_date: addDays(18), months: 5.5, trading_area: 'Terminal Jose - Maracaibo' },
        { vessel_name: 'M/T ZULIA TRADER', imo_number: '9301190', company: 'Naviera Occidental', flag: 'Panamá', vessel_type: 'Oil Tanker', gross_tonnage: '18,500 GT', engine_power: '6,200 kW', rank_served: 'Segundo Ingeniero', start_date: '2022-03-01', end_date: '2024-11-10', months: 32.3, trading_area: 'Lago de Maracaibo - Aruba' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-08114', daysAgo(300), addDays(1000)],
        ['INEA-TIT', 'Título Primer Oficial de Máquinas', 'INEA', 'TIT-1OM-3301', daysAgo(300), addDays(1000)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2024-331', daysAgo(700), addDays(25)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-44109283', daysAgo(300), addDays(1100)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-44109', daysAgo(500), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-330', daysAgo(300), addDays(1000)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-330', daysAgo(300), addDays(1000)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-330', daysAgo(300), addDays(1000)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-330', daysAgo(300), addDays(1000)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-330', daysAgo(300), addDays(1000)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-330', daysAgo(300), addDays(1000)],
        ['OMI 2.03', 'Incendios Avanzado (OMI 2.03)', 'OMI/STCW', 'STCW-203-330', daysAgo(300), addDays(1000)],
        ['OMI 2.07', 'ERM (OMI 2.07)', 'OMI/STCW', 'STCW-ERM-330', daysAgo(300), addDays(1000)],
        ['OMI 1.01', 'Básico Tanqueros (OMI 1.01)', 'OMI/STCW', 'TANK-101-330', daysAgo(300), addDays(1000)],
        ['OMI 1.02', 'Avanzado Tanqueros Petroleros (OMI 1.02)', 'OMI/STCW', 'TANK-102-330', daysAgo(300), addDays(1000)],
      ],
    },
    {
      full_name: '2do Ing. Alejandro Javier Rivas',
      email: 'marino@avantebureau.com',
      phone: '+58 412 554 9087',
      nationality: 'Venezolana',
      home_port: 'La Guaira',
      date_of_birth: '1991-07-12',
      passport_number: 'VE-69201144',
      seamans_book_number: 'INEA-CM-11940',
      rank: 'Segundo Ingeniero',
      department: 'Máquinas',
      sector: 'merchant',
      vessel_types: ['Bulk Carrier', 'Oil Tanker', 'General Cargo', 'Ro-Ro'],
      english_level: 'C1',
      marlins_score: 90,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Segundo Ingeniero Naval egresado con honores de la Universidad Marítima del Caribe (UMC). Experiencia comprobada en generadores diésel Yanmar/Wärtsilä, purificadoras Alfa Laval y sistemas de propulsión.',
      education: [{ institution: 'Universidad Marítima del Caribe (UMC)', degree: 'Ingeniero Marítimo — Mención Instalaciones Marinas', year: '2014' }],
      skills: ['Generadores Auxiliares Yanmar / Wärtsilä', 'Purificadoras Alfa Laval', 'Sistemas Hidráulicos & Neumáticos', 'Gestión de Repuestos PMS (AMOS)', 'Operación de Tanqueros Petroleros'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'C1 — Avanzado (Marlins 90%)' }],
      references: [{ name: 'Jefe Máq. Carlos Mendoza', role: 'Jefe de Máquinas', company: 'AVANTE Bureau Shipping', phone: '+58 414 889 2210' }],
      avatar_initials: 'AR',
      sea_service: [
        { vessel_name: 'M/V ORINOCO AVANTE', imo_number: '9482710', company: 'AVANTE Bureau Shipping', flag: 'Panamá', vessel_type: 'Bulk Carrier', gross_tonnage: '32,400 GT', engine_power: '9,480 kW', rank_served: 'Segundo Ingeniero', start_date: '2024-03-01', end_date: '2025-11-01', months: 20.0, trading_area: 'Puerto Ordaz - Caribe - Brasil' },
        { vessel_name: 'M/T PARAGUANÁ I', imo_number: '9288412', company: 'Navegación Costera', flag: 'Venezuela', vessel_type: 'Oil Tanker', gross_tonnage: '19,200 GT', engine_power: '6,500 kW', rank_served: 'Tercer Ingeniero', start_date: '2021-09-01', end_date: '2023-10-15', months: 25.5, trading_area: 'Amuay - Carenero - El Guamache' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-11940', daysAgo(190), addDays(1200)],
        ['INEA-TIT', 'Título Segundo Ingeniero INEA', 'INEA', 'TIT-2I-7710', daysAgo(190), addDays(1200)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-771', daysAgo(60), addDays(660)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-69201144', daysAgo(300), addDays(1500)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-69201', daysAgo(400), addDays(2500)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-771', daysAgo(190), addDays(1200)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-771', daysAgo(190), addDays(1200)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-771', daysAgo(190), addDays(1200)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-771', daysAgo(190), addDays(1200)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-771', daysAgo(190), addDays(1200)],
        ['OMI 2.03', 'Incendios Avanzado (OMI 2.03)', 'OMI/STCW', 'STCW-203-771', daysAgo(190), addDays(1200)],
        ['OMI 2.07', 'Gestión de Recursos de Máquinas (OMI 2.07 / ERM)', 'OMI/STCW', 'STCW-ERM-771', daysAgo(190), addDays(1200)],
        ['OMI 1.01', 'Básico Buques Tanque (OMI 1.01)', 'OMI/STCW', 'TANK-101-771', daysAgo(190), addDays(1200)],
      ],
    },
    {
      full_name: 'ETO Gabriel Andrés Quintero',
      email: 'g.quintero@avantecrew.ve',
      phone: '+58 416 741 3390',
      nationality: 'Venezolana',
      home_port: 'Puerto Cabello',
      date_of_birth: '1990-09-25',
      passport_number: 'VE-73019284',
      seamans_book_number: 'INEA-CM-15402',
      rank: 'Oficial Electrotécnico (ETO)',
      department: 'Electrotecnia',
      sector: 'merchant',
      vessel_types: ['Tug / Offshore', 'Bulk Carrier', 'Ro-Ro'],
      english_level: 'B2',
      marlins_score: 86,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Oficial Electrotécnico (ETO) STCW III/6 con dominio en sistemas de alta tensión, PLC Siemens/Allen-Bradley, propulsión azimutal y radares/GMDSS.',
      education: [{ institution: 'Universidad Simón Bolívar / UMC (Nivelación STCW)', degree: 'Ingeniero Electrónico — Oficial Electrotécnico STCW III/6', year: '2015' }],
      skills: ['Alta Tensión Marina (High Voltage)', 'PLC Siemens S7 / SCADA', 'Propulsión Azimutal & DP', 'Mantenimiento Equipos Puente & GMDSS'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'B2 — Intermedio Alto (Marlins 86%)' }],
      references: [{ name: 'Cap. Nelson Tovar', role: 'Capitán AHTS', company: 'Offshore Paria', phone: '+58 412 440 8821' }],
      avatar_initials: 'GQ',
      sea_service: [
        { vessel_name: 'AHTS GUAYANA FORCE', imo_number: '9620418', company: 'AVANTE Bureau Shipping', flag: 'Venezuela', vessel_type: 'Tug / Offshore', gross_tonnage: '3,200 GT', engine_power: '6,400 kW', rank_served: 'Oficial Electrotécnico (ETO)', start_date: '2024-01-05', end_date: '2025-10-20', months: 21.5, trading_area: 'Guanta - Golfo de Paria' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-15402', daysAgo(400), addDays(1000)],
        ['INEA-TIT', 'Refrendo Oficial Electrotécnico STCW III/6', 'INEA', 'TIT-ETO-190', daysAgo(400), addDays(1000)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-190', daysAgo(150), addDays(550)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-73019284', daysAgo(1760), addDays(40)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-73019', daysAgo(400), addDays(2200)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-190', daysAgo(400), addDays(1000)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-190', daysAgo(400), addDays(1000)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-190', daysAgo(400), addDays(1000)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-190', daysAgo(400), addDays(1000)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-190', daysAgo(400), addDays(1000)],
        ['OMI 2.03', 'Incendios Avanzado (OMI 2.03)', 'OMI/STCW', 'STCW-203-190', daysAgo(400), addDays(1000)],
        ['OMI 2.07', 'ERM (OMI 2.07)', 'OMI/STCW', 'STCW-ERM-190', daysAgo(400), addDays(1000)],
      ],
    },
    {
      full_name: 'Contramaestre Víctor Manuel Cedeño',
      email: 'v.cedeno@avantecrew.ve',
      phone: '+58 426 991 0234',
      nationality: 'Venezolana',
      home_port: 'Puerto Ordaz (Orinoco)',
      date_of_birth: '1981-04-17',
      passport_number: 'VE-39102911',
      seamans_book_number: 'INEA-CM-05520',
      rank: 'Contramaestre (Bosun)',
      department: 'Cubierta',
      sector: 'merchant',
      vessel_types: ['Bulk Carrier', 'General Cargo', 'Tug / Offshore'],
      english_level: 'B1',
      marlins_score: 76,
      available_for_hire: 0,
      availability_status: 'onboard',
      summary: 'Contramaestre con 15 años de experiencia liderando cuadrillas de cubierta en maniobras de amarre, fondeo, mantenimiento de grúas de carga y pintura industrial.',
      education: [{ institution: 'Escuela Náutica / Centro de Formación INEA', degree: 'Certificación Contramaestre / Marinero de Primera STCW II/4 - II/5', year: '2010' }],
      skills: ['Maniobra de Amarre y Fondeo', 'Operación Grúas de Cubierta', 'Aparejos y Trincaje de Carga', 'Mantenimiento Cubierta y Bodegas'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'B1 — Operativo Marítimo' }],
      references: [{ name: 'Cap. Rafael Bolívar', role: 'Capitán de Altura', company: 'AVANTE Bureau Shipping', phone: '+58 412 884 1120' }],
      avatar_initials: 'VC',
      sea_service: [
        { vessel_name: 'M/V ORINOCO AVANTE', imo_number: '9482710', company: 'AVANTE Bureau Shipping', flag: 'Panamá', vessel_type: 'Bulk Carrier', gross_tonnage: '32,400 GT', engine_power: '9,480 kW', rank_served: 'Contramaestre (Bosun)', start_date: '2025-10-15', end_date: addDays(14), months: 5.0, trading_area: 'Puerto Ordaz - Caribe' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-05520', daysAgo(300), addDays(1100)],
        ['INEA-TIT', 'Refrendo Marinero de Primera II/5 INEA', 'INEA', 'TIT-BOS-520', daysAgo(300), addDays(1100)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-520', daysAgo(100), addDays(600)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-39102911', daysAgo(400), addDays(1200)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-39102', daysAgo(500), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-520', daysAgo(300), addDays(1100)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-520', daysAgo(300), addDays(1100)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-520', daysAgo(300), addDays(1100)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-520', daysAgo(300), addDays(1100)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-520', daysAgo(300), addDays(1100)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-520', daysAgo(300), addDays(1100)],
      ],
    },
    {
      full_name: 'Mot. 1ra Freddy Jesús Zambrano',
      email: 'f.zambrano@avantecrew.ve',
      phone: '+58 414 609 8812',
      nationality: 'Venezolana',
      home_port: 'Maracaibo',
      date_of_birth: '1987-12-04',
      passport_number: 'VE-49820112',
      seamans_book_number: 'INEA-CM-10482',
      rank: 'Motorista de Primera',
      department: 'Máquinas',
      sector: 'merchant',
      vessel_types: ['Tug / Offshore', 'Bulk Carrier', 'General Cargo'],
      english_level: 'A2',
      marlins_score: 68,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Motorista de Primera (Oiler / Motorman STCW III/4-III/5) con experiencia en remolcadores de puerto, AHTS y graneleros.',
      education: [{ institution: 'Centro de Capacitación Marítima INEA', degree: 'Motorista de Primera Clase III/5', year: '2013' }],
      skills: ['Guardia de Sala de Máquinas', 'Mantenimiento Bombas y Tuberías', 'Soldadura Eléctrica Básica', 'Toma de Sonda de Tanques'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'A2 — Técnico Básico' }],
      references: [{ name: '1er Of. Máq. José Villarroel', role: 'Primer Oficial de Máquinas', company: 'AVANTE Bureau Shipping', phone: '+58 414 662 4401' }],
      avatar_initials: 'FZ',
      sea_service: [
        { vessel_name: 'AHTS GUAYANA FORCE', imo_number: '9620418', company: 'AVANTE Bureau Shipping', flag: 'Venezuela', vessel_type: 'Tug / Offshore', gross_tonnage: '3,200 GT', engine_power: '6,400 kW', rank_served: 'Motorista de Primera', start_date: '2023-07-01', end_date: '2025-08-15', months: 25.5, trading_area: 'Maracaibo - Golfo de Paria' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-10482', daysAgo(400), addDays(900)],
        ['INEA-TIT', 'Refrendo Motorista de Primera III/5', 'INEA', 'TIT-MOT-482', daysAgo(400), addDays(900)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2023-482', daysAgo(760), daysAgo(15)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-49820112', daysAgo(300), addDays(1100)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-49820', daysAgo(400), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-482', daysAgo(400), addDays(900)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-482', daysAgo(400), addDays(900)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-482', daysAgo(400), addDays(900)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-482', daysAgo(400), addDays(900)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-482', daysAgo(400), addDays(900)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-482', daysAgo(400), addDays(900)],
      ],
    },
    {
      full_name: 'AB Darwin José Subero',
      email: 'd.subero@avantecrew.ve',
      phone: '+58 412 830 5519',
      nationality: 'Venezolana',
      home_port: 'Puerto La Cruz / Jose',
      date_of_birth: '1996-06-11',
      passport_number: 'VE-81029443',
      seamans_book_number: 'INEA-CM-17881',
      rank: 'Marinero de Guardia (AB)',
      department: 'Cubierta',
      sector: 'merchant',
      vessel_types: ['General Cargo', 'Ro-Ro', 'Bulk Carrier'],
      english_level: 'B1',
      marlins_score: 74,
      available_for_hire: 1,
      availability_status: 'available',
      summary: 'Marinero de Guardia (AB STCW II/4-II/5) ágil y disciplinado, entrenado en timonel de puerto, vigía nocturna y trincaje Ro-Ro.',
      education: [{ institution: 'Centro de Instrucción Marítima Oriente', degree: 'Marinero de Guardia de Puente (AB)', year: '2019' }],
      skills: ['Timonel (Helmsman)', 'Trincaje Ro-Ro y Contenedores', 'Vigilancia y Seguridad en Puerto', 'Mantenimiento General Cubierta'],
      languages: [{ language: 'Español', level: 'Nativo' }, { language: 'Inglés', level: 'B1 — Intermedio' }],
      references: [{ name: 'Contramaestre Víctor Cedeño', role: 'Contramaestre', company: 'AVANTE Bureau Shipping', phone: '+58 426 991 0234' }],
      avatar_initials: 'DS',
      sea_service: [
        { vessel_name: 'M/V PARIA EXPRESS', imo_number: '9418890', company: 'AVANTE Bureau Shipping', flag: 'Venezuela', vessel_type: 'Ro-Ro', gross_tonnage: '8,900 GT', engine_power: '5,100 kW', rank_served: 'Marinero de Guardia (AB)', start_date: '2024-04-01', end_date: '2025-10-01', months: 18.0, trading_area: 'La Guaira - Margarita' },
      ],
      docs: [
        ['INEA-CM', 'Cédula de Marino (Seaman’s Book)', 'INEA', 'CM-VE-17881', daysAgo(200), addDays(1100)],
        ['INEA-TIT', 'Refrendo Marinero de Guardia II/4 INEA', 'INEA', 'TIT-AB-881', daysAgo(200), addDays(1100)],
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-881', daysAgo(685), addDays(45)],
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-81029443', daysAgo(300), addDays(1300)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-81029', daysAgo(300), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-881', daysAgo(200), addDays(1100)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-881', daysAgo(200), addDays(1100)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-881', daysAgo(200), addDays(1100)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-881', daysAgo(200), addDays(1100)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-881', daysAgo(200), addDays(1100)],
      ],
    },
  ];

  const seafarers = [];
  const seaService = [];
  const documents = [];
  const seafarerIds = {};
  const ts = nowIso();

  for (const s of seafarersData) {
    const id = nextSeafarerId++;
    seafarerIds[s.email] = id;
    seafarers.push({
      id,
      full_name: s.full_name,
      email: s.email,
      phone: s.phone,
      nationality: s.nationality,
      home_port: s.home_port,
      date_of_birth: s.date_of_birth,
      passport_number: s.passport_number,
      seamans_book_number: s.seamans_book_number,
      rank: s.rank,
      department: s.department,
      sector: s.sector,
      vessel_types: s.vessel_types,
      english_level: s.english_level,
      marlins_score: s.marlins_score,
      available_for_hire: s.available_for_hire,
      availability_status: s.availability_status,
      summary: s.summary,
      education: s.education,
      skills: s.skills,
      languages: s.languages,
      references: s.references,
      avatar_initials: s.avatar_initials,
      created_at: ts,
      updated_at: ts,
    });

    for (const ss of s.sea_service) {
      seaService.push({
        id: nextSeaServiceId++,
        seafarer_id: id,
        vessel_name: ss.vessel_name,
        imo_number: ss.imo_number,
        company: ss.company,
        flag: ss.flag,
        vessel_type: ss.vessel_type,
        gross_tonnage: ss.gross_tonnage,
        engine_power: ss.engine_power,
        rank_served: ss.rank_served,
        start_date: ss.start_date,
        end_date: ss.end_date,
        months: ss.months,
        trading_area: ss.trading_area,
        notes: '',
      });
    }

    for (const d of s.docs) {
      documents.push({
        id: nextDocId++,
        seafarer_id: id,
        cert_code: d[0],
        doc_name: d[1],
        authority: d[2],
        doc_number: d[3],
        issue_date: d[4],
        expiry_date: d[5],
        notes: '',
        verified: 1,
      });
    }
  }

  const users = [
    {
      id: nextUserId++,
      full_name: 'Anajulia Herrera (Gerencia Crewing AVANTE)',
      email: 'reclutador@avantebureau.com',
      password: 'Avante2026!',
      role: 'recruiter',
      seafarer_id: null,
      created_at: ts,
    },
    {
      id: nextUserId++,
      full_name: '2do Ing. Alejandro Javier Rivas',
      email: 'marino@avantebureau.com',
      password: 'Avante2026!',
      role: 'seafarer',
      seafarer_id: seafarerIds['marino@avantebureau.com'],
      created_at: ts,
    },
  ];

  const vesselsRaw = [
    ['M/V ORINOCO AVANTE', '9482710', 'Panamá', 'Bulk Carrier', '56,800 DWT', '9,480 kW (MAN B&W)', 'Puerto Ordaz (Orinoco)', 'operational', addDays(14), 'Tráfico mineral de hierro y bauxita Canal del Orinoco - Atlántico'],
    ['M/T CARIBE VANGUARD', '9531842', 'Venezuela', 'Oil Tanker', '38,500 DWT', '7,800 kW (Wärtsilä)', 'Puerto La Cruz / Jose', 'operational', addDays(18), 'Transporte de crudo y productos refinados Terminal de Jose - Caribe'],
    ['M/V CACIQUE TORONOIMA', '9394125', 'Venezuela', 'General Cargo', '14,200 DWT', '4,200 kW (MaK)', 'Puerto Cabello', 'operational', addDays(29), 'Carga general y contenedores ruta nacional y Caribe Oriental'],
    ['AHTS GUAYANA FORCE', '9620418', 'Venezuela', 'Tug / Offshore', '3,800 DWT', '6,400 kW (Caterpillar)', 'Guanta / Paria', 'operational', addDays(22), 'Apoyo offshore, manejo de anclas y suministro en Golfo de Paria'],
    ['M/V PARIA EXPRESS', '9418890', 'Venezuela', 'Ro-Ro', '9,500 DWT', '5,100 kW (Wärtsilä)', 'La Guaira', 'operational', addDays(45), 'Transporte Ro-Ro carga rodada La Guaira - Guanta - Nueva Esparta'],
  ];

  const vessels = [];
  const vesselIds = {};
  for (const v of vesselsRaw) {
    const id = nextVesselId++;
    vesselIds[v[0]] = id;
    vessels.push({
      id,
      name: v[0],
      imo_number: v[1],
      flag: v[2],
      vessel_type: v[3],
      dwt: v[4],
      engine_power: v[5],
      port_of_operation: v[6],
      status: v[7],
      next_relief_date: v[8],
      notes: v[9],
      created_at: ts,
    });
  }

  const vesselAssignments = [
    {
      id: nextAssignId++,
      vessel_id: vesselIds['M/T CARIBE VANGUARD'],
      seafarer_id: seafarerIds['j.villarroel@avantecrew.ve'],
      rank_onboard: 'Primer Oficial de Máquinas',
      embark_date: daysAgo(140),
      disembark_date: addDays(18),
      active: 1,
      notes: 'Relevo programado en Terminal de Jose',
    },
    {
      id: nextAssignId++,
      vessel_id: vesselIds['M/V ORINOCO AVANTE'],
      seafarer_id: seafarerIds['v.cedeno@avantecrew.ve'],
      rank_onboard: 'Contramaestre (Bosun)',
      embark_date: daysAgo(135),
      disembark_date: addDays(14),
      active: 1,
      notes: 'Relevo programado en Puerto Ordaz (Muelle Palúa)',
    },
  ];

  const vacanciesData = [
    {
      title: 'Capitán de Altura — Granelero Canal del Orinoco',
      vessel_id: vesselIds['M/V ORINOCO AVANTE'],
      vessel_name: 'M/V ORINOCO AVANTE',
      vessel_type: 'Bulk Carrier',
      rank_required: 'Capitán de Altura',
      department: 'Cubierta',
      sector: 'merchant',
      contract_months: 4,
      salary_range: 'USD 7,800 – 8,600 / mes',
      embark_port: 'Puerto Ordaz (Orinoco)',
      urgency: 'critical',
      embark_date: addDays(10),
      min_sea_months: 24,
      min_english_level: 'B2',
      description: 'Relevo urgente de Capitán de Altura con experiencia demostrada en navegación fluvial-marítima por el Canal del Orinoco y maniobras en muelles de Guayana.',
      required_cert_codes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 1.23', 'OMI 2.03', 'OMI 1.30', 'GMDSS', 'ECDIS'],
    },
    {
      title: 'Primer Oficial de Navegación — Buque Tanque Petrolero',
      vessel_id: vesselIds['M/T CARIBE VANGUARD'],
      vessel_name: 'M/T CARIBE VANGUARD',
      vessel_type: 'Oil Tanker',
      rank_required: 'Primer Oficial de Navegación',
      department: 'Cubierta',
      sector: 'merchant',
      contract_months: 4,
      salary_range: 'USD 6,200 – 6,900 / mes',
      embark_port: 'Puerto La Cruz / Jose',
      urgency: 'urgent',
      embark_date: addDays(15),
      min_sea_months: 18,
      min_english_level: 'B2',
      description: 'Se requiere Primer Oficial de Navegación con refrendo avanzado en tanqueros petroleros (OMI 1.02) y experiencia en terminales de carga de crudo.',
      required_cert_codes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 1.01', 'OMI 1.02', 'OMI 1.30', 'GMDSS', 'ECDIS'],
    },
    {
      title: 'Jefe de Máquinas — Flota Granelera AVANTE',
      vessel_id: vesselIds['M/V ORINOCO AVANTE'],
      vessel_name: 'M/V ORINOCO AVANTE',
      vessel_type: 'Bulk Carrier',
      rank_required: 'Jefe de Máquinas',
      department: 'Máquinas',
      sector: 'merchant',
      contract_months: 4,
      salary_range: 'USD 7,500 – 8,300 / mes',
      embark_port: 'Puerto Ordaz (Orinoco)',
      urgency: 'urgent',
      embark_date: addDays(14),
      min_sea_months: 24,
      min_english_level: 'B2',
      description: 'Jefe de Máquinas para propulsión MAN B&W 9,480 kW. Liderazgo de guardia de máquinas y cumplimiento de inspecciones PSC / Clase.',
      required_cert_codes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 2.03', 'OMI 2.07', 'OMI 1.23'],
    },
    {
      title: 'Segundo Ingeniero — Rotación M/V Orinoco Avante',
      vessel_id: vesselIds['M/V ORINOCO AVANTE'],
      vessel_name: 'M/V ORINOCO AVANTE',
      vessel_type: 'Bulk Carrier',
      rank_required: 'Segundo Ingeniero',
      department: 'Máquinas',
      sector: 'merchant',
      contract_months: 4,
      salary_range: 'USD 4,900 – 5,500 / mes',
      embark_port: 'Puerto Ordaz (Orinoco)',
      urgency: 'normal',
      embark_date: addDays(22),
      min_sea_months: 12,
      min_english_level: 'B1',
      description: 'Segundo Ingeniero para mantenimiento de generadores auxiliares, purificadoras y bombas de lastre.',
      required_cert_codes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 2.03', 'OMI 2.07'],
    },
    {
      title: 'Oficial Electrotécnico (ETO) — Operaciones Offshore Paria',
      vessel_id: vesselIds['AHTS GUAYANA FORCE'],
      vessel_name: 'AHTS GUAYANA FORCE',
      vessel_type: 'Tug / Offshore',
      rank_required: 'Oficial Electrotécnico (ETO)',
      department: 'Electrotecnia',
      sector: 'merchant',
      contract_months: 3,
      salary_range: 'USD 4,600 – 5,200 / mes',
      embark_port: 'Guanta / Paria',
      urgency: 'urgent',
      embark_date: addDays(18),
      min_sea_months: 12,
      min_english_level: 'B2',
      description: 'Oficial Electrotécnico STCW III/6 para AHTS en Golfo de Paria. Experiencia en tableros de alta tensión y PLC.',
      required_cert_codes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 2.03', 'OMI 2.07'],
    },
    {
      title: 'Marinero de Guardia (AB) — Ruta Ro-Ro La Guaira / Margarita',
      vessel_id: vesselIds['M/V PARIA EXPRESS'],
      vessel_name: 'M/V PARIA EXPRESS',
      vessel_type: 'Ro-Ro',
      rank_required: 'Marinero de Guardia (AB)',
      department: 'Cubierta',
      sector: 'merchant',
      contract_months: 5,
      salary_range: 'USD 1,650 – 1,950 / mes',
      embark_port: 'La Guaira',
      urgency: 'normal',
      embark_date: addDays(28),
      min_sea_months: 12,
      min_english_level: 'B1',
      description: 'Marinero de Guardia con experiencia en rampa Ro-Ro, trincaje de vehículos y guardia de timón.',
      required_cert_codes: ['INEA-CM', 'INEA-TIT', 'INEA-MED', 'OMI 1.23'],
    },
  ];

  const vacancies = vacanciesData.map((v) => ({
    id: nextVacancyId++,
    ...v,
    status: 'open',
    created_at: ts,
  }));

  const pipelineApplications = [
    {
      id: nextPipeId++,
      vacancy_id: vacancies[0].id,
      seafarer_id: seafarerIds['r.bolivar@avantecrew.ve'],
      stage: 'terna_final',
      rating: 5,
      notes: 'Excelente historial en el Canal del Orinoco. 100% documentos vigentes.',
      cover_note: 'Disponible de inmediato para embarque en Puerto Ordaz.',
      interview_date: addDays(2),
      created_at: ts,
      updated_at: ts,
    },
    {
      id: nextPipeId++,
      vacancy_id: vacancies[1].id,
      seafarer_id: seafarerIds['v.marcano@avantecrew.ve'],
      stage: 'entrevista',
      rating: 5,
      notes: 'Cumple con OMI 1.01 y 1.02 avanzado petrolero. Entrevista técnica agendada.',
      cover_note: 'Amplia experiencia en Terminal de Jose.',
      interview_date: addDays(3),
      created_at: ts,
      updated_at: ts,
    },
    {
      id: nextPipeId++,
      vacancy_id: vacancies[2].id,
      seafarer_id: seafarerIds['c.mendoza@avantecrew.ve'],
      stage: 'revision_documental',
      rating: 5,
      notes: 'Validando refrendo MAN B&W y certificado médico INEA.',
      cover_note: 'Listo para relevo en M/V Orinoco Avante.',
      interview_date: '',
      created_at: ts,
      updated_at: ts,
    },
    {
      id: nextPipeId++,
      vacancy_id: vacancies[3].id,
      seafarer_id: seafarerIds['marino@avantebureau.com'],
      stage: 'postulado',
      rating: 4,
      notes: 'Postulación recibida desde Portal Marino.',
      cover_note: 'Conozco el buque M/V Orinoco Avante de mi embarque anterior.',
      interview_date: '',
      created_at: ts,
      updated_at: ts,
    },
    {
      id: nextPipeId++,
      vacancy_id: vacancies[4].id,
      seafarer_id: seafarerIds['g.quintero@avantecrew.ve'],
      stage: 'revision_documental',
      rating: 4,
      notes: 'Recordar renovación de pasaporte (vence en 40 días).',
      cover_note: 'Experiencia previa en AHTS Guayana Force.',
      interview_date: '',
      created_at: ts,
      updated_at: ts,
    },
    {
      id: nextPipeId++,
      vacancy_id: vacancies[5].id,
      seafarer_id: seafarerIds['d.subero@avantecrew.ve'],
      stage: 'embarcado',
      rating: 4,
      notes: 'Aprobado con compromiso de completar OMI 1.23 en próxima ventana.',
      cover_note: 'Disponible para ruta La Guaira - Margarita.',
      interview_date: daysAgo(3),
      created_at: ts,
      updated_at: ts,
    },
  ];

  const activityLogs = [
    { id: nextLogId++, action: 'seed', entity_type: 'system', entity_id: null, actor: 'AVANTE Core', summary: 'Plataforma AVANTE Crew inicializada con flota venezolana y matriz INEA/STCW.', created_at: ts },
    { id: nextLogId++, action: 'cast_net', entity_type: 'vacancy', entity_id: vacancies[0].id, actor: 'Anajulia Herrera', summary: 'Terna final conformada para Capitán de Altura en M/V ORINOCO AVANTE.', created_at: ts },
    { id: nextLogId++, action: 'compliance_alert', entity_type: 'seafarer', entity_id: seafarerIds['f.zambrano@avantecrew.ve'], actor: 'Monitor INEA', summary: 'Alerta: Certificado Médico INEA vencido para Mot. 1ra Freddy Zambrano.', created_at: ts },
    { id: nextLogId++, action: 'relief_schedule', entity_type: 'vessel', entity_id: vesselIds['M/V ORINOCO AVANTE'], actor: 'Operaciones Flota', summary: 'Relevo programado en Puerto Ordaz en 14 días.', created_at: ts },
  ];

  return {
    version: 1,
    nextIds: {
      catalog: nextCatalogId,
      rules: nextRuleId,
      seafarers: nextSeafarerId,
      seaService: nextSeaServiceId,
      documents: nextDocId,
      users: nextUserId,
      vessels: nextVesselId,
      vesselAssignments: nextAssignId,
      vacancies: nextVacancyId,
      pipelineApplications: nextPipeId,
      activityLogs: nextLogId,
    },
    requirementCatalog,
    requirementRules,
    seafarers,
    seaService,
    documents,
    users,
    vessels,
    vesselAssignments,
    vacancies,
    pipelineApplications,
    activityLogs,
  };
}

function isValidDbShape(db) {
  return (
    db &&
    typeof db === 'object' &&
    db.nextIds &&
    Array.isArray(db.seafarers) &&
    Array.isArray(db.users) &&
    Array.isArray(db.vessels) &&
    Array.isArray(db.vacancies) &&
    Array.isArray(db.requirementCatalog) &&
    Array.isArray(db.requirementRules) &&
    Array.isArray(db.documents) &&
    Array.isArray(db.seaService) &&
    Array.isArray(db.vesselAssignments) &&
    Array.isArray(db.pipelineApplications) &&
    Array.isArray(db.activityLogs)
  );
}

function loadDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidDbShape(parsed) && parsed.seafarers.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Corrupted JSON — auto-reset below
  }
  const fresh = createInitialDb();
  saveDb(fresh);
  return fresh;
}

function saveDb(db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors in constrained private browsing
  }
}

function logActivity(db, { action, entityType, entityId = null, actor = 'Sistema', summary }) {
  db.activityLogs.push({
    id: db.nextIds.activityLogs++,
    action,
    entity_type: entityType,
    entity_id: entityId,
    actor,
    summary,
    created_at: nowIso(),
  });
}

function getCurrentUser(db) {
  const token = localStorage.getItem('avante_token') || '';
  const payload = decodeToken(token);
  if (!payload) return null;
  const userRow = db.users.find((u) => Number(u.id) === Number(payload.sub));
  if (!userRow) return null;
  return {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    role: userRow.role,
    seafarerId: userRow.seafarer_id || null,
  };
}

function requireAuth(db) {
  const user = getCurrentUser(db);
  if (!user) {
    throw httpError(401, 'Autenticación requerida.');
  }
  return user;
}

function requireRole(user, ...roles) {
  if (!roles.includes(user.role)) {
    throw httpError(403, 'No tiene permisos para realizar esta acción.');
  }
}

function canEditSeafarer(user, seafarerId) {
  if (!user) return false;
  if (user.role === 'recruiter' || user.role === 'admin') return true;
  return user.role === 'seafarer' && Number(user.seafarerId) === Number(seafarerId);
}

function computeDaysRemaining(expiryDateStr) {
  if (!expiryDateStr) return null;
  const target = new Date(`${String(expiryDateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target.getTime() - todayUtc) / 86_400_000);
}

function getDocStatus(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) return 'missing';
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining <= EXPIRING_THRESHOLD_DAYS) return 'expiring';
  return 'valid';
}

function evaluateCompliance(db, seafarer, heldDocs = [], options = {}) {
  const { vesselType = null, requiredCertCodes = null } = options;
  const catalogRows = db.requirementCatalog;
  const catalogByCode = new Map(catalogRows.map((c) => [c.code, c]));

  const heldByCode = new Map();
  const evaluatedDocuments = heldDocs.map((doc) => {
    const daysRemaining = computeDaysRemaining(doc.expiry_date);
    const status = getDocStatus(daysRemaining);
    const enriched = {
      id: doc.id,
      certCode: doc.cert_code,
      docName: doc.doc_name,
      authority: doc.authority,
      docNumber: doc.doc_number || '',
      issueDate: doc.issue_date || '',
      expiryDate: doc.expiry_date,
      notes: doc.notes || '',
      verified: Boolean(doc.verified),
      daysRemaining,
      status,
    };
    const prev = heldByCode.get(doc.cert_code);
    if (!prev || (enriched.daysRemaining ?? -99999) > (prev.daysRemaining ?? -99999)) {
      heldByCode.set(doc.cert_code, enriched);
    }
    return enriched;
  });

  const requiredMap = new Map();
  for (const cat of catalogRows) {
    if (cat.mandatory_all) {
      requiredMap.set(cat.code, {
        certCode: cat.code,
        docName: cat.name_es,
        docNameEn: cat.name_en,
        authority: cat.authority,
        mandatory: true,
      });
    }
  }

  const rankRules = db.requirementRules.filter((r) => r.rank === seafarer.rank);
  for (const rule of rankRules) {
    if (!rule.mandatory) continue;
    const matchesVessel = rule.vessel_type === 'ALL' || (vesselType && rule.vessel_type === vesselType);
    if (matchesVessel) {
      const cat = catalogByCode.get(rule.cert_code);
      requiredMap.set(rule.cert_code, {
        certCode: rule.cert_code,
        docName: cat ? cat.name_es : rule.cert_code,
        docNameEn: cat ? cat.name_en : rule.cert_code,
        authority: rule.authority || cat?.authority || 'OMI/STCW',
        mandatory: true,
      });
    }
  }

  if (Array.isArray(requiredCertCodes)) {
    for (const code of requiredCertCodes) {
      if (!requiredMap.has(code)) {
        const cat = catalogByCode.get(code);
        requiredMap.set(code, {
          certCode: code,
          docName: cat ? cat.name_es : code,
          docNameEn: cat ? cat.name_en : code,
          authority: cat?.authority || 'OMI/STCW',
          mandatory: true,
        });
      }
    }
  }

  let valid = 0;
  let expiring = 0;
  let expired = 0;
  let missing = 0;
  const matrixChecks = [];
  const missingDocs = [];
  const expiringDocs = [];
  const expiredDocs = [];

  for (const req of requiredMap.values()) {
    const held = heldByCode.get(req.certCode);
    if (!held) {
      missing += 1;
      missingDocs.push({ certCode: req.certCode, docName: req.docName, authority: req.authority });
      matrixChecks.push({ ...req, status: 'missing', daysRemaining: null, expiryDate: null, docNumber: '' });
      continue;
    }

    if (held.status === 'expired') {
      expired += 1;
      expiredDocs.push({ certCode: req.certCode, docName: held.docName || req.docName, expiryDate: held.expiryDate, daysRemaining: held.daysRemaining });
    } else if (held.status === 'expiring') {
      expiring += 1;
      expiringDocs.push({ certCode: req.certCode, docName: held.docName || req.docName, expiryDate: held.expiryDate, daysRemaining: held.daysRemaining });
    } else {
      valid += 1;
    }

    matrixChecks.push({
      ...req,
      docName: held.docName || req.docName,
      status: held.status,
      daysRemaining: held.daysRemaining,
      expiryDate: held.expiryDate,
      docNumber: held.docNumber,
    });
  }

  for (const doc of evaluatedDocuments) {
    if (!requiredMap.has(doc.certCode)) {
      if (doc.status === 'expiring') {
        expiringDocs.push({ certCode: doc.certCode, docName: doc.docName, expiryDate: doc.expiryDate, daysRemaining: doc.daysRemaining });
      } else if (doc.status === 'expired') {
        expiredDocs.push({ certCode: doc.certCode, docName: doc.docName, expiryDate: doc.expiryDate, daysRemaining: doc.daysRemaining });
      }
    }
  }

  const totalRequired = requiredMap.size;
  const compliantCount = valid + expiring;
  const percent = totalRequired > 0 ? Math.round((compliantCount / totalRequired) * 100) : 100;
  const readyToBoard = expired === 0 && missing === 0;

  return {
    evaluatedDocuments,
    matrixChecks,
    missingDocs,
    expiringDocs,
    expiredDocs,
    complianceSummary: { valid, expiring, expired, missing, totalRequired, percent, readyToBoard },
  };
}

function formatSeaServiceRow(r) {
  return {
    id: r.id,
    seafarerId: r.seafarer_id,
    vesselName: r.vessel_name,
    imoNumber: r.imo_number || '',
    company: r.company || '',
    flag: r.flag || 'Venezuela',
    vesselType: r.vessel_type,
    grossTonnage: r.gross_tonnage || '',
    enginePower: r.engine_power || '',
    rankServed: r.rank_served,
    startDate: r.start_date,
    endDate: r.end_date,
    months: Number(r.months || 0),
    tradingArea: r.trading_area || '',
    notes: r.notes || '',
  };
}

function buildSeafarerProfile(db, row, { full = false } = {}) {
  const docs = db.documents
    .filter((d) => Number(d.seafarer_id) === Number(row.id))
    .slice()
    .sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date)));
  const seaServiceRows = db.seaService
    .filter((s) => Number(s.seafarer_id) === Number(row.id))
    .slice()
    .sort((a, b) => String(b.start_date).localeCompare(String(a.start_date)));

  const vesselTypes = Array.isArray(row.vessel_types) ? row.vessel_types : [];
  const compliance = evaluateCompliance(db, row, docs);
  const totalSeaMonths = Math.round(seaServiceRows.reduce((sum, s) => sum + Number(s.months || 0), 0) * 10) / 10;

  const base = {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone || '',
    nationality: row.nationality,
    homePort: row.home_port,
    dateOfBirth: row.date_of_birth || '',
    passportNumber: row.passport_number || '',
    seamansBookNumber: row.seamans_book_number || '',
    rank: row.rank,
    department: row.department,
    sector: row.sector,
    vesselTypes,
    englishLevel: row.english_level,
    marlinsScore: Number(row.marlins_score || 0),
    availableForHire: Boolean(row.available_for_hire),
    availabilityStatus: row.availability_status,
    summary: row.summary || '',
    avatarInitials:
      row.avatar_initials ||
      String(row.full_name || '')
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0].toUpperCase())
        .join(''),
    complianceSummary: compliance.complianceSummary,
    totalSeaMonths,
    contractsCount: seaServiceRows.length,
    documentsCount: docs.length,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (!full) return base;

  const activeAssign = db.vesselAssignments.find((va) => Number(va.seafarer_id) === Number(row.id) && va.active === 1);
  const assignVessel = activeAssign ? db.vessels.find((v) => Number(v.id) === Number(activeAssign.vessel_id)) : null;

  return {
    ...base,
    education: Array.isArray(row.education) ? row.education : [],
    skills: Array.isArray(row.skills) ? row.skills : [],
    languages: Array.isArray(row.languages) ? row.languages : [],
    references: Array.isArray(row.references) ? row.references : [],
    seaService: seaServiceRows.map(formatSeaServiceRow),
    documents: compliance.evaluatedDocuments,
    complianceMatrix: compliance.matrixChecks,
    missingDocs: compliance.missingDocs,
    expiringDocs: compliance.expiringDocs,
    expiredDocs: compliance.expiredDocs,
    currentAssignment:
      activeAssign && assignVessel
        ? {
            id: activeAssign.id,
            vesselId: activeAssign.vessel_id,
            vesselName: assignVessel.name,
            imoNumber: assignVessel.imo_number,
            vesselType: assignVessel.vessel_type,
            portOfOperation: assignVessel.port_of_operation,
            rankOnboard: activeAssign.rank_onboard,
            embarkDate: activeAssign.embark_date,
            disembarkDate: activeAssign.disembark_date,
            notes: activeAssign.notes || '',
          }
        : null,
  };
}

function computeRankScore(candidateRank, candidateDept, requiredRank, requiredDept) {
  if (candidateRank === requiredRank) return 25;
  for (const group of RANK_GROUPS) {
    const candIdx = group.indexOf(candidateRank);
    const reqIdx = group.indexOf(requiredRank);
    if (candIdx !== -1 && reqIdx !== -1) {
      return Math.abs(candIdx - reqIdx) === 1 ? 16 : 10;
    }
  }
  if (candidateDept && requiredDept && candidateDept === requiredDept) return 8;
  return 0;
}

function computePortProximityScore(homePort, embarkPort, availabilityStatus) {
  let score = 0;
  if (availabilityStatus === 'available') score += 6;
  else if (availabilityStatus === 'onboard') score += 2;
  const hp = (homePort || '').toLowerCase();
  const ep = (embarkPort || '').toLowerCase();
  if (hp && ep && (hp === ep || hp.includes(ep.split(' ')[0]) || ep.includes(hp.split(' ')[0]))) {
    score += 4;
  } else if (hp && ep) {
    score += 2;
  }
  return Math.min(10, score);
}

function buildWhatsappUrl(seafarer, vacancy) {
  const digits = String(seafarer.phone || '').replace(/\D/g, '');
  const phone = digits.length >= 10 ? digits : '584120000000';
  const text = [
    `Estimado(a) ${seafarer.full_name || seafarer.fullName},`,
    `Le saludamos desde *AVANTE Bureau Shipping Corporación, C.A.* (Go Avante Full Ahead).`,
    `Su perfil de *${seafarer.rank}* ha sido preseleccionado para la vacante *${vacancy.title}* a bordo del buque *${vacancy.vessel_name || vacancy.vesselName}* (${vacancy.vessel_type || vacancy.vesselType}), con embarque previsto en *${vacancy.embark_port || vacancy.embarkPort}*.`,
    `¿Podría confirmarnos su disponibilidad y vigencia de documentos INEA/STCW para coordinar entrevista?`,
  ].join(' ');
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

function scoreCandidateForVacancy(db, seafarerRow, vacancy) {
  const docs = db.documents.filter((d) => Number(d.seafarer_id) === Number(seafarerRow.id));
  const seaService = db.seaService.filter((s) => Number(s.seafarer_id) === Number(seafarerRow.id));
  const vesselTypes = Array.isArray(seafarerRow.vessel_types) ? seafarerRow.vessel_types : [];
  const requiredCertCodes = Array.isArray(vacancy.required_cert_codes) ? vacancy.required_cert_codes : [];

  const compliance = evaluateCompliance(
    db,
    { ...seafarerRow, rank: vacancy.rank_required },
    docs,
    { vesselType: vacancy.vessel_type, requiredCertCodes }
  );

  const rankScore = computeRankScore(seafarerRow.rank, seafarerRow.department, vacancy.rank_required, vacancy.department);

  const { valid, expiring, totalRequired } = compliance.complianceSummary;
  const weightedValid = valid + expiring * 0.85;
  const complianceScore = totalRequired > 0 ? Math.round((weightedValid / totalRequired) * 30 * 10) / 10 : 30;

  const hasSeaServiceOnType = seaService.some((s) => s.vessel_type === vacancy.vessel_type);
  const hasListedType = vesselTypes.includes(vacancy.vessel_type);
  let vesselTypeScore = 3;
  if (hasSeaServiceOnType) vesselTypeScore = 15;
  else if (hasListedType) vesselTypeScore = 11;
  else if (
    ['Bulk Carrier', 'General Cargo'].includes(vacancy.vessel_type) &&
    (vesselTypes.includes('Bulk Carrier') || vesselTypes.includes('General Cargo'))
  ) {
    vesselTypeScore = 8;
  }

  const totalSeaMonths = seaService.reduce((sum, s) => sum + Number(s.months || 0), 0);
  const minMonths = Math.max(1, Number(vacancy.min_sea_months || 12));
  const seaServiceScore = Math.round(Math.min(1, totalSeaMonths / minMonths) * 12 * 10) / 10;

  const candEng = ENGLISH_LEVELS[seafarerRow.english_level] || 2;
  const reqEng = ENGLISH_LEVELS[vacancy.min_english_level] || 3;
  const marlinsBonus = Number(seafarerRow.marlins_score || 0) >= 80 ? 1 : 0;
  let englishScore = 8;
  if (candEng < reqEng) {
    englishScore = Math.max(2, Math.round((candEng / reqEng) * 7));
  } else {
    englishScore = Math.min(8, 7 + marlinsBonus);
  }

  const availabilityScore = computePortProximityScore(seafarerRow.home_port, vacancy.embark_port, seafarerRow.availability_status);

  const matchScore = Math.min(
    100,
    Math.round(rankScore + complianceScore + vesselTypeScore + seaServiceScore + englishScore + availabilityScore)
  );

  return {
    seafarer: {
      id: seafarerRow.id,
      fullName: seafarerRow.full_name,
      email: seafarerRow.email,
      phone: seafarerRow.phone,
      nationality: seafarerRow.nationality,
      homePort: seafarerRow.home_port,
      rank: seafarerRow.rank,
      department: seafarerRow.department,
      sector: seafarerRow.sector,
      vesselTypes,
      englishLevel: seafarerRow.english_level,
      marlinsScore: seafarerRow.marlins_score,
      availableForHire: Boolean(seafarerRow.available_for_hire),
      availabilityStatus: seafarerRow.availability_status,
      avatarInitials: seafarerRow.avatar_initials,
      totalSeaMonths: Math.round(totalSeaMonths * 10) / 10,
      contractsCount: seaService.length,
    },
    matchScore,
    breakdown: {
      rankScore: Math.round(rankScore),
      complianceScore: Math.round(complianceScore),
      vesselTypeScore: Math.round(vesselTypeScore),
      seaServiceScore: Math.round(seaServiceScore),
      englishScore: Math.round(englishScore),
      availabilityScore: Math.round(availabilityScore),
    },
    complianceSummary: compliance.complianceSummary,
    missingDocs: compliance.missingDocs,
    expiringDocs: compliance.expiringDocs,
    expiredDocs: compliance.expiredDocs,
    whatsappUrl: buildWhatsappUrl(seafarerRow, vacancy),
  };
}

function formatVacancy(v) {
  return {
    id: v.id,
    title: v.title,
    vesselId: v.vessel_id,
    vesselName: v.vessel_name,
    vesselType: v.vessel_type,
    rankRequired: v.rank_required,
    department: v.department,
    sector: v.sector,
    contractMonths: v.contract_months,
    salaryRange: v.salary_range,
    embarkPort: v.embark_port,
    urgency: v.urgency,
    embarkDate: v.embark_date,
    minSeaMonths: v.min_sea_months,
    minEnglishLevel: v.min_english_level,
    description: v.description,
    requiredCertCodes: Array.isArray(v.required_cert_codes) ? v.required_cert_codes : [],
    status: v.status,
    createdAt: v.created_at,
  };
}

function formatVessel(db, v) {
  const assignments = db.vesselAssignments
    .filter((va) => Number(va.vessel_id) === Number(v.id) && va.active === 1)
    .slice()
    .sort((a, b) => String(a.disembark_date).localeCompare(String(b.disembark_date)));

  const onboardCrew = assignments
    .map((a) => {
      const sRow = db.seafarers.find((s) => Number(s.id) === Number(a.seafarer_id));
      if (!sRow) return null;
      const docs = db.documents.filter((d) => Number(d.seafarer_id) === Number(a.seafarer_id));
      const comp = evaluateCompliance(db, sRow, docs, { vesselType: v.vessel_type });
      return {
        assignmentId: a.id,
        seafarerId: a.seafarer_id,
        fullName: sRow.full_name,
        rankOnboard: a.rank_onboard,
        embarkDate: a.embark_date,
        disembarkDate: a.disembark_date,
        daysToDisembark: computeDaysRemaining(a.disembark_date),
        notes: a.notes || '',
        complianceSummary: comp.complianceSummary,
      };
    })
    .filter(Boolean);

  const earliestDisembark = onboardCrew
    .map((c) => c.daysToDisembark)
    .filter((d) => d !== null)
    .sort((a, b) => a - b)[0];

  const vesselDays = computeDaysRemaining(v.next_relief_date);
  const daysToRelief = earliestDisembark !== undefined ? earliestDisembark : vesselDays;

  const hasExpiredCrew = onboardCrew.some((c) => !c.complianceSummary.readyToBoard);
  const hasExpiringCrew = onboardCrew.some((c) => c.complianceSummary.expiring > 0);
  const readinessStatus = hasExpiredCrew
    ? 'alert'
    : hasExpiringCrew || (daysToRelief !== null && daysToRelief <= 21)
      ? 'relief_soon'
      : 'ready';

  return {
    id: v.id,
    name: v.name,
    imoNumber: v.imo_number,
    flag: v.flag,
    vesselType: v.vessel_type,
    dwt: v.dwt,
    enginePower: v.engine_power,
    portOfOperation: v.port_of_operation,
    status: v.status,
    nextReliefDate: v.next_relief_date,
    daysToRelief,
    readinessStatus,
    onboardCrew,
    notes: v.notes || '',
    createdAt: v.created_at,
  };
}

function enrichApplication(db, appRow) {
  const seafarerRow = db.seafarers.find((s) => Number(s.id) === Number(appRow.seafarer_id));
  const vacancyRow = db.vacancies.find((v) => Number(v.id) === Number(appRow.vacancy_id));
  const seafarer = seafarerRow ? buildSeafarerProfile(db, seafarerRow) : null;
  const scored = seafarerRow && vacancyRow ? scoreCandidateForVacancy(db, seafarerRow, vacancyRow) : null;

  return {
    id: appRow.id,
    vacancyId: appRow.vacancy_id,
    vacancyTitle: vacancyRow ? vacancyRow.title : 'Vacante eliminada',
    vesselName: vacancyRow ? vacancyRow.vessel_name : '',
    vesselType: vacancyRow ? vacancyRow.vessel_type : '',
    rankRequired: vacancyRow ? vacancyRow.rank_required : '',
    embarkPort: vacancyRow ? vacancyRow.embark_port : '',
    seafarerId: appRow.seafarer_id,
    seafarer,
    stage: appRow.stage,
    rating: Number(appRow.rating || 0),
    notes: appRow.notes || '',
    coverNote: appRow.cover_note || '',
    interviewDate: appRow.interview_date || '',
    matchScore: scored ? scored.matchScore : 0,
    complianceSummary: seafarer ? seafarer.complianceSummary : null,
    whatsappUrl: scored ? scored.whatsappUrl : '',
    createdAt: appRow.created_at,
    updatedAt: appRow.updated_at,
  };
}

// ---------- Maritime CV Parser (1:1 with server/services/cvParserService.js) ----------

const IMO_COURSE_RULES = [
  { code: 'INEA-CM', name: 'Cédula de Marino (Seaman’s Book)', authority: 'INEA', category: 'Identidad Marítima', patterns: [/c[eé]dula de marino/i, /seaman['’]?s?\s*book/i, /libreta de embarque/i, /inea-cm/i] },
  { code: 'INEA-TIT', name: 'Título / Refrendo de Competencia INEA', authority: 'INEA', category: 'Titulación', patterns: [/t[ií]tulo\s+(?:de\s+)?(?:capit[aá]n|jefe|primer|segundo|oficial|motorista|marinero|inea)/i, /refrendo\s+inea/i, /certificate of competency/i, /\bCOC\b/i, /stcw\s+(?:ii|iii)\/\d/i] },
  { code: 'INEA-MED', name: 'Certificado Médico Marítimo INEA', authority: 'INEA', category: 'Salud', patterns: [/certificado m[eé]dico mar[ií]timo/i, /examen m[eé]dico inea/i, /medical fitness/i, /mlc\s*2006\s*medical/i, /aptitud psicof[ií]sica/i] },
  { code: 'PASAPORTE', name: 'Pasaporte Vigente', authority: 'INEA', category: 'Viaje', patterns: [/pasaporte/i, /passport/i] },
  { code: 'FIEBRE-AMARILLA', name: 'Certificado Internacional Fiebre Amarilla', authority: 'INEA', category: 'Salud', patterns: [/fiebre amarilla/i, /yellow fever/i] },
  { code: 'OMI 1.13', name: 'Primeros Auxilios Básicos (OMI 1.13)', authority: 'OMI/STCW', category: 'STCW Básico', patterns: [/omi\s*1\.13/i, /imo\s*1\.13/i, /primeros auxilios b[aá]sicos/i, /elementary first aid/i] },
  { code: 'OMI 1.19', name: 'Suficiencia en Técnicas de Supervivencia Personal (OMI 1.19)', authority: 'OMI/STCW', category: 'STCW Básico', patterns: [/omi\s*1\.19/i, /imo\s*1\.19/i, /supervivencia personal/i, /personal survival techniques/i, /\bPST\b/i] },
  { code: 'OMI 1.20', name: 'Prevención y Lucha Contra Incendios (OMI 1.20)', authority: 'OMI/STCW', category: 'STCW Básico', patterns: [/omi\s*1\.20/i, /imo\s*1\.20/i, /(?:prevenci[oó]n y )?lucha contra incendios(?: b[aá]sic[ao])?/i, /fire prevention and fire fighting/i, /\bFPFF\b/i] },
  { code: 'OMI 1.21', name: 'Seguridad Personal y Responsabilidad Social (OMI 1.21)', authority: 'OMI/STCW', category: 'STCW Básico', patterns: [/omi\s*1\.21/i, /imo\s*1\.21/i, /seguridad personal y responsabilidad social/i, /personal safety and social responsibilities/i, /\bPSSR\b/i] },
  { code: 'OMI 1.38', name: 'Sensibilización sobre Protección Marítima (OMI 1.38)', authority: 'OMI/STCW', category: 'Protección PBIP', patterns: [/omi\s*1\.38/i, /imo\s*1\.38/i, /sensibilizaci[oó]n.*protecci[oó]n mar[ií]tima/i, /security awareness/i, /\bPSA\b/i] },
  { code: 'OMI 1.23', name: 'Embarcaciones de Supervivencia y Botes de Rescate (OMI 1.23)', authority: 'OMI/STCW', category: 'STCW Avanzado', patterns: [/omi\s*1\.23/i, /imo\s*1\.23/i, /embarcaciones de supervivencia/i, /botes de rescate(?! r[aá]pidos)/i, /proficiency in survival craft/i, /\bPSCRB\b/i] },
  { code: 'OMI 1.25', name: 'Botes de Rescate Rápidos (OMI 1.25)', authority: 'OMI/STCW', category: 'STCW Avanzado', patterns: [/omi\s*1\.25/i, /imo\s*1\.25/i, /botes de rescate r[aá]pidos/i, /fast rescue boats/i, /\bFRB\b/i] },
  { code: 'OMI 1.30', name: 'Oficial de Protección del Buque (OMI 1.30 / SSO)', authority: 'OMI/STCW', category: 'Protección PBIP', patterns: [/omi\s*1\.30/i, /imo\s*1\.30/i, /oficial de protecci[oó]n del buque/i, /ship security officer/i, /\bSSO\b/i] },
  { code: 'OMI 2.03', name: 'Lucha Contra Incendios Avanzado (OMI 2.03)', authority: 'OMI/STCW', category: 'STCW Avanzado', patterns: [/omi\s*2\.03/i, /imo\s*2\.03/i, /incendios avanzado/i, /advanced fire fighting/i, /\bAFF\b/i] },
  { code: 'OMI 2.07', name: 'Gestión de Recursos de Sala de Máquinas (OMI 2.07 / ERM)', authority: 'OMI/STCW', category: 'Especialización', patterns: [/omi\s*2\.07/i, /imo\s*2\.07/i, /recursos de (?:sala de )?m[aá]quinas/i, /engine room resource management/i, /\bERM\b/i] },
  { code: 'OMI 1.01', name: 'Formación Básica en Buques Tanque Petroleros/Quimiqueros (OMI 1.01)', authority: 'OMI/STCW', category: 'Tanqueros', patterns: [/omi\s*1\.01/i, /imo\s*1\.01/i, /b[aá]sic[ao].*(?:buques )?tanque/i, /basic oil and chemical tanker/i, /familiarizaci[oó]n.*tanquero/i] },
  { code: 'OMI 1.02', name: 'Formación Avanzada en Buques Tanque Petroleros (OMI 1.02)', authority: 'OMI/STCW', category: 'Tanqueros', patterns: [/omi\s*1\.02/i, /imo\s*1\.02/i, /avanzad[ao].*petrolero/i, /advanced oil tanker/i] },
  { code: 'OMI 1.03', name: 'Formación Avanzada en Buques Quimiqueros (OMI 1.03)', authority: 'OMI/STCW', category: 'Tanqueros', patterns: [/omi\s*1\.03/i, /imo\s*1\.03/i, /omi\s*1\.04/i, /avanzad[ao].*quimiquero/i, /advanced chemical tanker/i] },
  { code: 'OMI 1.05', name: 'Formación Avanzada en Buques Gaseros (OMI 1.05)', authority: 'OMI/STCW', category: 'Tanqueros', patterns: [/omi\s*1\.05/i, /imo\s*1\.05/i, /omi\s*1\.06/i, /gasero/i, /liquefied gas tanker/i, /\bLNG\b|\bLPG\b/i] },
  { code: 'GMDSS', name: 'Operador General GMDSS (SMSSM)', authority: 'OMI/STCW', category: 'Comunicaciones', patterns: [/\bGMDSS\b/i, /\bSMSSM\b/i, /operador general.*socorro/i, /\bGOC\b/i] },
  { code: 'ECDIS', name: 'Sistema de Cartas Electrónicas ECDIS (OMI 1.27)', authority: 'OMI/STCW', category: 'Navegación', patterns: [/\bECDIS\b/i, /omi\s*1\.27/i, /cartas electr[oó]nicas/i] },
  { code: 'MARLINS', name: 'Evaluación de Inglés Marítimo Marlins', authority: 'Empresa', category: 'Idiomas', patterns: [/marlins/i, /ingl[eé]s mar[ií]timo/i] },
];

const VESSEL_TYPE_RULES = [
  { standard: 'Oil Tanker', patterns: [/oil tanker/i, /buque tanque petrolero/i, /petrolero/i, /crude carrier/i, /aframax/i, /suezmax/i, /\bM\/T\b/i] },
  { standard: 'Chemical Tanker', patterns: [/chemical tanker/i, /quimiquero/i] },
  { standard: 'LPG/LNG Carrier', patterns: [/lpg/i, /lng/i, /gasero/i, /gas carrier/i] },
  { standard: 'Bulk Carrier', patterns: [/bulk carrier/i, /granelero/i, /mineralero/i, /panamax/i, /handymax/i] },
  { standard: 'Ro-Ro', patterns: [/ro-?ro/i, /ferry/i, /carga rodada/i, /car carrier/i] },
  { standard: 'Tug / Offshore', patterns: [/ahts/i, /offshore/i, /remolcador/i, /\btug\b/i, /psv/i, /supply vessel/i] },
  { standard: 'General Cargo', patterns: [/general cargo/i, /carga general/i, /multiprop[oó]sito/i, /multipurpose/i, /portacontenedores/i, /container/i] },
];

const RANK_RULES = [
  { standard: 'Capitán de Altura', department: 'Cubierta', patterns: [/capit[aá]n de altura/i, /\bmaster\b/i, /\bcaptain\b/i] },
  { standard: 'Primer Oficial de Navegación', department: 'Cubierta', patterns: [/primer oficial de navegaci[oó]n/i, /primer oficial de cubierta/i, /chief mate/i, /chief officer/i] },
  { standard: 'Segundo Oficial de Cubierta', department: 'Cubierta', patterns: [/segundo oficial de cubierta/i, /segundo oficial de navegaci[oó]n/i, /2nd officer/i, /second officer/i, /second mate/i] },
  { standard: 'Jefe de Máquinas', department: 'Máquinas', patterns: [/jefe de m[aá]quinas/i, /chief engineer/i] },
  { standard: 'Primer Oficial de Máquinas', department: 'Máquinas', patterns: [/primer oficial de m[aá]quinas/i, /1st assistant engineer/i, /first engineer/i] },
  { standard: 'Segundo Ingeniero', department: 'Máquinas', patterns: [/segundo ingeniero/i, /segundo oficial de m[aá]quinas/i, /2nd engineer/i, /second engineer/i] },
  { standard: 'Oficial Electrotécnico (ETO)', department: 'Electrotecnia', patterns: [/electrot[eé]cnico/i, /\bETO\b/, /electro-technical officer/i] },
  { standard: 'Contramaestre (Bosun)', department: 'Cubierta', patterns: [/contramaestre/i, /\bbosun\b/i, /boatswain/i] },
  { standard: 'Motorista de Primera', department: 'Máquinas', patterns: [/motorista/i, /\boiler\b/i, /\bmotorman\b/i] },
  { standard: 'Marinero de Guardia (AB)', department: 'Cubierta', patterns: [/marinero de guardia/i, /able seaman/i, /\bAB\b/] },
];

function standardizeVesselType(raw) {
  for (const rule of VESSEL_TYPE_RULES) {
    if (rule.patterns.some((p) => p.test(raw))) return rule.standard;
  }
  return 'Bulk Carrier';
}

function detectRankAndDepartment(text) {
  for (const rule of RANK_RULES) {
    if (rule.patterns.some((p) => p.test(text))) {
      return { rank: rule.standard, department: rule.department };
    }
  }
  return { rank: 'Segundo Oficial de Cubierta', department: 'Cubierta' };
}

function defaultFutureDate(months = 24) {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

function parseMaritimeText(rawText) {
  const text = String(rawText || '').replace(/\r/g, '');
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);

  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,4}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}/);

  let fullName = '';
  const nameLabel = text.match(/(?:nombre completo|full name|nombre|marino|seafarer)\s*[:\-]\s*([^\n]+)/i);
  if (nameLabel) {
    fullName = nameLabel[1].trim();
  } else if (lines.length > 0) {
    const candidate = lines.find(
      (l) =>
        !/^(curriculum|cv|resumen|avante|hoja de vida|maritime)/i.test(l) &&
        !l.includes('@') &&
        l.length >= 5 &&
        l.length <= 65
    );
    if (candidate) fullName = candidate;
  }

  const natMatch = text.match(/(?:nacionalidad|nationality)\s*[:\-]\s*([^\n,;]+)/i);
  const portMatch = text.match(/(?:puerto(?: base)?|home port|ciudad|city)\s*[:\-]\s*([^\n,;]+)/i);
  const almaMatch = text.match(/(?:universidad mar[ií]tima del caribe|UMC|escuela n[aá]utica|universidad[^.\n]*)/i);
  const { rank, department } = detectRankAndDepartment(text);

  const technicalTranslations = [];
  const documents = [];
  const seenCodes = new Set();

  for (const rule of IMO_COURSE_RULES) {
    for (const pat of rule.patterns) {
      const m = text.match(pat);
      if (m) {
        technicalTranslations.push({
          rawTerm: m[0].trim(),
          standardizedCode: rule.code,
          standardizedName: rule.name,
          category: rule.category,
          authority: rule.authority,
        });
        if (!seenCodes.has(rule.code)) {
          seenCodes.add(rule.code);
          const matchingLine = lines.find((l) => pat.test(l)) || '';
          const dateMatch = matchingLine.match(/\b(20\d{2}[-/]\d{2}[-/]\d{2})\b/);
          const expiryDate = dateMatch ? dateMatch[1].replace(/\//g, '-') : defaultFutureDate(36);
          documents.push({
            certCode: rule.code,
            docName: rule.name,
            authority: rule.authority,
            docNumber: `EXT-${rule.code.replace(/[^A-Z0-9]/gi, '')}`,
            expiryDate,
            verified: false,
          });
        }
        break;
      }
    }
  }

  const vesselTypesSet = new Set();
  for (const vt of VESSEL_TYPE_RULES) {
    if (vt.patterns.some((p) => p.test(text))) vesselTypesSet.add(vt.standard);
  }

  const seaService = [];
  const vesselLineRegex = /\b(?:M\/V|M\/T|AHTS|B\/T|B\/M|MV|MT)\s+[A-ZÁÉÍÓÚÑ0-9][A-Za-zÁÉÍÓÚÑ0-9\s\-]{2,35}/g;
  for (const line of lines) {
    const vMatch = line.match(vesselLineRegex);
    if (vMatch) {
      const vesselName = vMatch[0].trim();
      const imoMatch = line.match(/IMO\s*[:#]?\s*(\d{7})/i);
      const monthsMatch = line.match(/(\d+(?:\.\d+)?)\s*(?:meses|months|m\b)/i);
      const datesMatch = line.match(/(20\d{2}-\d{2}(?:-\d{2})?)\s*(?:a|to|-|–)\s*(20\d{2}-\d{2}(?:-\d{2})?)/i);
      const vesselType = standardizeVesselType(line);
      vesselTypesSet.add(vesselType);
      const lineRank = detectRankAndDepartment(line);
      seaService.push({
        vesselName,
        imoNumber: imoMatch ? imoMatch[1] : '',
        company: 'Armador / Naviera registrada en CV',
        flag: /panam[aá]/i.test(line) ? 'Panamá' : 'Venezuela',
        vesselType,
        grossTonnage: '',
        enginePower: '',
        rankServed: lineRank.rank || rank,
        startDate: datesMatch ? datesMatch[1] : '2023-01-01',
        endDate: datesMatch ? datesMatch[2] : '2024-12-01',
        months: monthsMatch ? Number(monthsMatch[1]) : 12,
        tradingArea: 'Caribe / Orinoco',
      });
    }
  }

  const languages = [];
  if (/espa[nñ]ol|spanish/i.test(text)) languages.push({ language: 'Español', level: 'Nativo' });
  const marlinsMatch = text.match(/marlins\s*[:\-]?\s*(\d{2,3})\s*%?/i);
  let englishLevel = 'B1';
  const marlinsScore = marlinsMatch ? Number(marlinsMatch[1]) : 78;
  if (/\bC2\b/i.test(text)) englishLevel = 'C2';
  else if (/\bC1\b|avanzado|fluent|advanced/i.test(text)) englishLevel = 'C1';
  else if (/\bB2\b|upper intermediate|intermedio alto/i.test(text)) englishLevel = 'B2';
  else if (/\bA2\b|b[aá]sico|basic/i.test(text)) englishLevel = 'A2';

  if (/ingl[eé]s|english/i.test(text) || marlinsMatch) {
    languages.push({
      language: 'Inglés',
      level: `${englishLevel}${marlinsMatch ? ` (Marlins ${marlinsScore}%)` : ''}`,
    });
  }

  const references = [];
  for (const line of lines) {
    if (/referencia|ref\.|cap\.|jefe|supt\./i.test(line) && /\+?\d[\d\s\-]{7,}/.test(line)) {
      const refPhone = line.match(/\+?\d[\d\s\-]{7,}/)[0].trim();
      references.push({
        name: line.replace(refPhone, '').replace(/referencia\s*[:\-]?/i, '').trim() || 'Referencia Marítima',
        role: 'Contacto Verificable',
        company: 'Industria Marítima',
        phone: refPhone,
      });
    }
  }

  const education = almaMatch ? [{ institution: almaMatch[0].trim(), degree: `Formación ${rank}`, year: '' }] : [];

  return {
    extracted: {
      fullName: fullName || 'Marino Postulante',
      email: emailMatch ? emailMatch[0] : '',
      phone: phoneMatch ? phoneMatch[0].trim() : '',
      nationality: natMatch ? natMatch[1].trim() : 'Venezolana',
      homePort: portMatch ? portMatch[1].trim() : 'Puerto Ordaz (Orinoco)',
      rank,
      department,
      englishLevel,
      marlinsScore,
      vesselTypes: Array.from(vesselTypesSet),
      education,
      seaService,
      documents,
      languages,
      references,
      summary: lines.slice(0, 4).join(' ').slice(0, 320),
    },
    technicalTranslations,
    stats: {
      contracts: seaService.length,
      documents: documents.length,
      languages: languages.length,
      references: references.length,
    },
  };
}

async function decompressBrowserStream(uint8Array, format) {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    writer.write(uint8Array);
    writer.close();
    const res = new Response(ds.readable);
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

function bytesToLatin1(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

function decodePdfLiteralString(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') { out += '\n'; i += 1; }
      else if (next === 'r') { out += '\r'; i += 1; }
      else if (next === 't') { out += '\t'; i += 1; }
      else if (next === '(' || next === ')' || next === '\\') { out += next; i += 1; }
      else if (/[0-7]/.test(next)) {
        const oct = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
        out += String.fromCharCode(parseInt(oct, 8));
        i += oct.length;
      } else {
        out += next;
        i += 1;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function extractOperatorsFromContentStream(streamText) {
  const chunks = [];
  const tokenRegex = /\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")|\[((?:[^\[\]]|\((?:\\.|[^\\()])*\))*)\]\s*TJ|\b(?:T\*|Td|TD)\b/g;
  let match;
  while ((match = tokenRegex.exec(streamText)) !== null) {
    if (match[1] !== undefined) {
      chunks.push(decodePdfLiteralString(match[1]));
    } else if (match[2] !== undefined) {
      const partRegex = /\(((?:\\.|[^\\()])*)\)/g;
      let pMatch;
      let line = '';
      while ((pMatch = partRegex.exec(match[2])) !== null) {
        line += decodePdfLiteralString(pMatch[1]);
      }
      if (line) chunks.push(line);
    } else {
      chunks.push('\n');
    }
  }
  return chunks.join(' ').replace(/ *\n */g, '\n');
}

async function extractTextFromBrowserPdf(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const rawLatin = bytesToLatin1(bytes);
  const extractedParts = [];
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  let match;
  while ((match = streamRegex.exec(rawLatin)) !== null) {
    const startIdx = match.index + match[0].indexOf(match[1]);
    const slice = bytes.slice(startIdx, startIdx + match[1].length);
    let content = '';
    const inflated = await decompressBrowserStream(slice, 'deflate');
    if (inflated) content = bytesToLatin1(inflated);
    else content = match[1];
    if (content.includes('Tj') || content.includes('TJ') || content.includes('BT')) {
      const text = extractOperatorsFromContentStream(content);
      if (text.trim()) extractedParts.push(text);
    }
  }

  let combined = extractedParts.join('\n').replace(/\s+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!combined || combined.length < 20) {
    const asciiRuns = rawLatin.match(/[A-Za-z0-9ÁÉÍÓÚÑáéíóúñ@.+:/,\- ]{6,}/g) || [];
    combined = asciiRuns
      .filter((s) => !/^(?:obj|endobj|stream|endstream|FlateDecode|Type|Font|Filter)/.test(s.trim()))
      .join('\n')
      .trim();
  }
  return combined;
}

async function extractTextFromBrowserDocx(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  // Scan ZIP Central Directory (PK\x01\x02) for word/document.xml
  for (let i = 0; i + 46 <= bytes.length; i += 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x01 && bytes[i + 3] === 0x02) {
      const method = view.getUint16(i + 10, true);
      const compSize = view.getUint32(i + 20, true);
      const nameLen = view.getUint16(i + 28, true);
      const extraLen = view.getUint16(i + 30, true);
      const commentLen = view.getUint16(i + 32, true);
      const localOffset = view.getUint32(i + 42, true);
      const entryName = new TextDecoder().decode(bytes.slice(i + 46, i + 46 + nameLen));
      if (entryName === 'word/document.xml' && localOffset + 30 <= bytes.length) {
        const lNameLen = view.getUint16(localOffset + 26, true);
        const lExtraLen = view.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + lNameLen + lExtraLen;
        const compBytes = bytes.slice(dataStart, dataStart + compSize);
        let xmlBytes = null;
        if (method === 0) xmlBytes = compBytes;
        else if (method === 8) xmlBytes = await decompressBrowserStream(compBytes, 'deflate-raw');
        if (xmlBytes) {
          const xml = new TextDecoder('utf-8').decode(xmlBytes);
          const withBreaks = xml
            .replace(/<w:br[^>]*\/>/g, '\n')
            .replace(/<\/w:p>/g, '\n')
            .replace(/<\/w:tr>/g, '\n')
            .replace(/<\/w:tc>/g, ' | ');
          return withBreaks
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/\r/g, '')
            .replace(/[ \t]+\n/g, '\n')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
        }
      }
      i += 45 + nameLen + extraLen + commentLen;
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes).replace(/[^\x20-\x7EÁÉÍÓÚÑáéíóúñ\n]/g, ' ').trim();
}

function normalizeEducation(edu) {
  if (edu && typeof edu === 'object' && !Array.isArray(edu)) return [edu];
  return Array.isArray(edu) ? edu : [];
}

function normalizeSeaServiceItem(s, fallbackRank) {
  const startDate = s.startDate || '2024-01-01';
  const endDate = s.endDate || '2024-12-01';
  const rankServed = s.rankServed || s.rank || fallbackRank || '';
  let months = Number(s.months || 0);
  if (!s.months && s.startDate && s.endDate) {
    const diffMs = new Date(s.endDate) - new Date(s.startDate);
    if (Number.isFinite(diffMs) && diffMs > 0) {
      months = Math.round((diffMs / (1000 * 60 * 60 * 24 * 30.4375)) * 10) / 10;
    }
  }
  return {
    vesselName: s.vesselName || 'Buque',
    imoNumber: s.imoNumber || '',
    company: s.company || '',
    flag: s.flag || 'Venezuela',
    vesselType: s.vesselType || 'Bulk Carrier',
    grossTonnage: s.grossTonnage || '',
    enginePower: s.enginePower || '',
    rankServed,
    startDate,
    endDate,
    months,
    tradingArea: s.tradingArea || '',
    notes: s.notes || '',
  };
}

function normalizeDocumentsList(docs, defaultVerified = 0) {
  const normalized = [];
  for (const d of docs) {
    if (!d || typeof d !== 'object') return { error: 'Cada elemento en documents debe ser un objeto.' };
    const certCode = String(d.certCode || d.code || '').trim();
    const rawName = String(d.docName || d.name || '').trim();
    const docNumber = String(d.docNumber ?? d.number ?? '');
    if (!certCode && !rawName && !docNumber.trim() && !d.issueDate && !d.expiryDate) continue;
    if (!certCode) return { error: 'Cada documento debe incluir un certCode válido.' };
    normalized.push({
      certCode,
      docName: (d.docName || d.name || certCode).trim(),
      authority: d.authority || 'INEA',
      docNumber,
      issueDate: d.issueDate || '',
      expiryDate: d.expiryDate || '2028-01-01',
      notes: d.notes || '',
      verified: d.verified !== undefined ? (d.verified ? 1 : 0) : defaultVerified,
    });
  }
  return { documents: normalized };
}

const pdfBlobUrlCache = new Map();

export const localApi = {
  // ---------- Auth ----------
  async login(body = {}) {
    const db = loadDb();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      throw httpError(400, 'Correo y contraseña requeridos.');
    }
    const userRow = db.users.find((u) => u.email.toLowerCase() === email);
    if (!userRow || userRow.password !== password) {
      throw httpError(401, 'Credenciales inválidas. Verifique correo y contraseña.');
    }
    const user = {
      id: userRow.id,
      fullName: userRow.full_name,
      email: userRow.email,
      role: userRow.role,
      seafarerId: userRow.seafarer_id || null,
    };
    const token = encodeToken({ sub: user.id, email: user.email, role: user.role, seafarerId: user.seafarerId });
    return { token, user, seafarerId: user.seafarerId };
  },

  async register(body = {}) {
    const db = loadDb();
    const {
      fullName = '',
      email = '',
      password = '',
      role = 'seafarer',
      nationality = 'Venezolana',
      rank = 'Segundo Oficial de Cubierta',
      department = 'Cubierta',
      sector = 'merchant',
      homePort = 'Puerto Ordaz (Orinoco)',
      phone = '',
      recruiterCode = '',
      jobTitle = '',
    } = body;

    if (String(fullName).trim().length < 2) {
      throw httpError(400, 'El nombre completo debe tener al menos 2 caracteres.');
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw httpError(400, 'El correo electrónico es inválido.');
    }
    if (String(password).length < 8) {
      throw httpError(400, 'La contraseña debe tener al menos 8 caracteres.');
    }
    if (!['seafarer', 'recruiter'].includes(role)) {
      throw httpError(400, 'Rol inválido.');
    }
    if (role === 'recruiter') {
      const code = String(recruiterCode || '').trim();
      if (!code || code !== AVANTE_RECRUITER_CODE) {
        throw httpError(403, 'Código de invitación corporativo AVANTE inválido o faltante.');
      }
    }

    const existingUser = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (existingUser) {
      throw httpError(409, 'Ya existe una cuenta registrada con ese correo electrónico.');
    }

    let seafarerId = null;
    if (role === 'seafarer') {
      const existingSeafarer = db.seafarers.find((s) => s.email.toLowerCase() === normalizedEmail);
      if (existingSeafarer) {
        seafarerId = existingSeafarer.id;
      } else {
        const initials = String(fullName)
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0].toUpperCase())
          .join('');
        seafarerId = db.nextIds.seafarers++;
        const ts = nowIso();
        db.seafarers.push({
          id: seafarerId,
          full_name: String(fullName).trim(),
          email: normalizedEmail,
          phone,
          nationality,
          home_port: homePort,
          date_of_birth: '',
          passport_number: '',
          seamans_book_number: '',
          rank,
          department,
          sector: sector === 'yacht' ? 'yacht' : 'merchant',
          vessel_types: [],
          english_level: 'B1',
          marlins_score: 75,
          available_for_hire: 1,
          availability_status: 'available',
          summary: '',
          education: [],
          skills: [],
          languages: [],
          references: [],
          avatar_initials: initials,
          created_at: ts,
          updated_at: ts,
        });
      }
    }

    const userId = db.nextIds.users++;
    const userRow = {
      id: userId,
      full_name: String(fullName).trim(),
      email: normalizedEmail,
      password: String(password),
      role,
      seafarer_id: seafarerId,
      created_at: nowIso(),
    };
    db.users.push(userRow);

    logActivity(db, {
      action: 'register',
      entityType: 'user',
      entityId: userId,
      actor: normalizedEmail,
      summary: `Nuevo registro (${role}): ${userRow.full_name}${jobTitle ? ` · ${String(jobTitle).trim()}` : ''}`,
    });
    saveDb(db);

    const user = {
      id: userRow.id,
      fullName: userRow.full_name,
      email: userRow.email,
      role: userRow.role,
      seafarerId,
    };
    const token = encodeToken({ sub: user.id, email: user.email, role: user.role, seafarerId });
    return { token, user, seafarerId };
  },

  async logout() {
    return { loggedOut: true };
  },

  async demoSession(role = 'recruiter') {
    if (!['recruiter', 'seafarer'].includes(role)) {
      throw httpError(400, 'Rol de demostración inválido.');
    }
    const db = loadDb();
    const targetEmail = role === 'recruiter' ? 'reclutador@avantebureau.com' : 'marino@avantebureau.com';
    let userRow = db.users.find((u) => u.email.toLowerCase() === targetEmail);
    if (!userRow) userRow = db.users.find((u) => u.role === role);
    if (!userRow) throw httpError(404, `No existe un usuario demo configurado para el rol ${role}.`);
    const user = {
      id: userRow.id,
      fullName: userRow.full_name,
      email: userRow.email,
      role: userRow.role,
      seafarerId: userRow.seafarer_id || null,
    };
    const token = encodeToken({ sub: user.id, email: user.email, role: user.role, seafarerId: user.seafarerId });
    return { token, user, seafarerId: user.seafarerId };
  },

  async me() {
    const db = loadDb();
    const user = requireAuth(db);
    let seafarer = null;
    if (user.seafarerId) {
      const sRow = db.seafarers.find((s) => Number(s.id) === Number(user.seafarerId));
      if (sRow) seafarer = buildSeafarerProfile(db, sRow, { full: true });
    }
    return { user, seafarerId: user.seafarerId || null, seafarer };
  },

  // ---------- Dashboard ----------
  async dashboardSummary() {
    const db = loadDb();
    const profiles = db.seafarers.map((r) => buildSeafarerProfile(db, r));
    let readyToBoardCount = 0;
    let availableCount = 0;
    let onboardCount = 0;
    let expiringDocsCount = 0;
    let expiredDocsCount = 0;

    for (const p of profiles) {
      if (p.complianceSummary.readyToBoard) readyToBoardCount += 1;
      if (p.availabilityStatus === 'available') availableCount += 1;
      if (p.availabilityStatus === 'onboard') onboardCount += 1;
      expiringDocsCount += p.complianceSummary.expiring;
      expiredDocsCount += p.complianceSummary.expired;
    }

    const activeVacancies = db.vacancies.filter((v) => v.status === 'open').length;
    const vesselsCount = db.vessels.length;

    const upcomingReliefs = db.vessels
      .slice()
      .sort((a, b) => String(a.next_relief_date).localeCompare(String(b.next_relief_date)))
      .map((v) => {
        const assign = db.vesselAssignments
          .filter((va) => Number(va.vessel_id) === Number(v.id) && va.active === 1)
          .sort((a, b) => String(a.disembark_date).localeCompare(String(b.disembark_date)))[0];
        const sRow = assign ? db.seafarers.find((s) => Number(s.id) === Number(assign.seafarer_id)) : null;
        const disembarkDate = assign?.disembark_date || null;
        const effectiveDate = disembarkDate || v.next_relief_date || null;
        if (!effectiveDate) return null;
        return {
          vesselId: v.id,
          vesselName: v.name,
          imoNumber: v.imo_number,
          vesselType: v.vessel_type,
          portOfOperation: v.port_of_operation,
          seafarerName: sRow?.full_name || null,
          rankOnboard: assign?.rank_onboard || null,
          disembarkDate,
          nextReliefDate: v.next_relief_date || effectiveDate,
          daysToRelief: computeDaysRemaining(effectiveDate),
        };
      })
      .filter(Boolean)
      .sort((a, b) => (a.daysToRelief ?? 999) - (b.daysToRelief ?? 999))
      .slice(0, 5);

    const pipelineCounts = {
      postulado: 0,
      revision_documental: 0,
      entrevista: 0,
      terna_final: 0,
      embarcado: 0,
      descartado: 0,
    };
    for (const app of db.pipelineApplications) {
      pipelineCounts[app.stage] = (pipelineCounts[app.stage] || 0) + 1;
    }

    const recentActivity = db.activityLogs
      .slice()
      .sort((a, b) => b.id - a.id)
      .slice(0, 10)
      .map((l) => ({
        id: l.id,
        action: l.action,
        entityType: l.entity_type,
        entityId: l.entity_id,
        actor: l.actor,
        summary: l.summary,
        createdAt: l.created_at,
      }));

    return {
      totalSeafarers: profiles.length,
      readyToBoardCount,
      availableCount,
      onboardCount,
      activeVacancies,
      expiringDocsCount,
      expiredDocsCount,
      vesselsCount,
      upcomingReliefs,
      recentActivity,
      pipelineCounts,
    };
  },

  // ---------- Crew ----------
  async listCrew(params = {}) {
    const db = loadDb();
    const { search = '', rank = '', department = '', vesselType = '', availability = '', compliance = '', port = '', sector = '' } = params;
    let rows = db.seafarers.slice();
    if (rank) rows = rows.filter((r) => r.rank === rank);
    if (department) rows = rows.filter((r) => r.department === department);
    if (availability) rows = rows.filter((r) => r.availability_status === availability);
    if (sector) rows = rows.filter((r) => r.sector === sector);
    if (port) rows = rows.filter((r) => String(r.home_port || '').toLowerCase().includes(String(port).toLowerCase()));
    if (search) {
      const q = String(search).toLowerCase();
      rows = rows.filter((r) =>
        [r.full_name, r.rank, r.email, r.home_port, r.summary].some((v) => String(v || '').toLowerCase().includes(q))
      );
    }

    let results = rows.sort((a, b) => a.id - b.id).map((r) => buildSeafarerProfile(db, r));
    if (vesselType) results = results.filter((p) => p.vesselTypes.includes(vesselType));
    if (compliance === 'ready') results = results.filter((p) => p.complianceSummary.readyToBoard && p.complianceSummary.expiring === 0);
    else if (compliance === 'warning') results = results.filter((p) => p.complianceSummary.readyToBoard && p.complianceSummary.expiring > 0);
    else if (compliance === 'incomplete') results = results.filter((p) => !p.complianceSummary.readyToBoard);
    return results;
  },

  async getCrew(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de marino inválido.');
    const db = loadDb();
    const row = db.seafarers.find((s) => Number(s.id) === numId);
    if (!row) throw httpError(404, 'Marino no encontrado.');
    return buildSeafarerProfile(db, row, { full: true });
  },

  async createCrew(body = {}) {
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');

    if (!body.fullName || String(body.fullName).trim().length < 2) throw httpError(400, 'Nombre inválido.');
    const normalizedEmail = String(body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw httpError(400, 'Correo inválido.');
    if (!body.rank || String(body.rank).trim().length < 2) throw httpError(400, 'Rango requerido.');

    if (db.seafarers.some((s) => s.email.toLowerCase() === normalizedEmail)) {
      throw httpError(409, 'Ya existe un perfil de marino registrado con ese correo.');
    }

    let normalizedDocs = null;
    if (Array.isArray(body.documents)) {
      const docRes = normalizeDocumentsList(body.documents, 0);
      if (docRes.error) throw httpError(400, docRes.error);
      normalizedDocs = docRes.documents;
    }

    const status = body.availabilityStatus || 'available';
    const available = body.availableForHire !== undefined ? (body.availableForHire ? 1 : 0) : status === 'available' ? 1 : 0;
    const initials = String(body.fullName).trim().split(/\s+/).slice(0, 2).map((p) => p[0].toUpperCase()).join('');
    const newId = db.nextIds.seafarers++;
    const ts = nowIso();

    const row = {
      id: newId,
      full_name: String(body.fullName).trim(),
      email: normalizedEmail,
      phone: body.phone || '',
      nationality: body.nationality || 'Venezolana',
      home_port: body.homePort || 'Puerto Ordaz (Orinoco)',
      date_of_birth: body.dateOfBirth || '',
      passport_number: body.passportNumber || '',
      seamans_book_number: body.seamansBookNumber || '',
      rank: String(body.rank).trim(),
      department: body.department || 'Cubierta',
      sector: body.sector === 'yacht' ? 'yacht' : 'merchant',
      vessel_types: Array.isArray(body.vesselTypes) ? body.vesselTypes : [],
      english_level: body.englishLevel || 'B1',
      marlins_score: Number(body.marlinsScore ?? 75),
      available_for_hire: available,
      availability_status: status,
      summary: body.summary || '',
      education: normalizeEducation(body.education),
      skills: Array.isArray(body.skills) ? body.skills : [],
      languages: Array.isArray(body.languages) ? body.languages : [],
      references: Array.isArray(body.references) ? body.references : [],
      avatar_initials: initials,
      created_at: ts,
      updated_at: ts,
    };
    db.seafarers.push(row);

    if (Array.isArray(body.seaService)) {
      for (const s of body.seaService) {
        const item = normalizeSeaServiceItem(s, body.rank);
        db.seaService.push({
          id: db.nextIds.seaService++,
          seafarer_id: newId,
          vessel_name: item.vesselName,
          imo_number: item.imoNumber,
          company: item.company,
          flag: item.flag,
          vessel_type: item.vesselType,
          gross_tonnage: item.grossTonnage,
          engine_power: item.enginePower,
          rank_served: item.rankServed,
          start_date: item.startDate,
          end_date: item.endDate,
          months: item.months,
          trading_area: item.tradingArea,
          notes: item.notes,
        });
      }
    }

    if (normalizedDocs) {
      for (const d of normalizedDocs) {
        db.documents.push({
          id: db.nextIds.documents++,
          seafarer_id: newId,
          cert_code: d.certCode,
          doc_name: d.docName,
          authority: d.authority,
          doc_number: d.docNumber,
          issue_date: d.issueDate,
          expiry_date: d.expiryDate,
          notes: d.notes,
          verified: d.verified,
        });
      }
    }

    logActivity(db, {
      action: 'create',
      entityType: 'seafarer',
      entityId: newId,
      actor: user.email,
      summary: `Nuevo marino incorporado: ${row.full_name} (${row.rank})`,
    });
    saveDb(db);
    return buildSeafarerProfile(db, row, { full: true });
  },

  async updateCrew(id, body = {}) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de marino inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    if (!canEditSeafarer(user, numId)) {
      throw httpError(403, 'No tiene permisos para editar el perfil de este marino.');
    }

    const existing = db.seafarers.find((s) => Number(s.id) === numId);
    if (!existing) throw httpError(404, 'Marino no encontrado.');

    if (body.email !== undefined) {
      const email = String(body.email).trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'El correo electrónico es inválido.');
      if (db.seafarers.some((s) => s.email.toLowerCase() === email && Number(s.id) !== numId)) {
        throw httpError(409, 'Ya existe otro marino registrado con ese correo electrónico.');
      }
      existing.email = email;
    }

    let normalizedDocs = null;
    if (Array.isArray(body.documents)) {
      const docRes = normalizeDocumentsList(body.documents, 1);
      if (docRes.error) throw httpError(400, docRes.error);
      normalizedDocs = docRes.documents;
    }

    if (body.fullName !== undefined) existing.full_name = body.fullName;
    if (body.phone !== undefined) existing.phone = body.phone;
    if (body.nationality !== undefined) existing.nationality = body.nationality;
    if (body.homePort !== undefined) existing.home_port = body.homePort;
    if (body.dateOfBirth !== undefined) existing.date_of_birth = body.dateOfBirth;
    if (body.passportNumber !== undefined) existing.passport_number = body.passportNumber;
    if (body.seamansBookNumber !== undefined) existing.seamans_book_number = body.seamansBookNumber;
    if (body.rank !== undefined) existing.rank = body.rank;
    if (body.department !== undefined) existing.department = body.department;
    if (body.sector !== undefined) existing.sector = body.sector;
    if (body.vesselTypes !== undefined) existing.vessel_types = body.vesselTypes;
    if (body.englishLevel !== undefined) existing.english_level = body.englishLevel;
    if (body.marlinsScore !== undefined) existing.marlins_score = Number(body.marlinsScore);
    if (body.availabilityStatus !== undefined) existing.availability_status = body.availabilityStatus;
    if (body.availableForHire !== undefined) existing.available_for_hire = body.availableForHire ? 1 : 0;
    if (body.summary !== undefined) existing.summary = body.summary;
    if (body.education !== undefined) existing.education = normalizeEducation(body.education);
    if (body.skills !== undefined) existing.skills = body.skills;
    if (body.languages !== undefined) existing.languages = body.languages;
    if (body.references !== undefined) existing.references = body.references;
    existing.updated_at = nowIso();

    if (Array.isArray(body.seaService)) {
      db.seaService = db.seaService.filter((s) => Number(s.seafarer_id) !== numId);
      for (const s of body.seaService) {
        const item = normalizeSeaServiceItem(s, existing.rank);
        db.seaService.push({
          id: db.nextIds.seaService++,
          seafarer_id: numId,
          vessel_name: item.vesselName,
          imo_number: item.imoNumber,
          company: item.company,
          flag: item.flag,
          vessel_type: item.vesselType,
          gross_tonnage: item.grossTonnage,
          engine_power: item.enginePower,
          rank_served: item.rankServed,
          start_date: item.startDate,
          end_date: item.endDate,
          months: item.months,
          trading_area: item.tradingArea,
          notes: item.notes,
        });
      }
    }

    if (normalizedDocs) {
      db.documents = db.documents.filter((d) => Number(d.seafarer_id) !== numId);
      for (const d of normalizedDocs) {
        db.documents.push({
          id: db.nextIds.documents++,
          seafarer_id: numId,
          cert_code: d.certCode,
          doc_name: d.docName,
          authority: d.authority,
          doc_number: d.docNumber,
          issue_date: d.issueDate,
          expiry_date: d.expiryDate,
          notes: d.notes,
          verified: d.verified,
        });
      }
    }

    logActivity(db, {
      action: 'update',
      entityType: 'seafarer',
      entityId: numId,
      actor: user.email,
      summary: `Perfil actualizado para ${existing.full_name}`,
    });
    saveDb(db);
    return buildSeafarerProfile(db, existing, { full: true });
  },

  async updateAvailability(id, body = {}) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de marino inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    if (!canEditSeafarer(user, numId)) {
      throw httpError(403, 'No tiene permisos para actualizar la disponibilidad de este marino.');
    }
    const existing = db.seafarers.find((s) => Number(s.id) === numId);
    if (!existing) throw httpError(404, 'Marino no encontrado.');

    const nextStatus =
      body.status ||
      (body.availableForHire === true ? 'available' : body.availableForHire === false ? 'unavailable' : existing.availability_status);
    const nextAvail =
      body.availableForHire !== undefined ? (body.availableForHire ? 1 : 0) : nextStatus === 'available' ? 1 : 0;

    existing.available_for_hire = nextAvail;
    existing.availability_status = nextStatus;
    existing.updated_at = nowIso();
    saveDb(db);
    return buildSeafarerProfile(db, existing);
  },

  async deleteCrew(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de marino inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const idx = db.seafarers.findIndex((s) => Number(s.id) === numId);
    if (idx === -1) throw httpError(404, 'Marino no encontrado.');
    const [removed] = db.seafarers.splice(idx, 1);
    db.documents = db.documents.filter((d) => Number(d.seafarer_id) !== numId);
    db.seaService = db.seaService.filter((s) => Number(s.seafarer_id) !== numId);
    db.vesselAssignments = db.vesselAssignments.filter((v) => Number(v.seafarer_id) !== numId);
    db.pipelineApplications = db.pipelineApplications.filter((p) => Number(p.seafarer_id) !== numId);
    logActivity(db, {
      action: 'delete',
      entityType: 'seafarer',
      entityId: numId,
      actor: user.email,
      summary: `Perfil eliminado: ${removed.full_name}`,
    });
    saveDb(db);
    return { deletedId: numId };
  },

  async parseCvFile(id, file) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de marino inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    if (!canEditSeafarer(user, numId)) throw httpError(403, 'No tiene permisos para analizar un CV en este perfil.');
    if (!db.seafarers.some((s) => Number(s.id) === numId)) throw httpError(404, 'Marino no encontrado.');
    if (!file) throw httpError(400, 'No se recibió archivo.');

    const name = String(file.name || '').toLowerCase();
    let text = '';
    if (name.endsWith('.txt') || file.type === 'text/plain') {
      text = await file.text();
    } else if (name.endsWith('.docx')) {
      text = await extractTextFromBrowserDocx(await file.arrayBuffer());
    } else if (name.endsWith('.pdf') || file.type === 'application/pdf') {
      text = await extractTextFromBrowserPdf(await file.arrayBuffer());
    } else {
      throw httpError(400, 'Formato de CV no soportado. Use PDF, DOCX o TXT.');
    }

    if (!text || !text.trim()) throw httpError(400, 'No se pudo extraer texto legible del CV enviado.');
    return parseMaritimeText(text);
  },

  async parseCvText(id, rawText) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de marino inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    if (!canEditSeafarer(user, numId)) throw httpError(403, 'No tiene permisos para analizar un CV en este perfil.');
    if (!db.seafarers.some((s) => Number(s.id) === numId)) throw httpError(404, 'Marino no encontrado.');
    if (!rawText || !String(rawText).trim()) throw httpError(400, 'No se pudo extraer texto legible del CV enviado.');
    return parseMaritimeText(rawText);
  },

  cvPdfUrl(id, lang = 'es') {
    const db = loadDb();
    const row = db.seafarers.find((s) => Number(s.id) === Number(id));
    if (!row) return '#';
    const dossier = buildSeafarerProfile(db, row, { full: true });
    const normLang = lang === 'en' ? 'en' : 'es';
    const blob = buildMaritimeCvPdfBlob(dossier, normLang);
    const cacheKey = `${row.id}:${normLang}`;
    const prevUrl = pdfBlobUrlCache.get(cacheKey);
    if (prevUrl) {
      try {
        URL.revokeObjectURL(prevUrl);
      } catch {
        // ignore
      }
    }
    const url = URL.createObjectURL(blob);
    pdfBlobUrlCache.set(cacheKey, url);
    return url;
  },

  // ---------- Vacancies & Cast a Net ----------
  async listVacancies(params = {}) {
    const db = loadDb();
    const { status = '', vesselType = '', rank = '', search = '', seafarerId = '' } = params;
    let rows = db.vacancies.slice();
    if (status) rows = rows.filter((v) => v.status === status);
    if (vesselType) rows = rows.filter((v) => v.vessel_type === vesselType);
    if (rank) rows = rows.filter((v) => v.rank_required === rank);
    if (search) {
      const q = String(search).toLowerCase();
      rows = rows.filter((v) =>
        [v.title, v.vessel_name, v.rank_required, v.embark_port].some((val) => String(val || '').toLowerCase().includes(q))
      );
    }

    const urgencyOrder = { critical: 1, urgent: 2, normal: 3 };
    rows.sort((a, b) => {
      const uDiff = (urgencyOrder[a.urgency] || 3) - (urgencyOrder[b.urgency] || 3);
      return uDiff !== 0 ? uDiff : b.id - a.id;
    });

    const seafarerRow = seafarerId ? db.seafarers.find((s) => Number(s.id) === Number(seafarerId)) : null;

    return rows.map((v) => {
      const formatted = formatVacancy(v);
      if (seafarerRow) {
        const scored = scoreCandidateForVacancy(db, seafarerRow, v);
        formatted.matchScore = scored.matchScore;
        formatted.missingDocs = scored.missingDocs;
      }
      return formatted;
    });
  },

  async createVacancy(body = {}) {
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    if (!body.title || String(body.title).trim().length < 3) throw httpError(400, 'Título de vacante requerido.');
    if (!body.vesselName || !body.vesselType || !body.rankRequired) throw httpError(400, 'Datos de buque y rango requeridos.');

    const created = {
      id: db.nextIds.vacancies++,
      title: String(body.title).trim(),
      vessel_id: body.vesselId ? Number(body.vesselId) : null,
      vessel_name: String(body.vesselName).trim(),
      vessel_type: String(body.vesselType).trim(),
      rank_required: String(body.rankRequired).trim(),
      department: body.department || 'Cubierta',
      sector: body.sector || 'merchant',
      contract_months: Number(body.contractMonths || 4),
      salary_range: body.salaryRange || 'A convenir según escala AVANTE',
      embark_port: body.embarkPort || 'Puerto Ordaz (Orinoco)',
      urgency: ['normal', 'urgent', 'critical'].includes(body.urgency) ? body.urgency : 'normal',
      embark_date: body.embarkDate || '',
      min_sea_months: Number(body.minSeaMonths ?? 12),
      min_english_level: body.minEnglishLevel || 'B1',
      description: body.description || '',
      required_cert_codes: Array.isArray(body.requiredCertCodes) ? body.requiredCertCodes : ['INEA-CM', 'INEA-TIT', 'INEA-MED'],
      status: body.status || 'open',
      created_at: nowIso(),
    };
    db.vacancies.push(created);

    logActivity(db, {
      action: 'create',
      entityType: 'vacancy',
      entityId: created.id,
      actor: user.email,
      summary: `Nueva vacante publicada: ${created.title} (${created.vessel_name})`,
    });
    saveDb(db);
    return formatVacancy(created);
  },

  async updateVacancy(id, body = {}) {
    const numId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const existing = db.vacancies.find((v) => Number(v.id) === numId);
    if (!existing) throw httpError(404, 'Vacante no encontrada.');

    if (body.title !== undefined) existing.title = body.title;
    if (body.vesselId !== undefined) existing.vessel_id = body.vesselId;
    if (body.vesselName !== undefined) existing.vessel_name = body.vesselName;
    if (body.vesselType !== undefined) existing.vessel_type = body.vesselType;
    if (body.rankRequired !== undefined) existing.rank_required = body.rankRequired;
    if (body.department !== undefined) existing.department = body.department;
    if (body.sector !== undefined) existing.sector = body.sector;
    if (body.contractMonths !== undefined) existing.contract_months = Number(body.contractMonths);
    if (body.salaryRange !== undefined) existing.salary_range = body.salaryRange;
    if (body.embarkPort !== undefined) existing.embark_port = body.embarkPort;
    if (body.urgency !== undefined) existing.urgency = body.urgency;
    if (body.embarkDate !== undefined) existing.embark_date = body.embarkDate;
    if (body.minSeaMonths !== undefined) existing.min_sea_months = Number(body.minSeaMonths);
    if (body.minEnglishLevel !== undefined) existing.min_english_level = body.minEnglishLevel;
    if (body.description !== undefined) existing.description = body.description;
    if (body.requiredCertCodes !== undefined) existing.required_cert_codes = body.requiredCertCodes;
    if (body.status !== undefined) existing.status = body.status;

    saveDb(db);
    return formatVacancy(existing);
  },

  async deleteVacancy(id) {
    const numId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const idx = db.vacancies.findIndex((v) => Number(v.id) === numId);
    if (idx === -1) throw httpError(404, 'Vacante no encontrada.');
    db.vacancies.splice(idx, 1);
    db.pipelineApplications = db.pipelineApplications.filter((p) => Number(p.vacancy_id) !== numId);
    saveDb(db);
    return { deletedId: numId };
  },

  async castNet(id) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de vacante inválido.');
    const db = loadDb();
    const vacancy = db.vacancies.find((v) => Number(v.id) === numId);
    if (!vacancy) throw httpError(404, 'Vacante no encontrada.');

    const scored = db.seafarers
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((s) => scoreCandidateForVacancy(db, s, vacancy));
    scored.sort((a, b) => {
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return (b.complianceSummary?.percent || 0) - (a.complianceSummary?.percent || 0);
    });
    return scored;
  },

  async applyVacancy(id, body = {}) {
    const vacancyId = Number(id);
    if (!Number.isInteger(vacancyId) || vacancyId <= 0) throw httpError(400, 'ID de vacante inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    const vacancy = db.vacancies.find((v) => Number(v.id) === vacancyId);
    if (!vacancy) throw httpError(404, 'Vacante no encontrada.');

    const requestedSeafarerId = body?.seafarerId;
    if (
      user.role === 'seafarer' &&
      requestedSeafarerId !== undefined &&
      requestedSeafarerId !== null &&
      String(requestedSeafarerId).trim() !== '' &&
      Number(requestedSeafarerId) !== Number(user.seafarerId)
    ) {
      throw httpError(403, 'No tiene permisos para postular a nombre de otro marino.');
    }

    const seafarerId = Number(user.role === 'seafarer' ? user.seafarerId : requestedSeafarerId || user.seafarerId);
    if (!Number.isInteger(seafarerId) || seafarerId <= 0) {
      throw httpError(400, 'Debe especificar un seafarerId válido para postularse.');
    }
    const seafarer = db.seafarers.find((s) => Number(s.id) === seafarerId);
    if (!seafarer) throw httpError(404, 'Marino no encontrado.');

    if (db.pipelineApplications.some((p) => Number(p.vacancy_id) === vacancyId && Number(p.seafarer_id) === seafarerId)) {
      throw httpError(409, 'Este marino ya está postulado en esta vacante.');
    }

    const ts = nowIso();
    const created = {
      id: db.nextIds.pipelineApplications++,
      vacancy_id: vacancyId,
      seafarer_id: seafarerId,
      stage: 'postulado',
      rating: 0,
      cover_note: body?.coverNote || '',
      notes: body?.notes || 'Postulación registrada en Portal Marino',
      interview_date: '',
      created_at: ts,
      updated_at: ts,
    };
    db.pipelineApplications.push(created);

    logActivity(db, {
      action: 'apply',
      entityType: 'pipeline',
      entityId: created.id,
      actor: user.email,
      summary: `${seafarer.full_name} se postuló a ${vacancy.title}`,
    });
    saveDb(db);

    return {
      id: created.id,
      vacancyId: created.vacancy_id,
      seafarerId: created.seafarer_id,
      stage: created.stage,
      coverNote: created.cover_note,
      createdAt: created.created_at,
    };
  },

  // ---------- Pipeline ----------
  async listPipeline(params = {}) {
    const db = loadDb();
    let rows = db.pipelineApplications.slice();
    if (params.vacancyId) {
      const vId = Number(params.vacancyId);
      if (!Number.isInteger(vId) || vId <= 0) throw httpError(400, 'vacancyId inválido.');
      rows = rows.filter((p) => Number(p.vacancy_id) === vId);
    }
    if (params.stage) rows = rows.filter((p) => p.stage === params.stage);

    rows.sort((a, b) => {
      const cmp = String(b.updated_at).localeCompare(String(a.updated_at));
      return cmp !== 0 ? cmp : b.id - a.id;
    });
    return rows.map((r) => enrichApplication(db, r));
  },

  async addToPipeline(body = {}) {
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');

    const vacancyId = Number(body.vacancyId);
    const seafarerId = Number(body.seafarerId);
    if (!Number.isInteger(vacancyId) || vacancyId <= 0 || !Number.isInteger(seafarerId) || seafarerId <= 0) {
      throw httpError(400, 'vacancyId y seafarerId deben ser identificadores numéricos válidos.');
    }
    const stage = body.stage || 'postulado';
    if (!PIPELINE_STAGES.includes(stage)) throw httpError(400, 'Etapa de pipeline inválida.');

    const vacancy = db.vacancies.find((v) => Number(v.id) === vacancyId);
    if (!vacancy) throw httpError(404, 'Vacante no encontrada.');
    const seafarer = db.seafarers.find((s) => Number(s.id) === seafarerId);
    if (!seafarer) throw httpError(404, 'Marino no encontrado.');

    const existing = db.pipelineApplications.find(
      (p) => Number(p.vacancy_id) === vacancyId && Number(p.seafarer_id) === seafarerId
    );
    if (existing) {
      existing.stage = stage;
      existing.notes = body.notes || existing.notes;
      existing.rating = Number(body.rating || existing.rating);
      existing.updated_at = nowIso();
      saveDb(db);
      return enrichApplication(db, existing);
    }

    const ts = nowIso();
    const created = {
      id: db.nextIds.pipelineApplications++,
      vacancy_id: vacancyId,
      seafarer_id: seafarerId,
      stage,
      rating: Number(body.rating || 0),
      notes: body.notes || '',
      cover_note: '',
      interview_date: '',
      created_at: ts,
      updated_at: ts,
    };
    db.pipelineApplications.push(created);

    logActivity(db, {
      action: 'shortlist',
      entityType: 'pipeline',
      entityId: created.id,
      actor: user.email,
      summary: `${seafarer.full_name} agregado al pipeline (${stage}) para ${vacancy.title}`,
    });
    saveDb(db);
    return enrichApplication(db, created);
  },

  async updatePipeline(id, body = {}) {
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) throw httpError(400, 'ID de aplicación inválido.');
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');

    const existing = db.pipelineApplications.find((p) => Number(p.id) === numId);
    if (!existing) throw httpError(404, 'Registro de pipeline no encontrado.');

    if (body.stage !== undefined) {
      if (!PIPELINE_STAGES.includes(body.stage)) throw httpError(400, 'Etapa inválida.');
      existing.stage = body.stage;
    }
    if (body.rating !== undefined) existing.rating = Number(body.rating);
    if (body.notes !== undefined) existing.notes = body.notes;
    if (body.interviewDate !== undefined) existing.interview_date = body.interviewDate;
    existing.updated_at = nowIso();

    logActivity(db, {
      action: 'stage_change',
      entityType: 'pipeline',
      entityId: numId,
      actor: user.email,
      summary: `Candidato movido a etapa '${existing.stage}'`,
    });
    saveDb(db);
    return enrichApplication(db, existing);
  },

  async deletePipeline(id) {
    const numId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const idx = db.pipelineApplications.findIndex((p) => Number(p.id) === numId);
    if (idx === -1) throw httpError(404, 'Registro no encontrado.');
    db.pipelineApplications.splice(idx, 1);
    saveDb(db);
    return { deletedId: numId };
  },

  async compareCandidates(body = {}) {
    const db = loadDb();
    const { seafarerIds, vacancyId = null } = body;
    if (!Array.isArray(seafarerIds) || seafarerIds.length === 0) {
      throw httpError(400, 'Debe seleccionar al menos un marino para comparar.');
    }
    const cleanIds = seafarerIds.map((id) => Number(id)).filter((n) => Number.isInteger(n) && n > 0);
    if (cleanIds.length === 0) throw httpError(400, 'IDs de marinos inválidos.');

    const vacancyRow = vacancyId ? db.vacancies.find((v) => Number(v.id) === Number(vacancyId)) : null;
    const candidates = [];
    for (const sId of cleanIds) {
      const sRow = db.seafarers.find((s) => Number(s.id) === sId);
      if (!sRow) continue;
      const dossier = buildSeafarerProfile(db, sRow, { full: true });
      const match = vacancyRow ? scoreCandidateForVacancy(db, sRow, vacancyRow) : null;
      candidates.push({
        id: dossier.id,
        fullName: dossier.fullName,
        rank: dossier.rank,
        department: dossier.department,
        homePort: dossier.homePort,
        nationality: dossier.nationality,
        availabilityStatus: dossier.availabilityStatus,
        englishLevel: dossier.englishLevel,
        marlinsScore: dossier.marlinsScore,
        totalSeaMonths: dossier.totalSeaMonths,
        contractsCount: dossier.contractsCount,
        vesselTypes: dossier.vesselTypes,
        skills: dossier.skills,
        languages: dossier.languages,
        complianceSummary: match ? match.complianceSummary : dossier.complianceSummary,
        missingDocs: match ? match.missingDocs : dossier.missingDocs,
        expiringDocs: match ? match.expiringDocs : dossier.expiringDocs,
        matchScore: match ? match.matchScore : null,
        breakdown: match ? match.breakdown : null,
        whatsappUrl: match ? match.whatsappUrl : null,
      });
    }

    return {
      vacancy: vacancyRow
        ? {
            id: vacancyRow.id,
            title: vacancyRow.title,
            vesselName: vacancyRow.vessel_name,
            vesselType: vacancyRow.vessel_type,
            rankRequired: vacancyRow.rank_required,
          }
        : null,
      candidates,
    };
  },

  // ---------- Fleet & Reliefs ----------
  async listVessels() {
    const db = loadDb();
    return db.vessels
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((v) => formatVessel(db, v));
  },

  async createVessel(body = {}) {
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    if (!body.name || String(body.name).trim().length < 2) throw httpError(400, 'Nombre de buque requerido.');
    const imo = String(body.imoNumber || '').trim();
    if (imo.length < 5) throw httpError(400, 'Número IMO inválido.');
    if (db.vessels.some((v) => v.imo_number === imo)) {
      throw httpError(409, 'Ya existe un buque registrado con ese número IMO.');
    }

    const created = {
      id: db.nextIds.vessels++,
      name: String(body.name).trim(),
      imo_number: imo,
      flag: body.flag || 'Venezuela',
      vessel_type: String(body.vesselType || 'Bulk Carrier').trim(),
      dwt: body.dwt || '',
      engine_power: body.enginePower || '',
      port_of_operation: body.portOfOperation || 'Puerto Ordaz (Orinoco)',
      status: ['operational', 'drydock', 'standby'].includes(body.status) ? body.status : 'operational',
      next_relief_date: body.nextReliefDate || '',
      notes: body.notes || '',
      created_at: nowIso(),
    };
    db.vessels.push(created);

    logActivity(db, {
      action: 'create',
      entityType: 'vessel',
      entityId: created.id,
      actor: user.email,
      summary: `Buque añadido a flota AVANTE: ${created.name} (IMO ${created.imo_number})`,
    });
    saveDb(db);
    return formatVessel(db, created);
  },

  async updateVessel(id, body = {}) {
    const numId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const existing = db.vessels.find((v) => Number(v.id) === numId);
    if (!existing) throw httpError(404, 'Buque no encontrado.');

    if (body.imoNumber !== undefined) {
      const nextImo = String(body.imoNumber).trim();
      if (nextImo.length < 5) throw httpError(400, 'El número IMO debe tener al menos 5 caracteres.');
      if (db.vessels.some((v) => v.imo_number === nextImo && Number(v.id) !== numId)) {
        throw httpError(409, 'Ya existe otro buque registrado con ese número IMO.');
      }
      existing.imo_number = nextImo;
    }

    if (body.name !== undefined) existing.name = body.name;
    if (body.flag !== undefined) existing.flag = body.flag;
    if (body.vesselType !== undefined) existing.vessel_type = body.vesselType;
    if (body.dwt !== undefined) existing.dwt = body.dwt;
    if (body.enginePower !== undefined) existing.engine_power = body.enginePower;
    if (body.portOfOperation !== undefined) existing.port_of_operation = body.portOfOperation;
    if (body.status !== undefined) existing.status = body.status;
    if (body.nextReliefDate !== undefined) existing.next_relief_date = body.nextReliefDate;
    if (body.notes !== undefined) existing.notes = body.notes;
    saveDb(db);
    return formatVessel(db, existing);
  },

  async assignCrewToVessel(id, body = {}) {
    const vesselId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const vessel = db.vessels.find((v) => Number(v.id) === vesselId);
    if (!vessel) throw httpError(404, 'Buque no encontrado.');

    const seafarerId = Number(body.seafarerId);
    if (!Number.isInteger(seafarerId) || seafarerId <= 0) throw httpError(400, 'seafarerId inválido.');
    const seafarer = db.seafarers.find((s) => Number(s.id) === seafarerId);
    if (!seafarer) throw httpError(404, 'Marino no encontrado.');

    const { rankOnboard, embarkDate, disembarkDate, notes = '' } = body;
    if (!rankOnboard || !embarkDate || !disembarkDate) throw httpError(400, 'Datos de embarque incompletos.');

    for (const va of db.vesselAssignments) {
      if (Number(va.seafarer_id) === seafarerId) va.active = 0;
    }
    db.vesselAssignments.push({
      id: db.nextIds.vesselAssignments++,
      vessel_id: vesselId,
      seafarer_id: seafarerId,
      rank_onboard: rankOnboard,
      embark_date: embarkDate,
      disembark_date: disembarkDate,
      active: 1,
      notes,
    });

    seafarer.availability_status = 'onboard';
    seafarer.available_for_hire = 0;
    seafarer.updated_at = nowIso();

    if (!vessel.next_relief_date || disembarkDate < vessel.next_relief_date) {
      vessel.next_relief_date = disembarkDate;
    }

    logActivity(db, {
      action: 'embark',
      entityType: 'vessel',
      entityId: vesselId,
      actor: user.email,
      summary: `${seafarer.full_name} embarcado en ${vessel.name} como ${rankOnboard}`,
    });
    saveDb(db);
    return formatVessel(db, vessel);
  },

  async createReliefVacancy(id, body = {}) {
    const vesselId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const vessel = db.vessels.find((v) => Number(v.id) === vesselId);
    if (!vessel) throw httpError(404, 'Buque no encontrado.');

    const activeCrew = db.vesselAssignments
      .filter((va) => Number(va.vessel_id) === vesselId && va.active === 1)
      .sort((a, b) => String(a.disembark_date).localeCompare(String(b.disembark_date)))[0];

    const rankRequired = body?.rankRequired || activeCrew?.rank_onboard || 'Primer Oficial de Navegación';
    const embarkDate = body?.embarkDate || activeCrew?.disembark_date || vessel.next_relief_date || addDays(14);
    const department = /máquinas|ingeniero|motorista/i.test(rankRequired)
      ? 'Máquinas'
      : /electrotécnico|eto/i.test(rankRequired)
        ? 'Electrotecnia'
        : 'Cubierta';

    const rules = db.requirementRules.filter(
      (r) => r.rank === rankRequired && (r.vessel_type === 'ALL' || r.vessel_type === vessel.vessel_type) && r.mandatory === 1
    );
    const uniqueCerts = Array.from(new Set(['INEA-CM', 'INEA-TIT', 'INEA-MED', ...rules.map((r) => r.cert_code)]));
    const title = body?.title || `Relevo Urgente: ${rankRequired} — ${vessel.name}`;

    const created = {
      id: db.nextIds.vacancies++,
      title,
      vessel_id: vessel.id,
      vessel_name: vessel.name,
      vessel_type: vessel.vessel_type,
      rank_required: rankRequired,
      department,
      sector: 'merchant',
      contract_months: Number(body?.contractMonths || 4),
      salary_range: body?.salaryRange || 'Según escala AVANTE Bureau Shipping',
      embark_port: vessel.port_of_operation,
      urgency: 'urgent',
      embark_date: embarkDate,
      min_sea_months: 12,
      min_english_level: 'B2',
      description: body?.description || `Vacante de relevo generada automáticamente desde Flota para ${vessel.name} (${vessel.port_of_operation}).`,
      required_cert_codes: uniqueCerts,
      status: 'open',
      created_at: nowIso(),
    };
    db.vacancies.push(created);

    logActivity(db, {
      action: 'relief_vacancy',
      entityType: 'vacancy',
      entityId: created.id,
      actor: user.email,
      summary: `Vacante de relevo urgente creada: ${title}`,
    });
    saveDb(db);

    return {
      id: created.id,
      title: created.title,
      vesselId: created.vessel_id,
      vesselName: created.vessel_name,
      vesselType: created.vessel_type,
      rankRequired: created.rank_required,
      department: created.department,
      embarkPort: created.embark_port,
      embarkDate: created.embark_date,
      urgency: created.urgency,
      requiredCertCodes: uniqueCerts,
      status: created.status,
    };
  },

  // ---------- INEA & STCW Matrix ----------
  async getMatrix() {
    const db = loadDb();
    const catByCode = new Map(db.requirementCatalog.map((c) => [c.code, c]));

    const catalog = db.requirementCatalog
      .slice()
      .sort((a, b) => {
        if (b.mandatory_all !== a.mandatory_all) return b.mandatory_all - a.mandatory_all;
        const cCmp = String(a.category).localeCompare(String(b.category));
        return cCmp !== 0 ? cCmp : String(a.code).localeCompare(String(b.code));
      })
      .map((c) => ({
        id: c.id,
        code: c.code,
        nameEs: c.name_es,
        nameEn: c.name_en,
        category: c.category,
        defaultValidityMonths: c.default_validity_months,
        authority: c.authority,
        mandatoryAll: Boolean(c.mandatory_all),
        notes: c.notes || '',
      }));

    const rules = db.requirementRules
      .slice()
      .sort((a, b) => {
        const rCmp = String(a.rank).localeCompare(String(b.rank));
        if (rCmp !== 0) return rCmp;
        const vCmp = String(a.vessel_type).localeCompare(String(b.vessel_type));
        return vCmp !== 0 ? vCmp : String(a.cert_code).localeCompare(String(b.cert_code));
      })
      .map((r) => {
        const c = catByCode.get(r.cert_code);
        return {
          id: r.id,
          rank: r.rank,
          vesselType: r.vessel_type,
          certCode: r.cert_code,
          certNameEs: c ? c.name_es : r.cert_code,
          certNameEn: c ? c.name_en : r.cert_code,
          category: c ? c.category : 'STCW',
          mandatory: Boolean(r.mandatory),
          validityMonths: r.validity_months,
          authority: r.authority,
        };
      });

    const groupedByRank = {};
    for (const rule of rules) {
      if (!groupedByRank[rule.rank]) groupedByRank[rule.rank] = {};
      if (!groupedByRank[rule.rank][rule.vesselType]) groupedByRank[rule.rank][rule.vesselType] = [];
      groupedByRank[rule.rank][rule.vesselType].push(rule);
    }

    return { catalog, rules, groupedByRank, ineaReference: INEA_REFERENCE };
  },

  async saveMatrixRule(body = {}) {
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');

    const { rank, vesselType = 'ALL', certCode, mandatory = true, validityMonths = 60, authority = 'OMI/STCW' } = body;
    if (!rank || !certCode) throw httpError(400, 'Rango y código de certificado requeridos.');

    const cat = db.requirementCatalog.find((c) => c.code === certCode);
    if (!cat) throw httpError(404, `El código de certificado '${certCode}' no existe en el catálogo.`);

    let rule = db.requirementRules.find(
      (r) => r.rank === rank && r.vessel_type === vesselType && r.cert_code === certCode
    );
    if (rule) {
      rule.mandatory = mandatory ? 1 : 0;
      rule.validity_months = Number(validityMonths || cat.default_validity_months);
      rule.authority = authority || cat.authority;
    } else {
      rule = {
        id: db.nextIds.rules++,
        rank,
        vessel_type: vesselType,
        cert_code: certCode,
        mandatory: mandatory ? 1 : 0,
        validity_months: Number(validityMonths || cat.default_validity_months),
        authority: authority || cat.authority,
      };
      db.requirementRules.push(rule);
    }

    logActivity(db, {
      action: 'matrix_rule',
      entityType: 'matrix',
      entityId: rule.id,
      actor: user.email,
      summary: `Regla actualizada: ${rank} (${vesselType}) requiere ${certCode}`,
    });
    saveDb(db);

    return {
      id: rule.id,
      rank: rule.rank,
      vesselType: rule.vessel_type,
      certCode: rule.cert_code,
      certNameEs: cat.name_es,
      certNameEn: cat.name_en,
      mandatory: Boolean(rule.mandatory),
      validityMonths: rule.validity_months,
      authority: rule.authority,
    };
  },

  async deleteMatrixRule(id) {
    const numId = Number(id);
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    const idx = db.requirementRules.findIndex((r) => Number(r.id) === numId);
    if (idx === -1) throw httpError(404, 'Regla no encontrada.');
    db.requirementRules.splice(idx, 1);
    saveDb(db);
    return { deletedId: numId };
  },

  async createCatalogCert(body = {}) {
    const db = loadDb();
    const user = requireAuth(db);
    requireRole(user, 'recruiter', 'admin');
    if (!body.code || !body.nameEs || !body.nameEn) throw httpError(400, 'Código y nombres requeridos.');
    const code = String(body.code).trim().toUpperCase();
    if (db.requirementCatalog.some((c) => c.code === code)) {
      throw httpError(409, `El código '${code}' ya existe en el catálogo INEA/STCW.`);
    }

    const created = {
      id: db.nextIds.catalog++,
      code,
      name_es: String(body.nameEs).trim(),
      name_en: String(body.nameEn).trim(),
      category: body.category || 'STCW',
      default_validity_months: Number(body.defaultValidityMonths || 60),
      authority: body.authority || 'OMI/STCW',
      mandatory_all: body.mandatoryAll ? 1 : 0,
      notes: body.notes || '',
    };
    db.requirementCatalog.push(created);
    saveDb(db);

    return {
      id: created.id,
      code: created.code,
      nameEs: created.name_es,
      nameEn: created.name_en,
      category: created.category,
      defaultValidityMonths: created.default_validity_months,
      authority: created.authority,
      mandatoryAll: Boolean(created.mandatory_all),
      notes: created.notes,
    };
  },
};
