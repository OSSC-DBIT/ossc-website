import { Router } from 'express';
import { config } from '../config.js';
import { requireAuth } from '../middleware/auth.js';
import { Admin } from '../models/Admin.js';
import { Event } from '../models/Event.js';
import { Member } from '../models/Member.js';
import { Project } from '../models/Project.js';
import { Application } from '../models/Application.js';
import { getSiteSettings } from '../models/Settings.js';
import { windowState } from '../lib/application.js';
import { mailConfigured, mailProviders } from '../lib/mailer.js';
import { redisClient } from '../lib/kv.js';
import { enabledProviders } from '../services/oauth.js';
import { currentDrives, currentSlots } from '../services/drives.js';
import { captchaDifficulty } from '../services/captcha.js';
import { clearGithubCache, getOrgOverview, getRateLimit } from '../services/github.js';

export const githubRouter = Router();

githubRouter.get('/overview', async (_req, res) => {
  try {
    res.json(await getOrgOverview());
  } catch (err) {
    // Public page degrades gracefully; the admin dashboard shows the reason.
    res.status(502).json({ error: 'GitHub data is unavailable right now', reason: err.message });
  }
});

githubRouter.post('/refresh', requireAuth, async (_req, res) => {
  await clearGithubCache();
  try {
    const data = await getOrgOverview();
    res.json({ ok: true, totals: data.totals, fetchedAt: data.fetchedAt });
  } catch (err) {
    res.status(502).json({ error: 'GitHub refresh failed', reason: err.message });
  }
});

export const dashboardRouter = Router();

dashboardRouter.get('/', requireAuth, async (_req, res) => {
  const now = new Date();
  const drive = { $in: await currentDrives() };
  const [events, upcoming, members, projects, admins, nextEvents, applications, pendingApplications, recentApplications] =
    await Promise.all([
      Event.countDocuments(),
      Event.countDocuments({ date: { $gte: now } }),
      Member.countDocuments(),
      Project.countDocuments(),
      Admin.countDocuments(),
      Event.find({ date: { $gte: now } }).sort({ date: 1 }).limit(5).lean(),
      Application.countDocuments({ drive }),
      Application.countDocuments({ drive, status: { $in: ['pending', 'under_review'] } }),
      Application.find({}, { fullName: 1, year: 1, course: 1, status: 1, createdAt: 1 }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);

  let github = { configured: Boolean(config.github.token), org: config.github.org };
  try {
    const overview = await getOrgOverview();
    github = { ...github, ok: true, totals: overview.totals, fetchedAt: overview.fetchedAt, stale: Boolean(overview.stale) };
  } catch (err) {
    github = { ...github, ok: false, error: err.message };
  }
  try {
    github.rateLimit = await getRateLimit();
  } catch {
    /* optional */
  }

  const settings = await getSiteSettings();
  res.json({
    counts: { events, upcoming, members, projects, admins, applications, pendingApplications },
    nextEvents,
    recentApplications,
    recruitment: currentSlots(settings).map((s) => ({ kind: s.kind, ...windowState(s) })),
    mail: { configured: mailConfigured(), providers: mailProviders() },
    oauth: { providers: enabledProviders() },
    captcha: { configured: true, difficulty: captchaDifficulty() },
    redis: { connected: Boolean(redisClient()?.isReady) },
    github,
  });
});
