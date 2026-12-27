import Link from 'next/link';
import { getSettings } from '@/lib/server-api';
import { FALLBACK_SETTINGS } from '@/lib/fallback';

// Shown on /privacy and /terms, and stored with each application's consent.
// Keep in sync with POLICY_VERSION on the backend when the text changes materially.
export const POLICY_EFFECTIVE = '26 December 2026';

export async function LegalPage({ title, eyebrow, children }: { title: string; eyebrow: string; children: React.ReactNode }) {
  const s = (await getSettings()) ?? FALLBACK_SETTINGS;
  return (
    <div className="container-x py-16">
      <article className="mx-auto max-w-3xl">
        <h1 className="display text-4xl font-semibold text-gradient sm:text-6xl">{title}</h1>
        <p className="mt-3 text-sm text-faint">
          Effective {POLICY_EFFECTIVE} - {s.shortName}, {s.college}
        </p>
        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-muted-foreground [&_a]:text-brand [&_a:hover]:underline [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-ink [&_li]:mt-1.5 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-8 sm:flex-row">
          <Link href="/apply" className="btn-primary">
            Sign in &amp; apply
          </Link>
          <Link href={title.startsWith('Privacy') ? '/terms' : '/privacy'} className="btn-ghost">
            {title.startsWith('Privacy') ? 'Terms & Conditions' : 'Privacy Policy'}
          </Link>
        </div>
      </article>
    </div>
  );
}
