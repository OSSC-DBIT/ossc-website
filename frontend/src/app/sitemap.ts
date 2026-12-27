import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/seo';
import { getEvents } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const events = await getEvents();
  return [
    ...['/', '/oss', '/events', '/members', '/apply', '/privacy', '/terms'].map((p) => ({ url: absolute(p) })),
    ...events.map((e) => ({ url: absolute(`/events/${encodeURIComponent(e.slug)}`) })),
  ];
}
