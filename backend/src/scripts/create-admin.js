// Usage: npm run create-admin -- <email> <password> [name]
// In Docker: docker compose exec backend npm run create-admin -- admin@example.com 'a-long-password' "Your Name"
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { Admin } from '../models/Admin.js';

const [email, password, ...nameParts] = process.argv.slice(2);
if (!email || !password) {
  console.error('Usage: npm run create-admin -- <email> <password> [name]');
  process.exit(1);
}
if (password.length < 10) {
  console.error('Password must be at least 10 characters.');
  process.exit(1);
}

await connectDb();
let admin = await Admin.findOne({ email: email.toLowerCase() });
const created = !admin;
if (!admin) admin = new Admin({ email, name: nameParts.join(' ') || 'Administrator' });
await admin.setPassword(password);
await admin.save();
console.log(`${created ? 'Created' : 'Updated password for'} admin ${admin.email}`);
await mongoose.disconnect();
