import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

import { securityMiddleware } from './middleware/security.js';
import { apiRateLimiter } from './middleware/rateLimit.js';
import { requestLogger } from './middleware/requestLogger.js';
import { optionalAuth } from './middleware/auth.js';
import { notFoundApi, errorHandler } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import crewRoutes from './routes/crew.js';
import vacanciesRoutes from './routes/vacancies.js';
import pipelineRoutes from './routes/pipeline.js';
import vesselsRoutes from './routes/vessels.js';
import matrixRoutes from './routes/matrix.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const SPA_INDEX_PATH = path.join(PUBLIC_DIR, 'html', 'index.html');

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(securityMiddleware);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(optionalAuth);
  app.use(requestLogger);

  // API Rate Limiter & Health Check
  app.use('/api', apiRateLimiter);
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      data: {
        service: 'AVANTE Crew API',
        company: 'AVANTE Bureau Shipping Corporación, C.A.',
        status: 'operational',
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Domain API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/crew', crewRoutes);
  app.use('/api/vacancies', vacanciesRoutes);
  app.use('/api/pipeline', pipelineRoutes);
  app.use('/api/vessels', vesselsRoutes);
  app.use('/api/matrix', matrixRoutes);

  // API 404 Catch-all
  app.use('/api', notFoundApi);

  // Static files in public/
  app.use(
    express.static(PUBLIC_DIR, {
      index: false,
      maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
    })
  );

  // SPA Fallback (Express 5 compatible)
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) {
      return next();
    }
    if (fs.existsSync(SPA_INDEX_PATH)) {
      return res.sendFile(SPA_INDEX_PATH);
    }
    return res.status(200).send('AVANTE Crew API Ready — Frontend index pending.');
  });

  // Centralized Error Handler
  app.use(errorHandler);

  return app;
}
