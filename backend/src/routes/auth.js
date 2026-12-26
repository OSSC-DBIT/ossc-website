import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { enabledProviders } from '../services/oauth.js';
import { setRandomPassword } from '../services/admins.js';
import { limiter } from '../lib/limiter.js';
import { Admin } from '../models/Admin.js';
import { COOKIE_NAME, cookieOptions, requireAuth, signToken } from '../middleware/auth.js';
import { HttpError, parse } from '../lib/util.js';
import { adminInput, loginInput, passwordInput } from '../lib/validators.js';

export const authRouter = Router();

const loginLimiter = limiter({
  name: 'login',
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many login attempts. Try again in 15 minutes.',
});

// Same bcrypt work for unknown emails so response time does not reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('unused-dummy-password', 12);

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = parse(loginInput, req.body);
  const admin = await Admin.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  let ok = false;
  if (admin) ok = await admin.checkPassword(password);
  else await bcrypt.compare(password, DUMMY_HASH);
  if (!admin || !ok) throw new HttpError(401, 'Invalid email or password');
  admin.lastLoginAt = new Date();
  await admin.save();
  res.cookie(COOKIE_NAME, signToken(admin), cookieOptions());
  res.json({ admin });
});

/** Public: which providers the login page can offer. */
authRouter.get('/providers', (_req, res) => {
  res.json({ providers: enabledProviders() });
});

authRouter.post('/logout', (_req, res) => {
  const { maxAge: _ignored, ...opts } = cookieOptions();
  res.clearCookie(COOKIE_NAME, opts);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ admin: req.admin });
});

authRouter.post('/password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = parse(passwordInput, req.body);
  const admin = await Admin.findById(req.admin._id).select('+passwordHash');
  if (!admin.passwordless && !(await admin.checkPassword(currentPassword))) throw new HttpError(400, 'Current password is incorrect');
  await admin.setPassword(newPassword);
  await admin.save();
  // Every other session is now invalid; keep this one signed in.
  res.cookie(COOKIE_NAME, signToken(admin), cookieOptions());
  res.status(204).end();
});

/** Disconnect a Google, GitHub or LinkedIn account from the signed-in admin. */
authRouter.delete('/identities/:provider', requireAuth, async (req, res) => {
  const { provider } = req.params;
  const admin = await Admin.findById(req.admin._id);
  if (!admin.identities.some((i) => i.provider === provider)) throw new HttpError(404, 'That account is not connected');
  if (admin.passwordless && admin.identities.length === 1) throw new HttpError(400, 'Set a password first, or you could not sign in again');
  admin.identities = admin.identities.filter((i) => i.provider !== provider);
  await admin.save();
  res.json({ admin });
});

export const adminsRouter = Router();
adminsRouter.use(requireAuth);

adminsRouter.get('/', async (_req, res) => {
  res.json({ items: await Admin.find().sort({ createdAt: 1 }) });
});

adminsRouter.post('/', async (req, res) => {
  const { name, email, password } = parse(adminInput, req.body);
  if (await Admin.exists({ email: email.toLowerCase() })) throw new HttpError(409, 'An admin with that email already exists');
  const admin = new Admin({ name, email });
  if (password) await admin.setPassword(password);
  else if (enabledProviders().length) await setRandomPassword(admin);
  else throw new HttpError(400, 'Enter a password. No sign-in provider is configured.');
  await admin.save();
  res.status(201).json({ item: admin });
});

adminsRouter.delete('/:id', async (req, res) => {
  if (String(req.admin._id) === req.params.id) throw new HttpError(400, 'You cannot remove your own account');
  if ((await Admin.countDocuments()) <= 1) throw new HttpError(400, 'At least one admin must remain');
  const doc = await Admin.findByIdAndDelete(req.params.id).catch(() => null);
  if (!doc) throw new HttpError(404, 'Not found');
  res.status(204).end();
});
