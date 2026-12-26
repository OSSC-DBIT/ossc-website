import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { recruitmentOpen } from '@/lib/recruitment';
import { buildFaqs, llmsText } from '@/lib/seo';
import { getEvents, getSettings } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [settings, events] = await Promise.all([getSettings(), getEvents()]);
  const s = settings ?? FALLBACK_SETTINGS;
  return new Response(llmsText(s, buildFaqs(s, recruitmentOpen(s.recruitment)), events), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
