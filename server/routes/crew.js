import { Router } from 'express';
import { getDb, logActivity } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseId, validateBody } from '../middleware/validate.js';
import { cvUpload } from '../middleware/upload.js';
import { buildSeafarerProfile } from '../services/seafarerService.js';
import { parseCvInput } from '../services/cvParserService.js';
import { generateSeafarerCvPdf } from '../services/pdfCvService.js';

const router = Router();

function canEditSeafarer(user, seafarerId) {
  if (!user) return false;
  if (user.role === 'recruiter' || user.role === 'admin') return true;
  return user.role === 'seafarer' && Number(user.seafarerId) === Number(seafarerId);
}

function runInTransaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    throw err;
  }
}

function normalizeEducation(edu) {
  if (edu && typeof edu === 'object' && !Array.isArray(edu)) {
    return [edu];
  }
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
    if (!d || typeof d !== 'object') {
      return { error: 'Cada elemento en documents debe ser un objeto.' };
    }
    const certCode = String(d.certCode || d.code || '').trim();
    const rawName = String(d.docName || d.name || '').trim();
    const docNumber = String(d.docNumber ?? d.number ?? '');
    if (!certCode && !rawName && !docNumber.trim() && !d.issueDate && !d.expiryDate) {
      continue;
    }
    if (!certCode) {
      return { error: 'Cada documento debe incluir un certCode válido.' };
    }
    const docName = (d.docName || d.name || certCode).trim();
    normalized.push({
      certCode,
      docName,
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

/**
 * GET /api/crew
 */
router.get('/', (req, res) => {
  const db = getDb();
  const {
    search = '',
    rank = '',
    department = '',
    vesselType = '',
    availability = '',
    compliance = '',
    port = '',
    sector = '',
  } = req.query;

  const conditions = [];
  const params = [];

  if (rank) {
    conditions.push('rank = ?');
    params.push(rank);
  }
  if (department) {
    conditions.push('department = ?');
    params.push(department);
  }
  if (availability) {
    conditions.push('availability_status = ?');
    params.push(availability);
  }
  if (sector) {
    conditions.push('sector = ?');
    params.push(sector);
  }
  if (port) {
    conditions.push('lower(home_port) LIKE ?');
    params.push(`%${String(port).toLowerCase()}%`);
  }
  if (search) {
    const q = `%${String(search).toLowerCase()}%`;
    conditions.push(
      '(lower(full_name) LIKE ? OR lower(rank) LIKE ? OR lower(email) LIKE ? OR lower(home_port) LIKE ? OR lower(summary) LIKE ?)'
    );
    params.push(q, q, q, q, q);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM seafarers ${whereSql} ORDER BY id ASC`)
    .all(...params);

  let results = rows.map((r) => buildSeafarerProfile(db, r));

  if (vesselType) {
    results = results.filter((p) => p.vesselTypes.includes(vesselType));
  }

  if (compliance === 'ready') {
    results = results.filter((p) => p.complianceSummary.readyToBoard && p.complianceSummary.expiring === 0);
  } else if (compliance === 'warning') {
    results = results.filter(
      (p) => p.complianceSummary.readyToBoard && p.complianceSummary.expiring > 0
    );
  } else if (compliance === 'incomplete') {
    results = results.filter((p) => !p.complianceSummary.readyToBoard);
  }

  return res.json({
    ok: true,
    data: results,
  });
});

/**
 * GET /api/crew/:id
 */
router.get('/:id', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de marino inválido.' });
  }
  const db = getDb();
  const row = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
  if (!row) {
    return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
  }
  return res.json({
    ok: true,
    data: buildSeafarerProfile(db, row, { full: true }),
  });
});

/**
 * POST /api/crew
 */
router.post(
  '/',
  requireAuth,
  requireRole('recruiter', 'admin'),
  validateBody({
    fullName: { required: true, type: 'string', minLength: 2 },
    email: { required: true, type: 'string', email: true },
    rank: { required: true, type: 'string', minLength: 2 },
    department: { type: 'string' },
    sector: { type: 'string', enum: ['merchant', 'yacht'] },
  }),
  (req, res) => {
    const db = getDb();
    const b = req.body;
    const normalizedEmail = b.email.trim().toLowerCase();
    const dup = db
      .prepare('SELECT id FROM seafarers WHERE lower(email) = ?')
      .get(normalizedEmail);
    if (dup) {
      return res.status(409).json({
        ok: false,
        error: 'Ya existe un perfil de marino registrado con ese correo.',
      });
    }

    const initials = b.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');

    const status = b.availabilityStatus || 'available';
    const available =
      b.availableForHire !== undefined ? (b.availableForHire ? 1 : 0) : status === 'available' ? 1 : 0;

    let normalizedDocs = null;
    if (Array.isArray(b.documents)) {
      const docRes = normalizeDocumentsList(b.documents, 0);
      if (docRes.error) {
        return res.status(400).json({ ok: false, error: docRes.error });
      }
      normalizedDocs = docRes.documents;
    }

    const id = runInTransaction(db, () => {
      const result = db
        .prepare(
          `INSERT INTO seafarers (
            full_name, email, phone, nationality, home_port, date_of_birth,
            passport_number, seamans_book_number, rank, department, sector,
            vessel_types_json, english_level, marlins_score, available_for_hire,
            availability_status, summary, education_json, skills_json,
            languages_json, references_json, avatar_initials
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          b.fullName.trim(),
          normalizedEmail,
          b.phone || '',
          b.nationality || 'Venezolana',
          b.homePort || 'Puerto Ordaz (Orinoco)',
          b.dateOfBirth || '',
          b.passportNumber || '',
          b.seamansBookNumber || '',
          b.rank.trim(),
          b.department || 'Cubierta',
          b.sector || 'merchant',
          JSON.stringify(b.vesselTypes || []),
          b.englishLevel || 'B1',
          Number(b.marlinsScore ?? 75),
          available,
          status,
          b.summary || '',
          JSON.stringify(normalizeEducation(b.education)),
          JSON.stringify(b.skills || []),
          JSON.stringify(b.languages || []),
          JSON.stringify(b.references || []),
          initials
        );

      const newId = Number(result.lastInsertRowid);

      if (Array.isArray(b.seaService)) {
        const insSS = db.prepare(
          `INSERT INTO sea_service (seafarer_id, vessel_name, imo_number, company, flag, vessel_type, gross_tonnage, engine_power, rank_served, start_date, end_date, months, trading_area, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const s of b.seaService) {
          const item = normalizeSeaServiceItem(s, b.rank);
          insSS.run(
            newId,
            item.vesselName,
            item.imoNumber,
            item.company,
            item.flag,
            item.vesselType,
            item.grossTonnage,
            item.enginePower,
            item.rankServed,
            item.startDate,
            item.endDate,
            item.months,
            item.tradingArea,
            item.notes
          );
        }
      }

      if (normalizedDocs) {
        const insDoc = db.prepare(
          `INSERT INTO documents (seafarer_id, cert_code, doc_name, authority, doc_number, issue_date, expiry_date, notes, verified)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const d of normalizedDocs) {
          insDoc.run(
            newId,
            d.certCode,
            d.docName,
            d.authority,
            d.docNumber,
            d.issueDate,
            d.expiryDate,
            d.notes,
            d.verified
          );
        }
      }

      logActivity(db, {
        action: 'create',
        entityType: 'seafarer',
        entityId: newId,
        actor: req.user.email,
        summary: `Nuevo marino incorporado: ${b.fullName} (${b.rank})`,
      });

      return newId;
    });

    const created = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
    return res.status(201).json({
      ok: true,
      data: buildSeafarerProfile(db, created, { full: true }),
    });
  }
);

/**
 * PUT /api/crew/:id
 */
router.put('/:id', requireAuth, (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de marino inválido.' });
  }
  if (!canEditSeafarer(req.user, id)) {
    return res.status(403).json({
      ok: false,
      error: 'No tiene permisos para editar el perfil de este marino.',
    });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
  }

  const b = req.body || {};
  const fullName = b.fullName !== undefined ? b.fullName : existing.full_name;
  const email = b.email !== undefined ? String(b.email).trim().toLowerCase() : existing.email;
  if (b.email !== undefined) {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ ok: false, error: 'El correo electrónico es inválido.' });
    }
    const dupEmail = db
      .prepare('SELECT id FROM seafarers WHERE lower(email) = lower(?) AND id != ?')
      .get(email, id);
    if (dupEmail) {
      return res.status(409).json({
        ok: false,
        error: 'Ya existe otro marino registrado con ese correo electrónico.',
      });
    }
  }

  let normalizedDocs = null;
  if (Array.isArray(b.documents)) {
    const docRes = normalizeDocumentsList(b.documents, 1);
    if (docRes.error) {
      return res.status(400).json({ ok: false, error: docRes.error });
    }
    normalizedDocs = docRes.documents;
  }

  const availabilityStatus = b.availabilityStatus || existing.availability_status;
  const availableForHire =
    b.availableForHire !== undefined
      ? b.availableForHire
        ? 1
        : 0
      : existing.available_for_hire;

  runInTransaction(db, () => {
    db.prepare(
      `UPDATE seafarers SET
        full_name = ?, email = ?, phone = ?, nationality = ?, home_port = ?,
        date_of_birth = ?, passport_number = ?, seamans_book_number = ?,
        rank = ?, department = ?, sector = ?, vessel_types_json = ?,
        english_level = ?, marlins_score = ?, available_for_hire = ?,
        availability_status = ?, summary = ?, education_json = ?,
        skills_json = ?, languages_json = ?, references_json = ?,
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      fullName,
      email,
      b.phone ?? existing.phone,
      b.nationality ?? existing.nationality,
      b.homePort ?? existing.home_port,
      b.dateOfBirth ?? existing.date_of_birth,
      b.passportNumber ?? existing.passport_number,
      b.seamansBookNumber ?? existing.seamans_book_number,
      b.rank ?? existing.rank,
      b.department ?? existing.department,
      b.sector ?? existing.sector,
      b.vesselTypes !== undefined ? JSON.stringify(b.vesselTypes) : existing.vessel_types_json,
      b.englishLevel ?? existing.english_level,
      b.marlinsScore !== undefined ? Number(b.marlinsScore) : existing.marlins_score,
      availableForHire,
      availabilityStatus,
      b.summary ?? existing.summary,
      b.education !== undefined
        ? JSON.stringify(normalizeEducation(b.education))
        : existing.education_json,
      b.skills !== undefined ? JSON.stringify(b.skills) : existing.skills_json,
      b.languages !== undefined ? JSON.stringify(b.languages) : existing.languages_json,
      b.references !== undefined ? JSON.stringify(b.references) : existing.references_json,
      id
    );

    if (Array.isArray(b.seaService)) {
      db.prepare('DELETE FROM sea_service WHERE seafarer_id = ?').run(id);
      const insSS = db.prepare(
        `INSERT INTO sea_service (seafarer_id, vessel_name, imo_number, company, flag, vessel_type, gross_tonnage, engine_power, rank_served, start_date, end_date, months, trading_area, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of b.seaService) {
        const item = normalizeSeaServiceItem(s, b.rank || existing.rank);
        insSS.run(
          id,
          item.vesselName,
          item.imoNumber,
          item.company,
          item.flag,
          item.vesselType,
          item.grossTonnage,
          item.enginePower,
          item.rankServed,
          item.startDate,
          item.endDate,
          item.months,
          item.tradingArea,
          item.notes
        );
      }
    }

    if (normalizedDocs) {
      db.prepare('DELETE FROM documents WHERE seafarer_id = ?').run(id);
      const insDoc = db.prepare(
        `INSERT INTO documents (seafarer_id, cert_code, doc_name, authority, doc_number, issue_date, expiry_date, notes, verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const d of normalizedDocs) {
        insDoc.run(
          id,
          d.certCode,
          d.docName,
          d.authority,
          d.docNumber,
          d.issueDate,
          d.expiryDate,
          d.notes,
          d.verified
        );
      }
    }

    logActivity(db, {
      action: 'update',
      entityType: 'seafarer',
      entityId: id,
      actor: req.user.email,
      summary: `Perfil actualizado para ${fullName}`,
    });
  });

  const updated = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
  return res.json({
    ok: true,
    data: buildSeafarerProfile(db, updated, { full: true }),
  });
});

/**
 * PATCH /api/crew/:id/availability
 */
router.patch(
  '/:id/availability',
  requireAuth,
  validateBody({
    availableForHire: { type: 'boolean' },
    status: { type: 'string', enum: ['available', 'onboard', 'unavailable'] },
  }),
  (req, res) => {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID de marino inválido.' });
    }
    if (!canEditSeafarer(req.user, id)) {
      return res.status(403).json({
        ok: false,
        error: 'No tiene permisos para actualizar la disponibilidad de este marino.',
      });
    }

    const db = getDb();
    const existing = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
    }

    const nextStatus =
      req.body.status ||
      (req.body.availableForHire === true
        ? 'available'
        : req.body.availableForHire === false
          ? 'unavailable'
          : existing.availability_status);
    const nextAvail =
      req.body.availableForHire !== undefined
        ? req.body.availableForHire
          ? 1
          : 0
        : nextStatus === 'available'
          ? 1
          : 0;

    db.prepare(
      "UPDATE seafarers SET available_for_hire = ?, availability_status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextAvail, nextStatus, id);

    const updated = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
    return res.json({
      ok: true,
      data: buildSeafarerProfile(db, updated),
    });
  }
);

/**
 * DELETE /api/crew/:id
 */
router.delete('/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de marino inválido.' });
  }
  const db = getDb();
  const existing = db.prepare('SELECT id, full_name FROM seafarers WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
  }

  db.prepare('DELETE FROM seafarers WHERE id = ?').run(id);
  logActivity(db, {
    action: 'delete',
    entityType: 'seafarer',
    entityId: id,
    actor: req.user.email,
    summary: `Perfil eliminado: ${existing.full_name}`,
  });

  return res.json({ ok: true, data: { deletedId: id } });
});

/**
 * POST /api/crew/:id/parse-cv
 */
router.post(
  '/:id/parse-cv',
  requireAuth,
  cvUpload.single('file'),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      if (!id) {
        return res.status(400).json({ ok: false, error: 'ID de marino inválido.' });
      }
      if (!canEditSeafarer(req.user, id)) {
        return res.status(403).json({
          ok: false,
          error: 'No tiene permisos para analizar un CV en este perfil.',
        });
      }

      const db = getDb();
      const existing = db.prepare('SELECT id FROM seafarers WHERE id = ?').get(id);
      if (!existing) {
        return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
      }

      const parsed = await parseCvInput({
        file: req.file || null,
        rawText: req.body?.rawText || '',
      });

      return res.json({
        ok: true,
        data: parsed,
      });
    } catch (err) {
      return next(err);
    }
  }
);

/**
 * GET /api/crew/:id/cv.pdf?lang=es|en
 */
router.get('/:id/cv.pdf', async (req, res, next) => {
  try {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID de marino inválido.' });
    }

    const db = getDb();
    const row = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(id);
    if (!row) {
      return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
    }

    const lang = req.query.lang === 'en' ? 'en' : 'es';
    const dossier = buildSeafarerProfile(db, row, { full: true });
    const pdfBuffer = await generateSeafarerCvPdf(dossier, { lang });

    const safeSlug = dossier.fullName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="avante-cv-${safeSlug}-${lang}.pdf"`
    );
    res.setHeader('Content-Length', String(pdfBuffer.length));
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
});

export default router;
