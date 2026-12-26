import mongoose from 'mongoose';

// Who did what in the admin panel. Request bodies are never stored, so no applicant data or
// passwords end up here. Entries expire after a year.
const auditSchema = new mongoose.Schema({
  at: { type: Date, default: Date.now, expires: 365 * 24 * 60 * 60 },
  adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  // Copied, so entries stay readable after an admin is removed.
  adminEmail: { type: String, required: true },
  method: { type: String, required: true },
  path: { type: String, required: true },
});

export const AuditLog = mongoose.models.AuditLog || mongoose.model('AuditLog', auditSchema);
