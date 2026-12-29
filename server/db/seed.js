import { fileURLToPath } from 'node:url';
import { hashPassword } from '../utils/crypto.js';

function addDays(daysFromNow) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

function daysAgo(days) {
  return addDays(-days);
}

/**
 * Seed the AVANTE Crew database with realistic Venezuelan maritime data.
 * Safe & idempotent: skips if seafarers already exist unless force=true.
 */
export function seedDatabase(db, { force = false } = {}) {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM seafarers').get();
  if (!force && existing && existing.count > 0) {
    return { seeded: false, reason: 'already_populated' };
  }

  if (force) {
    db.exec(`
      DELETE FROM activity_logs;
      DELETE FROM pipeline_applications;
      DELETE FROM vacancies;
      DELETE FROM vessel_assignments;
      DELETE FROM vessels;
      DELETE FROM documents;
      DELETE FROM sea_service;
      DELETE FROM requirement_rules;
      DELETE FROM requirement_catalog;
      DELETE FROM users;
      DELETE FROM seafarers;
    `);
  }

  // 1. Catalog of INEA & OMI/STCW Documents & Certificates
  const catalog = [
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

  const insertCatalog = db.prepare(`
    INSERT INTO requirement_catalog (code, name_es, name_en, category, default_validity_months, authority, mandatory_all, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of catalog) {
    insertCatalog.run(...item);
  }

  // 2. Requirement Rules by Rank & Vessel Type
  const rules = [
    // General Deck Officers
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

    // Engine Officers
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

    // Ratings
    ['Contramaestre (Bosun)', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Motorista de Primera', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],
    ['Marinero de Guardia (AB)', 'ALL', 'OMI 1.23', 1, 60, 'OMI/STCW'],

    // Vessel-Type Specific Rules (Oil Tanker & Offshore)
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

  const insertRule = db.prepare(`
    INSERT INTO requirement_rules (rank, vessel_type, cert_code, mandatory, validity_months, authority)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const r of rules) {
    insertRule.run(...r);
  }

  // 3. 10 Venezuelan Seafarers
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
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2024-119', daysAgo(690), addDays(35)], // Expiring soon (35 days)!
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-61920411', daysAgo(300), addDays(1400)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-61920', daysAgo(400), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-812', daysAgo(400), addDays(1000)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-812', daysAgo(400), addDays(1000)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-812', daysAgo(400), addDays(1000)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-812', daysAgo(400), addDays(1000)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-812', daysAgo(400), addDays(1000)],
        ['OMI 1.23', 'Embarcaciones de Supervivencia (OMI 1.23)', 'OMI/STCW', 'STCW-123-812', daysAgo(400), addDays(1000)],
        ['GMDSS', 'Operador General GMDSS', 'OMI/STCW', 'GMDSS-812', daysAgo(1780), addDays(42)], // Expiring soon (42 days)!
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
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2024-331', daysAgo(700), addDays(25)], // Expiring soon (25 days)!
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
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-73019284', daysAgo(1760), addDays(40)], // Expiring soon (40 days)!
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
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2023-482', daysAgo(760), daysAgo(15)], // EXPIRED 15 days ago!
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
        ['INEA-MED', 'Certificado Médico Marítimo INEA', 'INEA', 'MED-2025-881', daysAgo(685), addDays(45)], // Expiring soon (45 days)!
        ['PASAPORTE', 'Pasaporte Vigente', 'SAIME', 'P-81029443', daysAgo(300), addDays(1300)],
        ['FIEBRE-AMARILLA', 'Certificado Fiebre Amarilla', 'MPPS', 'FA-81029', daysAgo(300), addDays(2000)],
        ['OMI 1.13', 'Primeros Auxilios Básicos (OMI 1.13)', 'OMI/STCW', 'STCW-113-881', daysAgo(200), addDays(1100)],
        ['OMI 1.19', 'Supervivencia Personal (OMI 1.19)', 'OMI/STCW', 'STCW-119-881', daysAgo(200), addDays(1100)],
        ['OMI 1.20', 'Lucha Contra Incendios (OMI 1.20)', 'OMI/STCW', 'STCW-120-881', daysAgo(200), addDays(1100)],
        ['OMI 1.21', 'Seguridad Personal (OMI 1.21)', 'OMI/STCW', 'STCW-121-881', daysAgo(200), addDays(1100)],
        ['OMI 1.38', 'Protección Marítima (OMI 1.38)', 'OMI/STCW', 'STCW-138-881', daysAgo(200), addDays(1100)],
        // Intentionally missing OMI 1.23 (Survival Craft) so missingDocs & compliance engine demonstrate gaps!
      ],
    },
  ];

  const insertSeafarer = db.prepare(`
    INSERT INTO seafarers (
      full_name, email, phone, nationality, home_port, date_of_birth,
      passport_number, seamans_book_number, rank, department, sector,
      vessel_types_json, english_level, marlins_score, available_for_hire,
      availability_status, summary, education_json, skills_json,
      languages_json, references_json, avatar_initials
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSeaService = db.prepare(`
    INSERT INTO sea_service (
      seafarer_id, vessel_name, imo_number, company, flag, vessel_type,
      gross_tonnage, engine_power, rank_served, start_date, end_date, months, trading_area
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertDoc = db.prepare(`
    INSERT INTO documents (
      seafarer_id, cert_code, doc_name, authority, doc_number, issue_date, expiry_date, verified
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
  `);

  const seafarerIds = {};
  for (const s of seafarersData) {
    const res = insertSeafarer.run(
      s.full_name,
      s.email,
      s.phone,
      s.nationality,
      s.home_port,
      s.date_of_birth,
      s.passport_number,
      s.seamans_book_number,
      s.rank,
      s.department,
      s.sector,
      JSON.stringify(s.vessel_types),
      s.english_level,
      s.marlins_score,
      s.available_for_hire,
      s.availability_status,
      s.summary,
      JSON.stringify(s.education),
      JSON.stringify(s.skills),
      JSON.stringify(s.languages),
      JSON.stringify(s.references),
      s.avatar_initials
    );
    const id = Number(res.lastInsertRowid);
    seafarerIds[s.email] = id;

    for (const ss of s.sea_service) {
      insertSeaService.run(
        id,
        ss.vessel_name,
        ss.imo_number,
        ss.company,
        ss.flag,
        ss.vessel_type,
        ss.gross_tonnage,
        ss.engine_power,
        ss.rank_served,
        ss.start_date,
        ss.end_date,
        ss.months,
        ss.trading_area
      );
    }

    for (const d of s.docs) {
      insertDoc.run(id, d[0], d[1], d[2], d[3], d[4], d[5]);
    }
  }

  // 4. Demo Users (recruiter & seafarer)
  const insertUser = db.prepare(`
    INSERT INTO users (full_name, email, password_hash, role, seafarer_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertUser.run(
    'Anajulia Herrera (Gerencia Crewing AVANTE)',
    'reclutador@avantebureau.com',
    hashPassword('Avante2026!'),
    'recruiter',
    null
  );
  insertUser.run(
    '2do Ing. Alejandro Javier Rivas',
    'marino@avantebureau.com',
    hashPassword('Avante2026!'),
    'seafarer',
    seafarerIds['marino@avantebureau.com']
  );

  // 5. 5 Vessels managed by AVANTE Bureau Shipping
  const vesselsData = [
    ['M/V ORINOCO AVANTE', '9482710', 'Panamá', 'Bulk Carrier', '56,800 DWT', '9,480 kW (MAN B&W)', 'Puerto Ordaz (Orinoco)', 'operational', addDays(14), 'Tráfico mineral de hierro y bauxita Canal del Orinoco - Atlántico'],
    ['M/T CARIBE VANGUARD', '9531842', 'Venezuela', 'Oil Tanker', '38,500 DWT', '7,800 kW (Wärtsilä)', 'Puerto La Cruz / Jose', 'operational', addDays(18), 'Transporte de crudo y productos refinados Terminal de Jose - Caribe'],
    ['M/V CACIQUE TORONOIMA', '9394125', 'Venezuela', 'General Cargo', '14,200 DWT', '4,200 kW (MaK)', 'Puerto Cabello', 'operational', addDays(29), 'Carga general y contenedores ruta nacional y Caribe Oriental'],
    ['AHTS GUAYANA FORCE', '9620418', 'Venezuela', 'Tug / Offshore', '3,800 DWT', '6,400 kW (Caterpillar)', 'Guanta / Paria', 'operational', addDays(22), 'Apoyo offshore, manejo de anclas y suministro en Golfo de Paria'],
    ['M/V PARIA EXPRESS', '9418890', 'Venezuela', 'Ro-Ro', '9,500 DWT', '5,100 kW (Wärtsilä)', 'La Guaira', 'operational', addDays(45), 'Transporte Ro-Ro carga rodada La Guaira - Guanta - Nueva Esparta'],
  ];

  const insertVessel = db.prepare(`
    INSERT INTO vessels (name, imo_number, flag, vessel_type, dwt, engine_power, port_of_operation, status, next_relief_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const vesselIds = {};
  for (const v of vesselsData) {
    const res = insertVessel.run(...v);
    vesselIds[v[0]] = Number(res.lastInsertRowid);
  }

  // Active vessel assignments
  const insertAssign = db.prepare(`
    INSERT INTO vessel_assignments (vessel_id, seafarer_id, rank_onboard, embark_date, disembark_date, active, notes)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);
  insertAssign.run(
    vesselIds['M/T CARIBE VANGUARD'],
    seafarerIds['j.villarroel@avantecrew.ve'],
    'Primer Oficial de Máquinas',
    daysAgo(140),
    addDays(18),
    'Relevo programado en Terminal de Jose'
  );
  insertAssign.run(
    vesselIds['M/V ORINOCO AVANTE'],
    seafarerIds['v.cedeno@avantecrew.ve'],
    'Contramaestre (Bosun)',
    daysAgo(135),
    addDays(14),
    'Relevo programado en Puerto Ordaz (Muelle Palúa)'
  );

  // 6. 6 Active Vacancies (including urgent/critical reliefs)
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

  const insertVacancy = db.prepare(`
    INSERT INTO vacancies (
      title, vessel_id, vessel_name, vessel_type, rank_required, department,
      sector, contract_months, salary_range, embark_port, urgency, embark_date,
      min_sea_months, min_english_level, description, required_cert_codes_json, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')
  `);
  const vacancyIds = [];
  for (const vac of vacanciesData) {
    const res = insertVacancy.run(
      vac.title,
      vac.vessel_id,
      vac.vessel_name,
      vac.vessel_type,
      vac.rank_required,
      vac.department,
      vac.sector,
      vac.contract_months,
      vac.salary_range,
      vac.embark_port,
      vac.urgency,
      vac.embark_date,
      vac.min_sea_months,
      vac.min_english_level,
      vac.description,
      JSON.stringify(vac.required_cert_codes)
    );
    vacancyIds.push(Number(res.lastInsertRowid));
  }

  // 7. Pipeline Applications across all stages
  const insertPipeline = db.prepare(`
    INSERT INTO pipeline_applications (vacancy_id, seafarer_id, stage, rating, notes, cover_note, interview_date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  // Stage: terna_final
  insertPipeline.run(
    vacancyIds[0],
    seafarerIds['r.bolivar@avantecrew.ve'],
    'terna_final',
    5,
    'Excelente historial en el Canal del Orinoco. 100% documentos vigentes.',
    'Disponible de inmediato para embarque en Puerto Ordaz.',
    addDays(2)
  );
  // Stage: entrevista
  insertPipeline.run(
    vacancyIds[1],
    seafarerIds['v.marcano@avantecrew.ve'],
    'entrevista',
    5,
    'Cumple con OMI 1.01 y 1.02 avanzado petrolero. Entrevista técnica agendada.',
    'Amplia experiencia en Terminal de Jose.',
    addDays(3)
  );
  // Stage: revision_documental
  insertPipeline.run(
    vacancyIds[2],
    seafarerIds['c.mendoza@avantecrew.ve'],
    'revision_documental',
    5,
    'Validando refrendo MAN B&W y certificado médico INEA.',
    'Listo para relevo en M/V Orinoco Avante.',
    ''
  );
  // Stage: postulado
  insertPipeline.run(
    vacancyIds[3],
    seafarerIds['marino@avantebureau.com'],
    'postulado',
    4,
    'Postulación recibida desde Portal Marino.',
    'Conozco el buque M/V Orinoco Avante de mi embarque anterior.',
    ''
  );
  // Stage: revision_documental (with expiring passport alert)
  insertPipeline.run(
    vacancyIds[4],
    seafarerIds['g.quintero@avantecrew.ve'],
    'revision_documental',
    4,
    'Recordar renovación de pasaporte (vence en 40 días).',
    'Experiencia previa en AHTS Guayana Force.',
    ''
  );
  // Stage: embarcado
  insertPipeline.run(
    vacancyIds[5],
    seafarerIds['d.subero@avantecrew.ve'],
    'embarcado',
    4,
    'Aprobado con compromiso de completar OMI 1.23 en próxima ventana.',
    'Disponible para ruta La Guaira - Margarita.',
    daysAgo(3)
  );

  // 8. Activity Logs
  const insertLog = db.prepare(`
    INSERT INTO activity_logs (action, entity_type, entity_id, actor, summary)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertLog.run('seed', 'system', null, 'AVANTE Core', 'Plataforma AVANTE Crew inicializada con flota venezolana y matriz INEA/STCW.');
  insertLog.run('cast_net', 'vacancy', vacancyIds[0], 'Anajulia Herrera', 'Terna final conformada para Capitán de Altura en M/V ORINOCO AVANTE.');
  insertLog.run('compliance_alert', 'seafarer', seafarerIds['f.zambrano@avantecrew.ve'], 'Monitor INEA', 'Alerta: Certificado Médico INEA vencido para Mot. 1ra Freddy Zambrano.');
  insertLog.run('relief_schedule', 'vessel', vesselIds['M/V ORINOCO AVANTE'], 'Operaciones Flota', 'Relevo programado en Puerto Ordaz en 14 días.');

  return { seeded: true, seafarers: seafarersData.length, vessels: vesselsData.length, vacancies: vacanciesData.length };
}

// Allow `npm run seed` from CLI
const isCli =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isCli) {
  queueMicrotask(async () => {
    const { createDatabase } = await import('./database.js');
    const db = createDatabase(undefined, { autoSeed: false });
    const result = seedDatabase(db, { force: true });
    console.log('AVANTE Crew seed completed:', result);
    db.close();
  });
}
