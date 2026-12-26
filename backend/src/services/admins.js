import crypto from 'node:crypto';
import { Admin } from '../models/Admin.js';
import { AuditLog } from '../models/AuditLog.js';
import { LinkError } from './applicants.js';

const toIdentity = (p) => ({ provider: p.provider, providerId: p.providerId, email: p.email, login: p.githubLogin || '', linkedAt: new Date() });
const log = (admin, action, provider) => AuditLog.create({ adminId: admin._id, adminEmail: admin.email, method: action, path: provider });

/** A password nobody knows, for admins who only sign in with a provider. */
export async function setRandomPassword(admin) {
  await admin.setPassword(crypto.randomBytes(32).toString('base64url'));
  admin.passwordless = true;
}

async function link(admin, profile) {
  try {
    // Conditional, so two sign-ins at once cannot link two accounts of one provider.
    const updated = await Admin.findOneAndUpdate(
      { _id: admin._id, 'identities.provider': { $ne: profile.provider } },
      { $push: { identities: toIdentity(profile) } },
      { returnDocument: 'after' },
    );
    if (!updated) throw new LinkError('provider_already_linked');
    await log(updated, 'CONNECT', profile.provider);
    return updated;
  } catch (err) {
    if (err?.code === 11000) throw new LinkError('account_in_use');
    throw err;
  }
}

/**
 * The admin for a provider account: one it is already connected to, else the admin with the same
 * verified email, which connects it. Never creates an admin.
 */
export async function adminSignIn(profile) {
  const { provider, providerId, email } = profile;
  let admin = await Admin.findOne({ identities: { $elemMatch: { provider, providerId } } });
  if (!admin) {
    admin = await Admin.findOne({ email });
    // An admin who already connected another account of this provider must use that one.
    if (!admin || admin.identities.some((i) => i.provider === provider)) throw new LinkError('not_admin');
    admin = await link(admin, profile);
  }
  admin.lastLoginAt = new Date();
  await admin.save();
  return admin;
}

/** Connects an account to the admin who started the flow, if that session is still valid. */
export async function adminConnect(adminId, sessionVersion, profile) {
  const admin = await Admin.findById(adminId);
  if (!admin || (admin.sessionVersion || 0) !== sessionVersion) throw new LinkError('session_expired');
  const { provider, providerId } = profile;
  if (admin.identities.some((i) => i.provider === provider && i.providerId === providerId)) return;
  await link(admin, profile);
}
