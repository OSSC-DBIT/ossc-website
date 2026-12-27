import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/seo';
import { getEvents, getProjects, getSettings } from '@/lib/server-api';
import { getTracks } from '@/lib/tracks';
import { slugify } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [settings, events, projects] = await Promise.all([getSettings(), getEvents(), getProjects()]);
  return [
    '/',
    '/oss',
    ...(settings ? getTracks(settings).map((t) => `/tracks/${t.slug}`) : []),
    ...projects.map((p) => slugify(p.name)).filter(Boolean).map((slug) => `/projects/${slug}`),
    '/events',
    ...events.map((e) => `/events/${encodeURIComponent(e.slug)}`),
    '/members',
    '/apply',
    '/privacy',
    '/terms',
  ].map((path) => ({ url: absolute(path) }));
}
