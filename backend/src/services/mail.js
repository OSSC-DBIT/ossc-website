import { Admin } from '../models/Admin.js';
import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { Block } from '../models/Block.js';
import { Mail } from '../models/Mail.js';
import { getSiteSettings } from '../models/Settings.js';
import { config } from '../config.js';
import { STATUS_LABELS } from '../lib/application.js';
import { emailLayout, escapeHtml, sendMail } from '../lib/mailer.js';
import { UNNAMED_DRIVE } from './drives.js';
import { identifiers, matchBlock } from './blocks.js';

// Below Resend's 10 requests a second, and gentle on SMTP servers.
const GAP_MS = config.isTest ? 0 : 500;
// A wrong password or a daily limit fails every message: stop instead of burning through the list.
const MAX_FAILURES_IN_A_ROW = 5;

const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0] || 'there';

/** People an audience reaches: [{ email, name }], one per address, without blocked people. */
export async function resolveAudience(audience) {
  let people;
  if (audience.type === 'emails') {
    people = audience.emails.map((email) => ({ email, name: '' }));
    const known = await Applicant.find({ emails: { $in: audience.emails } }, { name: 1, emails: 1 }).lean();
    for (const p of people) p.name = known.find((k) => k.emails.includes(p.email))?.name ?? '';
  } else if (audience.type === 'admins') {
    people = (await Admin.find({}, { name: 1, email: 1 }).lean()).map((a) => ({ email: a.email, name: a.name }));
  } else {
    const blocks = await Block.find().lean();
    if (audience.type === 'applicants') {
      const filter = {};
      if (audience.drive) filter.drive = audience.drive === UNNAMED_DRIVE ? '' : audience.drive;
      if (audience.statuses.length) filter.status = { $in: audience.statuses };
      const apps = await Application.find(filter).sort({ createdAt: -1 }).lean();
      people = apps.filter((a) => !matchBlock(blocks, identifiers(null, [a]))).map((a) => ({ email: a.email, name: a.fullName }));
    } else {
      const applied = await Application.distinct('applicant');
      const rows = await Applicant.find({ _id: { $nin: applied } }).lean();
      people = rows.filter((r) => !matchBlock(blocks, identifiers(r))).map((r) => ({ email: r.primaryEmail, name: r.name }));
    }
  }
  const seen = new Set();
  return people.filter((p) => p.email && !seen.has(p.email) && seen.add(p.email));
}

export function describeAudience(a) {
  if (a.type === 'emails') return `${a.emails.length} typed address${a.emails.length === 1 ? '' : 'es'}`;
  if (a.type === 'admins') return 'All admins';
  if (a.type === 'not_applied') return 'Signed in, never applied';
  const statuses = a.statuses.length ? a.statuses.map((s) => STATUS_LABELS[s]).join(', ') : 'All applicants';
  return `${statuses} - ${!a.drive ? 'all drives' : a.drive === UNNAMED_DRIVE ? 'unnamed drive' : a.drive}`;
}

/** Plain text to safe HTML: blank lines make paragraphs, links become clickable. */
function toParagraphs(text) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) =>
      escapeHtml(p)
        .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (url) => `<a href="${url}" style="color:#fb923c">${url}</a>`)
        .replace(/\n/g, '<br>'),
    );
}

/** The finished email for one person. "{name}" becomes their first name. */
export async function renderMail({ subject, body, button }, person) {
  const settings = await getSiteSettings();
  // A function, so "$&" in a name is not treated as a replacement pattern.
  const fill = (s) => s.replace(/\{name\}/gi, () => firstName(person.name));
  return {
    subject: fill(subject),
    html: emailLayout({
      title: fill(subject),
      paragraphs: toParagraphs(fill(body)),
      cta: button?.label && button?.url ? button : null,
      footer: `Sent by the ${escapeHtml(settings.name)} core team, ${escapeHtml(settings.college)}.`,
    }),
  };
}

let running = null;

/** Sends everything that is queued. Only one loop runs at a time. */
export function processMail() {
  running ??= run().finally(() => {
    running = null;
  });
  return running;
}

async function run() {
  let failures = 0;
  for (;;) {
    // Claimed before sending, so a crash can lose a message but never send it twice.
    const mail = await Mail.findOneAndUpdate(
      { status: 'sending', 'recipients.status': 'queued' },
      { $set: { 'recipients.$.status': 'sending', 'recipients.$.at': new Date() } },
      { returnDocument: 'after', sort: { createdAt: 1 } },
    ).lean();
    if (!mail) break;
    const person = mail.recipients.find((r) => r.status === 'sending');
    let result = { status: 'sent', error: '' };
    try {
      await sendMail({ to: person.email, ...(await renderMail(mail, person)), idempotencyKey: `mail-${mail._id}-${person.email}-${person.at.getTime()}` });
      failures = 0;
    } catch (err) {
      failures += 1;
      result = { status: 'failed', error: err.message.slice(0, 300) };
    }
    await Mail.updateOne(
      { _id: mail._id },
      { $set: { 'recipients.$[r].status': result.status, 'recipients.$[r].error': result.error, 'recipients.$[r].at': new Date() } },
      { arrayFilters: [{ 'r.email': person.email }] },
    );
    if (failures >= MAX_FAILURES_IN_A_ROW) {
      await Mail.updateOne({ _id: mail._id }, { $set: { status: 'stopped' } });
      failures = 0;
    }
    if (GAP_MS) await new Promise((r) => setTimeout(r, GAP_MS));
  }
  await Mail.updateMany({ status: 'sending', recipients: { $not: { $elemMatch: { status: { $in: ['queued', 'sending'] } } } } }, { $set: { status: 'done' } });
}

export const startMail = () =>
  processMail().catch((err) => {
    if (!config.isTest) console.error('[ossc] mail queue failed:', err.message);
  });

/** After a restart: a message cut off mid-send may have gone out, so it is not sent again. */
export async function resumeMail() {
  await Mail.updateMany(
    { 'recipients.status': 'sending' },
    { $set: { 'recipients.$[r].status': 'failed', 'recipients.$[r].error': 'The server restarted while sending. It may have been delivered.' } },
    { arrayFilters: [{ 'r.status': 'sending' }] },
  );
  return startMail();
}
