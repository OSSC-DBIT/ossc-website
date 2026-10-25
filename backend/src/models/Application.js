import mongoose from 'mongoose';
import { STATUSES } from '../lib/application.js';

const githubSchema = new mongoose.Schema(
  { providerId: String, login: String, url: String, email: String },
  { _id: false, id: false },
);
const linkedinSchema = new mongoose.Schema({ providerId: String, name: String, email: String }, { _id: false, id: false });
const consentSchema = new mongoose.Schema({ acceptedAt: Date, version: String }, { _id: false, id: false });

const applicationSchema = new mongoose.Schema(
  {
    // One application per applicant (see Applicant: linked Google/GitHub/LinkedIn accounts).
    applicant: { type: mongoose.Schema.Types.ObjectId, ref: 'Applicant', required: true, unique: true },
    // Contact email for the decision, copied from the applicant's primary verified email.
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    fullName: { type: String, required: true, trim: true },
    year: { type: String, required: true },
    entryType: { type: String, enum: ['regular', 'lateral'], default: 'regular' },
    section: { type: String, required: true },
    // USN or, for first years / lateral 2nd years, the registration number.
    usn: { type: String, required: true, unique: true },
    course: { type: String, required: true },
    phone: { type: String, required: true, unique: true },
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
  },
  { timestamps: true },
);

applicationSchema.index({ year: 1, course: 1 });
applicationSchema.index({ createdAt: -1 });

export const Application = mongoose.models.Application || mongoose.model('Application', applicationSchema);
