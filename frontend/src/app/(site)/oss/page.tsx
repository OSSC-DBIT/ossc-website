import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { getContributions, getGithub, getProjects, getSettings } from '@/lib/server-api';
import { byReach } from '@/lib/tracks';
import { compact, safeHref, timeAgo } from '@/lib/utils';
import { EmptyState, GithubIcon, Heading, PageHero, ProjectGrid, RepoList } from '@/components/site/ui';
import { ContributorList } from '@/components/site/ContributorList';
import { OrgLedger, RecentMerges, peopleOf } from '@/components/site/Ledger';
import { PullRequestDots } from '@/components/site/PullRequestDots';

export const metadata: Metadata = pageMeta({
  path: '/oss',
  title: 'Open source projects and contributions',
  description: "Pull requests that OSSC members at DBIT Bangalore have merged into open source organizations, plus the club's own projects.",
});

function Figures({ items }: { items: [string, number][] }) {
  return (
    <dl className="grid grid-cols-3 gap-x-4 sm:flex sm:gap-x-14">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="mt-2 text-[15px] leading-snug text-muted-foreground sm:text-base">{label}</dt>
          <dd className="display text-6xl leading-none tabular-nums sm:text-7xl">{compact(value)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function OssPage() {
  const [projects, github, settings, data] = await Promise.all([getProjects(), getGithub(), getSettings(), getContributions()]);
  const orgUrl = github?.org.url || safeHref(settings?.links.github);
  const curated = new Set(projects.map((p) => p.repo.toLowerCase()).filter(Boolean));
  const otherRepos = (github?.repos ?? []).filter((r) => !curated.has(r.fullName.toLowerCase()) && !r.name.startsWith('.'));
  const contributors = (data?.contributors ?? []).filter((c) => c.prCount > 0);

  return (
    <>
      <PageHero title="Our open source footprint" intro="Every pull request a member has merged into an open source organization, and everything the club builds itself." path="/oss">
        {data && (
          <Figures
            items={[
              ['merged PRs', data.totals.prs],
              ['organizations', data.totals.orgs],
              ['contributors', data.totals.contributors],
            ]}
          />
        )}
      </PageHero>

      {data && (
        <div className="dusk">
          <div className="container-x space-y-20 py-20 sm:space-y-28 sm:py-28">
            <section aria-labelledby="year" className="space-y-16">
              <div>
                <h2 id="year" className="display mb-12 text-4xl leading-none sm:text-6xl">
                  The year in merges
                </h2>
                <PullRequestDots weeks={data.weekly ?? []} />
              </div>
              <div>
                <h3 className="mb-5 text-xl font-semibold">Latest merges</h3>
                <RecentMerges items={(data.recent ?? []).slice(0, 8)} />
              </div>
            </section>
            {data.organizations.length > 0 && (
              <section aria-labelledby="organizations">
                <Heading id="organizations" title="Organizations" intro="Where members' code was reviewed and accepted, best known first." />
                <OrgLedger orgs={byReach(data)} people={peopleOf(data)} />
              </section>
            )}
          </div>
        </div>
      )}

      <div className="container-x space-y-28 pt-20 sm:space-y-36 sm:pt-28">
        {data ? (
          <>
            {contributors.length > 0 && (
              <section aria-labelledby="contributors">
                <Heading id="contributors" title="Contributors" intro="Open a name to see the pull requests." />
                <ContributorList people={contributors} />
                {data.syncedAt && <p className="mt-6 text-sm text-faint">Read from GitHub {timeAgo(data.syncedAt)}.</p>}
              </section>
            )}
          </>
        ) : (
          <EmptyState title="Contributions are unavailable right now" body="They are read from GitHub and will be back shortly. The club's own projects are below." />
        )}

        <section id="projects" aria-labelledby="projects-title" className="scroll-mt-24">
          <Heading id="projects-title" title="Built by the club" intro="Git from week two, club projects in a public GitHub org, then upstream work: Hacktoberfest and mentored GSoC proposals." />
          {projects.length ? <ProjectGrid projects={projects} /> : <EmptyState title="Projects coming soon" body="The core team is choosing the projects to show here." />}
        </section>

        {github && (
          <section aria-labelledby="repos">
            <Heading id="repos" title="More repositories" />
            <Figures
              items={[
                ['repositories', github.totals.repos],
                ['stars', github.totals.stars],
                ['contributors', github.totals.contributors],
              ]}
            />
            <div className="mt-12">
              <RepoList repos={otherRepos} />
            </div>
            {orgUrl && (
              <a href={orgUrl} target="_blank" rel="noreferrer" className="btn-ghost mt-8">
                <GithubIcon className="size-4" /> {github.org.login} on GitHub
              </a>
            )}
          </section>
        )}

        {github && github.contributors.length > 0 && (
          <section aria-labelledby="club-contributors">
            <Heading id="club-contributors" title="Commits to club code" intro="Everyone who has landed commits in the club's own repositories." />
            <ol className="grid gap-x-10 border-t border-border sm:grid-cols-2 lg:grid-cols-3">
              {github.contributors.slice(0, 60).map((c) => (
                <li key={c.login} className="border-b border-border">
                  <a href={c.url} target="_blank" rel="noreferrer" className="group flex items-center gap-3 py-3.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${c.avatarUrl}&s=80`} alt="" width={36} height={36} className="size-9 rounded-full" loading="lazy" />
                    <span className="min-w-0 flex-1 truncate font-medium group-hover:text-brand-strong">{c.login}</span>
                    <span className="text-sm text-faint">
                      <span className="font-semibold text-foreground tabular-nums">{c.contributions}</span> commit{c.contributions === 1 ? '' : 's'}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </>
  );
}
