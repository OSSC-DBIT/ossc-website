import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { AlertTriangle, ArrowUpRight, FolderGit2, GitFork, Star, Users } from 'lucide-react';
import { getContributions, getGithub, getProjects, getSettings } from '@/lib/server-api';
import { compact, safeHref, timeAgo } from '@/lib/utils';
import { EmptyState, GithubIcon, PageHero, ProjectGrid, RepoStats } from '@/components/site/ui';
import { RecentMerges } from '@/components/site/Ledger';
import { PullRequestDots } from '@/components/site/PullRequestDots';
import { ContributionsExplorer } from '@/components/site/ContributionsExplorer';

export const metadata: Metadata = pageMeta({
  path: '/oss',
  title: 'Open source projects and contributions',
  description: 'Pull requests that OSSC members at DBIT Bangalore have merged into open source organizations, plus the club\'s own projects.',
});

export default async function OssPage() {
  const [projects, github, settings, contributions] = await Promise.all([getProjects(), getGithub(), getSettings(), getContributions()]);
  const orgUrl = github?.org.url || safeHref(settings?.links.github);
  const curated = new Set(projects.map((p) => p.repo.toLowerCase()).filter(Boolean));
  const otherRepos = (github?.repos ?? []).filter((r) => !curated.has(r.fullName.toLowerCase()));

  return (
    <>
      <PageHero
        path="/oss"
        title="Our open source footprint"
        intro="Every merged pull request from an OSSC member in open-source organizations, in one place. From first PRs to maintainers, it all counts and it all lives here."
      />

      <div className="container-x space-y-20 py-16">
        <section aria-label="Member contributions">
          {contributions ? (
            <ContributionsExplorer data={contributions} />
          ) : (
            <div className="card flex items-center gap-3 p-5 text-sm text-muted-foreground">
              <AlertTriangle className="size-4 shrink-0 text-brand" aria-hidden="true" />
              Contribution data is unavailable right now.
            </div>
          )}
        </section>

        {contributions && contributions.recent.length > 0 && (
          <section aria-labelledby="year" className="border-t border-line pt-16">
            <h2 id="year" className="display text-3xl font-semibold sm:text-5xl">
              The year in merges. <span className="text-muted-foreground">One dot, one pull request.</span>
            </h2>
            <div className="mt-12">
              <PullRequestDots weeks={contributions.weekly ?? []} />
            </div>
            <h3 className="mt-14 mb-5 text-xl font-semibold">Latest merges</h3>
            <RecentMerges items={contributions.recent.slice(0, 6)} />
          </section>
        )}

        <div id="projects" className="scroll-mt-24 border-t border-line pt-16">
          <h2 id="projects-title" className="display text-3xl font-semibold sm:text-5xl">Club projects. <span className="text-muted-foreground">Built in public, by students.</span></h2>
          <p className="mt-3 max-w-2xl text-muted-foreground">Git from week two, club projects in a public GitHub org, then upstream work: Hacktoberfest and mentored GSoC proposals.</p>
        </div>
        {/* Org stats */}
        <section aria-label="GitHub organisation">
          {github ? (
            <>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                {[
                  { icon: FolderGit2, label: 'Repositories', value: github.totals.repos },
                  { icon: Star, label: 'Stars', value: github.totals.stars },
                  { icon: GitFork, label: 'Forks', value: github.totals.forks },
                  { icon: Users, label: 'Contributors', value: github.totals.contributors },
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="card p-5">
                    <Icon className="mb-3 size-4 text-brand" aria-hidden="true" />
                    <p className="text-3xl font-semibold tracking-tight">{compact(value)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{label}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-xs text-faint">
                Live from GitHub{github.stale ? ' (cached copy, GitHub is not responding)' : ''}, updated {timeAgo(github.fetchedAt)}.
              </p>
            </>
          ) : (
            <div className="card flex items-center gap-3 p-5 text-sm text-muted-foreground">
              <AlertTriangle className="size-4 shrink-0 text-brand" aria-hidden="true" />
              GitHub stats are unavailable right now. Curated projects are still listed below.
            </div>
          )}
          {orgUrl && (
            <a href={orgUrl} target="_blank" rel="noreferrer" className="btn-ghost mt-6">
              <GithubIcon className="size-4" /> {github?.org.login || 'GitHub organisation'}
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </section>

        {/* Curated projects */}
        <section aria-labelledby="curated">
          <h2 id="curated" className="mb-6 text-2xl font-semibold tracking-tight">
            Club projects
          </h2>
          {projects.length ? (
            <ProjectGrid projects={projects} />
          ) : (
            <EmptyState icon={FolderGit2} title="Projects coming soon" body="The core team is curating the club's flagship projects." />
          )}
        </section>

        {/* All repos */}
        {otherRepos.length > 0 && (
          <section aria-labelledby="repos">
            <h2 id="repos" className="mb-6 text-2xl font-semibold tracking-tight">
              All repositories
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {otherRepos.map((r) => (
                <a key={r.fullName} href={r.url} target="_blank" rel="noreferrer" className="card card-hover group flex flex-col p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-mono text-sm font-medium group-hover:text-brand">{r.name}</p>
                    <span className="text-xs text-faint">{r.pushedAt ? timeAgo(r.pushedAt) : ''}</span>
                  </div>
                  {r.description && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{r.description}</p>}
                  <div className="mt-auto pt-4">
                    <RepoStats repo={r} />
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        {/* Contributors */}
        {github && github.contributors.length > 0 && (
          <section aria-labelledby="club-contributors">
            <h2 id="club-contributors" className="mb-2 text-2xl font-semibold tracking-tight">
              Club repo contributors
            </h2>
            <p className="mb-6 text-sm text-muted-foreground">Everyone who has landed commits in the club&apos;s own repositories, ranked by commits.</p>
            <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {github.contributors.slice(0, 60).map((c, i) => (
                <li key={c.login}>
                  <a href={c.url} target="_blank" rel="noreferrer" className="card card-hover flex items-center gap-3 p-3">
                    <span className="w-6 text-right font-mono text-xs text-faint">{i + 1}</span>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${c.avatarUrl}&s=80`} alt="" className="size-9 rounded-full ring-1 ring-line" loading="lazy" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.login}</p>
                      <p className="text-xs text-faint">
                        {c.repos} repo{c.repos === 1 ? '' : 's'}
                      </p>
                    </div>
                    <span className="font-mono text-sm text-brand">{compact(c.contributions)}</span>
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
