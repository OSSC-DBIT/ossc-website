import mongoose from 'mongoose';
import { config } from './config.js';
import { Admin } from './models/Admin.js';

export async function connectDb(uri = config.mongoUri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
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
