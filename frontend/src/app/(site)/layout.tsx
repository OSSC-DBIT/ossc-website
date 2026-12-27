import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { ClickRipple } from '@/components/site/ClickRipple';
import { Lights } from '@/components/site/Lights';
import { NavProgress } from '@/components/site/NavProgress';
import { getSettings } from '@/lib/server-api';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { openDrives } from '@/lib/recruitment';

// Content is edited live from the admin panel, so render on each request.
export const dynamic = 'force-dynamic';

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const settings = (await getSettings()) ?? FALLBACK_SETTINGS;
  return (
    <div className="flex min-h-dvh flex-col">
      <Header shortName={settings.shortName} recruitmentOpen={openDrives(settings).any} github={settings.links.github} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <Footer settings={settings} />
      <NavProgress />
      <Lights />
      <ClickRipple />
    </div>
  );
}
