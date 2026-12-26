import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { AuditLog } from '../models/AuditLog.js';

export const auditRouter = Router();

auditRouter.get('/', requireAuth, async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);
  res.json({ items: await AuditLog.find().sort({ at: -1 }).limit(limit).lean() });
});
