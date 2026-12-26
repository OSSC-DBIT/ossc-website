import mongoose from 'mongoose';
import { config } from './config.js';
import { Admin } from './models/Admin.js';
import { Application } from './models/Application.js';
import { Member } from './models/Member.js';
import { Settings } from './models/Settings.js';

export async function connectDb(uri = config.mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
  // Applications saved before drives existed belong to the unnamed drive.
  await Application.updateMany({ drive: { $exists: false } }, { $set: { drive: '' } }, { timestamps: false });
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

/** Create the first admin from ADMIN_EMAIL / ADMIN_PASSWORD when the database has none. */
export async function bootstrapAdmin() {
  const { email, password, name } = config.bootstrapAdmin;
  if ((await Admin.countDocuments()) > 0) return null;
  if (!email || !password) {
    console.warn('[ossc] No admin exists. Set ADMIN_EMAIL and ADMIN_PASSWORD, or run `npm run create-admin`.');
    return null;
  }
  if (password.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters.');
  const admin = new Admin({ name, email });
  await admin.setPassword(password);
  await admin.save();
  console.log(`[ossc] Created initial admin ${email}`);
  return admin;
}

const FACULTY_LEADS = [
  { name: 'Dr Dheeraj D', role: 'Convener', github: 'dijju', group: 'faculty', order: 1 },
  { name: 'Mr Bharath A', role: 'Coordinator', github: 'Bharatha375', group: 'faculty', order: 2 },
];

/**
 * Adds the club's faculty leads once per database. They are ordinary Admin > Members entries, so
 * later edits and deletions stay. Skipped when faculty were already entered by hand.
 */
export async function seedFacultyLeads() {
  const marker = { key: 'seed:faculty-leads' };
  if (await Settings.exists(marker)) return;
  if (!(await Member.exists({ group: 'faculty' }))) {
    for (const lead of FACULTY_LEADS) {
      // An org member may already be listed (imported as a core member): move that entry.
      await Member.updateOne({ github: new RegExp(`^${lead.github}$`, 'i') }, { $set: lead }, { upsert: true, runValidators: true, setDefaultsOnInsert: true });
    }
  }
  await Settings.create({ ...marker, data: {} });
}
