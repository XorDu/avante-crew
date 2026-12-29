import { verifyToken } from '../utils/crypto.js';
import { getDb } from '../db/database.js';

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

/**
 * Populates req.user if a valid Bearer token is present; otherwise continues anonymously.
 */
export function optionalAuth(req, _res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  const payload = verifyToken(token);
  if (!payload || !payload.sub) {
    req.user = null;
    return next();
  }

  try {
    const db = getDb();
    const user = db
      .prepare('SELECT id, full_name, email, role, seafarer_id FROM users WHERE id = ?')
      .get(payload.sub);
    if (user) {
      req.user = {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        seafarerId: user.seafarer_id,
      };
    } else {
      req.user = null;
    }
  } catch {
    req.user = null;
  }

  return next();
}

/**
 * Requires an authenticated user; responds 401 otherwise.
 */
export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      ok: false,
      error: 'Autenticación requerida. Inicie sesión para continuar.',
    });
  }
  return next();
}

/**
 * Requires the authenticated user to hold one of the allowed roles.
 */
export function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({
        ok: false,
        error: 'Autenticación requerida.',
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        ok: false,
        error: `Acceso denegado. Se requiere rol: ${roles.join(' o ')}.`,
      });
    }
    return next();
  };
}
