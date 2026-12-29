import { EXPIRING_THRESHOLD_DAYS } from '../config/constants.js';

/**
 * Compute days remaining from today (UTC date) to YYYY-MM-DD expiryDate.
 */
export function computeDaysRemaining(expiryDateStr) {
  if (!expiryDateStr) return null;
  const target = new Date(`${String(expiryDateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target.getTime() - todayUtc) / 86_400_000);
}

/**
 * Determine document status from daysRemaining.
 */
export function getDocStatus(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) return 'missing';
  if (daysRemaining < 0) return 'expired';
  if (daysRemaining <= EXPIRING_THRESHOLD_DAYS) return 'expiring';
  return 'valid';
}

/**
 * Evaluate a seafarer's regulatory documents against INEA + OMI/STCW requirement rules.
 * @param {import('node:sqlite').DatabaseSync} db
 * @param {object} seafarer - Seafarer row or normalized object
 * @param {Array} heldDocs - Rows from documents table for this seafarer
 * @param {object} options
 * @param {string|null} [options.vesselType] - Specific vessel type context (e.g., 'Oil Tanker')
 * @param {string[]|null} [options.requiredCertCodes] - Explicit vacancy cert codes to enforce
 */
export function evaluateCompliance(db, seafarer, heldDocs = [], options = {}) {
  const { vesselType = null, requiredCertCodes = null } = options;

  const catalogRows = db.prepare('SELECT * FROM requirement_catalog').all();
  const catalogByCode = new Map(catalogRows.map((c) => [c.code, c]));

  // Index held documents by cert_code (if duplicates exist, keep the one with latest expiry)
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

  // Collect applicable requirement codes
  const requiredMap = new Map(); // code -> { certCode, docName, authority, mandatory }

  // 1. General mandatory INEA/STCW docs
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

  // 2. Rank + Vessel Type rules
  const rank = seafarer.rank;
  const rankRules = db
    .prepare('SELECT * FROM requirement_rules WHERE rank = ?')
    .all(rank);

  for (const rule of rankRules) {
    if (!rule.mandatory) continue;
    const matchesVessel =
      rule.vessel_type === 'ALL' ||
      (vesselType && rule.vessel_type === vesselType);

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

  // 3. Explicit vacancy requiredCertCodes (if provided)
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

  // Cross-reference required certs vs held docs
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
      missingDocs.push({
        certCode: req.certCode,
        docName: req.docName,
        authority: req.authority,
      });
      matrixChecks.push({
        ...req,
        status: 'missing',
        daysRemaining: null,
        expiryDate: null,
        docNumber: '',
      });
      continue;
    }

    if (held.status === 'expired') {
      expired += 1;
      expiredDocs.push({
        certCode: req.certCode,
        docName: held.docName || req.docName,
        expiryDate: held.expiryDate,
        daysRemaining: held.daysRemaining,
      });
    } else if (held.status === 'expiring') {
      expiring += 1;
      expiringDocs.push({
        certCode: req.certCode,
        docName: held.docName || req.docName,
        expiryDate: held.expiryDate,
        daysRemaining: held.daysRemaining,
      });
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

  // Include non-required held expiring/expired docs in alerts so nothing goes unnoticed
  for (const doc of evaluatedDocuments) {
    if (!requiredMap.has(doc.certCode)) {
      if (doc.status === 'expiring') {
        expiringDocs.push({
          certCode: doc.certCode,
          docName: doc.docName,
          expiryDate: doc.expiryDate,
          daysRemaining: doc.daysRemaining,
        });
      } else if (doc.status === 'expired') {
        expiredDocs.push({
          certCode: doc.certCode,
          docName: doc.docName,
          expiryDate: doc.expiryDate,
          daysRemaining: doc.daysRemaining,
        });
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
    complianceSummary: {
      valid,
      expiring,
      expired,
      missing,
      totalRequired,
      percent,
      readyToBoard,
    },
  };
}
