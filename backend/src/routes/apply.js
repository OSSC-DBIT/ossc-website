import { Router } from 'express';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { getSiteSettings } from '../models/Settings.js';
import {
  APPLICANT_COOKIE,
  COOKIE_NAME,
  applicantCookieOptions,
  cookieOptions,
  optionalAuth,
  optionalApplicant,
  requireApplicant,
  signApplicantToken,
  signToken,
} from '../middleware/auth.js';
import { kv } from '../lib/kv.js';
import { limiter } from '../lib/limiter.js';
import { HttpError } from '../lib/util.js';
import {
  COURSES,
  DECIDED_STATUSES,
  EXTRA_LABELS,
  MAX_LANGUAGES,
  NO_LANGUAGE,
  OTHER_COURSE,
  STATUS_LABELS,
  PROGRAMMING_LANGUAGES,
  YEARS,
  applicantStanding,
  isDecided,
  isValidEmail,
  maskEmail,
  studentIdLabel,
  toApplicantView,
  validateApplication,
  windowState,
} from '../lib/application.js';
import { BRANCH_USN_CODES, USN_COLLEGE_CODE } from '../lib/usn.js';
import { OAuthError, beginAuth, completeAuth, enabledProviders, isProvider } from '../services/oauth.js';
import { LinkError, connect, describe, disconnect, signIn } from '../services/applicants.js';
import { adminConnect, adminSignIn } from '../services/admins.js';
import { currentSlots } from '../services/drives.js';
import { applicantBlock } from '../services/blocks.js';
import { issueChallenge, verifyCaptcha } from '../services/captcha.js';

export const applyRouter = Router();

// A campus network can put hundreds of students behind one IP, so signed-in requests are counted
// per applicant, and the per-IP limit on sign-in is sized for a full lab (two requests each).
const byApplicant = (req) => String(req.applicant._id);
const oauthLimiter = limiter({ name: 'oauth-ip', windowMs: 15 * 60 * 1000, limit: 1000, message: 'Too many sign-in attempts. Try again later.' });
const submitLimiter = limiter({ name: 'apply-user', windowMs: 60 * 60 * 1000, limit: 30, keyGenerator: byApplicant, message: 'Too many submissions. Try again later.' });

const OAUTH_COOKIE = 'ossc_oauth';
const OAUTH_TTL_SECONDS = 10 * 60;
const SESSION_MS = 2 * 60 * 60 * 1000;
const oauthCookieOptions = () => ({ ...applicantCookieOptions(OAUTH_TTL_SECONDS * 1000), path: '/api/apply/oauth' });
const PROFILE_PROVIDERS = ['github', 'linkedin'];

/** Back to the apply page with a short code the frontend turns into a message. */
const backTo = (res, key, code, page = '/apply') => res.redirect(303, `${page}?${key}=${encodeURIComponent(code)}`);
// Admin sign-in shares the providers' registered callback URL; the saved state tells them apart.
const ADMIN_PAGES = { admin: '/admin/login', 'admin-connect': '/admin/account' };

/** The drive a request is about: ?kind= or body.kind, else the one that is open (members first). */
function pickSlot(req, settings) {
  const kind = req.query.kind ?? req.body?.kind;
  const slots = currentSlots(settings);
  if (kind === undefined) return slots.find((s) => windowState(s).open) ?? slots[0];
  if (kind !== 'members' && kind !== 'core') throw new HttpError(400, 'Unknown drive');
  return kind === 'core' ? settings.coreRecruitment : settings.recruitment;
}
/** For applicantStanding: a core slot without a drive matches nothing, not the unnamed drive. */
const slotDrive = (slot) => (slot.kind === 'core' && !slot.drive ? null : slot.drive || '');
const withdrawnDecisions = (applicant) => [...applicant.withdrawn, ...(applicant.lastDecision ? [applicant.lastDecision] : [])];

/** Public: form options, sign-in providers, captcha site key and the recruitment window. */
applyRouter.get('/options', async (_req, res) => {
  const settings = await getSiteSettings();
  res.json({
    // The members drive, plus the core team one when there is one. Both can be open.
    drives: currentSlots(settings).map((s) => ({ kind: s.kind, positions: s.positions, window: windowState(s) })),
    providers: enabledProviders(),
    profileProviders: enabledProviders().filter((p) => PROFILE_PROVIDERS.includes(p)),
    policyVersion: config.policyVersion,
    years: YEARS,
    courses: [...COURSES, OTHER_COURSE],
    extraLabels: EXTRA_LABELS,
    languages: PROGRAMMING_LANGUAGES,
    noLanguage: NO_LANGUAGE,
    maxLanguages: MAX_LANGUAGES,
    usn: { collegeCode: USN_COLLEGE_CODE, branchCodes: BRANCH_USN_CODES },
    whatsapp: settings.links?.whatsapp || '',
    discord: settings.links?.discord || '',
  });
});

/**
 * Step 1: send the browser to the provider. A full-page navigation, not a fetch.
 * ?mode=connect links the account to the signed-in applicant instead of signing in.
 * ?mode=admin signs in to the admin panel; ?mode=admin-connect links it to the signed-in admin.
 */
applyRouter.get('/oauth/:provider/start', oauthLimiter, async (req, res) => {
  const { provider } = req.params;
  const adminMode = typeof req.query.mode === 'string' && Object.hasOwn(ADMIN_PAGES, req.query.mode) ? req.query.mode : '';
  const page = ADMIN_PAGES[adminMode];
  if (!isProvider(provider) || !enabledProviders().includes(provider)) return backTo(res, 'error', 'provider_unavailable', page);

  let mode = 'signin';
  let applicantId = '';
  let admin;
  if (adminMode) {
    mode = adminMode;
    if (mode === 'admin-connect') {
      // The admin cookie is SameSite=Strict, so it is not sent with the callback. Remember who asked.
      await optionalAuth(req, res, () => {});
      if (!req.admin) return backTo(res, 'error', 'session_expired', ADMIN_PAGES.admin);
      admin = { id: String(req.admin._id), sv: req.admin.sessionVersion || 0 };
    }
  }
  if (req.query.mode === 'connect') {
    const current = await optionalApplicant(req);
    if (!current) return backTo(res, 'error', 'session_expired');
    mode = 'connect';
    applicantId = String(current._id);
  }

  // The checkbox on the sign-in page. Kept with the applicant after they sign in.
  if (mode === 'signin' && req.query.consent !== '1') return backTo(res, 'error', 'consent_required');

  const { url, state, verifier } = beginAuth(provider);
  // State lives server-side (single use) and is also bound to this browser by a cookie,
  // so a callback URL replayed in another browser, or a login CSRF, is refused.
  await kv.setJson(`oauth:state:${state}`, { provider, verifier, mode, applicantId, admin }, OAUTH_TTL_SECONDS);
  res.cookie(OAUTH_COOKIE, state, oauthCookieOptions());
  res.set('Cache-Control', 'no-store');
  res.redirect(302, url);
});

/** Step 2: provider redirects back here with ?code&state. */
applyRouter.get('/oauth/:provider/callback', oauthLimiter, async (req, res) => {
  const { provider } = req.params;
  const { code, state, error } = req.query;
  const { maxAge: _m, ...clearOpts } = oauthCookieOptions();
  res.clearCookie(OAUTH_COOKIE, clearOpts);

  // The browser's own state decides which page the messages go to.
  const own = typeof state === 'string' && state !== '' && req.cookies?.[OAUTH_COOKIE] === state;
  const raw = own ? await kv.take(`oauth:state:${state}`) : null;
  const saved = raw ? JSON.parse(raw) : null;
  const page = ADMIN_PAGES[saved?.mode];

  if (typeof error === 'string') return backTo(res, 'error', 'cancelled', page);
  if (!isProvider(provider) || typeof code !== 'string' || typeof state !== 'string' || !code || !state) {
    return backTo(res, 'error', 'invalid_request', page);
  }
  if (!own) return backTo(res, 'error', 'state_mismatch');
  if (!saved || saved.provider !== provider) return backTo(res, 'error', 'expired', page);

  try {
    const profile = await completeAuth(provider, code, saved.verifier);
    if (!isValidEmail(profile.email)) throw new OAuthError('unverified_email');

    if (saved.mode === 'admin') {
      const admin = await adminSignIn(profile);
      res.cookie(COOKIE_NAME, signToken(admin), cookieOptions());
      return res.redirect(303, '/admin');
    }
    if (saved.mode === 'admin-connect') {
      await adminConnect(saved.admin.id, saved.admin.sv, profile);
      return backTo(res, 'connected', provider, page);
    }

    if (saved.mode === 'connect') {
      // The session must still be the one that started the connect flow.
      const current = await optionalApplicant(req);
      if (!current || String(current._id) !== saved.applicantId) throw new LinkError('session_expired');
      await connect(current._id, profile);
      return backTo(res, 'connected', provider);
    }

    const { applicant, linked } = await signIn(profile);
    await Applicant.updateOne({ _id: applicant._id }, { $set: { consent: { acceptedAt: new Date(), version: config.policyVersion } } });
    res.cookie(APPLICANT_COOKIE, signApplicantToken(applicant._id), applicantCookieOptions(SESSION_MS));
    return linked ? backTo(res, 'linked', provider) : res.redirect(303, '/apply');
  } catch (err) {
    if (err instanceof LinkError) return backTo(res, 'error', err.code, page);
    if (!(err instanceof OAuthError) || err.code === 'provider_error' || err.code === 'token_exchange_failed') {
      if (!config.isTest) console.error(`[ossc] ${provider} sign-in failed:`, err.message);
    }
    return backTo(res, 'error', err instanceof OAuthError ? err.code : 'provider_error', page);
  }
});

applyRouter.post('/logout', (_req, res) => {
  const { maxAge: _ignored, ...opts } = applicantCookieOptions();
  res.clearCookie(APPLICANT_COOKIE, opts);
  res.status(204).end();
});

applyRouter.get('/mine', requireApplicant, async (req, res) => {
  const [applications, settings, block] = await Promise.all([
    Application.find({ applicant: req.applicant._id }).sort({ createdAt: -1 }).lean(),
    getSiteSettings(),
    applicantBlock(req.applicant),
  ]);
  const slot = pickSlot(req, settings);
  const { current, locked } = applicantStanding(applications, withdrawnDecisions(req.applicant), slotDrive(slot), slot.kind);
  const slots = currentSlots(settings);
  const slotOf = (a) => slots.find((s) => (s.drive || '') === (a.drive || ''));
  const past = applications.filter((a) => !slotOf(a));
  res.json({
    ...describe(req.applicant),
    // The drive `application` and `locked` are about, and the current drives this person applied in.
    kind: slot.kind,
    applied: applications.map((a) => slotOf(a)?.kind).filter(Boolean),
    application: toApplicantView(current),
    past: past.map((a) => ({ _id: a._id, drive: a.drive || '', status: a.status, createdAt: a.createdAt })),
    // 'accepted' or 'rejected' when a decision blocks submitting in the current drive, else null.
    locked,
    blocked: Boolean(block),
  });
});

/**
 * Captcha challenge for the signed-in applicant. Rate-limited, and each challenge is single use
 * and bound to the applicant, so challenges cannot be farmed and shared.
 */
const captchaLimiter = limiter({ name: 'captcha-user', windowMs: 15 * 60 * 1000, limit: 30, keyGenerator: byApplicant, message: 'Too many captcha requests. Try again later.' });
applyRouter.post('/captcha', requireApplicant, captchaLimiter, async (req, res) => {
  res.json(await issueChallenge(req.applicant._id));
});

/** Unlink a connected account. */
applyRouter.delete('/identities/:provider', requireApplicant, async (req, res) => {
  if (!isProvider(req.params.provider)) throw new HttpError(404, 'Not found');
  try {
    const applicant = await disconnect(req.applicant._id, req.params.provider);
    res.json(describe(applicant));
  } catch (err) {
    if (!(err instanceof LinkError)) throw err;
    const messages = {
      not_linked: 'That account is not connected.',
      last_identity: 'You need at least one way to sign in. Connect another account first.',
      profile_required: 'Your application needs GitHub or LinkedIn connected. Connect the other one first.',
    };
    throw new HttpError(400, messages[err.code] || 'Could not disconnect that account.');
  }
});

/** The GitHub / LinkedIn snapshot stored with the application, taken from linked identities only. */
function profileSnapshot(applicant) {
  const gh = applicant.identity('github');
  const li = applicant.identity('linkedin');
  return {
    github: gh ? { providerId: gh.providerId, login: gh.login, url: gh.profileUrl, email: gh.email } : undefined,
    linkedin: li ? { providerId: li.providerId, name: li.name, email: li.email } : undefined,
  };
}

applyRouter.post(
  '/',
  requireApplicant,
  submitLimiter,
  async (req, res) => {
    const applicant = req.applicant;
    // Enforced server-side, not just hidden in the UI.
    const settings = await getSiteSettings();
    const slot = pickSlot(req, settings);
    const win = windowState(slot);
    if (!win.open) throw new HttpError(403, win.message);

    // Cheap checks first, so a bad form does not burn the single-use captcha token.
    const row = validateApplication(req.body, new Date(), slot);
    if (await applicantBlock(applicant, row)) {
      throw new HttpError(403, 'You cannot apply at the moment. Contact the core team if you think this is a mistake.');
    }

    const profiles = profileSnapshot(applicant);
    const available = enabledProviders().filter((p) => PROFILE_PROVIDERS.includes(p));
    if (available.length && !profiles.github && !profiles.linkedin) {
      throw new HttpError(400, 'Connect your GitHub or LinkedIn account before submitting.', { profiles: 'Connect GitHub or LinkedIn' });
    }

    // Honeypot: a field hidden from people. Anything in it means a form-filling bot.
    if (typeof req.body?.website === 'string' && req.body.website.trim() !== '') {
      throw new HttpError(400, 'Please complete the captcha again.', { captcha: 'Please complete the captcha again.' });
    }

    const captcha = await verifyCaptcha(req.body?.captcha, applicant._id);
    if (!captcha.ok) {
      const msg = captcha.reason === 'too-fast'
        ? 'That was quicker than a person can fill the form. Please wait a moment and submit again.'
        : 'Please complete the captcha again.';
      throw new HttpError(400, msg, { captcha: msg });
    }

    const applications = await Application.find({ applicant: applicant._id }).lean();
    // A reviewer's decision is final for the drive; resubmitting or withdrawing must not reset it.
    const { drive } = slot;
    const { current: existing, locked: lock } = applicantStanding(applications, withdrawnDecisions(applicant), slotDrive(slot), slot.kind);
    if (lock) {
      throw new HttpError(409, `Your application has already been ${STATUS_LABELS[lock].toLowerCase()}, so it can no longer be ${existing ? 'edited' : 'submitted again in this drive'}.`);
    }

    // Same USN or phone under a different applicant means a second application. Refuse, don't merge.
    for (const field of ['usn', 'phone']) {
      const dup = await Application.findOne({ [field]: row[field], drive, applicant: { $ne: applicant._id } }, { email: 1 }).lean();
      if (dup) {
        const label = field === 'usn' ? studentIdLabel(row.year, row.entryType) : 'mobile number';
        throw new HttpError(
          409,
          `That ${label} is already registered under ${maskEmail(dup.email)}. Sign in with that account to update it, or contact the core team.`,
          { [field]: 'Already registered' },
        );
      }
    }

    const doc = {
      ...row,
      email: applicant.primaryEmail,
      github: profiles.github,
      linkedin: profiles.linkedin,
      drive,
      kind: slot.kind,
      consent: { acceptedAt: new Date(), version: config.policyVersion },
    };

    if (existing) {
      // Conditional on status so a decision made between the read and the write still wins.
      const unset = {};
      if (!profiles.github) unset.github = 1;
      if (!profiles.linkedin) unset.linkedin = 1;
      const set = Object.fromEntries(Object.entries(doc).filter(([, v]) => v !== undefined));
      const updated = await Application.findOneAndUpdate(
        { _id: existing._id, status: { $nin: DECIDED_STATUSES } },
        { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}) },
        { returnDocument: 'after', runValidators: true },
      );
      if (!updated) throw new HttpError(409, 'Your application was just decided by a reviewer, so it can no longer be edited.');
      return res.json({ application: toApplicantView(updated), created: false, whatsapp: settings.links?.whatsapp || '' });
    }

    const created = await Application.create({ ...doc, applicant: applicant._id, status: 'pending' });
    res.status(201).json({ application: toApplicantView(created), created: true, whatsapp: settings.links?.whatsapp || '' });
  },
);

/**
 * Withdraw: deletes the applicant's application in a current drive (?kind=), or any one by id. If
 * it was already decided in a current drive, only the outcome is remembered, so withdrawing
 * cannot be used to undo a decision.
 */
async function withdraw(req, res) {
  const settings = await getSiteSettings();
  const drive = slotDrive(pickSlot(req, settings));
  const { id } = req.params;
  if (id !== undefined && !mongoose.isValidObjectId(id)) throw new HttpError(404, 'Not found');
  if (!id && drive === null) return res.status(204).end();
  const old = await Application.findOneAndDelete({ applicant: req.applicant._id, ...(id ? { _id: id } : { drive }) });
  if (id && !old) throw new HttpError(404, 'Not found');
  if (old && isDecided(old.status) && currentSlots(settings).some((s) => (s.drive || '') === (old.drive || ''))) {
    await Applicant.updateOne({ _id: req.applicant._id }, { $push: { withdrawn: { status: old.status, drive: old.drive || '', at: new Date() } } });
  }
  res.status(204).end();
}
applyRouter.delete('/mine', requireApplicant, withdraw);
applyRouter.delete('/mine/:id', requireApplicant, withdraw);
