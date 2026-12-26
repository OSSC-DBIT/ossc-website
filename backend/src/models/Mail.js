import mongoose from 'mongoose';

// A message written in Admin > Mail. Recipients are stored with it and sent one by one, so a
// restart continues where it stopped and nobody sees the other addresses.
const recipientSchema = new mongoose.Schema(
  {
    email: { type: String, required: true },
    name: { type: String, default: '' },
    status: { type: String, enum: ['queued', 'sending', 'sent', 'failed'], default: 'queued' },
    error: { type: String, default: '' },
    at: { type: Date },
  },
  { _id: false },
);

const mailSchema = new mongoose.Schema({
  // Made by the compose page, so a double click or a retried request sends once.
  requestId: { type: String, required: true, unique: true },
  subject: { type: String, required: true },
  body: { type: String, required: true },
  button: { type: new mongoose.Schema({ label: String, url: String }, { _id: false }), default: undefined },
  // Who it was addressed to, in words.
  audience: { type: String, default: '' },
  by: { type: String, required: true },
  status: { type: String, enum: ['sending', 'done', 'stopped'], default: 'sending', index: true },
  recipients: { type: [recipientSchema], default: [] },
  // Deleted after a year: it holds email addresses.
  createdAt: { type: Date, default: Date.now, expires: 365 * 24 * 60 * 60 },
});

export const Mail = mongoose.models.Mail || mongoose.model('Mail', mailSchema);
