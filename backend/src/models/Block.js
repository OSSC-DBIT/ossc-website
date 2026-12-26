import mongoose from 'mongoose';

// Someone who may not apply. Holds every identifier known at the time, so a second account, a new
// email or a deleted sign-in record does not get around it. The reason is for admins only.
const blockSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    reason: { type: String, default: '' },
    emails: { type: [String], default: [] },
    usns: { type: [String], default: [] },
    phones: { type: [String], default: [] },
    githubLogins: { type: [String], default: [] },
    identities: { type: [{ _id: false, provider: String, providerId: String }], default: [] },
    by: { type: String, required: true },
  },
  { timestamps: true },
);

export const Block = mongoose.models.Block || mongoose.model('Block', blockSchema);
