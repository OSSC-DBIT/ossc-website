import { Router } from 'express';
import mongoose from 'mongoose';
import { optionalAuth, requireAuth } from '../middleware/auth.js';
import { HttpError, parse } from './util.js';

/**
 * Generic CRUD router.
 * - Public GETs return only `published` documents; signed-in admins may pass ?all=1.
 * - Writes require an admin session.
 */
export function crudRouter({ model, schema, sort, buildFilter, beforeSave, decorate }) {
  const router = Router();

  const findOne = async (idOrSlug, filter) => {
    if (mongoose.isValidObjectId(idOrSlug)) {
      const doc = await model.findOne({ _id: idOrSlug, ...filter });
      if (doc) return doc;
    }
    if (model.schema.path('slug')) return model.findOne({ slug: String(idOrSlug).toLowerCase(), ...filter });
    return null;
  };

  router.get('/', optionalAuth, async (req, res) => {
    const showAll = req.admin && req.query.all === '1';
    const filter = { ...(showAll ? {} : { published: true }), ...(buildFilter ? buildFilter(req.query) : {}) };
    const querySort = typeof sort === 'function' ? sort(req.query) : sort;
    const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 500);
    const docs = await model.find(filter).sort(querySort).limit(limit).lean();
    res.json({ items: decorate ? await decorate(docs) : docs });
  });

  router.get('/:id', optionalAuth, async (req, res) => {
    const doc = await findOne(req.params.id, req.admin ? {} : { published: true });
    if (!doc) throw new HttpError(404, 'Not found');
    const plain = doc.toObject();
    res.json({ item: decorate ? (await decorate([plain]))[0] : plain });
  });

  router.post('/', requireAuth, async (req, res) => {
    let data = parse(schema, req.body);
    if (beforeSave) data = await beforeSave(data, null);
    const doc = await model.create(data);
    res.status(201).json({ item: doc });
  });

  router.patch('/:id', requireAuth, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
    const existing = await model.findById(req.params.id);
    if (!existing) throw new HttpError(404, 'Not found');
    // Partial update: validate the merged document so required fields stay required.
    const merged = { ...existing.toObject(), ...req.body };
    delete merged._id;
    delete merged.__v;
    delete merged.createdAt;
    delete merged.updatedAt;
    let data = parse(schema, merged);
    if (beforeSave) data = await beforeSave(data, existing);
    existing.set(data);
    await existing.save();
    res.json({ item: existing });
  });

  router.delete('/:id', requireAuth, async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(404, 'Not found');
    const doc = await model.findByIdAndDelete(req.params.id);
    if (!doc) throw new HttpError(404, 'Not found');
    res.status(204).end();
  });

  return router;
}
