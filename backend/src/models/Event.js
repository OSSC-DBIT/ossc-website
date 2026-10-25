import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    summary: { type: String, default: '', trim: true },
    description: { type: String, default: '' },
    date: { type: Date, required: true },
    endDate: { type: Date },
    location: { type: String, default: '', trim: true },
    mode: { type: String, enum: ['offline', 'online', 'hybrid'], default: 'offline' },
    category: { type: String, default: '', trim: true },
    coverImage: { type: String, default: '' },
    registrationUrl: { type: String, default: '' },
    tags: { type: [String], default: [] },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: true },
  },
  { timestamps: true },
);

eventSchema.index({ date: -1 });

export const Event = mongoose.models.Event || mongoose.model('Event', eventSchema);
