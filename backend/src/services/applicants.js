import { Applicant } from '../models/Applicant.js';
import { Application } from '../models/Application.js';
import { DECIDED_STATUSES } from '../lib/application.js';
import { currentDrives } from './drives.js';

// Account linking for applicants.
//
// Sign-in (no session):
//   1. The provider account is already linked to an applicant -> that applicant.
//   2. Otherwise its verified email matches an applicant -> link it there (same person).
//   3. Otherwise -> a new applicant.
// Connect (signed in, "Connect GitHub" / "Connect LinkedIn"):
//   The provider account is attached to the current applicant, even if its email differs.
//   If it already belongs to someone else, it is refused, except for an empty leftover
//   applicant (no application, only that one identity), which is folded in.

export class LinkError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function identityFrom(profile) {
  return {
    provider: profile.provider,
    providerId: profile.providerId,
    email: profile.email,
    name: profile.name || '',
    login: profile.githubLogin || '',
    profileUrl: profile.githubLogin ? `https://github.com/${profile.githubLogin}` : '',
    avatarUrl: profile.avatarUrl || '',
    linkedAt: new Date(),
  };
}

const byIdentity = (provider, providerId) =>
  Applicant.findOne({ identities: { $elemMatch: { provider, providerId } } });

/** Adds an email to the applicant's match list unless another applicant already claims it. */
async function addEmail(applicant, email) {
  if (!email || applicant.emails.includes(email)) return;
  const taken = await Applicant.exists({ _id: { $ne: applicant._id }, emails: email });
  if (!taken) applicant.emails.push(email);
}

/** Refresh stored details (GitHub username can change) for an identity already linked. */
function refreshIdentity(applicant, profile) {
  const current = applicant.identities.find((i) => i.provider === profile.provider && i.providerId === profile.providerId);
  if (!current) return;
  const fresh = identityFrom(profile);
  Object.assign(current, { email: fresh.email, name: fresh.name, login: fresh.login, profileUrl: fresh.profileUrl, avatarUrl: fresh.avatarUrl });
}

export async function signIn(profile) {
  let applicant = await byIdentity(profile.provider, profile.providerId);
  let linked = false;

  if (applicant) {
    refreshIdentity(applicant, profile);
  } else {
    applicant = await Applicant.findOne({ emails: profile.email }).sort({ createdAt: 1 });
    if (applicant) {
      // Same verified email, different provider: same person. One identity per provider, so a
      // second GitHub account with the same email does not replace the first.
      if (applicant.identity(profile.provider)) throw new LinkError('provider_already_linked');
      applicant.identities.push(identityFrom(profile));
      linked = true;
    } else {
      applicant = new Applicant({
        primaryEmail: profile.email,
        emails: [profile.email],
        name: profile.name || '',
        identities: [identityFrom(profile)],
      });
    }
  }

  await addEmail(applicant, profile.email);
  if (!applicant.name && profile.name) applicant.name = profile.name;
  applicant.lastLoginAt = new Date();
  applicant.lastLoginProvider = profile.provider;
  applicant.loginCount = (applicant.loginCount || 0) + 1;
  await applicant.save();
  return { applicant, linked };
}

export async function connect(applicantId, profile) {
  const applicant = await Applicant.findById(applicantId);
  if (!applicant) throw new LinkError('session_expired');

  const owner = await byIdentity(profile.provider, profile.providerId);
  if (owner && String(owner._id) === String(applicant._id)) {
    refreshIdentity(applicant, profile);
    await applicant.save();
    return { applicant, linked: false };
  }

  const existing = applicant.identity(profile.provider);
  if (existing) throw new LinkError('provider_already_linked');

  if (owner) {
    // A throwaway applicant created by signing in with this account first: fold it in.
    const ownerHasApplication = await Application.exists({ applicant: owner._id });
    if (ownerHasApplication || owner.lastDecision || owner.withdrawn.length || owner.identities.length > 1) throw new LinkError('account_in_use');
    await Applicant.deleteOne({ _id: owner._id });
  }

  applicant.identities.push(identityFrom(profile));
  await addEmail(applicant, profile.email);
  await applicant.save();
  return { applicant, linked: true };
}

/**
 * Removes a linked account. At least one sign-in method must remain, and an application
 * under review keeps at least one of GitHub / LinkedIn.
 */
export async function disconnect(applicantId, provider) {
  const applicant = await Applicant.findById(applicantId);
  if (!applicant) throw new LinkError('session_expired');
  const identity = applicant.identity(provider);
  if (!identity) throw new LinkError('not_linked');
  if (applicant.identities.length === 1) throw new LinkError('last_identity');

  const remaining = applicant.identities.filter((i) => i.provider !== provider);
  const undecided = await Application.exists({ applicant: applicant._id, drive: { $in: await currentDrives() }, status: { $nin: DECIDED_STATUSES } });
  if (undecided && !remaining.some((i) => i.provider === 'github' || i.provider === 'linkedin')) {
    throw new LinkError('profile_required');
  }

  applicant.identities = remaining;
  // Forget emails that only this identity vouched for (never the primary contact address).
  const vouched = new Set([applicant.primaryEmail, ...remaining.map((i) => i.email)]);
  applicant.emails = applicant.emails.filter((e) => vouched.has(e));
  await applicant.save();
  return applicant;
}

/** Public view of an applicant for the browser. */
export function describe(applicant) {
  return {
    id: String(applicant._id),
    email: applicant.primaryEmail,
    name: applicant.name,
    identities: applicant.identities.map((i) => ({
      provider: i.provider,
      email: i.email,
      name: i.name,
      login: i.login,
      profileUrl: i.profileUrl,
      linkedAt: i.linkedAt,
    })),
  };
}
