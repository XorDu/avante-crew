import { Router } from 'express';
import { getDb, logActivity } from '../db/database.js';
import { hashPassword, verifyPassword, signToken } from '../utils/crypto.js';
import { AVANTE_RECRUITER_CODE } from '../config/constants.js';
import { requireAuth } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { validateBody } from '../middleware/validate.js';
import { buildSeafarerProfile } from '../services/seafarerService.js';

const router = Router();

function formatUserResponse(userRow) {
  return {
    id: userRow.id,
    fullName: userRow.full_name,
    email: userRow.email,
    role: userRow.role,
    seafarerId: userRow.seafarer_id || null,
  };
}

/**
 * POST /api/auth/register
 */
router.post(
  '/register',
  authRateLimiter,
  validateBody({
    fullName: { required: true, type: 'string', minLength: 2 },
    email: { required: true, type: 'string', email: true },
    password: { required: true, type: 'string', minLength: 8 },
    role: { type: 'string', enum: ['seafarer', 'recruiter'] },
    sector: { type: 'string', enum: ['merchant', 'yacht'] },
  }),
  (req, res) => {
    const db = getDb();
    const {
      fullName,
      email,
      password,
      role = 'seafarer',
      nationality = 'Venezolana',
      rank = 'Segundo Oficial de Cubierta',
      department = 'Cubierta',
      sector = 'merchant',
      homePort = 'Puerto Ordaz (Orinoco)',
      phone = '',
      recruiterCode = '',
      jobTitle = '',
    } = req.body;

    if (role === 'recruiter') {
      const code = String(recruiterCode || '').trim();
      if (!code || code !== AVANTE_RECRUITER_CODE) {
        return res.status(403).json({
          ok: false,
          error: 'Código de invitación corporativo AVANTE inválido o faltante.',
        });
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = ?')
      .get(normalizedEmail);
    if (existing) {
      return res.status(409).json({
        ok: false,
        error: 'Ya existe una cuenta registrada con ese correo electrónico.',
      });
    }

    let seafarerId = null;
    if (role === 'seafarer') {
      const existingSeafarer = db
        .prepare('SELECT id FROM seafarers WHERE lower(email) = ?')
        .get(normalizedEmail);

      if (existingSeafarer) {
        seafarerId = existingSeafarer.id;
      } else {
        const initials = fullName
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((p) => p[0].toUpperCase())
          .join('');
        const sRes = db
          .prepare(
            `INSERT INTO seafarers (
              full_name, email, phone, nationality, home_port, rank, department, sector,
              available_for_hire, availability_status, avatar_initials
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'available', ?)`
          )
          .run(
            fullName.trim(),
            normalizedEmail,
            phone,
            nationality,
            homePort,
            rank,
            department,
            sector,
            initials
          );
        seafarerId = Number(sRes.lastInsertRowid);
      }
    }

    const pwHash = hashPassword(password);
    const uRes = db
      .prepare(
        'INSERT INTO users (full_name, email, password_hash, role, seafarer_id) VALUES (?, ?, ?, ?, ?)'
      )
      .run(fullName.trim(), normalizedEmail, pwHash, role, seafarerId);

    const userRow = db
      .prepare('SELECT id, full_name, email, role, seafarer_id FROM users WHERE id = ?')
      .get(uRes.lastInsertRowid);

    const token = signToken({
      sub: userRow.id,
      email: userRow.email,
      role: userRow.role,
      seafarerId: userRow.seafarer_id,
    });

    logActivity(db, {
      action: 'register',
      entityType: 'user',
      entityId: userRow.id,
      actor: userRow.email,
      summary: `Nuevo registro (${role}): ${userRow.full_name}${jobTitle ? ` · ${String(jobTitle).trim()}` : ''}`,
    });

    return res.status(201).json({
      ok: true,
      data: {
        token,
        user: formatUserResponse(userRow),
        seafarerId,
      },
    });
  }
);

/**
 * POST /api/auth/login
 */
router.post(
  '/login',
  authRateLimiter,
  validateBody({
    email: { required: true, type: 'string', email: true },
    password: { required: true, type: 'string', minLength: 1 },
  }),
  (req, res) => {
    const db = getDb();
    const normalizedEmail = req.body.email.trim().toLowerCase();
    const userRow = db
      .prepare('SELECT * FROM users WHERE lower(email) = ?')
      .get(normalizedEmail);

    if (!userRow || !verifyPassword(req.body.password, userRow.password_hash)) {
      return res.status(401).json({
        ok: false,
        error: 'Credenciales inválidas. Verifique correo y contraseña.',
      });
    }

    const token = signToken({
      sub: userRow.id,
      email: userRow.email,
      role: userRow.role,
      seafarerId: userRow.seafarer_id,
    });

    return res.json({
      ok: true,
      data: {
        token,
        user: formatUserResponse(userRow),
        seafarerId: userRow.seafarer_id || null,
      },
    });
  }
);

/**
 * POST /api/auth/demo-session
 */
router.post(
  '/demo-session',
  authRateLimiter,
  validateBody({
    role: { required: true, type: 'string', enum: ['recruiter', 'seafarer'] },
  }),
  (req, res) => {
    const db = getDb();
    const targetEmail =
      req.body.role === 'recruiter'
        ? 'reclutador@avantebureau.com'
        : 'marino@avantebureau.com';

    let userRow = db
      .prepare('SELECT * FROM users WHERE lower(email) = ?')
      .get(targetEmail);
    if (!userRow) {
      userRow = db
        .prepare('SELECT * FROM users WHERE role = ? ORDER BY id ASC LIMIT 1')
        .get(req.body.role);
    }

    if (!userRow) {
      return res.status(404).json({
        ok: false,
        error: `No existe un usuario demo configurado para el rol ${req.body.role}.`,
      });
    }

    const token = signToken({
      sub: userRow.id,
      email: userRow.email,
      role: userRow.role,
      seafarerId: userRow.seafarer_id,
    });

    return res.json({
      ok: true,
      data: {
        token,
        user: formatUserResponse(userRow),
        seafarerId: userRow.seafarer_id || null,
      },
    });
  }
);

/**
 * POST /api/auth/logout
 */
router.post('/logout', (_req, res) => {
  return res.json({
    ok: true,
    data: { loggedOut: true },
  });
});

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  let seafarer = null;
  if (req.user.seafarerId) {
    const sRow = db
      .prepare('SELECT * FROM seafarers WHERE id = ?')
      .get(req.user.seafarerId);
    if (sRow) {
      seafarer = buildSeafarerProfile(db, sRow, { full: true });
    }
  }

  return res.json({
    ok: true,
    data: {
      user: req.user,
      seafarerId: req.user.seafarerId || null,
      seafarer,
    },
  });
});

export default router;
