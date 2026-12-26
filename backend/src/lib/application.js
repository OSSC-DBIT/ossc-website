import { HttpError } from './util.js';
import { effectiveEntry, needsRegistrationNumber, validateRegistrationNumber, validateUsn } from './usn.js';

// Form options, ported from linux-club/src/lib/form-options.ts. The frontend fetches them
// from GET /api/apply/options so there is one source of truth.
export const YEARS = ['1st', '2nd', '3rd', '4th'];
export const COURSES = ['CSE', 'AI ML', 'AI DS', 'ISE', 'ECE', 'EEE', 'IOT', 'MECHANICAL', 'CIVIL'];
export const OTHER_COURSE = 'Others';
export const EXTRA_LABELS = ['LeetCode', 'HackerRank', 'Codeforces', 'TryHackMe', 'Portfolio', 'Other'];
// 'shortlisted' is shown as "Accepted": invited to the screening test. 'accepted' is shown as
// "Selected": in the club. The stored names stay, so older records keep their meaning.
export const STATUSES = ['pending', 'under_review', 'shortlisted', 'accepted', 'rejected'];
// Statuses the applicant is emailed about; the application can no longer be edited.
export const DECIDED_STATUSES = ['shortlisted', 'accepted', 'rejected'];
export const STATUS_LABELS = { pending: 'Pending', under_review: 'Under review', shortlisted: 'Accepted', accepted: 'Selected', rejected: 'Rejected' };
export const NO_LANGUAGE = 'NA (none yet)';
export const MAX_LANGUAGES = 12;
export const PROGRAMMING_LANGUAGES = [
  NO_LANGUAGE, 'C', 'C++', 'C#', 'Java', 'Python', 'JavaScript', 'TypeScript', 'Go', 'Rust', 'Kotlin',
  'Swift', 'Dart', 'Ruby', 'PHP', 'R', 'MATLAB', 'Julia', 'Scala', 'Perl', 'Haskell', 'Elixir', 'Erlang',
  'Clojure', 'OCaml', 'F#', 'Lua', 'Groovy', 'Objective-C', 'Visual Basic', 'Assembly', 'Bash / Shell',
  'PowerShell', 'SQL', 'HTML / CSS', 'Solidity', 'Zig', 'Nim', 'Fortran', 'COBOL', 'Pascal', 'Prolog',
  'Scheme', 'Racket', 'Verilog', 'VHDL',
];

export const isDecided = (status) => DECIDED_STATUSES.includes(String(status ?? ''));
export const needsLanguages = (year) => year === '1st';
export const studentIdLabel = (year, entry = 'regular') =>
  needsRegistrationNumber(year, entry) ? 'Registration Number' : 'USN';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email) {
  return String(email ?? '').trim().toLowerCase();
}

export function isValidEmail(email) {
  return EMAIL_RE.test(email) && email.length <= 254;
}

/** "+91 98765 43210" -> "9876543210". */
export function normalizePhone(raw) {
  let digits = String(raw ?? '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  return digits.slice(0, 10);
}

export const isValidPhone = (phone) => /^[6-9]\d{9}$/.test(phone);

function isHttpUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function fail(field, message) {
  throw new HttpError(400, message, { [field]: message });
}

/** Validates and normalises an application submission. Throws HttpError(400). */
export function validateApplication(data, now = new Date(), { kind = 'members', positions = [] } = {}) {
  const body = data && typeof data === 'object' ? data : {};
  const str = (v) => String(v ?? '').trim();

  if (body.consent !== true) fail('consent', 'Privacy Policy and Terms acceptance required.');

  const fullName = str(body.fullName);
  if (fullName.length < 3 || fullName.length > 100) fail('fullName', 'Full name is required (3-100 characters).');

  const year = str(body.year);
  if (!YEARS.includes(year)) fail('year', 'Select a valid academic year.');

  const section = str(body.section).toUpperCase();
  if (!section || section.length > 5) fail('section', 'Section is required (max 5 characters).');

  const courseRaw = str(body.course);
  if (!COURSES.includes(courseRaw) && courseRaw !== OTHER_COURSE) fail('course', 'Select a valid branch.');
  const courseOther = str(body.courseOther).slice(0, 80);
  const course = courseRaw === OTHER_COURSE ? courseOther : courseRaw;
  if (courseRaw === OTHER_COURSE && !course) fail('courseOther', 'Specify your branch.');

  const entryType = effectiveEntry(year, str(body.entryType));
  const idCheck = needsRegistrationNumber(year, entryType)
    ? validateRegistrationNumber(body.usn)
    : validateUsn(body.usn, year, courseRaw, entryType, now);
  if (!idCheck.ok) fail('usn', idCheck.error);

  const phone = normalizePhone(body.phone);
  if (!isValidPhone(phone)) fail('phone', 'Enter a valid 10-digit mobile number.');

  // GitHub and LinkedIn are never typed in: they come from the applicant's connected accounts
  // (see routes/apply.js). Any githubHandle / linkedinHandle in the body is ignored.

  let languages = [];
  if (needsLanguages(year)) {
    const input = Array.isArray(body.languages) ? body.languages : [];
    languages = [...new Set(input.map(str).filter((l) => PROGRAMMING_LANGUAGES.includes(l)))].slice(0, MAX_LANGUAGES);
    if (languages.length === 0) fail('languages', `Select the languages you know, or "${NO_LANGUAGE}" if you have not started yet.`);
    if (languages.includes(NO_LANGUAGE)) languages = [NO_LANGUAGE];
  }

  const about = str(body.about);
  if (about.length < 20 || about.length > 1000) fail('about', 'Statement of intent must be 20-1000 characters.');

  // Core team drives ask for a position and what the person has done.
  let position = '';
  let experience = '';
  if (kind === 'core') {
    position = str(body.position);
    if (!positions.includes(position)) fail('position', 'Select a position.');
    experience = str(body.experience);
    if (experience.length < 20 || experience.length > 1000) fail('experience', 'Tell us what you have done in 20-1000 characters.');
  }

  const extraInput = Array.isArray(body.extraLinks) ? body.extraLinks : [];
  if (extraInput.length > 3) fail('extraLinks', 'At most 3 extra links.');
  const extraLinks = [];
  for (const link of extraInput) {
    if (!link || typeof link !== 'object') continue;
    const url = str(link.url).slice(0, 300);
    if (!url) continue;
    if (!isHttpUrl(url)) fail('extraLinks', `"${url.slice(0, 60)}" is not a valid http(s) link.`);
    extraLinks.push({ label: EXTRA_LABELS.includes(str(link.label)) ? str(link.label) : 'Other', url });
  }

  return {
    fullName,
    year,
    entryType,
    section,
    usn: idCheck.usn,
    course,
    phone,
    languages,
    extraLinks,
    about,
    position,
    experience,
  };
}

/** `mithun@gmail.com` -> `mi****@gmail.com`. */
export function maskEmail(email) {
  const [local, domain] = String(email ?? '').split('@');
  if (!local || !domain) return 'another account';
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}${'*'.repeat(Math.max(3, local.length - head.length))}@${domain}`;
}

/**
 * Splits someone's applications into the one for `drive` and earlier ones, and tells whether a
 * decision stops them from submitting now. Being selected in any drive does; a test invitation, a rejection, or a
 * decided application that was withdrawn, only counts for the drive it was made in. Core team
 * drives are open to people who are already in the club, so there only the same drive counts.
 */
export function applicantStanding(applications, lastDecision, drive = '', kind = 'members') {
  const current = applications.find((a) => (a.drive || '') === drive) ?? null;
  let locked = null;
  if ((kind === 'core' ? [current] : applications).some((a) => a?.status === 'accepted')) locked = 'accepted';
  else if (['shortlisted', 'rejected'].includes(current?.status)) locked = current.status;
  else if (!current && lastDecision && (lastDecision.drive || '') === drive) locked = lastDecision.status;
  return { current, past: applications.filter((a) => a !== current), locked };
}

/** An application as its applicant may see it: no reviewer names, notes or delivery errors. */
export function toApplicantView(app) {
  if (!app) return null;
  const { history, notification, decidedBy: _d, ...rest } = typeof app.toObject === 'function' ? app.toObject() : app;
  const last = history?.at(-1);
  // The test details from the invitation, so they are not only in the email.
  const test = rest.status === 'shortlisted' ? { date: last?.testDate || '', time: last?.testTime || '', venue: last?.testVenue || '' } : undefined;
  return { ...rest, test, emailed: notification?.status === 'sent' };
}

/** Recruitment window from site settings. */
export function windowState(recruitment, now = new Date()) {
  const closesAt = recruitment?.closesAt ? new Date(recruitment.closesAt) : null;
  const validClose = closesAt && !Number.isNaN(closesAt.getTime()) ? closesAt : null;
  const open = Boolean(recruitment?.open) && (!validClose || validClose > now);
  return {
    open,
    closesAt: validClose ? validClose.toISOString() : null,
    message: open ? '' : recruitment?.closedMessage || 'Applications are closed right now. Follow the Discord for the next drive.',
  };
}

// ---- CSV export (formula-injection safe), ported from linux-club/src/lib/export.ts ----

export const EXPORT_COLUMNS = [
  'Full Name', 'USN / Reg No', 'Year', 'Entry', 'Section', 'Branch', 'Email', 'Phone',
  'GitHub (verified)', 'LinkedIn (verified account)', 'Extra Profiles', 'Languages', 'Statement', 'Status',
  'Consent (ISO)', 'Submitted (ISO)', 'Drive', 'Position', 'Experience',
];

export function toExportRow(app) {
  const linkedin = app.linkedin?.providerId ? [app.linkedin.name, app.linkedin.email].filter(Boolean).join(' / ') : '';
  return [
    app.fullName, app.usn, app.year, app.entryType, app.section, app.course, app.email, app.phone,
    app.github?.url || '', linkedin,
    (app.extraLinks || []).map((l) => `${l.label}: ${l.url}`).join(' | '),
    (app.languages || []).join('; '), app.about, STATUS_LABELS[app.status] ?? app.status,
    app.consent?.acceptedAt ? new Date(app.consent.acceptedAt).toISOString() : '',
    new Date(app.createdAt).toISOString(), app.drive || '', app.position || '', app.experience || '',
  ];
}

const FORMULA_START = /^[\s\u00A0]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]|^[\t\r\n]/;

export function neutralizeFormula(value) {
  if (typeof value === 'number') return value;
  const text = String(value ?? '');
  return FORMULA_START.test(text) ? `'${text}` : text;
}

export function toCsv(headers, rows) {
  const esc = (v) => `"${String(neutralizeFormula(v ?? '')).replace(/"/g, '""')}"`;
  return `\uFEFF${[headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n')}\r\n`;
}
