import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import multer from 'multer';
import path from 'node:path';
import { config } from './config.js';
import { originCheck } from './middleware/auth.js';
import { HttpError } from './lib/util.js';
import { adminsRouter, authRouter } from './routes/auth.js';
import { eventsRouter, membersRouter, projectsRouter } from './routes/content.js';
import { settingsRouter } from './routes/settings.js';
import { uploadsRouter } from './routes/uploads.js';
import { dashboardRouter, githubRouter } from './routes/github.js';
import { applyRouter } from './routes/apply.js';
import { applicationsRouter } from './routes/applications.js';
import { contributionsRouter, contributorsAdminRouter } from './routes/contributions.js';
import { applicantsRouter } from './routes/applicants.js';
import { auditRouter } from './routes/audit.js';
import { blocksRouter } from './routes/blocks.js';
import { mailRouter } from './routes/mail.js';
import { drivesRouter } from './routes/drives.js';
import { kv } from './lib/kv.js';

export function createApp() {
  const app = express();
  // Behind nginx: trust the first proxy hop for client IPs (rate limiting) and protocol.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // The API serves JSON only. HSTS is only meaningful (and safe) once HTTPS is set up.
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      strictTransportSecurity: config.cookieSecure,
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use(
    '/uploads',
    express.static(path.resolve(config.uploadDir), {
      maxAge: '30d',
      immutable: true,
      index: false,
      dotfiles: 'deny',
    }),
  );

  const api = express.Router();
  api.use(originCheck);
  api.get('/health', async (_req, res) => {
    const db = mongoose.connection.readyState === 1 ? 'up' : 'down';
    const cache = await kv.ping().then((r) => (r === 'memory' ? 'memory' : 'up')).catch(() => 'down');
    res.status(db === 'up' && cache !== 'down' ? 200 : 503).json({ ok: db === 'up' && cache !== 'down', db, redis: cache });
  });
  api.use('/auth', authRouter);
  api.use('/admins', adminsRouter);
  api.use('/apply', applyRouter);
  api.use('/applications', applicationsRouter);
  api.use('/applicants', applicantsRouter);
  api.use('/events', eventsRouter);
  api.use('/members', membersRouter);
  api.use('/projects', projectsRouter);
  api.use('/settings', settingsRouter);
  api.use('/uploads', uploadsRouter);
  api.use('/github', githubRouter);
  api.use('/contributions', contributionsRouter);
  api.use('/contributors', contributorsAdminRouter);
  api.use('/dashboard', dashboardRouter);
  api.use('/audit', auditRouter);
  api.use('/blocks', blocksRouter);
  api.use('/drives', drivesRouter);
  api.use('/mail', mailRouter);
  api.use((_req, _res) => {
    throw new HttpError(404, 'Not found');
  });
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, api);

  // Express 5 forwards rejected promises from async handlers here.
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message, ...(err.details ? { fields: err.details } : {}) });
    }
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return res.status(status).json({ error: err.code === 'LIMIT_FILE_SIZE' ? `File exceeds ${config.maxUploadMb} MB` : err.message });
    }
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON' });
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request body too large' });
    if (err?.code === 11000) return res.status(409).json({ error: 'A record with that value already exists' });
    if (!config.isTest) console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
