/**
 * Sliding-Window In-Memory Rate Limiter
 */
export function createRateLimiter({ windowMs = 60_000, max = 600, message = 'Demasiadas solicitudes. Intente nuevamente en unos momentos.' } = {}) {
  const hits = new Map();

  // Periodic cleanup to avoid unbounded memory growth
  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [key, timestamps] of hits.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, recent);
      }
    }
  }, Math.max(windowMs, 30_000));
  if (typeof timer.unref === 'function') timer.unref();

  return function rateLimitMiddleware(req, res, next) {
    // Allow automated tests to run rapidly unless explicitly testing rate limit
    if (process.env.NODE_ENV === 'test' && req.headers['x-test-ratelimit'] !== '1') {
      return next();
    }

    const now = Date.now();
    const cutoff = now - windowMs;
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl || ''}`;

    const timestamps = (hits.get(key) || []).filter((ts) => ts > cutoff);
    if (timestamps.length >= max) {
      const retryAfter = Math.ceil((timestamps[0] + windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(retryAfter, 1)));
      return res.status(429).json({
        ok: false,
        error: message,
      });
    }

    timestamps.push(now);
    hits.set(key, timestamps);
    return next();
  };
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 600,
  message: 'Límite de solicitudes API excedido. Por favor espere un minuto.',
});

export const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  message: 'Demasiados intentos de autenticación. Espere un minuto antes de reintentar.',
});
