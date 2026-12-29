import { safeJsonParse } from '../db/database.js';
import { evaluateCompliance } from './complianceService.js';

export function formatSeaServiceRow(r) {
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

/**
 * Build an enriched seafarer summary (for directory listing) or full dossier.
 */
export function buildSeafarerProfile(db, row, { full = false } = {}) {
  const docs = db.prepare('SELECT * FROM documents WHERE seafarer_id = ? ORDER BY expiry_date ASC').all(row.id);
  const seaServiceRows = db
    .prepare('SELECT * FROM sea_service WHERE seafarer_id = ? ORDER BY start_date DESC')
    .all(row.id);

  const vesselTypes = safeJsonParse(row.vessel_types_json, []);
  const compliance = evaluateCompliance(db, row, docs);
  const totalSeaMonths =
    Math.round(seaServiceRows.reduce((sum, s) => sum + Number(s.months || 0), 0) * 10) / 10;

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
      row.full_name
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

  if (!full) {
    return base;
  }

  const activeAssignment = db
    .prepare(
      `SELECT va.*, v.name AS vessel_name, v.imo_number, v.vessel_type, v.port_of_operation
       FROM vessel_assignments va
       JOIN vessels v ON v.id = va.vessel_id
       WHERE va.seafarer_id = ? AND va.active = 1
       LIMIT 1`
    )
    .get(row.id);

  return {
    ...base,
    education: safeJsonParse(row.education_json, []),
    skills: safeJsonParse(row.skills_json, []),
    languages: safeJsonParse(row.languages_json, []),
    references: safeJsonParse(row.references_json, []),
    seaService: seaServiceRows.map(formatSeaServiceRow),
    documents: compliance.evaluatedDocuments,
    complianceMatrix: compliance.matrixChecks,
    missingDocs: compliance.missingDocs,
    expiringDocs: compliance.expiringDocs,
    expiredDocs: compliance.expiredDocs,
    currentAssignment: activeAssignment
      ? {
          id: activeAssignment.id,
          vesselId: activeAssignment.vessel_id,
          vesselName: activeAssignment.vessel_name,
          imoNumber: activeAssignment.imo_number,
          vesselType: activeAssignment.vessel_type,
          portOfOperation: activeAssignment.port_of_operation,
          rankOnboard: activeAssignment.rank_onboard,
          embarkDate: activeAssignment.embark_date,
          disembarkDate: activeAssignment.disembark_date,
          notes: activeAssignment.notes || '',
        }
      : null,
  };
}
