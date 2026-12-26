import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 160 },
    passwordHash: { type: String, required: true, select: false },
    lastLoginAt: { type: Date },
    // Bumped on every password change; sessions signed with an older value stop working.
    sessionVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

adminSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, 12);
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
    return ret;
  },
});

export const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);
