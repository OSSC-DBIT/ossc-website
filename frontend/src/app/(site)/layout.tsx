import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { Sparks } from '@/components/site/Sparks';
import { getSettings } from '@/lib/server-api';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { recruitmentOpen } from '@/lib/recruitment';

// Content is edited live from the admin panel, so render on each request.
export const dynamic = 'force-dynamic';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const settings = (await getSettings()) ?? FALLBACK_SETTINGS;
  return (
    <Sparks>
      <Header shortName={settings.shortName} recruitmentOpen={recruitmentOpen(settings.recruitment)} github={settings.links.github} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer settings={settings} />
    </Sparks>
  );
}
