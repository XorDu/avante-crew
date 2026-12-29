import { Router } from 'express';
import { getDb, logActivity, safeJsonParse } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseId, validateBody } from '../middleware/validate.js';
import { castNetForVacancy, scoreCandidateForVacancy } from '../services/matchingEngine.js';

const router = Router();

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
    requiredCertCodes: safeJsonParse(v.required_cert_codes_json, []),
    status: v.status,
    createdAt: v.created_at,
  };
}

/**
 * GET /api/vacancies
 */
router.get('/', (req, res) => {
  const db = getDb();
  const { status = '', vesselType = '', rank = '', search = '', seafarerId = '' } = req.query;

  const conditions = [];
  const params = [];

  if (status) {
    conditions.push('status = ?');
    params.push(status);
  }
  if (vesselType) {
    conditions.push('vessel_type = ?');
    params.push(vesselType);
  }
  if (rank) {
    conditions.push('rank_required = ?');
    params.push(rank);
  }
  if (search) {
    const q = `%${String(search).toLowerCase()}%`;
    conditions.push(
      '(lower(title) LIKE ? OR lower(vessel_name) LIKE ? OR lower(rank_required) LIKE ? OR lower(embark_port) LIKE ?)'
    );
    params.push(q, q, q, q);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT * FROM vacancies ${whereSql} ORDER BY CASE urgency WHEN 'critical' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END, id DESC`
    )
    .all(...params);

  let seafarerRow = null;
  if (seafarerId) {
    const sId = parseId(seafarerId);
    if (sId) {
      seafarerRow = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(sId);
    }
  }

  const data = rows.map((v) => {
    const formatted = formatVacancy(v);
    if (seafarerRow) {
      const scored = scoreCandidateForVacancy(db, seafarerRow, v);
      formatted.matchScore = scored.matchScore;
      formatted.missingDocs = scored.missingDocs;
    }
    return formatted;
  });

  return res.json({ ok: true, data });
});

/**
 * POST /api/vacancies
 */
router.post(
  '/',
  requireAuth,
  requireRole('recruiter', 'admin'),
  validateBody({
    title: { required: true, type: 'string', minLength: 3 },
    vesselName: { required: true, type: 'string', minLength: 2 },
    vesselType: { required: true, type: 'string', minLength: 2 },
    rankRequired: { required: true, type: 'string', minLength: 2 },
    urgency: { type: 'string', enum: ['normal', 'urgent', 'critical'] },
  }),
  (req, res) => {
    const db = getDb();
    const b = req.body;
    const result = db
      .prepare(
        `INSERT INTO vacancies (
          title, vessel_id, vessel_name, vessel_type, rank_required, department,
          sector, contract_months, salary_range, embark_port, urgency, embark_date,
          min_sea_months, min_english_level, description, required_cert_codes_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        b.title.trim(),
        b.vesselId || null,
        b.vesselName.trim(),
        b.vesselType.trim(),
        b.rankRequired.trim(),
        b.department || 'Cubierta',
        b.sector || 'merchant',
        Number(b.contractMonths || 4),
        b.salaryRange || 'A convenir según escala AVANTE',
        b.embarkPort || 'Puerto Ordaz (Orinoco)',
        b.urgency || 'normal',
        b.embarkDate || '',
        Number(b.minSeaMonths ?? 12),
        b.minEnglishLevel || 'B1',
        b.description || '',
        JSON.stringify(b.requiredCertCodes || ['INEA-CM', 'INEA-TIT', 'INEA-MED']),
        b.status || 'open'
      );

    const created = db
      .prepare('SELECT * FROM vacancies WHERE id = ?')
      .get(result.lastInsertRowid);

    logActivity(db, {
      action: 'create',
      entityType: 'vacancy',
      entityId: created.id,
      actor: req.user.email,
      summary: `Nueva vacante publicada: ${created.title} (${created.vessel_name})`,
    });

    return res.status(201).json({
      ok: true,
      data: formatVacancy(created),
    });
  }
);

/**
 * PUT /api/vacancies/:id
 */
router.put('/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de vacante inválido.' });
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM vacancies WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Vacante no encontrada.' });
  }

  const b = req.body || {};
  db.prepare(
    `UPDATE vacancies SET
      title = ?, vessel_id = ?, vessel_name = ?, vessel_type = ?, rank_required = ?,
      department = ?, sector = ?, contract_months = ?, salary_range = ?, embark_port = ?,
      urgency = ?, embark_date = ?, min_sea_months = ?, min_english_level = ?,
      description = ?, required_cert_codes_json = ?, status = ?
     WHERE id = ?`
  ).run(
    b.title ?? existing.title,
    b.vesselId !== undefined ? b.vesselId : existing.vessel_id,
    b.vesselName ?? existing.vessel_name,
    b.vesselType ?? existing.vessel_type,
    b.rankRequired ?? existing.rank_required,
    b.department ?? existing.department,
    b.sector ?? existing.sector,
    b.contractMonths !== undefined ? Number(b.contractMonths) : existing.contract_months,
    b.salaryRange ?? existing.salary_range,
    b.embarkPort ?? existing.embark_port,
    b.urgency ?? existing.urgency,
    b.embarkDate ?? existing.embark_date,
    b.minSeaMonths !== undefined ? Number(b.minSeaMonths) : existing.min_sea_months,
    b.minEnglishLevel ?? existing.min_english_level,
    b.description ?? existing.description,
    b.requiredCertCodes !== undefined
      ? JSON.stringify(b.requiredCertCodes)
      : existing.required_cert_codes_json,
    b.status ?? existing.status,
    id
  );

  const updated = db.prepare('SELECT * FROM vacancies WHERE id = ?').get(id);
  return res.json({ ok: true, data: formatVacancy(updated) });
});

/**
 * DELETE /api/vacancies/:id
 */
router.delete('/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de vacante inválido.' });
  }
  const db = getDb();
  const existing = db.prepare('SELECT id FROM vacancies WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Vacante no encontrada.' });
  }
  db.prepare('DELETE FROM vacancies WHERE id = ?').run(id);
  return res.json({ ok: true, data: { deletedId: id } });
});

/**
 * GET /api/vacancies/:id/cast-net
 * "Cast a Net & Choose" Engine
 */
router.get('/:id/cast-net', (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de vacante inválido.' });
  }
  const db = getDb();
  const vacancy = db.prepare('SELECT * FROM vacancies WHERE id = ?').get(id);
  if (!vacancy) {
    return res.status(404).json({ ok: false, error: 'Vacante no encontrada.' });
  }

  const ranked = castNetForVacancy(db, vacancy);
  return res.json({
    ok: true,
    data: ranked,
    meta: {
      vacancy: formatVacancy(vacancy),
    },
  });
});

/**
 * POST /api/vacancies/:id/apply
 */
router.post('/:id/apply', requireAuth, (req, res) => {
  const vacancyId = parseId(req.params.id);
  if (!vacancyId) {
    return res.status(400).json({ ok: false, error: 'ID de vacante inválido.' });
  }

  const db = getDb();
  const vacancy = db.prepare('SELECT * FROM vacancies WHERE id = ?').get(vacancyId);
  if (!vacancy) {
    return res.status(404).json({ ok: false, error: 'Vacante no encontrada.' });
  }

  const requestedSeafarerId = req.body?.seafarerId;
  if (
    req.user.role === 'seafarer' &&
    requestedSeafarerId !== undefined &&
    requestedSeafarerId !== null &&
    String(requestedSeafarerId).trim() !== '' &&
    Number(requestedSeafarerId) !== Number(req.user.seafarerId)
  ) {
    return res.status(403).json({
      ok: false,
      error: 'No tiene permisos para postular a nombre de otro marino.',
    });
  }

  const seafarerId = parseId(
    req.user.role === 'seafarer'
      ? req.user.seafarerId
      : requestedSeafarerId || req.user.seafarerId
  );
  if (!seafarerId) {
    return res.status(400).json({
      ok: false,
      error: 'Debe especificar un seafarerId válido para postularse.',
    });
  }

  const seafarer = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(seafarerId);
  if (!seafarer) {
    return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
  }

  const existingApp = db
    .prepare('SELECT * FROM pipeline_applications WHERE vacancy_id = ? AND seafarer_id = ?')
    .get(vacancyId, seafarerId);
  if (existingApp) {
    return res.status(409).json({
      ok: false,
      error: 'Este marino ya está postulado en esta vacante.',
    });
  }

  const result = db
    .prepare(
      `INSERT INTO pipeline_applications (vacancy_id, seafarer_id, stage, cover_note, notes)
       VALUES (?, ?, 'postulado', ?, ?)`
    )
    .run(
      vacancyId,
      seafarerId,
      req.body?.coverNote || '',
      req.body?.notes || 'Postulación registrada en Portal Marino'
    );

  const created = db
    .prepare('SELECT * FROM pipeline_applications WHERE id = ?')
    .get(result.lastInsertRowid);

  logActivity(db, {
    action: 'apply',
    entityType: 'pipeline',
    entityId: created.id,
    actor: req.user.email,
    summary: `${seafarer.full_name} se postuló a ${vacancy.title}`,
  });

  return res.status(201).json({
    ok: true,
    data: {
      id: created.id,
      vacancyId: created.vacancy_id,
      seafarerId: created.seafarer_id,
      stage: created.stage,
      coverNote: created.cover_note,
      createdAt: created.created_at,
    },
  });
});

export default router;
