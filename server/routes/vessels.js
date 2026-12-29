import { Router } from 'express';
import { getDb, logActivity } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseId, validateBody, coerceNumericFields } from '../middleware/validate.js';
import { computeDaysRemaining, evaluateCompliance } from '../services/complianceService.js';

const router = Router();

function formatVessel(db, v) {
  const assignments = db
    .prepare(
      `SELECT va.*, s.full_name, s.email, s.phone, s.rank AS seafarer_rank, s.home_port
       FROM vessel_assignments va
       JOIN seafarers s ON s.id = va.seafarer_id
       WHERE va.vessel_id = ? AND va.active = 1
       ORDER BY va.disembark_date ASC`
    )
    .all(v.id);

  const onboardCrew = assignments.map((a) => {
    const sRow = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(a.seafarer_id);
    const docs = db.prepare('SELECT * FROM documents WHERE seafarer_id = ?').all(a.seafarer_id);
    const comp = evaluateCompliance(db, sRow, docs, { vesselType: v.vessel_type });
    return {
      assignmentId: a.id,
      seafarerId: a.seafarer_id,
      fullName: a.full_name,
      rankOnboard: a.rank_onboard,
      embarkDate: a.embark_date,
      disembarkDate: a.disembark_date,
      daysToDisembark: computeDaysRemaining(a.disembark_date),
      notes: a.notes || '',
      complianceSummary: comp.complianceSummary,
    };
  });

  const earliestDisembark = onboardCrew
    .map((c) => c.daysToDisembark)
    .filter((d) => d !== null)
    .sort((a, b) => a - b)[0];

  const vesselDays = computeDaysRemaining(v.next_relief_date);
  const daysToRelief =
    earliestDisembark !== undefined ? earliestDisembark : vesselDays;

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

/**
 * GET /api/vessels
 */
router.get('/', (_req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM vessels ORDER BY id ASC').all();
  return res.json({
    ok: true,
    data: rows.map((v) => formatVessel(db, v)),
  });
});

/**
 * POST /api/vessels
 */
router.post(
  '/',
  requireAuth,
  requireRole('recruiter', 'admin'),
  validateBody({
    name: { required: true, type: 'string', minLength: 2 },
    imoNumber: { required: true, type: 'string', minLength: 5 },
    vesselType: { required: true, type: 'string', minLength: 2 },
    status: { type: 'string', enum: ['operational', 'drydock', 'standby'] },
  }),
  (req, res) => {
    const db = getDb();
    const b = req.body;
    const dup = db
      .prepare('SELECT id FROM vessels WHERE imo_number = ?')
      .get(b.imoNumber.trim());
    if (dup) {
      return res.status(409).json({
        ok: false,
        error: 'Ya existe un buque registrado con ese número IMO.',
      });
    }

    const resIns = db
      .prepare(
        `INSERT INTO vessels (name, imo_number, flag, vessel_type, dwt, engine_power, port_of_operation, status, next_relief_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        b.name.trim(),
        b.imoNumber.trim(),
        b.flag || 'Venezuela',
        b.vesselType.trim(),
        b.dwt || '',
        b.enginePower || '',
        b.portOfOperation || 'Puerto Ordaz (Orinoco)',
        b.status || 'operational',
        b.nextReliefDate || '',
        b.notes || ''
      );

    const created = db
      .prepare('SELECT * FROM vessels WHERE id = ?')
      .get(resIns.lastInsertRowid);

    logActivity(db, {
      action: 'create',
      entityType: 'vessel',
      entityId: created.id,
      actor: req.user.email,
      summary: `Buque añadido a flota AVANTE: ${created.name} (IMO ${created.imo_number})`,
    });

    return res.status(201).json({
      ok: true,
      data: formatVessel(db, created),
    });
  }
);

/**
 * PUT /api/vessels/:id
 */
router.put('/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de buque inválido.' });
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM vessels WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Buque no encontrado.' });
  }

  const b = req.body || {};
  const nextImo = b.imoNumber !== undefined ? String(b.imoNumber).trim() : existing.imo_number;
  if (b.imoNumber !== undefined) {
    if (nextImo.length < 5) {
      return res.status(400).json({ ok: false, error: 'El número IMO debe tener al menos 5 caracteres.' });
    }
    const dupImo = db
      .prepare('SELECT id FROM vessels WHERE imo_number = ? AND id != ?')
      .get(nextImo, id);
    if (dupImo) {
      return res.status(409).json({
        ok: false,
        error: 'Ya existe otro buque registrado con ese número IMO.',
      });
    }
  }

  db.prepare(
    `UPDATE vessels SET
      name = ?, imo_number = ?, flag = ?, vessel_type = ?, dwt = ?,
      engine_power = ?, port_of_operation = ?, status = ?, next_relief_date = ?, notes = ?
     WHERE id = ?`
  ).run(
    b.name ?? existing.name,
    nextImo,
    b.flag ?? existing.flag,
    b.vesselType ?? existing.vessel_type,
    b.dwt ?? existing.dwt,
    b.enginePower ?? existing.engine_power,
    b.portOfOperation ?? existing.port_of_operation,
    b.status ?? existing.status,
    b.nextReliefDate ?? existing.next_relief_date,
    b.notes ?? existing.notes,
    id
  );

  const updated = db.prepare('SELECT * FROM vessels WHERE id = ?').get(id);
  return res.json({ ok: true, data: formatVessel(db, updated) });
});

/**
 * POST /api/vessels/:id/assign
 */
router.post(
  '/:id/assign',
  requireAuth,
  requireRole('recruiter', 'admin'),
  coerceNumericFields('seafarerId'),
  validateBody({
    seafarerId: { required: true, type: 'number' },
    rankOnboard: { required: true, type: 'string', minLength: 2 },
    embarkDate: { required: true, type: 'string' },
    disembarkDate: { required: true, type: 'string' },
  }),
  (req, res) => {
    const vesselId = parseId(req.params.id);
    if (!vesselId) {
      return res.status(400).json({ ok: false, error: 'ID de buque inválido.' });
    }
    const seafarerId = parseId(req.body.seafarerId);
    if (!seafarerId) {
      return res.status(400).json({ ok: false, error: 'seafarerId debe ser un identificador numérico válido.' });
    }
    const db = getDb();
    const vessel = db.prepare('SELECT * FROM vessels WHERE id = ?').get(vesselId);
    if (!vessel) {
      return res.status(404).json({ ok: false, error: 'Buque no encontrado.' });
    }

    const { rankOnboard, embarkDate, disembarkDate, notes = '' } = req.body;
    const seafarer = db.prepare('SELECT * FROM seafarers WHERE id = ?').get(seafarerId);
    if (!seafarer) {
      return res.status(404).json({ ok: false, error: 'Marino no encontrado.' });
    }

    // Deactivate any previous active assignment for this seafarer
    db.prepare('UPDATE vessel_assignments SET active = 0 WHERE seafarer_id = ?').run(seafarerId);

    db.prepare(
      `INSERT INTO vessel_assignments (vessel_id, seafarer_id, rank_onboard, embark_date, disembark_date, active, notes)
       VALUES (?, ?, ?, ?, ?, 1, ?)`
    ).run(vesselId, seafarerId, rankOnboard, embarkDate, disembarkDate, notes);

    db.prepare(
      "UPDATE seafarers SET availability_status = 'onboard', available_for_hire = 0, updated_at = datetime('now') WHERE id = ?"
    ).run(seafarerId);

    // Update vessel next_relief_date if earlier or empty
    if (!vessel.next_relief_date || disembarkDate < vessel.next_relief_date) {
      db.prepare('UPDATE vessels SET next_relief_date = ? WHERE id = ?').run(
        disembarkDate,
        vesselId
      );
    }

    logActivity(db, {
      action: 'embark',
      entityType: 'vessel',
      entityId: vesselId,
      actor: req.user.email,
      summary: `${seafarer.full_name} embarcado en ${vessel.name} como ${rankOnboard}`,
    });

    const refreshed = db.prepare('SELECT * FROM vessels WHERE id = ?').get(vesselId);
    return res.status(201).json({
      ok: true,
      data: formatVessel(db, refreshed),
    });
  }
);

/**
 * POST /api/vessels/:id/relief-vacancy
 * 1-click opens an urgent relief vacancy for an upcoming disembarkation
 */
router.post(
  '/:id/relief-vacancy',
  requireAuth,
  requireRole('recruiter', 'admin'),
  (req, res) => {
    const vesselId = parseId(req.params.id);
    if (!vesselId) {
      return res.status(400).json({ ok: false, error: 'ID de buque inválido.' });
    }
    const db = getDb();
    const vessel = db.prepare('SELECT * FROM vessels WHERE id = ?').get(vesselId);
    if (!vessel) {
      return res.status(404).json({ ok: false, error: 'Buque no encontrado.' });
    }

    const activeCrew = db
      .prepare(
        'SELECT * FROM vessel_assignments WHERE vessel_id = ? AND active = 1 ORDER BY disembark_date ASC LIMIT 1'
      )
      .get(vesselId);

    const rankRequired =
      req.body?.rankRequired ||
      activeCrew?.rank_onboard ||
      'Primer Oficial de Navegación';
    const embarkDate =
      req.body?.embarkDate ||
      activeCrew?.disembark_date ||
      vessel.next_relief_date ||
      new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);

    const department =
      /máquinas|ingeniero|motorista/i.test(rankRequired)
        ? 'Máquinas'
        : /electrotécnico|eto/i.test(rankRequired)
          ? 'Electrotecnia'
          : 'Cubierta';

    // Pull mandatory rules for this rank + vesselType
    const rules = db
      .prepare(
        "SELECT cert_code FROM requirement_rules WHERE rank = ? AND (vessel_type = 'ALL' OR vessel_type = ?) AND mandatory = 1"
      )
      .all(rankRequired, vessel.vessel_type);
    const baseCerts = ['INEA-CM', 'INEA-TIT', 'INEA-MED', ...rules.map((r) => r.cert_code)];
    const uniqueCerts = Array.from(new Set(baseCerts));

    const title =
      req.body?.title ||
      `Relevo Urgente: ${rankRequired} — ${vessel.name}`;

    const ins = db
      .prepare(
        `INSERT INTO vacancies (
          title, vessel_id, vessel_name, vessel_type, rank_required, department,
          sector, contract_months, salary_range, embark_port, urgency, embark_date,
          min_sea_months, min_english_level, description, required_cert_codes_json, status
        ) VALUES (?, ?, ?, ?, ?, ?, 'merchant', ?, ?, ?, 'urgent', ?, 12, 'B2', ?, ?, 'open')`
      )
      .run(
        title,
        vessel.id,
        vessel.name,
        vessel.vessel_type,
        rankRequired,
        department,
        Number(req.body?.contractMonths || 4),
        req.body?.salaryRange || 'Según escala AVANTE Bureau Shipping',
        vessel.port_of_operation,
        embarkDate,
        req.body?.description ||
          `Vacante de relevo generada automáticamente desde Flota para ${vessel.name} (${vessel.port_of_operation}).`,
        JSON.stringify(uniqueCerts)
      );

    const created = db
      .prepare('SELECT * FROM vacancies WHERE id = ?')
      .get(ins.lastInsertRowid);

    logActivity(db, {
      action: 'relief_vacancy',
      entityType: 'vacancy',
      entityId: created.id,
      actor: req.user.email,
      summary: `Vacante de relevo urgente creada: ${title}`,
    });

    return res.status(201).json({
      ok: true,
      data: {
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
      },
    });
  }
);

export default router;
