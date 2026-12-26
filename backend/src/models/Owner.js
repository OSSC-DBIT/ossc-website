import mongoose from 'mongoose';

// A GitHub account that owns repositories members contributed to. Kept in MongoDB (not only in
// Redis) because the OSS page shows a PR only when its owner is known to be an Organization.
const ownerSchema = new mongoose.Schema({
  loginLower: { type: String, required: true, unique: true },
  login: { type: String, required: true },
  name: { type: String, default: '' },
  avatarUrl: { type: String, default: '' },
  // "Organization" or "User", as GitHub reports it.
  type: { type: String, required: true },
  description: { type: String, default: '' },
  url: { type: String, default: '' },
  followers: { type: Number, default: 0 },
  fetchedAt: { type: Date, required: true },
});

export const Owner = mongoose.models.Owner || mongoose.model('Owner', ownerSchema);
