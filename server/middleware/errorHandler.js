import multer from 'multer';

/**
 * 404 Handler for unmatched /api/* endpoints
 */
export function notFoundApi(req, res) {
  return res.status(404).json({
    ok: false,
    error: `Endpoint no encontrado: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Centralized JSON Error Handler
 */
export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'El archivo excede el tamaño máximo permitido de 8 MB.'
        : `Error al procesar el archivo adjunto: ${err.message}`;
    return res.status(400).json({ ok: false, error: msg });
  }

  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      ok: false,
      error: 'JSON malformado en el cuerpo de la solicitud.',
    });
  }

  const status = err?.status || err?.statusCode || 500;
  const message =
    status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Error interno del servidor en AVANTE Crew.'
      : err?.message || 'Error inesperado en el servidor.';

  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[AVANTE ERROR]', err);
  }

  return res.status(status).json({
    ok: false,
    error: message,
    ...(err?.details ? { details: err.details } : {}),
  });
}
