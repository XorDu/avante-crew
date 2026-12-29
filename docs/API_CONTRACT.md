# AVANTE Crew — Shared API Contract & Architecture Spec

## 1. Brand & Identity (Authentic Avante Bureau Shipping)
- Company: **AVANTE Bureau Shipping Corporación, C.A.** (Venezuela — Ciudad Guayana / Orinoco, Puerto Cabello, La Guaira, Puerto La Cruz, Maracaibo).
- Product Name: **AVANTE Crew** — *Cast a Net & Choose* (Lanzar Red, Leer y Elegir).
- Slogan: *Go Avante Full Ahead*.
- Official Colors (extracted from `avantebureaushipping.com` & official SVG logo):
  - Abyss Navy: `#0A182B`
  - Bridge Slate: `#112540`
  - Avante Cerulean: `#007CA3` (hover `#0A93BE`)
  - Avante Crimson Arrow: `#DA0202` (alerts, urgency, bow accent)
  - Harbour Steel Grey: `#7E8080`
  - Chart Paper (Light Mode / PDF): `#F4F6F8` / `#FFFFFF`
  - Maritime Valid Emerald: `#0F9D6E`
  - Expiring Brass Amber: `#D98A16`
- Logos in `/assets/brand/`:
  - `avante-logo.svg` (light background official vector)
  - `avante-logo-dark.svg` (dark naval background official vector with crisp white wordmark)
  - `avante-ship-mark.svg` (vessel emblem)

## 2. REST API Contract (Base `/api`)
All JSON responses follow `{ ok: true, data: ... }` or `{ ok: false, error: "message", details?: ... }`.
Auth header: `Authorization: Bearer <token>` (optional for public read endpoints like vacancies/matrix/seafarer register, enforced on recruiter mutations; quick demo login endpoint included for effortless demo switching between `recruiter` and `seafarer`).

### Auth (`/api/auth`)
- `POST /api/auth/register` — `{ fullName, email, password, role: "seafarer"|"recruiter", nationality, rank, department, sector: "merchant"|"yacht" }` -> creates user (+ seafarer profile if seafarer) -> returns `{ token, user, seafarerId }`
- `POST /api/auth/login` — `{ email, password }` -> returns `{ token, user, seafarerId }`
- `POST /api/auth/demo-session` — `{ role: "recruiter"|"seafarer" }` -> returns valid token + demo user for 1-click evaluation
- `GET /api/auth/me` — returns current authenticated user & linked seafarer profile

### Dashboard (`/api/dashboard`)
- `GET /api/dashboard/summary` — returns KPI metrics: `{ totalSeafarers, readyToBoardCount, availableCount, onboardCount, activeVacancies, expiringDocsCount, expiredDocsCount, vesselsCount, upcomingReliefs: [...], recentActivity: [...], pipelineCounts: {...} }`

### Seafarers / Crew (`/api/crew`)
- `GET /api/crew` — query params: `search`, `rank`, `department`, `vesselType`, `availability` (`available|onboard|unavailable`), `compliance` (`ready|warning|incomplete`), `port`, `sector` (`merchant|yacht`). Returns array of seafarers enriched with computed `complianceSummary` (`valid, expiring, expired, missing, percent, readyToBoard`), `totalSeaMonths`, `contractsCount`, `documentsCount`.
- `GET /api/crew/:id` — full seafarer dossier: profile, `seaService` array, `documents` array (with computed status & daysRemaining), `languages` array, `references` array, `skills` array, `complianceSummary`, `currentAssignment` (if onboard).
- `POST /api/crew` — create seafarer profile
- `PUT /api/crew/:id` — update full seafarer profile (personal info, rank, availability, sector, summary, languages, skills, references, seaService, documents)
- `PATCH /api/crew/:id/availability` — `{ availableForHire: boolean, status: "available"|"onboard"|"unavailable" }`
- `DELETE /api/crew/:id` — remove seafarer (recruiter/admin)
- `POST /api/crew/:id/parse-cv` — `multipart/form-data` with field `file` (PDF/DOCX/TXT) OR JSON `{ rawText }` -> parses CV, standardizes courses to IMO/STCW/INEA codes & vessel types, returns `{ extracted, technicalTranslations: [...], stats: { contracts, documents, languages, references } }` ready for "Merge into builder"
- `GET /api/crew/:id/cv.pdf?lang=es|en` — streams a real, watermark-free standardized Maritime CV PDF with Executive Summary, Sea Service Matrix, Regulatory Documents Compliance table, Languages & References

### Vacancies & "Cast a Net & Choose" (`/api/vacancies`)
- `GET /api/vacancies` — query params: `status`, `vesselType`, `rank`, `search`. If `seafarerId` passed, includes `matchScore` per vacancy.
- `POST /api/vacancies` — create vacancy/relief posting `{ title, vesselId, vesselName, vesselType, rankRequired, department, contractMonths, salaryRange, embarkPort, urgency: "normal"|"urgent"|"critical", embarkDate, minSeaMonths, minEnglishLevel, description, requiredCertCodes: [...] }`
- `PUT /api/vacancies/:id` — update vacancy
- `DELETE /api/vacancies/:id` — delete vacancy
- `GET /api/vacancies/:id/cast-net` — **"Cast a Net & Choose" Engine**: returns ranked list of matching seafarers with `{ seafarer, matchScore (0-100), breakdown: { rankScore, complianceScore, seaServiceScore, vesselTypeScore, englishScore, availabilityScore }, missingDocs: [...], expiringDocs: [...], whatsappUrl }`
- `POST /api/vacancies/:id/apply` — `{ seafarerId, coverNote }` -> creates application in pipeline (`stage: "postulado"`)

### Recruitment Pipeline / Selection (`/api/pipeline`)
Stages: `postulado` | `revision_documental` | `entrevista` | `terna_final` | `embarcado` | `descartado`
- `GET /api/pipeline` — query params: `vacancyId`, `stage`. Returns applications enriched with seafarer snapshot, vacancy title, matchScore, complianceSummary.
- `POST /api/pipeline` — shortlist a candidate into a vacancy `{ vacancyId, seafarerId, stage, notes }`
- `PATCH /api/pipeline/:id` — update `{ stage, rating (1-5), notes, interviewDate }`
- `DELETE /api/pipeline/:id` — remove application
- `POST /api/pipeline/compare` — `{ seafarerIds: [id1, id2, id3], vacancyId? }` -> returns side-by-side comparison matrix ("Leer y Elegir") of skills, sea service, STCW/INEA compliance, match score, availability, and missing docs.

### Fleet & Relief Operations (`/api/vessels`)
- `GET /api/vessels` — returns vessels managed by AVANTE with onboard crew list, next relief countdown (`daysToRelief`), readiness status.
- `POST /api/vessels` — add vessel `{ name, imoNumber, flag, vesselType, dwt, enginePower, portOfOperation, status }`
- `PUT /api/vessels/:id` — update vessel
- `POST /api/vessels/:id/assign` — assign seafarer onboard `{ seafarerId, rankOnboard, embarkDate, disembarkDate }` -> updates seafarer status to `onboard` & links assignment
- `POST /api/vessels/:id/relief-vacancy` — 1-click opens an urgent relief vacancy for an upcoming disembarkation

### Requirements Matrix — INEA + OMI/STCW (`/api/matrix`)
- `GET /api/matrix` — returns full catalog of maritime documents/courses (`catalog`) and requirements rules (`rules`) grouped by `rank` and `vesselType`, plus Venezuelan INEA reference metadata (SINEA, Cédula de Marino, Certificado Médico, STCW básicos y avanzados).
- `POST /api/matrix/rules` — add or update requirement rule `{ rank, vesselType, certCode, mandatory: boolean, validityMonths, authority: "INEA"|"OMI/STCW"|"Empresa" }`
- `DELETE /api/matrix/rules/:id` — delete requirement rule
- `POST /api/matrix/catalog` — add new certificate/course definition `{ code, nameEs, nameEn, category, defaultValidityMonths, authority, notes }`

## 3. UI Views & Mobile/PC Parity
- **Intro Curtain (WOW Factor):** Interactive HTML5 Canvas ocean swell + bathymetric depth chart + draggable/clickable SVG Brass Ship's Helm (`Timón`). Engaging the helm smoothly parts the ocean left & right to enter the platform (with instant skip/remember option so repeat work is fast).
- **Navigation:**
  - Desktop (`>= 960px`): Fixed naval left rail + top bridge telemetry bar (coordinates, ES/EN toggle, Night Watch / Daylight Chart toggle, Role Switcher).
  - Mobile (`< 960px`): Compact top bar + sticky bottom tactile dock (5 core tabs) + swipe-friendly cards & bottom-sheet modals.
- **Core Modules:**
  1. `Puente / Bridge` (Dashboard KPIs, Fleet Readiness, Expiring Certs, Quick Cast-a-Net)
  2. `Lanzar Red / Cast a Net` (Vacancies + Instant AI-style Ranking + Side-by-Side "Leer y Elegir" Comparator + WhatsApp 1-click)
  3. `Selección / Pipeline` (Interactive Kanban & Stage Controls + Rating + Recruiter Notes)
  4. `Flota / Fleet` (AVANTE Vessels, Crew Onboard, Relief Countdown Alerts, 1-click Relief Vacancy)
  5. `Requisitos INEA/STCW` (Editable Requirements Matrix answering Anajulia's question: where all mandatory maritime requirements live & auto-validate candidates)
  6. `Portal Marino / Crew Portal` (Seafarer view matching & surpassing SeaStride: Upload CV PDF/DOCX/TXT -> Extract & IMO Standardize -> 8-Step Builder -> Compliance Matrix -> Ready-to-Board -> Download PDF CV ES/EN -> Apply to Jobs)
