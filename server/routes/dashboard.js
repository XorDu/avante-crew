import { Router } from 'express';
import { getDb } from '../db/database.js';
import { buildSeafarerProfile } from '../services/seafarerService.js';
import { computeDaysRemaining } from '../services/complianceService.js';

const router = Router();

/**
 * GET /api/dashboard/summary
 */
router.get('/summary', (_req, res) => {
  const db = getDb();
  const seafarerRows = db.prepare('SELECT * FROM seafarers').all();
  const profiles = seafarerRows.map((row) => buildSeafarerProfile(db, row));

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

  const activeVacancies = db
    .prepare("SELECT COUNT(*) AS count FROM vacancies WHERE status = 'open'")
    .get().count;

  const vesselsCount = db.prepare('SELECT COUNT(*) AS count FROM vessels').get().count;

  const vesselRows = db
    .prepare('SELECT * FROM vessels ORDER BY next_relief_date ASC')
    .all();

  const reliefStmt = db.prepare(
    `SELECT va.rank_onboard, va.disembark_date, s.full_name AS seafarer_name
     FROM vessel_assignments va
     JOIN seafarers s ON s.id = va.seafarer_id
     WHERE va.vessel_id = ? AND va.active = 1
     ORDER BY va.disembark_date ASC
     LIMIT 1`
  );

  const upcomingReliefs = vesselRows
    .map((v) => {
      const assignment = reliefStmt.get(v.id);
      const disembarkDate = assignment?.disembark_date || null;
      const effectiveDate = disembarkDate || v.next_relief_date || null;
      if (!effectiveDate) return null;
      return {
        vesselId: v.id,
        vesselName: v.name,
        imoNumber: v.imo_number,
        vesselType: v.vessel_type,
        portOfOperation: v.port_of_operation,
        seafarerName: assignment?.seafarer_name || null,
        rankOnboard: assignment?.rank_onboard || null,
        disembarkDate,
        nextReliefDate: v.next_relief_date || effectiveDate,
        daysToRelief: computeDaysRemaining(effectiveDate),
      };
    })
    .filter(Boolean)
    .sort((a, b) => (a.daysToRelief ?? 999) - (b.daysToRelief ?? 999))
    .slice(0, 5);

  const pipelineRows = db
    .prepare('SELECT stage, COUNT(*) AS count FROM pipeline_applications GROUP BY stage')
    .all();
  const pipelineCounts = {
    postulado: 0,
    revision_documental: 0,
    entrevista: 0,
    terna_final: 0,
    embarcado: 0,
    descartado: 0,
  };
  for (const r of pipelineRows) {
    pipelineCounts[r.stage] = r.count;
  }

  const recentActivity = db
    .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 10')
    .all()
    .map((l) => ({
      id: l.id,
      action: l.action,
      entityType: l.entity_type,
      entityId: l.entity_id,
      actor: l.actor,
      summary: l.summary,
      createdAt: l.created_at,
    }));

  return res.json({
    ok: true,
    data: {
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
    },
  });
});

export default router;
