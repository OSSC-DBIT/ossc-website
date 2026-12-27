import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowUpRight } from 'lucide-react';
import { getProjects, getSettings } from '@/lib/server-api';
import { projectLogo } from '@/lib/projects';
import { pageMeta, projectLd } from '@/lib/seo';
import { formatDate, safeHref, slugify } from '@/lib/utils';
import { JsonLd } from '@/components/site/JsonLd';
import { GithubIcon, Heading, PageHero, ProjectGrid, projectPath } from '@/components/site/ui';

type Props = { params: Promise<{ slug: string }> };

async function load({ params }: Props) {
  const { slug } = await params;
  const projects = await getProjects();
  // The list is also empty while the API is down; that must not look like a deleted page.
  if (!projects.length && !(await getSettings())) throw new Error('Projects are unavailable');
  return { projects, project: projects.find((p) => slugify(p.name) === slug) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { project } = await load(props);
  if (!project) return { title: 'Project not found' };
  const about = project.description || project.github?.description || project.name;
  return pageMeta({
    title: `${project.name}, an open source project`,
    description: `${about.replace(/[.\s]+$/, '')}. An open source project by OSSC, the student club at DBIT Bangalore.`,
    path: projectPath(project),
  });
}

export default async function ProjectPage(props: Props) {
  const { projects, project: p } = await load(props);
  if (!p) notFound();
  const gh = p.github;
  const repo = gh?.url || (p.repo ? `https://github.com/${p.repo}` : undefined);
  const site = safeHref(p.homepage) || safeHref(gh?.homepage);
  const topics = [...new Set([...p.tags, ...(gh?.topics ?? [])].map((t) => t.toLowerCase()))];
  const facts = [
    ['Language', gh?.language],
    ['License', gh?.license],
    ['Stars', gh ? String(gh.stars) : ''],
    ['Open issues', gh ? String(gh.openIssues) : ''],
    ['Last push', gh?.pushedAt ? formatDate(gh.pushedAt) : ''],
    ['Maintainers', p.maintainers.join(', ')],
  ].filter(([, v]) => v);
  const others = projects.filter((o) => o._id !== p._id);

  return (
    <>
      <JsonLd data={projectLd(p)} />
      <PageHero logo={projectLogo(p)} title={p.name} intro={p.description || gh?.description} trail={[{ href: '/oss#projects', label: 'Projects' }]} path={projectPath(p)}>
        <div className="flex flex-wrap gap-3">
          {repo && (
            <a href={repo} target="_blank" rel="noreferrer" className="btn-primary px-7 py-3 text-base">
              <GithubIcon className="size-5" /> View the code
            </a>
          )}
          {site && (
            <a href={site} target="_blank" rel="noreferrer" className="btn-ghost px-7 py-3 text-base">
              Open the project <ArrowUpRight className="size-5" aria-hidden="true" />
            </a>
          )}
        </div>
      </PageHero>
      <div className="container-x space-y-28 pt-20 sm:pt-28">
        <div className="grid gap-16 lg:grid-cols-2 lg:gap-20">
          {facts.length > 0 && (
            <section aria-labelledby="facts" className="min-w-0">
              <h2 id="facts" className="display mb-8 text-4xl leading-none">
                The repository
              </h2>
              <dl className="border-t border-border">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-6 border-b border-border py-3.5 text-lg">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="text-right font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
              {topics.length > 0 && <p className="mt-5 leading-relaxed text-faint">{topics.join(', ')}</p>}
            </section>
          )}
          {repo && (
            <section aria-labelledby="contribute" className="min-w-0">
              <h2 id="contribute" className="display mb-8 text-4xl leading-none">
                Work on it
              </h2>
              <p className="text-lg leading-relaxed text-pretty text-muted-foreground">Fork the repository, get it running from the README, and send a pull request. Issues are the best place to find something to fix or to report a bug.</p>
              <pre className="mt-6 overflow-x-auto rounded-xl border border-border bg-card p-5 font-mono text-[15px]">git clone {repo}.git</pre>
              <a href={`${repo}/issues`} target="_blank" rel="noreferrer" className="link mt-6 inline-block">
                Open issues on GitHub
              </a>
            </section>
          )}
        </div>
        {others.length > 0 && (
          <section aria-labelledby="more">
            <Heading id="more" title="More from the club" />
            <ProjectGrid projects={others.slice(0, 4)} />
          </section>
        )}
      </div>
    </>
  );
}
