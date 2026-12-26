import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { STATUSES, isValidEmail, normalizeEmail } from '../lib/application.js';
import { limiter } from '../lib/limiter.js';
import { inlineLogo, mailConfigured, mailProviders, sendMail } from '../lib/mailer.js';
import { HttpError, parse } from '../lib/util.js';
import { Mail } from '../models/Mail.js';
import { describeAudience, renderMail, resolveAudience, startMail } from '../services/mail.js';

export const mailRouter = Router();
mailRouter.use(requireAuth);

const MAX_RECIPIENTS = 2000;
const testLimiter = limiter({ name: 'mail-test', windowMs: 60 * 60 * 1000, limit: 30, message: 'Too many test emails. Try again later.' });

const email = z.string().transform(normalizeEmail).refine(isValidEmail, 'Enter a valid email');
const content = z.object({
  subject: z.string().trim().min(1, 'Enter a subject').max(150).refine((v) => !/[\r\n]/.test(v), 'One line only'),
  body: z.string().trim().min(1, 'Write a message').max(10_000),
  button: z
    .object({ label: z.string().trim().max(60), url: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]) })
    .refine((b) => Boolean(b.label) === Boolean(b.url), 'The button needs both a label and a link')
    .default({ label: '', url: '' }),
});
const audience = z.discriminatedUnion('type', [
  z.object({ type: z.literal('applicants'), drive: z.string().max(60).default(''), statuses: z.array(z.enum(STATUSES)).default([]) }),
  z.object({ type: z.literal('not_applied') }),
  z.object({ type: z.literal('admins') }),
  z.object({ type: z.literal('emails'), emails: z.array(email).min(1, 'Enter at least one email').max(MAX_RECIPIENTS) }),
]);

const requireProvider = () => {
  if (!mailConfigured()) throw new HttpError(503, 'Email is not set up on the server yet (RESEND_API_KEY or SMTP_* in .env).');
};

const count = (status) => ({ $size: { $filter: { input: '$recipients', cond: { $eq: ['$$this.status', status] } } } });

mailRouter.get('/', async (_req, res) => {
  const items = await Mail.aggregate([
    { $sort: { createdAt: -1 } },
    { $limit: 100 },
    { $addFields: { total: { $size: '$recipients' }, sent: count('sent'), failed: count('failed') } },
    { $project: { recipients: 0, requestId: 0 } },
  ]);
  res.json({ configured: mailConfigured(), providers: mailProviders(), items });
});

/** Who a message would reach, before sending. */
mailRouter.post('/audience', async (req, res) => {
  const people = await resolveAudience(parse(audience, req.body));
  res.json({ count: people.length, sample: people.slice(0, 5) });
});

mailRouter.post('/preview', async (req, res) => {
  const mail = await renderMail(parse(content, req.body), { name: 'Asha Rao' });
  res.json({ subject: mail.subject, html: inlineLogo(mail.html) });
});

mailRouter.post('/test', testLimiter, async (req, res) => {
  const { to, ...rest } = parse(content.extend({ to: email }), req.body);
  requireProvider();
  const mail = await renderMail(rest, { name: req.admin.name });
  try {
    await sendMail({ to, subject: `[Test] ${mail.subject}`, html: mail.html });
  } catch (err) {
    throw new HttpError(502, err.message.slice(0, 300));
  }
  res.json({ sent: true });
});

mailRouter.post('/', async (req, res) => {
  const input = parse(content.extend({ audience, requestId: z.string().min(8).max(100) }), req.body);
  requireProvider();
  const people = await resolveAudience(input.audience);
  if (!people.length) throw new HttpError(400, 'Nobody matches. Choose other recipients.');
  if (people.length > MAX_RECIPIENTS) throw new HttpError(400, `At most ${MAX_RECIPIENTS} people per message`);
  try {
    await Mail.create({
      requestId: input.requestId,
      subject: input.subject,
      body: input.body,
      button: input.button.label ? input.button : undefined,
      audience: describeAudience(input.audience),
      by: req.admin.email,
      recipients: people,
    });
  } catch (err) {
    if (err?.code === 11000) throw new HttpError(409, 'This message was already sent');
    throw err;
  }
  startMail();
  res.status(201).json({ count: people.length });
});

const byId = (req) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
  return { _id: req.params.id };
};

mailRouter.get('/:id', async (req, res) => {
  const item = await Mail.findOne(byId(req), { requestId: 0 }).lean();
  if (!item) throw new HttpError(404, 'Not found');
  res.json({ item });
});

mailRouter.post('/:id/stop', async (req, res) => {
  const item = await Mail.findOneAndUpdate({ ...byId(req), status: 'sending' }, { $set: { status: 'stopped' } });
  if (!item) throw new HttpError(409, 'It is not being sent');
  res.status(204).end();
});

/** Sends to everyone it has not reached: failed ones, and the rest of a stopped message. */
mailRouter.post('/:id/resume', async (req, res) => {
  requireProvider();
  const item = await Mail.findOneAndUpdate(
    { ...byId(req), status: { $ne: 'sending' }, 'recipients.status': { $in: ['queued', 'failed'] } },
    { $set: { status: 'sending', 'recipients.$[r].status': 'queued', 'recipients.$[r].error': '' } },
    { arrayFilters: [{ 'r.status': 'failed' }] },
  );
  if (!item) throw new HttpError(409, 'There is nobody left to send it to');
  startMail();
  res.status(204).end();
});
