import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Application } from '../models/Application.js';
import { Applicant } from '../models/Applicant.js';
import { Block } from '../models/Block.js';
import { getSiteSettings } from '../models/Settings.js';
import { UNNAMED_DRIVE } from '../services/drives.js';
import { findBlock, identifiers, matchBlock } from '../services/blocks.js';
import { emailLayout, escapeHtml, mailConfigured, sendMail } from '../lib/mailer.js';
import { HttpError, escapeRegex } from '../lib/util.js';
import { COURSES, DECIDED_STATUSES, EXPORT_COLUMNS, STATUSES, YEARS, isDecided, toCsv, toExportRow } from '../lib/application.js';

export const applicationsRouter = Router();
applicationsRouter.use(requireAuth);

const OTHER_BRANCH = 'Other';
// `{ $ne: null }` matches documents where the field exists and is set; `null` matches missing or null.
const HAS = { yes: { $ne: null }, no: null };
const PROFILE_FILTERS = ['both', 'github', 'linkedin', 'github_only', 'linkedin_only', 'none'];

/** Mongo filter for the GitHub / LinkedIn "profiles" dropdown. */
function profileFilter(value) {
  const gh = { 'github.providerId': HAS.yes };
  const li = { 'linkedin.providerId': HAS.yes };
  const noGh = { 'github.providerId': HAS.no };
  const noLi = { 'linkedin.providerId': HAS.no };
  return {
    both: { ...gh, ...li },
    github: gh,
    linkedin: li,
    github_only: { ...gh, ...noLi },
    linkedin_only: { ...li, ...noGh },
    none: { ...noGh, ...noLi },
  }[value];
}

function dateOnly(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00+05:30`); // IST, the club's timezone
  return Number.isNaN(d.getTime()) ? null : d;
}

function buildFilter(q) {
  const filter = {};
  if (typeof q.drive === 'string' && q.drive) filter.drive = q.drive === UNNAMED_DRIVE ? '' : q.drive;
  if (YEARS.includes(q.year)) filter.year = q.year;
  if (STATUSES.includes(q.status)) filter.status = q.status;
  if (q.entry === 'regular' || q.entry === 'lateral') filter.entryType = q.entry;
  if (typeof q.section === 'string' && q.section.trim()) filter.section = q.section.trim().toUpperCase().slice(0, 5);
  if (q.branch === OTHER_BRANCH) filter.course = { $nin: COURSES };
  else if (COURSES.includes(q.branch)) filter.course = q.branch;
  if (PROFILE_FILTERS.includes(q.profiles)) Object.assign(filter, profileFilter(q.profiles));
  if (typeof q.language === 'string' && q.language.trim()) filter.languages = q.language.trim().slice(0, 40);
  if (q.extra === 'yes') filter['extraLinks.0'] = { $exists: true };
  if (q.extra === 'no') filter['extraLinks.0'] = { $exists: false };
  const from = dateOnly(q.from);
  const to = dateOnly(q.to);
  if (from || to) {
    filter.createdAt = {};
    if (from) filter.createdAt.$gte = from;
    if (to) filter.createdAt.$lt = new Date(to.getTime() + 24 * 60 * 60 * 1000);
  }
  if (typeof q.q === 'string' && q.q.trim()) {
    const rx = { $regex: escapeRegex(q.q.trim().slice(0, 80)), $options: 'i' };
    filter.$or = [{ fullName: rx }, { usn: rx }, { email: rx }, { phone: rx }, { 'github.login': rx }, { 'linkedin.name': rx }];
  }
  return filter;
}

function buildSort(q) {
  if (q.sort === 'name') return { fullName: 1 };
  if (q.sort === 'oldest') return { createdAt: 1 };
  return { createdAt: -1 };
}

applicationsRouter.get('/', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 5000);
  const [items, blocks] = await Promise.all([
    Application.find(buildFilter(req.query)).sort(buildSort(req.query)).limit(limit).lean(),
    Block.find().lean(),
  ]);
  res.json({ items: items.map((a) => ({ ...a, blocked: Boolean(matchBlock(blocks, identifiers(null, [a]))) })) });
});

/**
 * Statistics for the admin charts. Accepts the same query filters as the list, so the charts
 * follow whatever subset the reviewer is looking at.
 */
applicationsRouter.get('/stats', async (req, res) => {
  const match = buildFilter(req.query);
  const count = (expr) => ({ $sum: { $cond: [expr, 1, 0] } });
  const hasGh = { $gt: [{ $ifNull: ['$github.providerId', null] }, null] };
  const hasLi = { $gt: [{ $ifNull: ['$linkedin.providerId', null] }, null] };
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

  const [facets] = await Application.aggregate([
    { $match: match },
    {
      $facet: {
        total: [{ $count: 'n' }],
        byStatus: [{ $group: { _id: '$status', n: { $sum: 1 } } }],
        byYear: [{ $group: { _id: '$year', n: { $sum: 1 } } }],
        byCourse: [{ $group: { _id: '$course', n: { $sum: 1 } } }, { $sort: { n: -1 } }],
        byEntry: [{ $group: { _id: '$entryType', n: { $sum: 1 } } }],
        profiles: [
          {
            $group: {
              _id: null,
              github: count(hasGh),
              linkedin: count(hasLi),
              both: count({ $and: [hasGh, hasLi] }),
              githubOnly: count({ $and: [hasGh, { $not: [hasLi] }] }),
              linkedinOnly: count({ $and: [hasLi, { $not: [hasGh] }] }),
              none: count({ $and: [{ $not: [hasGh] }, { $not: [hasLi] }] }),
              extraLinks: count({ $gt: [{ $size: { $ifNull: ['$extraLinks', []] } }, 0] }),
            },
          },
        ],
        languages: [
          { $unwind: '$languages' },
          { $group: { _id: '$languages', n: { $sum: 1 } } },
          { $sort: { n: -1 } },
          { $limit: 12 },
        ],
        extraLabels: [{ $unwind: '$extraLinks' }, { $group: { _id: '$extraLinks.label', n: { $sum: 1 } } }, { $sort: { n: -1 } }],
        daily: [
          { $match: { createdAt: { $gte: since } } },
          { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } }, n: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
        statusByYear: [{ $group: { _id: { year: '$year', status: '$status' }, n: { $sum: 1 } } }],
      },
    },
  ]);

  const toObj = (rows) => Object.fromEntries(rows.map((r) => [r._id ?? 'unknown', r.n]));
  const p = facets.profiles[0] || {};
  const statusByYear = {};
  for (const r of facets.statusByYear) {
    statusByYear[r._id.year] = { ...(statusByYear[r._id.year] || {}), [r._id.status]: r.n };
  }
  // Fill the 60-day series so charts show quiet days as zero.
  const days = {};
  for (const r of facets.daily) days[r._id] = r.n;
  const daily = [];
  for (let i = 59; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    daily.push({ date: d, n: days[d] || 0 });
  }

  res.json({
    total: facets.total[0]?.n || 0,
    byStatus: toObj(facets.byStatus),
    byYear: toObj(facets.byYear),
    byCourse: toObj(facets.byCourse),
    byEntry: toObj(facets.byEntry),
    profiles: {
      github: p.github || 0,
      linkedin: p.linkedin || 0,
      both: p.both || 0,
      githubOnly: p.githubOnly || 0,
      linkedinOnly: p.linkedinOnly || 0,
      none: p.none || 0,
      extraLinks: p.extraLinks || 0,
    },
    languages: facets.languages.map((r) => ({ name: r._id, n: r.n })),
    extraLabels: facets.extraLabels.map((r) => ({ name: r._id, n: r.n })),
    statusByYear,
    daily,
  });
});

applicationsRouter.get('/export', async (req, res) => {
  const items = await Application.find(buildFilter(req.query)).sort(buildSort(req.query)).limit(5000).lean();
  const csv = toCsv(EXPORT_COLUMNS, items.map(toExportRow));
  const name = `ossc-applications-${new Date().toISOString().slice(0, 10)}.csv`;
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.send(csv);
});

applicationsRouter.get('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const item = await Application.findById(req.params.id).lean();
  if (!item) throw new HttpError(404, 'Not found');
  const [applicant, others] = await Promise.all([
    Applicant.findById(item.applicant).lean(),
    // The same person in other drives, also when they used another account.
    Application.find(
      { _id: { $ne: item._id }, $or: [{ applicant: item.applicant }, { usn: item.usn }, { phone: item.phone }] },
      { fullName: 1, email: 1, status: 1, drive: 1, createdAt: 1 },
    ).sort({ createdAt: -1 }).lean(),
  ]);
  res.json({ item, others, block: await findBlock(identifiers(applicant, [item])) });
});

function validTestDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "14:30" -> "2:30 PM"; null when it is not a time. */
function formatTestTime(value) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return m && `${+m[1] % 12 || 12}:${m[2]} ${+m[1] < 12 ? 'AM' : 'PM'}`;
}

function decisionEmail(status, app, settings, { reason, testDate, testTime, testVenue }) {
  const first = escapeHtml(app.fullName.split(' ')[0] || app.fullName);
  const discord = settings.links?.discord;
  const core = app.kind === 'core';
  if (status === 'shortlisted') {
    const whatsapp = settings.links?.whatsapp;
    const details = [
      ['Date', testDate],
      ['Time', testTime],
      ['Venue', testVenue],
    ].filter(([, v]) => v);
    const group = whatsapp ? 'WhatsApp group' : discord ? 'Discord' : '';
    const paragraphs = [
      `Hey ${first},`,
      core
        ? `Your application for <strong>${escapeHtml(app.position)}</strong> in the core team was accepted. The next step is an interview.`
        : `Your application to the ${escapeHtml(settings.name)} was accepted. You can now write the screening test.`,
    ];
    if (details.length) paragraphs.push(details.map(([k, v]) => `<strong>${k}:</strong> ${escapeHtml(v)}`).join('<br>'));
    if (!testDate) paragraphs.push(group ? `We will announce the ${core ? 'interview' : 'test'} date in the ${group}.` : `We will email you the ${core ? 'interview' : 'test'} date.`);
    if (!core) paragraphs.push('The test covers programming fundamentals for 1st to 3rd semester, and DSA, DBMS and networks for 5th to 7th semester.');
    if (reason) paragraphs.push(escapeHtml(reason).replace(/\n/g, '<br>'));
    paragraphs.push('This is not the final selection. We will email you the result after the ' + (core ? 'interview.' : 'test.'));
    return {
      subject: `You are accepted for the ${core ? 'core team interview' : 'screening test'} - ${settings.name}`,
      html: emailLayout({
        title: `You are accepted for the ${core ? 'interview' : 'test'}`,
        paragraphs,
        cta: whatsapp ? { label: 'Join the WhatsApp group', url: whatsapp } : discord ? { label: 'Join the Discord', url: discord } : null,
      }),
    };
  }
  if (status === 'accepted' && core) {
    return {
      subject: `You are selected - welcome to the ${settings.shortName} core team`,
      html: emailLayout({
        title: 'Welcome to the core team',
        paragraphs: [
          `Hey ${first},`,
          `Congratulations, you are selected for <strong>${escapeHtml(app.position)}</strong> in the core team.`,
          'The core team runs the sessions, mentors members and maintains the club projects. We will contact you about your first tasks.',
          `Next step: say hello in the Discord and come to the next session. We meet ${escapeHtml(settings.hours)} in ${escapeHtml(settings.location)}.`,
        ],
        cta: discord ? { label: 'Open the Discord', url: discord } : null,
      }),
    };
  }
  if (status === 'accepted') {
    return {
      subject: `You are selected - welcome to ${settings.name}`,
      html: emailLayout({
        title: 'Welcome to the club',
        paragraphs: [
          `Hey ${first},`,
          'Congratulations, you are selected. You are in for the provisional first month, which is assessed on attendance, tasks and Git activity like everyone else.',
          `Next step: join the Discord and turn up to a session. We run ${escapeHtml(settings.hours)} in ${escapeHtml(settings.location)}.`,
          'Bring a laptop if you have one. Ubuntu is the working environment, and we will help you set it up in the first week.',
        ],
        cta: discord ? { label: 'Join the Discord', url: discord } : null,
      }),
    };
  }
  const paragraphs = [
    `Hey ${first},`,
    `Thanks for applying to the ${core ? 'core team of the ' : ''}${escapeHtml(settings.name)}. We are not taking your application forward in this drive.`,
  ];
  if (reason) paragraphs.push(`<strong>Reviewer feedback</strong><br>${escapeHtml(reason).replace(/\n/g, '<br>')}`);
  paragraphs.push('Please read that as a starting point, not a verdict. Intake per drive is limited.');
  paragraphs.push(
    testDate
      ? `<strong>The next screening test is on ${escapeHtml(testDate)}.</strong> You are welcome to sit it and apply again.`
      : 'You are welcome to apply again at the next drive. We will announce the date on the Discord.',
  );
  return {
    subject: `Your ${settings.name} application`,
    html: emailLayout({
      title: 'Not this time - and here is what next',
      paragraphs,
      cta: discord ? { label: 'Stay in the Discord', url: discord } : null,
    }),
  };
}

/** Sends the decision email and records the outcome on the application. */
async function notifyApplicant(app, { key, ...details }) {
  let result;
  if (!mailConfigured()) {
    result = { status: 'not_configured' };
  } else {
    try {
      const mail = decisionEmail(app.status, app, await getSiteSettings(), details);
      await sendMail({ to: app.email, ...mail, idempotencyKey: key });
      result = { status: 'sent' };
    } catch (err) {
      // The status change stands; surface the delivery failure instead of hiding it.
      result = { status: 'failed', error: err.message.slice(0, 500) };
    }
  }
  const item = await Application.findOneAndUpdate(
    { _id: app._id, status: app.status },
    { $set: { notification: { ...result, at: new Date() } } },
    { returnDocument: 'after' },
  );
  return { item: item || app, notified: result.status, notifyError: result.error ?? null };
}

applicationsRouter.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const status = String(req.body?.status ?? '');
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Valid status required');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  const nextTestDate = typeof req.body?.nextTestDate === 'string' ? req.body.nextTestDate.trim() : '';
  if (reason.length > 1000) throw new HttpError(400, 'Reason must be 1000 characters or fewer');
  const testDate = nextTestDate ? validTestDate(nextTestDate) : null;
  if (nextTestDate && !testDate) throw new HttpError(400, 'Next test date must be a real date (YYYY-MM-DD)');
  // Time and venue belong to a test invitation only.
  const invite = status === 'shortlisted';
  const rawTime = invite && typeof req.body?.testTime === 'string' ? req.body.testTime.trim() : '';
  const testTime = rawTime ? formatTestTime(rawTime) : '';
  if (testTime === null) throw new HttpError(400, 'Test time must be a real time (HH:MM)');
  const testVenue = invite && typeof req.body?.testVenue === 'string' ? req.body.testVenue.trim() : '';
  if (testVenue.length > 200) throw new HttpError(400, 'Venue must be 200 characters or fewer');
  const notify = req.body?.notify !== false;

  // Conditional write: only the request that actually changes the status sends the email,
  // so a double click or two reviewers cannot mail the applicant twice.
  const decided = isDecided(status);
  const now = new Date();
  const updated = await Application.findOneAndUpdate(
    { _id: req.params.id, status: { $ne: status } },
    {
      $set: { status, decidedAt: decided ? now : null, decidedBy: decided ? req.admin.email : '' },
      $push: { history: { status, reason, testDate: testDate || '', testTime, testVenue, by: req.admin.email, at: now } },
      $unset: { notification: 1 },
    },
    { returnDocument: 'after' },
  );
  if (!updated) {
    const item = await Application.findById(req.params.id).lean();
    if (!item) throw new HttpError(404, 'Not found');
    return res.json({ item, changed: false, notified: 'not_applicable' });
  }

  if (!decided) return res.json({ item: updated, changed: true, notified: 'not_applicable', notifyError: null });
  if (!notify) {
    updated.notification = { status: 'skipped', at: new Date() };
    await updated.save();
    return res.json({ item: updated, changed: true, notified: 'skipped', notifyError: null });
  }
  // One key per decision: a retried request is not delivered twice by Resend.
  const key = `decision-${updated._id}-${status}-${now.getTime()}`;
  res.json({ changed: true, ...(await notifyApplicant(updated, { reason, testDate, testTime, testVenue, key })) });
});

/** Sends the decision email again, with the feedback and test date given at the decision. */
applicationsRouter.post('/:id/resend-email', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const now = new Date();
  // Claim the send first, so a double click sends one email.
  const app = await Application.findOneAndUpdate(
    {
      _id: req.params.id,
      status: { $in: DECIDED_STATUSES },
      $nor: [{ 'notification.status': 'sending', 'notification.at': { $gt: new Date(now.getTime() - 60_000) } }],
    },
    { $set: { notification: { status: 'sending', at: now } } },
    { returnDocument: 'after' },
  );
  if (!app) {
    const existing = await Application.findById(req.params.id, { status: 1 }).lean();
    if (!existing) throw new HttpError(404, 'Not found');
    throw new HttpError(409, isDecided(existing.status) ? 'The email is already being sent' : 'There is no decision to email yet');
  }
  const last = app.history.at(-1);
  res.json(await notifyApplicant(app, { reason: last?.reason, testDate: last?.testDate, testTime: last?.testTime, testVenue: last?.testVenue, key: `decision-${app._id}-${app.status}-${now.getTime()}` }));
});

applicationsRouter.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const doc = await Application.findByIdAndDelete(req.params.id);
  if (!doc) throw new HttpError(404, 'Not found');
  res.status(204).end();
});
