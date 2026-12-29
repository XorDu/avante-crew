import path from 'node:path';
import multer from 'multer';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.txt']);
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'application/octet-stream', // fallback when some clients send generic mime with valid extension
]);

const storage = multer.memoryStorage();

export const cvUpload = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8MB max
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mime = (file.mimetype || '').toLowerCase();

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      const err = new Error('Formato de archivo no soportado. Use PDF, DOCX o TXT.');
      err.status = 400;
      return cb(err);
    }

    if (!ALLOWED_MIMES.has(mime)) {
      const err = new Error(`Tipo MIME no permitido (${mime}). Use PDF, DOCX o TXT.`);
      err.status = 400;
      return cb(err);
    }

    return cb(null, true);
  },
});
