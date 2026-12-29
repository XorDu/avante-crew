-- AVANTE Crew SQLite Schema (Node 24 node:sqlite)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('recruiter', 'seafarer', 'admin')),
  seafarer_id INTEGER REFERENCES seafarers(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS seafarers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT DEFAULT '',
  nationality TEXT NOT NULL DEFAULT 'Venezolana',
  home_port TEXT NOT NULL DEFAULT 'Puerto Ordaz (Orinoco)',
  date_of_birth TEXT DEFAULT '',
  passport_number TEXT DEFAULT '',
  seamans_book_number TEXT DEFAULT '',
  rank TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Cubierta',
  sector TEXT NOT NULL DEFAULT 'merchant' CHECK(sector IN ('merchant', 'yacht')),
  vessel_types_json TEXT NOT NULL DEFAULT '[]',
  english_level TEXT NOT NULL DEFAULT 'B1',
  marlins_score INTEGER NOT NULL DEFAULT 75,
  available_for_hire INTEGER NOT NULL DEFAULT 1,
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK(availability_status IN ('available', 'onboard', 'unavailable')),
  summary TEXT DEFAULT '',
  education_json TEXT NOT NULL DEFAULT '[]',
  skills_json TEXT NOT NULL DEFAULT '[]',
  languages_json TEXT NOT NULL DEFAULT '[]',
  references_json TEXT NOT NULL DEFAULT '[]',
  avatar_initials TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sea_service (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seafarer_id INTEGER NOT NULL REFERENCES seafarers(id) ON DELETE CASCADE,
  vessel_name TEXT NOT NULL,
  imo_number TEXT DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  flag TEXT DEFAULT 'Venezuela',
  vessel_type TEXT NOT NULL DEFAULT 'Bulk Carrier',
  gross_tonnage TEXT DEFAULT '',
  engine_power TEXT DEFAULT '',
  rank_served TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  months REAL NOT NULL DEFAULT 0,
  trading_area TEXT DEFAULT 'Caribe / Orinoco',
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS requirement_catalog (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name_es TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'STCW',
  default_validity_months INTEGER NOT NULL DEFAULT 60,
  authority TEXT NOT NULL DEFAULT 'OMI/STCW' CHECK(authority IN ('INEA', 'OMI/STCW', 'Empresa')),
  mandatory_all INTEGER NOT NULL DEFAULT 0,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS requirement_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rank TEXT NOT NULL,
  vessel_type TEXT NOT NULL DEFAULT 'ALL',
  cert_code TEXT NOT NULL REFERENCES requirement_catalog(code) ON DELETE CASCADE,
  mandatory INTEGER NOT NULL DEFAULT 1,
  validity_months INTEGER NOT NULL DEFAULT 60,
  authority TEXT NOT NULL DEFAULT 'OMI/STCW',
  UNIQUE(rank, vessel_type, cert_code)
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seafarer_id INTEGER NOT NULL REFERENCES seafarers(id) ON DELETE CASCADE,
  cert_code TEXT NOT NULL,
  doc_name TEXT NOT NULL,
  authority TEXT NOT NULL DEFAULT 'INEA',
  doc_number TEXT DEFAULT '',
  issue_date TEXT DEFAULT '',
  expiry_date TEXT NOT NULL,
  notes TEXT DEFAULT '',
  verified INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS vessels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  imo_number TEXT NOT NULL UNIQUE,
  flag TEXT NOT NULL DEFAULT 'Venezuela',
  vessel_type TEXT NOT NULL,
  dwt TEXT DEFAULT '',
  engine_power TEXT DEFAULT '',
  port_of_operation TEXT NOT NULL DEFAULT 'Puerto Ordaz (Orinoco)',
  status TEXT NOT NULL DEFAULT 'operational' CHECK(status IN ('operational', 'drydock', 'standby')),
  next_relief_date TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vessel_assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vessel_id INTEGER NOT NULL REFERENCES vessels(id) ON DELETE CASCADE,
  seafarer_id INTEGER NOT NULL REFERENCES seafarers(id) ON DELETE CASCADE,
  rank_onboard TEXT NOT NULL,
  embark_date TEXT NOT NULL,
  disembark_date TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS vacancies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  vessel_id INTEGER REFERENCES vessels(id) ON DELETE SET NULL,
  vessel_name TEXT NOT NULL,
  vessel_type TEXT NOT NULL,
  rank_required TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Cubierta',
  sector TEXT NOT NULL DEFAULT 'merchant',
  contract_months INTEGER NOT NULL DEFAULT 4,
  salary_range TEXT DEFAULT 'A convenir según escala AVANTE',
  embark_port TEXT NOT NULL DEFAULT 'Puerto Ordaz (Orinoco)',
  urgency TEXT NOT NULL DEFAULT 'normal' CHECK(urgency IN ('normal', 'urgent', 'critical')),
  embark_date TEXT DEFAULT '',
  min_sea_months INTEGER NOT NULL DEFAULT 12,
  min_english_level TEXT NOT NULL DEFAULT 'B1',
  description TEXT DEFAULT '',
  required_cert_codes_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'filled', 'closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pipeline_applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vacancy_id INTEGER NOT NULL REFERENCES vacancies(id) ON DELETE CASCADE,
  seafarer_id INTEGER NOT NULL REFERENCES seafarers(id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'postulado' CHECK(stage IN ('postulado', 'revision_documental', 'entrevista', 'terna_final', 'embarcado', 'descartado')),
  rating INTEGER DEFAULT 0,
  notes TEXT DEFAULT '',
  cover_note TEXT DEFAULT '',
  interview_date TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(vacancy_id, seafarer_id)
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER,
  actor TEXT NOT NULL DEFAULT 'Sistema',
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_seafarers_rank ON seafarers(rank);
CREATE INDEX IF NOT EXISTS idx_seafarers_status ON seafarers(availability_status);
CREATE INDEX IF NOT EXISTS idx_documents_seafarer ON documents(seafarer_id);
CREATE INDEX IF NOT EXISTS idx_sea_service_seafarer ON sea_service(seafarer_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_vacancy ON pipeline_applications(vacancy_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stage ON pipeline_applications(stage);
CREATE INDEX IF NOT EXISTS idx_assignments_vessel ON vessel_assignments(vessel_id, active);
