/**
 * Reusable Field Validation Middleware
 */
export function validateBody(schema = {}) {
  return function validator(req, res, next) {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        ok: false,
        error: 'El cuerpo de la solicitud debe ser un objeto JSON válido.',
      });
    }

    const errors = [];
    for (const [field, rule] of Object.entries(schema)) {
      const value = body[field];
      const isEmpty =
        value === undefined ||
        value === null ||
        (typeof value === 'string' && value.trim() === '');

      if (rule.required && isEmpty) {
        errors.push(`El campo '${field}' es obligatorio.`);
        continue;
      }

      if (isEmpty) continue;

      if (rule.type === 'string' && typeof value !== 'string') {
        errors.push(`El campo '${field}' debe ser una cadena de texto.`);
      } else if (rule.type === 'number' && (typeof value !== 'number' || Number.isNaN(value))) {
        errors.push(`El campo '${field}' debe ser numérico.`);
      } else if (rule.type === 'boolean' && typeof value !== 'boolean') {
        errors.push(`El campo '${field}' debe ser booleano.`);
      } else if (rule.type === 'array' && !Array.isArray(value)) {
        errors.push(`El campo '${field}' debe ser un arreglo.`);
      }

      if (rule.email && typeof value === 'string') {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) {
          errors.push(`El campo '${field}' debe ser un correo electrónico válido.`);
        }
      }

      if (rule.minLength && typeof value === 'string' && value.trim().length < rule.minLength) {
        errors.push(`El campo '${field}' debe tener al menos ${rule.minLength} caracteres.`);
      }

      if (rule.enum && !rule.enum.includes(value)) {
        errors.push(`El campo '${field}' debe ser uno de: ${rule.enum.join(', ')}.`);
      }

      if (rule.min !== undefined && typeof value === 'number' && value < rule.min) {
        errors.push(`El campo '${field}' debe ser >= ${rule.min}.`);
      }

      if (rule.max !== undefined && typeof value === 'number' && value > rule.max) {
        errors.push(`El campo '${field}' debe ser <= ${rule.max}.`);
      }
    }

    if (errors.length > 0) {
      return res.status(400).json({
        ok: false,
        error: errors[0],
        details: errors,
      });
    }

    return next();
  };
}

/**
 * Coerce numeric string fields on req.body to Number before schema validation.
 */
export function coerceNumericFields(...fields) {
  return function numericCoercer(req, _res, next) {
    if (req.body && typeof req.body === 'object' && !Array.isArray(req.body)) {
      for (const field of fields) {
        const val = req.body[field];
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (trimmed !== '') {
            const num = Number(trimmed);
            if (Number.isFinite(num)) {
              req.body[field] = num;
            }
          }
        }
      }
    }
    return next();
  };
}

/**
 * Parse positive integer route param (:id) or respond 400.
 */
export function parseId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) return null;
  return id;
}
