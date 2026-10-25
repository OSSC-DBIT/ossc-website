import { Router } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../middleware/auth.js';
import { Application } from '../models/Application.js';
import { getSiteSettings } from '../models/Settings.js';
import { emailLayout, escapeHtml, mailConfigured, sendMail } from '../lib/mailer.js';
import { HttpError, escapeRegex } from '../lib/util.js';
import { COURSES, EXPORT_COLUMNS, STATUSES, YEARS, toCsv, toExportRow } from '../lib/application.js';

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
  const items = await Application.find(buildFilter(req.query)).sort(buildSort(req.query)).limit(limit).lean();
  res.json({ items });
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
  res.json({ item });
});

function validTestDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return null;
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function decisionEmail(status, app, settings, { reason, testDate }) {
  const first = escapeHtml(app.fullName.split(' ')[0] || app.fullName);
  const discord = settings.links?.discord;
  if (status === 'accepted') {
    return {
      subject: `You are in - ${settings.name}`,
      html: emailLayout({
        title: 'Welcome to the club',
        paragraphs: [
          `Hey ${first},`,
          'Your application was accepted. You are in for the provisional first month, which is assessed on attendance, tasks and Git activity like everyone else.',
          `Next step: join the Discord and turn up to a session. We run ${escapeHtml(settings.hours)} in ${escapeHtml(settings.location)}.`,
          'Bring a laptop if you have one. Ubuntu is the working environment, and we will help you set it up in the first week.',
        ],
        cta: discord ? { label: 'Join the Discord', url: discord } : null,
      }),
    };
  }
  const paragraphs = [
    `Hey ${first},`,
    `Thanks for applying to the ${escapeHtml(settings.name)}. We are not taking your application forward in this drive.`,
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

applicationsRouter.patch('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const status = String(req.body?.status ?? '');
  if (!STATUSES.includes(status)) throw new HttpError(400, 'Valid status required');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  const nextTestDate = typeof req.body?.nextTestDate === 'string' ? req.body.nextTestDate.trim() : '';
  if (reason.length > 1000) throw new HttpError(400, 'Reason must be 1000 characters or fewer');
  const testDate = nextTestDate ? validTestDate(nextTestDate) : null;
  if (nextTestDate && !testDate) throw new HttpError(400, 'Next test date must be a real date (YYYY-MM-DD)');
  const notify = req.body?.notify !== false;

  // Conditional write: only the request that actually changes the status sends the email,
  // so a double click or two reviewers cannot mail the applicant twice.
  const decided = ['accepted', 'rejected'].includes(status);
  const updated = await Application.findOneAndUpdate(
    { _id: req.params.id, status: { $ne: status } },
    { $set: { status, decidedAt: decided ? new Date() : null, decidedBy: decided ? req.admin.email : '' } },
    { returnDocument: 'after' },
  );
  if (!updated) {
    const current = await Application.findById(req.params.id).lean();
    if (!current) throw new HttpError(404, 'Not found');
    return res.json({ item: current, changed: false, notified: 'not_applicable' });
  }

  let notified = 'not_applicable';
  let notifyError = null;
  if (decided && notify) {
    if (!mailConfigured()) {
      notified = 'not_configured';
    } else {
      try {
        const settings = await getSiteSettings();
        const mail = decisionEmail(status, updated, settings, { reason, testDate });
        // One key per application and decision: a retried request is not delivered twice by Resend.
        await sendMail({ to: updated.email, ...mail, idempotencyKey: `decision-${updated._id}-${status}` });
        notified = 'sent';
      } catch (err) {
        // The status change stands; surface the delivery failure instead of hiding it.
        notified = 'failed';
        notifyError = err.message;
      }
    }
  }
  res.json({ item: updated, changed: true, notified, notifyError });
});

applicationsRouter.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  const doc = await Application.findByIdAndDelete(req.params.id);
  if (!doc) throw new HttpError(404, 'Not found');
  res.status(204).end();
});
