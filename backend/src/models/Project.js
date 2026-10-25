import mongoose from 'mongoose';

// A curated open-source project. `repo` ("owner/name") is enriched with live GitHub stats.
const projectSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    repo: { type: String, default: '', trim: true },
    homepage: { type: String, default: '' },
    image: { type: String, default: '' },
    tags: { type: [String], default: [] },
    maintainers: { type: [String], default: [] },
    status: { type: String, enum: ['active', 'maintained', 'archived'], default: 'active' },
    featured: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export const Project = mongoose.models.Project || mongoose.model('Project', projectSchema);
