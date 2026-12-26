import mongoose from 'mongoose';
import { STATUSES } from '../lib/application.js';

const githubSchema = new mongoose.Schema(
  { providerId: String, login: String, url: String, email: String },
  { _id: false, id: false },
);
const linkedinSchema = new mongoose.Schema({ providerId: String, name: String, email: String }, { _id: false, id: false });
const consentSchema = new mongoose.Schema({ acceptedAt: Date, version: String }, { _id: false, id: false });

// One entry per status change. Shown to admins only.
const historySchema = new mongoose.Schema(
  { status: String, reason: String, testDate: String, testTime: String, testVenue: String, by: String, at: Date },
  { _id: false, id: false },
);
const notificationSchema = new mongoose.Schema(
  { status: { type: String, enum: ['sending', 'sent', 'failed', 'not_configured', 'skipped'] }, error: String, at: Date },
  { _id: false, id: false },
);

const applicationSchema = new mongoose.Schema(
  {
    // One application per applicant and drive (see the unique indexes below).
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'Applicant', required: true },
    // Contact email for the decision, copied from the applicant's primary verified email.
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    year: { type: String, required: true },
    entryType: { type: String, enum: ['regular', 'lateral'], default: 'regular' },
    section: { type: String, required: true },
    // USN or, for first years / lateral 2nd years, the registration number.
    usn: { type: String, required: true },
    course: { type: String, required: true },
    phone: { type: String, required: true },
    // Snapshots of the applicant's connected accounts at submit time. Never typed by the applicant.
    github: { type: githubSchema, default: undefined },
    linkedin: { type: linkedinSchema, default: undefined },
    languages: { type: [String], default: [] },
    extraLinks: { type: [{ _id: false, label: String, url: String }], default: [] },
    about: { type: String, required: true },
    consent: { type: consentSchema, default: undefined },
    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    decidedAt: { type: Date },
    decidedBy: { type: String, default: '' },
    // Recruitment drive this application was submitted in (settings.recruitment.drive).
    drive: { type: String, default: '' },
    // 'core' for core team drives, which also ask for a position and experience.
    kind: { type: String, enum: ['members', 'core'], default: 'members' },
    position: { type: String, default: '' },
    experience: { type: String, default: '' },
    history: { type: [historySchema], default: [] },
    // What happened to the email about the current decision.
    notification: { type: notificationSchema, default: undefined },
  },
  { timestamps: true },
);

// Applications of earlier drives are kept, so uniqueness is per drive.
applicationSchema.index({ applicant: 1, drive: 1 }, { unique: true });
applicationSchema.index({ usn: 1, drive: 1 }, { unique: true });
applicationSchema.index({ phone: 1, drive: 1 }, { unique: true });
applicationSchema.index({ year: 1, course: 1 });
applicationSchema.index({ createdAt: -1 });

export const Application = mongoose.models.Application || mongoose.model('Application', applicationSchema);
