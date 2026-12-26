import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    passwordHash: { type: String, required: true, select: false },
    // No usable password: this admin signs in with a connected account only.
    passwordless: { type: Boolean, default: false },
    // Google, GitHub or LinkedIn accounts that may sign in as this admin.
    identities: {
      type: [{ _id: false, provider: { type: String, required: true }, providerId: { type: String, required: true }, email: String, login: String, linkedAt: Date }],
      default: [],
    },
    lastLoginAt: { type: Date },
    // Bumped on every password change; sessions signed with an older value stop working.
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// One provider account signs in as one admin. Partial, because most admins may have none.
adminSchema.index(
  { 'identities.provider': 1, 'identities.providerId': 1 },
  { unique: true, partialFilterExpression: { 'identities.providerId': { $exists: true } } },
);

adminSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, 12);
  this.passwordless = false;
  this.sessionVersion = (this.sessionVersion || 0) + 1;
};

adminSchema.methods.checkPassword = async function checkPassword(password) {
  return bcrypt.compare(password, this.passwordHash);
};

adminSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.passwordHash;
    delete ret.sessionVersion;
    delete ret.__v;
    ret.identities = (ret.identities ?? []).map(({ providerId: _id, ...i }) => i);
    return ret;
  },
});

export const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);
