import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { config } from '../config.js';
import { Contributor } from '../models/Contributor.js';
import { kv } from '../lib/kv.js';
import { HttpError, parse } from '../lib/util.js';
import { contributionsOverview, importCoreMembers, seedFromOrg, syncAll, syncContributor } from '../services/contributions.js';

export const contributionsRouter = Router();

/** Public: aggregated upstream contributions for the OSS page. */
contributionsRouter.get('/', async (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json(await contributionsOverview());
});

/**
 * Public: the club's core members, read from the GitHub org member list (synced into
 * Contributors). Excluded logins (coordinator, bot accounts) are left out; hiding someone from
 * the OSS page does not remove them from the team list.
 */
contributionsRouter.get('/core-members', async (_req, res) => {
  const excluded = config.github.excludeMembers;
  const items = await Contributor.find({ source: 'org', loginLower: { $nin: excluded } }, { login: 1, name: 1, avatarUrl: 1, prCount: 1, orgCount: 1, hidden: 1 })
    .sort({ prCount: -1, login: 1 })
    .lean();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({
    items: items.map((c) => ({
      login: c.login,
      name: c.name || c.login,
      avatarUrl: c.avatarUrl || `https://github.com/${c.login}.png?size=160`,
      // Contribution numbers only for people shown on the OSS page.
      prCount: c.hidden ? 0 : c.prCount,
      orgCount: c.hidden ? 0 : c.orgCount,
    })),
  });
});

// ---------------------------------------------------------------- admin

export const contributorsAdminRouter = Router();
contributorsAdminRouter.use(requireAuth);

contributorsAdminRouter.get('/', async (_req, res) => {
  const items = await Contributor.find({}, { prs: 0 }).sort({ hidden: 1, prCount: -1, login: 1 }).lean();
  res.json({ items, lastSync: await kv.getJson('contrib:last-sync'), syncing: Boolean(await kv.get('contrib:sync-lock')) });
});

/** Starts a full sync in the background (it can take a few minutes because of search rate limits). */
contributorsAdminRouter.post('/sync', async (_req, res) => {
  if (!config.github.token) throw new HttpError(400, 'GITHUB_TOKEN is not set on the server. Add a GitHub token with the read:org scope to .env and restart the backend.');
  if (await kv.get('contrib:sync-lock')) return res.status(202).json({ started: false, message: 'A sync is already running' });
  syncAll().catch((err) => console.error('[ossc] contributions sync failed:', err.message));
  res.status(202).json({ started: true });
});

const addInput = z.object({
  login: z
    .string()
    .trim()
    .regex(/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i, 'Invalid GitHub username'),
});

contributorsAdminRouter.post('/', async (req, res) => {
  const { login } = parse(addInput, req.body);
  if (await Contributor.exists({ loginLower: login.toLowerCase() })) throw new HttpError(409, 'Already tracked');
  const c = await Contributor.create({ login, loginLower: login.toLowerCase(), source: 'manual' });
  const members = new Set((await Contributor.find({}, { loginLower: 1 }).lean()).map((x) => x.loginLower));
  await syncContributor(c, members);
  res.status(201).json({ item: c });
});

/** Creates Admin > Members entries for org members who do not have one (each person once). */
contributorsAdminRouter.post('/import-members', async (_req, res) => {
  if (config.github.token) {
    try {
      await seedFromOrg();
    } catch {
      /* fall back to the members already known */
    }
  }
  res.json(await importCoreMembers());
});

const patchInput = z.object({ hidden: z.boolean() });

contributorsAdminRouter.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const { hidden } = parse(patchInput, req.body);
  const c = await Contributor.findByIdAndUpdate(req.params.id, { $set: { hidden } }, { returnDocument: 'after', projection: { prs: 0 } });
  if (!c) throw new HttpError(404, 'Not found');
  res.json({ item: c });
});

contributorsAdminRouter.post('/:id/sync', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const c = await Contributor.findById(req.params.id);
  if (!c) throw new HttpError(404, 'Not found');
  const members = new Set((await Contributor.find({}, { loginLower: 1 }).lean()).map((x) => x.loginLower));
  await syncContributor(c, members);
  res.json({ item: { ...c.toObject(), prs: undefined } });
});

contributorsAdminRouter.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const c = await Contributor.findByIdAndDelete(req.params.id);
  if (!c) throw new HttpError(404, 'Not found');
  res.status(204).end();
});
