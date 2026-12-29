import { Router } from 'express';
import { INEA_REFERENCE } from '../config/constants.js';
import { getDb, logActivity } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { parseId, validateBody } from '../middleware/validate.js';

const router = Router();

/**
 * GET /api/matrix
 */
router.get('/', (_req, res) => {
  const db = getDb();
  const catalogRows = db
    .prepare('SELECT * FROM requirement_catalog ORDER BY mandatory_all DESC, category ASC, code ASC')
    .all();

  const ruleRows = db
    .prepare(
      `SELECT r.*, c.name_es, c.name_en, c.category
       FROM requirement_rules r
       LEFT JOIN requirement_catalog c ON c.code = r.cert_code
       ORDER BY r.rank ASC, r.vessel_type ASC, r.cert_code ASC`
    )
    .all();

  const catalog = catalogRows.map((c) => ({
    id: c.id,
    code: c.code,
    nameEs: c.name_es,
    nameEn: c.name_en,
    category: c.category,
    defaultValidityMonths: c.default_validity_months,
    authority: c.authority,
    mandatoryAll: Boolean(c.mandatory_all),
    notes: c.notes || '',
  }));

  const rules = ruleRows.map((r) => ({
    id: r.id,
    rank: r.rank,
    vesselType: r.vessel_type,
    certCode: r.cert_code,
    certNameEs: r.name_es || r.cert_code,
    certNameEn: r.name_en || r.cert_code,
    category: r.category || 'STCW',
    mandatory: Boolean(r.mandatory),
    validityMonths: r.validity_months,
    authority: r.authority,
  }));

  const groupedByRank = {};
  for (const rule of rules) {
    if (!groupedByRank[rule.rank]) groupedByRank[rule.rank] = {};
    if (!groupedByRank[rule.rank][rule.vesselType]) {
      groupedByRank[rule.rank][rule.vesselType] = [];
    }
    groupedByRank[rule.rank][rule.vesselType].push(rule);
  }

  return res.json({
    ok: true,
    data: {
      catalog,
      rules,
      groupedByRank,
      ineaReference: INEA_REFERENCE,
    },
  });
});

/**
 * POST /api/matrix/rules
 */
router.post(
  '/rules',
  requireAuth,
  requireRole('recruiter', 'admin'),
  validateBody({
    rank: { required: true, type: 'string', minLength: 2 },
    certCode: { required: true, type: 'string', minLength: 2 },
    authority: { type: 'string', enum: ['INEA', 'OMI/STCW', 'Empresa'] },
  }),
  (req, res) => {
    const db = getDb();
    const {
      rank,
      vesselType = 'ALL',
      certCode,
      mandatory = true,
      validityMonths = 60,
      authority = 'OMI/STCW',
    } = req.body;

    const cat = db
      .prepare('SELECT code, default_validity_months, authority FROM requirement_catalog WHERE code = ?')
      .get(certCode);
    if (!cat) {
      return res.status(404).json({
        ok: false,
        error: `El código de certificado '${certCode}' no existe en el catálogo.`,
      });
    }

    const existing = db
      .prepare(
        'SELECT id FROM requirement_rules WHERE rank = ? AND vessel_type = ? AND cert_code = ?'
      )
      .get(rank, vesselType, certCode);

    let ruleId;
    if (existing) {
      db.prepare(
        'UPDATE requirement_rules SET mandatory = ?, validity_months = ?, authority = ? WHERE id = ?'
      ).run(
        mandatory ? 1 : 0,
        Number(validityMonths || cat.default_validity_months),
        authority || cat.authority,
        existing.id
      );
      ruleId = existing.id;
    } else {
      const ins = db
        .prepare(
          'INSERT INTO requirement_rules (rank, vessel_type, cert_code, mandatory, validity_months, authority) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(
          rank,
          vesselType,
          certCode,
          mandatory ? 1 : 0,
          Number(validityMonths || cat.default_validity_months),
          authority || cat.authority
        );
      ruleId = Number(ins.lastInsertRowid);
    }

    const saved = db
      .prepare(
        `SELECT r.*, c.name_es, c.name_en, c.category
         FROM requirement_rules r
         LEFT JOIN requirement_catalog c ON c.code = r.cert_code
         WHERE r.id = ?`
      )
      .get(ruleId);

    logActivity(db, {
      action: 'matrix_rule',
      entityType: 'matrix',
      entityId: ruleId,
      actor: req.user.email,
      summary: `Regla actualizada: ${rank} (${vesselType}) requiere ${certCode}`,
    });

    return res.status(existing ? 200 : 201).json({
      ok: true,
      data: {
        id: saved.id,
        rank: saved.rank,
        vesselType: saved.vessel_type,
        certCode: saved.cert_code,
        certNameEs: saved.name_es || saved.cert_code,
        certNameEn: saved.name_en || saved.cert_code,
        mandatory: Boolean(saved.mandatory),
        validityMonths: saved.validity_months,
        authority: saved.authority,
      },
    });
  }
);

/**
 * DELETE /api/matrix/rules/:id
 */
router.delete('/rules/:id', requireAuth, requireRole('recruiter', 'admin'), (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ ok: false, error: 'ID de regla inválido.' });
  }
  const db = getDb();
  const existing = db.prepare('SELECT id FROM requirement_rules WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ ok: false, error: 'Regla no encontrada.' });
  }
  db.prepare('DELETE FROM requirement_rules WHERE id = ?').run(id);
  return res.json({ ok: true, data: { deletedId: id } });
});

/**
 * POST /api/matrix/catalog
 */
router.post(
  '/catalog',
  requireAuth,
  requireRole('recruiter', 'admin'),
  validateBody({
    code: { required: true, type: 'string', minLength: 2 },
    nameEs: { required: true, type: 'string', minLength: 2 },
    nameEn: { required: true, type: 'string', minLength: 2 },
    authority: { type: 'string', enum: ['INEA', 'OMI/STCW', 'Empresa'] },
  }),
  (req, res) => {
    const db = getDb();
    const b = req.body;
    const code = b.code.trim().toUpperCase();
    const dup = db.prepare('SELECT id FROM requirement_catalog WHERE code = ?').get(code);
    if (dup) {
      return res.status(409).json({
        ok: false,
        error: `El código '${code}' ya existe en el catálogo INEA/STCW.`,
      });
    }

    const ins = db
      .prepare(
        `INSERT INTO requirement_catalog (code, name_es, name_en, category, default_validity_months, authority, mandatory_all, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        code,
        b.nameEs.trim(),
        b.nameEn.trim(),
        b.category || 'STCW',
        Number(b.defaultValidityMonths || 60),
        b.authority || 'OMI/STCW',
        b.mandatoryAll ? 1 : 0,
        b.notes || ''
      );

    const created = db
      .prepare('SELECT * FROM requirement_catalog WHERE id = ?')
      .get(ins.lastInsertRowid);

    return res.status(201).json({
      ok: true,
      data: {
        id: created.id,
        code: created.code,
        nameEs: created.name_es,
        nameEn: created.name_en,
        category: created.category,
        defaultValidityMonths: created.default_validity_months,
        authority: created.authority,
        mandatoryAll: Boolean(created.mandatory_all),
        notes: created.notes || '',
      },
    });
  }
);

export default router;
