import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { config } from '../config.js';
import { Admin } from '../models/Admin.js';
import { Applicant } from '../models/Applicant.js';
import { AuditLog } from '../models/AuditLog.js';
import { HttpError } from '../lib/util.js';

export const COOKIE_NAME = 'ossc_session';
export const APPLICANT_COOKIE = 'ossc_applicant';

// `typ` keeps the two token kinds apart: an applicant token never authenticates an admin.
export function signToken(admin) {
  return jwt.sign({ sub: String(admin._id), typ: 'admin', sv: admin.sessionVersion || 0 }, config.jwtSecret, {
    expiresIn: config.jwtTtl,
    algorithm: 'HS256',
  });
}

// The session carries only the applicant id; details are always read fresh from the database,
// so linking or unlinking an account takes effect immediately.
export function signApplicantToken(applicantId) {
  return jwt.sign({ sub: String(applicantId), typ: 'applicant' }, config.jwtSecret, {
    expiresIn: '2h',
    algorithm: 'HS256',
  });
}

export function cookieOptions(maxAgeMs = 7 * 24 * 60 * 60 * 1000, sameSite = 'strict') {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite,
    path: '/',
    maxAge: maxAgeMs,
  };
}

/**
 * Applicant cookies are Lax: they are set at the end of a redirect chain that starts on the
 * provider's site, and a Strict cookie is withheld from that navigation. Writes are still
 * protected by originCheck below.
 */
export const applicantCookieOptions = (maxAgeMs) => cookieOptions(maxAgeMs, 'lax');

function verify(token, typ) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    return payload.typ === typ ? payload : null;
  } catch {
    return null;
  }
}

async function resolveAdmin(req) {
  const payload = verify(req.cookies?.[COOKIE_NAME], 'admin');
  if (!payload) return null;
  const admin = await Admin.findById(payload.sub).catch(() => null);
  // A password change bumps sessionVersion, which signs out every older session.
  if (!admin || (payload.sv ?? 0) !== (admin.sessionVersion || 0)) return null;
  return admin;
}

/** Sets req.admin when a valid session exists, never rejects. */
export async function optionalAuth(req, _res, next) {
  req.admin = await resolveAdmin(req);
  next();
}

/** Records successful admin writes and data exports. Bodies and query strings are left out. */
function audit(req, res) {
  const path = req.originalUrl.split('?')[0];
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !path.endsWith('/export')) return;
  // These only calculate something for the compose page.
  if (path === '/api/mail/audience' || path === '/api/mail/preview') return;
  const { _id: adminId, email: adminEmail } = req.admin;
  res.on('finish', () => {
    if (res.statusCode >= 400) return;
    AuditLog.create({ adminId, adminEmail, method: req.method, path }).catch((err) => {
      if (!config.isTest) console.error('[ossc] audit log write failed:', err.message);
    });
  });
}

export async function requireAuth(req, res, next) {
  req.admin = await resolveAdmin(req);
  if (!req.admin) throw new HttpError(401, 'Authentication required');
  audit(req, res);
  next();
}

/** Applicant signed in with Google, GitHub or LinkedIn. Sets req.applicant (a Mongoose document). */
export async function requireApplicant(req, _res, next) {
  const payload = verify(req.cookies?.[APPLICANT_COOKIE], 'applicant');
  const applicant = payload && mongoose.isValidObjectId(payload.sub) ? await Applicant.findById(payload.sub) : null;
  if (!applicant) throw new HttpError(401, 'Sign in first');
  req.applicant = applicant;
  next();
}

/** Like requireApplicant, but never rejects (used when connecting an extra account). */
export async function optionalApplicant(req) {
  const payload = verify(req.cookies?.[APPLICANT_COOKIE], 'applicant');
  if (!payload || !mongoose.isValidObjectId(payload.sub)) return null;
  return Applicant.findById(payload.sub);
}

/**
 * CSRF defence in depth: SameSite=Strict already blocks cross-site cookies, and this
 * rejects state-changing requests whose Origin is neither the request host nor in ALLOWED_ORIGINS.
 */
export function originCheck(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next();
  if (config.allowedOrigins.includes(origin)) return next();
  try {
    if (new URL(origin).host === req.get('host')) return next();
  } catch {
    /* fall through */
  }
  throw new HttpError(403, 'Origin not allowed');
}
