import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { Block } from '../models/Block.js';
import { Mail } from '../models/Mail.js';
import { identifiers, matchBlock } from '../services/blocks.js';
import { HttpError, escapeRegex } from '../lib/util.js';
import { toCsv } from '../lib/application.js';

// Admin view of everyone who signed in on /apply, including people who never submitted the form.
export const applicantsRouter = Router();
applicantsRouter.use(requireAuth);

const PROVIDERS = ['google', 'github', 'linkedin'];

/** Applicants joined with their application status (if any), filtered and sorted. */
async function listApplicants(q) {
  const match = {};
  if (PROVIDERS.includes(q.provider)) match['identities.provider'] = q.provider;
  if (typeof q.q === 'string' && q.q.trim()) {
    const rx = { $regex: escapeRegex(q.q.trim().slice(0, 80)), $options: 'i' };
    match.$or = [{ primaryEmail: rx }, { emails: rx }, { name: rx }, { 'identities.login': rx }];
  }
  const pipeline = [
    { $match: match },
    { $lookup: { from: 'applications', localField: '_id', foreignField: 'applicant', as: 'app', pipeline: [{ $sort: { createdAt: -1 } }] } },
    // `application` is the latest one; `app` keeps all of them for the block check.
    { $addFields: { application: { $first: '$app' }, applicationCount: { $size: '$app' } } },
  ];
  if (q.applied === 'yes') pipeline.push({ $match: { application: { $ne: null } } });
  if (q.applied === 'no') pipeline.push({ $match: { application: null } });
  pipeline.push({ $sort: q.sort === 'oldest' ? { createdAt: 1 } : q.sort === 'logins' ? { loginCount: -1 } : { lastLoginAt: -1, createdAt: -1 } });
  pipeline.push({ $limit: Math.min(Math.max(Number(q.limit) || 1000, 1), 5000) });
  const [rows, blocks] = await Promise.all([Applicant.aggregate(pipeline), Block.find().lean()]);
  return rows.map(({ app, application: a, ...row }) => ({
    ...row,
    ...(a ? { application: { _id: a._id, status: a.status, fullName: a.fullName, drive: a.drive || '', createdAt: a.createdAt } } : {}),
    blocked: Boolean(matchBlock(blocks, identifiers(row, app))),
  }));
}

applicantsRouter.get('/', async (req, res) => {
  const [items, total, applied, byProvider] = await Promise.all([
    listApplicants(req.query),
    Applicant.countDocuments(),
    Application.distinct('applicant').then((ids) => ids.length),
    Applicant.aggregate([{ $unwind: '$identities' }, { $group: { _id: '$identities.provider', n: { $sum: 1 } } }]),
  ]);
  res.json({
    items,
    summary: {
      total,
      applied,
      notApplied: Math.max(0, total - applied),
      byProvider: Object.fromEntries(byProvider.map((r) => [r._id, r.n])),
    },
  });
});

applicantsRouter.get('/export', async (req, res) => {
  const items = await listApplicants({ ...req.query, limit: 5000 });
  const rows = items.map((a) => [
    a.name,
    a.primaryEmail,
    a.identities.map((i) => i.provider).join(' + '),
    a.identities.map((i) => `${i.provider}: ${i.login ? `@${i.login}` : i.email}`).join(' | '),
    a.lastLoginProvider || '',
    a.loginCount || 0,
    a.application ? a.application.status : 'not applied',
    a.createdAt ? new Date(a.createdAt).toISOString() : '',
    a.lastLoginAt ? new Date(a.lastLoginAt).toISOString() : '',
  ]);
  const csv = toCsv(['Name', 'Email', 'Sign-in methods', 'Accounts', 'Last sign-in with', 'Sign-ins', 'Application', 'First seen (ISO)', 'Last sign-in (ISO)'], rows);
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="ossc-signins-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

/**
 * Deletes everything the club holds about this person: the applicant record (linked accounts
 * and emails) and their application, if any. Their next sign-in starts from scratch.
 */
applicantsRouter.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const applicant = await Applicant.findByIdAndDelete(req.params.id);
  if (!applicant) throw new HttpError(404, 'Not found');
  const { deletedCount } = await Application.deleteMany({ applicant: applicant._id });
  // Also from messages sent or waiting to be sent.
  await Mail.updateMany({}, { $pull: { recipients: { email: { $in: [applicant.primaryEmail, ...applicant.emails] } } } });
  res.json({ deleted: { applicant: 1, applications: deletedCount } });
});

/** Bulk delete sign-ins that never applied (e.g. after a drive closes). */
applicantsRouter.post('/purge-unapplied', async (req, res) => {
  const days = Math.max(0, Math.min(Number(req.body?.olderThanDays) || 0, 3650));
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const withApps = await Application.distinct('applicant');
  const { deletedCount } = await Applicant.deleteMany({ _id: { $nin: withApps }, createdAt: { $lte: cutoff } });
  res.json({ deleted: deletedCount });
});
