import { Router } from 'express';
import { PIPELINE_STAGES } from '../config/constants.js';
import { getDb, logActivity } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseId, validateBody, coerceNumericFields } from '../middleware/validate.js';
import { buildSeafarerProfile } from '../services/seafarerService.js';
import { scoreCandidateForVacancy } from '../services/matchingEngine.js';

const router = Router();

function enrichApplication(db, appRow) {
  const seafarerRow = db
    .prepare('SELECT * FROM seafarers WHERE id = ?')
    .get(appRow.seafarer_id);
  const vacancyRow = db
    .prepare('SELECT * FROM vacancies WHERE id = ?')
    .get(appRow.vacancy_id);

  const seafarer = seafarerRow ? buildSeafarerProfile(db, seafarerRow) : null;
  const scored =
    seafarerRow && vacancyRow
      ? scoreCandidateForVacancy(db, seafarerRow, vacancyRow)
      : null;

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

/**
 * GET /api/pipeline
 */
router.get('/', (req, res) => {
  const db = getDb();
  const { vacancyId = '', stage = '' } = req.query;

  const conditions = [];
  const params = [];

  if (vacancyId) {
    const vId = parseId(vacancyId);
    if (!vId) return res.status(400).json({ ok: false, error: 'vacancyId inválido.' });
    conditions.push('vacancy_id = ?');
    params.push(vId);
  }
  if (stage) {
    conditions.push('stage = ?');
    params.push(stage);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM pipeline_applications ${whereSql} ORDER BY updated_at DESC, id DESC`)
    .all(...params);

  const data = rows.map((r) => enrichApplication(db, r));
  return res.json({ ok: true, data });
});

/**
 * POST /api/pipeline/compare
 * Side-by-side comparison matrix ("Leer y Elegir")
 */
router.post(
  '/compare',
  validateBody({
    seafarerIds: { required: true, type: 'array' },
  }),
  (req, res) => {
    const db = getDb();
    const { seafarerIds, vacancyId = null } = req.body;

    if (!seafarerIds || seafarerIds.length === 0) {
      return res.status(400).json({
        ok: false,
        error: 'Debe seleccionar al menos un marino para comparar.',
      });
    }

    const cleanIds = seafarerIds.map((id) => parseId(id)).filter(Boolean);
    if (cleanIds.length === 0) {
      return res.status(400).json({ ok: false, error: 'IDs de marinos inválidos.' });
    }

    let vacancyRow = null;
    if (vacancyId) {
      const vId = parseId(vacancyId);
      if (vId) {
        vacancyRow = db.prepare('SELECT * FROM vacancies WHERE id = ?').get(vId);
      }
    }

    const candidates = [];
    for (const sId of cleanIds) {
      const sRow = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(sId);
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

    return res.json({
      ok: true,
      data: {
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
      },
    });
  }
);

/**
 * POST /api/pipeline
 */
router.post(
  '/',
  requireAuth,
  requireRole('recruiter', 'admin'),
  coerceNumericFields('vacancyId', 'seafarerId'),
  validateBody({
    vacancyId: { required: true, type: 'number' },
    seafarerId: { required: true, type: 'number' },
    stage: { type: 'string', enum: PIPELINE_STAGES },
  }),
  (req, res) => {
    const db = getDb();
    const vacancyId = parseId(req.body.vacancyId);
    const seafarerId = parseId(req.body.seafarerId);
    if (!vacancyId || !seafarerId) {
      return res.status(400).json({
        ok: false,
        error: 'vacancyId y seafarerId deben ser identificadores numéricos válidos.',
      });
    }
    const { stage = 'postulado', notes = '', rating = 0 } = req.body;

    const vacancy = db.prepare('SELECT id, title FROM vacancies WHERE id = ?').get(vacancyId);
    if (!vacancy) {
      return res.status(404).json({ ok: false, error: 'Vacante no encontrada.' });
    }
    const seafarer = db.prepare('SELECT id, full_name FROM seafarers WHERE id = ?').get(seafarerId);
    if (!seafarer) {
      return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
    }

    const existing = db
      .prepare('SELECT * FROM pipeline_applications WHERE vacancy_id = ? AND seafarer_id = ?')
      .get(vacancyId, seafarerId);

    if (existing) {
      db.prepare(
        "UPDATE pipeline_applications SET stage = ?, notes = ?, rating = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(stage, notes || existing.notes, Number(rating || existing.rating), existing.id);
      const updated = db
        .prepare('SELECT * FROM pipeline_applications WHERE id = ?')
        .get(existing.id);
      return res.json({ ok: true, data: enrichApplication(db, updated) });
    }

    const result = db
      .prepare(
        `INSERT INTO pipeline_applications (vacancy_id, seafarer_id, stage, rating, notes)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(vacancyId, seafarerId, stage, Number(rating || 0), notes);

    const created = db
      .prepare('SELECT * FROM pipeline_applications WHERE id = ?')
      .get(result.lastInsertRowid);

    logActivity(db, {
      action: 'shortlist',
      entityType: 'pipeline',
      entityId: created.id,
      actor: req.user.email,
      summary: `${seafarer.full_name} agregado al pipeline (${stage}) para ${vacancy.title}`,
    });

    return res.status(201).json({
      ok: true,
      data: enrichApplication(db, created),
    });
  }
);

/**
 * PATCH /api/pipeline/:id
 */
router.patch(
  '/:id',
  requireAuth,
  requireRole('recruiter', 'admin'),
  validateBody({
    stage: { type: 'string', enum: PIPELINE_STAGES },
    rating: { type: 'number', min: 0, max: 5 },
  }),
  (req, res) => {
    const id = parseId(req.params.id);
    if (!id) {
      return res.status(400).json({ ok: false, error: 'ID de aplicación inválido.' });
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT * FROM pipeline_applications WHERE id = ?')
      .get(id);
    if (!existing) {
      return res.status(404).json({ ok: false, error: 'Registro de pipeline no encontrado.' });
    }

    const b = req.body;
    const nextStage = b.stage ?? existing.stage;
    const nextRating = b.rating !== undefined ? Number(b.rating) : existing.rating;
    const nextNotes = b.notes !== undefined ? b.notes : existing.notes;
    const nextInterview = b.interviewDate !== undefined ? b.interviewDate : existing.interview_date;

    db.prepare(
      `UPDATE pipeline_applications
       SET stage = ?, rating = ?, notes = ?, interview_date = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(nextStage, nextRating, nextNotes, nextInterview, id);

    logActivity(db, {
      action: 'stage_change',
      entityType: 'pipeline',
      entityId: id,
      actor: req.user.email,
      summary: `Candidato movido a etapa '${nextStage}'`,
    });

    const updated = db
      .prepare('SELECT * FROM pipeline_applications WHERE id = ?')
      .get(id);
    return res.json({
      ok: true,
      data: enrichApplication(db, updated),
    });
  }
);

/**
 * DELETE /api/pipeline/:id
 */
router.delete('/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID inválido.' });
  }
  const db = getDb();
  const existing = db.prepare('SELECT id FROM pipeline_applications WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Registro no encontrado.' });
  }
  db.prepare('DELETE FROM pipeline_applications WHERE id = ?').run(id);
  return res.json({ ok: true, data: { deletedId: id } });
});

export default router;
