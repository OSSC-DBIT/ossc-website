import mongoose from 'mongoose';

// One person applying. Google, GitHub and LinkedIn sign-ins attach to the same applicant
// when the provider account is already linked, or when its verified email matches.
const identitySchema = new mongoose.Schema(
  {
    provider: { type: String, enum: ['google', 'github', 'linkedin'], required: true },
    providerId: { type: String, required: true },
    email: { type: String, lowercase: true, trim: true, default: '' },
    name: { type: String, default: '' },
    // GitHub only: username and profile URL, read from the GitHub API, never typed by the applicant.
    login: { type: String, default: '' },
    profileUrl: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    linkedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const applicantSchema = new mongoose.Schema(
  {
    // Contact address for decisions: the verified email of the first sign-in.
    primaryEmail: { type: String, required: true, lowercase: true, trim: true },
    // Every verified email seen from any linked provider; used to match later sign-ins.
    emails: { type: [String], default: [] },
    name: { type: String, default: '' },
    identities: { type: [identitySchema], default: [] },
    lastLoginAt: { type: Date },
    // Provider used for the most recent sign-in, and how many times they signed in.
    lastLoginProvider: { type: String, default: '' },
    loginCount: { type: Number, default: 0 },
    // Set when someone withdraws an application that was already decided. The application itself is
    // deleted; this only stops a new one in the same drive.
    // Older records have one in lastDecision; newer ones are listed in withdrawn, one per drive.
    withdrawn: { type: [{ _id: false, status: String, drive: String, at: Date }], default: [] },
    // Terms and Privacy Policy accepted at the latest sign-in.
    consent: { type: new mongoose.Schema({ acceptedAt: Date, version: String }, { _id: false }), default: undefined },
    lastDecision: { type: new mongoose.Schema({ status: String, drive: String, at: Date }, { _id: false }), default: undefined },
  },
  { timestamps: true },
);

// A provider account belongs to at most one applicant. Every applicant has at least one identity,
// so there are no documents without a value for this key.
applicantSchema.index({ 'identities.provider': 1, 'identities.providerId': 1 }, { unique: true });
applicantSchema.index({ emails: 1 });

applicantSchema.methods.identity = function identity(provider) {
  return this.identities.find((i) => i.provider === provider) || null;
};

export const Applicant = mongoose.models.Applicant || mongoose.model('Applicant', applicantSchema);
