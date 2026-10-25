import { Event } from '../models/Event.js';
import { Member } from '../models/Member.js';
import { Project } from '../models/Project.js';
import { crudRouter } from '../lib/crud.js';
import { escapeRegex, slugify } from '../lib/util.js';
import { eventInput, memberInput, projectInput } from '../lib/validators.js';
import { getRepo } from '../services/github.js';

async function uniqueSlug(base, excludeId) {
  const root = slugify(base);
  let slug = root;
  for (let i = 2; await Event.exists({ slug, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }); i++) {
    slug = `${root}-${i}`;
  }
  return slug;
}

export const eventsRouter = crudRouter({
  model: Event,
  schema: eventInput,
  sort: (q) => (q.status === 'upcoming' ? { date: 1 } : { date: -1 }),
  buildFilter(q) {
    const filter = {};
    const now = new Date();
    if (q.status === 'upcoming') filter.$or = [{ date: { $gte: now } }, { endDate: { $gte: now } }];
    if (q.status === 'past') filter.$and = [{ date: { $lt: now } }, { $or: [{ endDate: null }, { endDate: { $lt: now } }] }];
    if (q.featured === '1') filter.featured = true;
    if (typeof q.q === 'string' && q.q.trim()) filter.title = { $regex: escapeRegex(q.q.trim().slice(0, 80)), $options: 'i' };
    return filter;
  },
  async beforeSave(data, existing) {
    const wanted = data.slug || (existing && existing.title === data.title ? existing.slug : data.title);
    data.slug = await uniqueSlug(wanted, existing?._id);
    if (data.endDate === null) data.endDate = undefined;
    return data;
  },
});

const GROUP_ORDER = { faculty: 0, core: 1, mentor: 2, member: 3, alumni: 4 };

export const membersRouter = crudRouter({
  model: Member,
  schema: memberInput,
  sort: { order: 1, name: 1 },
  buildFilter(q) {
    return typeof q.group === 'string' && GROUP_ORDER[q.group] !== undefined ? { group: q.group } : {};
  },
  decorate: async (docs) => docs.sort((a, b) => GROUP_ORDER[a.group] - GROUP_ORDER[b.group]),
});

export const projectsRouter = crudRouter({
  model: Project,
  schema: projectInput,
  sort: { featured: -1, order: 1, name: 1 },
  buildFilter: (q) => (q.featured === '1' ? { featured: true } : {}),
  // Attach live GitHub stats (cached) to each project with a repo.
  decorate: async (docs) =>
    Promise.all(docs.map(async (d) => ({ ...d, github: d.repo ? await getRepo(d.repo) : null }))),
});
