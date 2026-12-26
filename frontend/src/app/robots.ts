import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/seo';

// Search engines and AI assistants are welcome. Staging allows crawling as well, so that they can
// see its noindex header (nginx/conf.d/ossc.conf).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/db/'] }, sitemap: absolute('/sitemap.xml') };
}
