import mongoose from 'mongoose';

// A recruitment drive. Applications point to it by name. `snapshot` holds the numbers saved when
// the drive ended, so its statistics outlive the applications (withdrawals, deletions, purges).
const driveSchema = new mongoose.Schema({
  // Empty for applications made before drives were named.
  name: { type: String, default: '', unique: true },
  startedAt: { type: Date },
  endedAt: { type: Date },
  snapshot: { type: mongoose.Schema.Types.Mixed },
  // Set when an admin deleted the applications and kept the statistics.
  purgedAt: { type: Date },
});

export const Drive = mongoose.models.Drive || mongoose.model('Drive', driveSchema);
