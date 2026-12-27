import type { Metadata } from 'next';
import { SiteLink } from '@/components/site/SiteLink';
import { notFound } from 'next/navigation';
import { getContributions, getGithub, getSettings } from '@/lib/server-api';
import { byReach, getTracks, trackHighlights, trackRepos } from '@/lib/tracks';
import { openDrives } from '@/lib/recruitment';
import { pageMeta } from '@/lib/seo';
import { DotGlyph } from '@/components/site/DotGlyph';
import { JoinSteps } from '@/components/site/JoinSteps';
import { OrgLedger, peopleOf } from '@/components/site/Ledger';
import { Heading, PageHero, RepoList } from '@/components/site/ui';

type Props = { params: Promise<{ slug: string }> };

async function load({ params }: Props) {
  const { slug } = await params;
  const settings = await getSettings();
  // An outage must not look like a deleted page to search engines.
  if (!settings) throw new Error('Site content is unavailable');
  const tracks = getTracks(settings);
  return { settings, tracks, track: tracks.find((t) => t.slug === slug) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { track } = await load(props);
  if (!track) return { title: 'Track not found' };
  return pageMeta({
    title: `${track.title} at DBIT Bangalore`,
    description: `${track.description} A track of OSSC, the student open source club at DBIT Bangalore.`,
    path: `/tracks/${track.slug}`,
  });
}

export default async function TrackPage(props: Props) {
  const { settings, tracks, track } = await load(props);
  if (!track) notFound();
  const [github, contributions] = await Promise.all([getGithub(), track.kind === 'oss' ? getContributions() : null]);
  const repos = trackRepos(track.kind, github?.repos ?? []);
  const highlights = trackHighlights(track, settings.highlights);
  const orgs = byReach(contributions);

  return (
    <>
      <PageHero title={track.title} intro={track.description} trail={[{ href: '/#tracks', label: 'Tracks' }]} path={`/tracks/${track.slug}`}>
        <SiteLink href="/apply" className="btn-primary px-7 py-3 text-base">
          {openDrives(settings).any ? 'Apply to OSSC' : 'How to join'}
        </SiteLink>
      </PageHero>

      <div className="container-x space-y-28 pt-20 sm:space-y-36 sm:pt-28">
        <section aria-labelledby="learn" className="grid items-center gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <DotGlyph kind={track.kind} className="w-full max-w-xs text-brand lg:max-w-none" />
          <div>
            <h2 id="learn" className="display text-4xl leading-none sm:text-6xl">
              What you work with
            </h2>
            <ul className="mt-8 flex flex-wrap gap-x-8 gap-y-3 text-2xl font-semibold text-amber">
              {track.tags.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            {highlights.map((h) => (
              <p key={h.title} className="mt-8 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">
                {h.description}
              </p>
            ))}
          </div>
        </section>

        {contributions && orgs.length > 0 && (
          <section aria-labelledby="upstream">
            <Heading id="upstream" title="Accepted upstream" intro="Organizations that merged pull requests by club members." action={{ href: '/oss', label: 'All contributions' }} />
            <OrgLedger orgs={orgs} people={peopleOf(contributions)} />
          </section>
        )}

        {repos.length > 0 && (
          <section aria-labelledby="repos">
            <Heading id="repos" title="Club code to read" intro="Public repositories from the club. Read them, run them, send a pull request." />
            <RepoList repos={repos} />
          </section>
        )}

        <section aria-labelledby="joining">
          <Heading id="joining" title="How to join" intro="Any DBIT student can apply when a recruitment drive is open." />
          <JoinSteps />
        </section>

        <nav aria-label="Other tracks">
          <h2 className="mb-6 text-xl font-semibold">Other tracks</h2>
          <ul className="flex flex-wrap gap-3">
            {tracks
              .filter((t) => t.slug !== track.slug)
              .map((t) => (
                <li key={t.slug}>
                  <SiteLink href={`/tracks/${t.slug}`} className="btn-ghost">
                    {t.title}
                  </SiteLink>
                </li>
              ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
