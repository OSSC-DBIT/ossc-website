import mongoose from 'mongoose';

export const MEMBER_GROUPS = ['faculty', 'core', 'mentor', 'member', 'alumni'];

const memberSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, default: '', trim: true },
    group: { type: String, enum: MEMBER_GROUPS, default: 'member' },
    domain: { type: String, default: '', trim: true },
    batch: { type: String, default: '', trim: true },
    bio: { type: String, default: '', trim: true },
    avatar: { type: String, default: '' },
    github: { type: String, default: '', trim: true },
    linkedin: { type: String, default: '', trim: true },
    website: { type: String, default: '', trim: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true },
);

memberSchema.index({ group: 1, order: 1, name: 1 });

export const Member = mongoose.models.Member || mongoose.model('Member', memberSchema);
