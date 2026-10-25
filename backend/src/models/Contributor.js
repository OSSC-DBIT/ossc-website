import mongoose from 'mongoose';

// A club member whose upstream open-source work is tracked on the OSS page.
// Seeded from the GitHub org's member list (see services/contributions.js) and editable in admin.
const prSchema = new mongoose.Schema(
  {
    repo: String, // owner/name
    owner: String,
    number: Number,
    title: String,
    url: String,
    mergedAt: Date,
  },
  { _id: false, id: false },
);

const contributorSchema = new mongoose.Schema(
  {
    login: { type: String, required: true, unique: true, trim: true },
    // Lower-cased login for case-insensitive lookups.
    loginLower: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    // `org` = found in the GitHub org member list; `manual` = added by an admin.
    source: { type: String, enum: ['org', 'manual'], default: 'org' },
    // Hidden contributors (e.g. the faculty coordinator, bot accounts) are kept but not shown or synced.
    hidden: { type: Boolean, default: false },
    // An Admin > Members entry was created for this org member (done once; see importCoreMembers).
    memberImported: { type: Boolean, default: false },
    prs: { type: [prSchema], default: [] },
    prCount: { type: Number, default: 0 },
    orgCount: { type: Number, default: 0 },
    syncedAt: { type: Date },
    syncError: { type: String, default: '' },
  },
  { timestamps: true },
);

contributorSchema.pre('validate', function setLower() {
  if (this.login) this.loginLower = this.login.toLowerCase();
});

export const Contributor = mongoose.models.Contributor || mongoose.model('Contributor', contributorSchema);
