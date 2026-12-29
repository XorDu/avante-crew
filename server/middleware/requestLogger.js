/**
 * Concise Structured HTTP Request Logger (silenced when NODE_ENV === 'test')
 */
export function requestLogger(req, res, next) {
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const elapsedMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const line = {
      ts: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl || req.url,
      status: res.statusCode,
      ms: Number(elapsedMs.toFixed(1)),
      user: req.user?.email || 'anon',
    };
    console.log(`[AVANTE] ${line.method} ${line.path} -> ${line.status} (${line.ms}ms)`);
  });

  return next();
}
