import { SiteLink } from '@/components/site/SiteLink';
import { ArrowUpRight, Clock, GitFork, MapPin, Star } from 'lucide-react';
import type { EventItem, Project, RepoInfo } from '@/lib/types';
import type { TeamMember } from '@/lib/team';
import { LANG_COLORS, cn, compact, dateParts, initials, safeHref, slugify } from '@/lib/utils';
import { projectLogo } from '@/lib/projects';
import { absolute, breadcrumbLd } from '@/lib/seo';
import { AuroraBackground } from '@/components/fx';
import { DotArt } from './DotArt';
import { HalftoneField } from './HalftoneField';
import { JsonLd } from './JsonLd';
import { Portrait } from './Portrait';

/** Section title, with an optional sentence below and a link at the side. */
export function Heading({ title, intro, id, action }: { title: string; intro?: string; id?: string; action?: { href: string; label: string } }) {
  return (
    <div className="mb-10 flex flex-col gap-4 sm:mb-14 sm:flex-row sm:items-end sm:justify-between sm:gap-10">
      <div>
        <h2 id={id} className="display text-4xl leading-none text-balance sm:text-[3.5rem]">
          {title}
        </h2>
        {intro && <p className="mt-4 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">{intro}</p>}
      </div>
      {action && (
        <SiteLink href={action.href} className="link shrink-0">
          {action.label}
        </SiteLink>
      )}
    </div>
  );
}

/** Section with its name at the side and the content next to it; the name stays in view while scrolling. */
export function Section({ id, title, lead, action, className, children }: { id: string; title: string; lead?: React.ReactNode; action?: { href: string; label: string }; className?: string; children?: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn('grid gap-8 lg:grid-cols-[1fr_3fr] lg:gap-16', className)}>
      <div className="flex items-baseline justify-between gap-6 lg:sticky lg:top-28 lg:block lg:self-start">
        <h2 id={id} className="display text-3xl leading-[1.05] text-balance">
          {title}
        </h2>
        {action && (
          <SiteLink href={action.href} className="link shrink-0 text-[15px] lg:mt-5 lg:inline-block">
            {action.label}
          </SiteLink>
        )}
      </div>
      <div className="min-w-0">
        {lead && <p className="mb-10 max-w-3xl text-2xl leading-snug text-pretty sm:text-[1.75rem]">{lead}</p>}
        {children}
      </div>
    </section>
  );
}

export type Crumb = { href: string; label: string };

/** Top of inner pages: title and a short description on the banner's dots. */
export function PageHero({ title, logo, intro, trail, path, children }: { title: string; logo?: string; intro?: string; trail?: Crumb[]; path: string; children?: React.ReactNode }) {
  return (
    <section data-field className="relative isolate -mt-[4.25rem] overflow-hidden border-b border-border pt-[4.25rem]">
      <JsonLd data={breadcrumbLd([...(trail ?? []), { href: path, label: title }].map((c) => ({ name: c.label, url: absolute(c.href) })))} />
      <AuroraBackground intensity={0.6} />
      <HalftoneField className="[mask-image:linear-gradient(to_right,transparent_10%,#000_75%)]" />
      <div className="container-x pt-16 pb-14 sm:pt-24 sm:pb-20">
        {trail && (
          <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[15px] text-muted-foreground">
            {[{ href: '/', label: 'Home' }, ...trail].map((c, i) => (
              <span key={c.href} className="inline-flex items-center gap-2">
                {i > 0 && <span aria-hidden="true">/</span>}
                <SiteLink href={c.href} className="inline-flex items-center hover:text-foreground">
                  {c.label}
                </SiteLink>
              </span>
            ))}
          </nav>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {logo && <img src={logo} alt="" width={96} height={96} className="mb-6 size-20 animate-rise rounded-[1.25rem] object-cover sm:size-24 sm:rounded-3xl" />}
        <h1 className="display max-w-4xl animate-rise pb-1 text-[2.75rem] leading-[1.02] text-balance text-gradient sm:text-7xl">{title}</h1>
        {intro && <p className="mt-6 max-w-xl animate-rise text-lg leading-relaxed text-pretty text-muted-foreground [animation-delay:60ms] sm:text-xl">{intro}</p>}
        {children && <div className="mt-8 animate-rise [animation-delay:120ms]">{children}</div>}
      </div>
    </section>
  );
}

/** Empty list: say what will appear here and what to do meanwhile. */
export function EmptyState({ title, body, action }: { icon?: React.ElementType; title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-6 rounded-3xl border border-dashed border-line-strong p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
      <div className="max-w-xl">
        <p className="text-lg font-semibold">{title}</p>
        <p className="mt-1.5 leading-relaxed text-muted-foreground">{body}</p>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EventCard({ event, past = false }: { event: EventItem; past?: boolean }) {
  const p = dateParts(event.date);
  const cover = safeHref(event.coverImage);
  return (
    <SiteLink href={`/events/${event.slug}`} className={cn('group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-line-strong', past && 'opacity-80 hover:opacity-100')}>
      <div className="relative aspect-[16/9] overflow-hidden bg-[#2c001e]">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="size-full object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex size-full flex-col justify-end bg-gradient-to-br from-[#5e2750] to-[#2c001e] p-5">
            <span className="text-sm text-white/60">{event.category || 'Event'}</span>
          </div>
        )}
        <div className="absolute top-3 left-3 rounded-xl bg-black/55 px-3 py-1.5 text-center backdrop-blur-md">
          <span className="block text-[11px] font-semibold text-brand">{p.month}</span>
          <span className="block text-lg leading-none font-semibold">{p.day}</span>
        </div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg leading-snug font-semibold transition-colors group-hover:text-brand">{event.title}</h3>
        {event.summary && <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{event.summary}</p>}
        <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-sm text-faint">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden="true" />
            {p.weekday}, {p.time}
          </span>
          {event.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" aria-hidden="true" />
              {event.location}
            </span>
          )}
        </p>
      </div>
    </SiteLink>
  );
}

export function Avatar({ src, name, size = 'md' }: { src?: string; name: string; size?: 'sm' | 'md' | 'lg' | 'xl' }) {
  const cls = { sm: 'size-9 text-xs', md: 'size-14 text-sm', lg: 'size-20 text-lg', xl: 'size-24 text-xl' }[size];
  const url = safeHref(src);
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" loading="lazy" className={cn(cls, 'shrink-0 rounded-full object-cover ring-1 ring-line-strong')} />;
  }
  return (
    <div aria-hidden="true" className={cn(cls, 'flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-plum to-elevated font-semibold text-brand ring-1 ring-line-strong')}>
      {initials(name)}
    </div>
  );
}
function GithubIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.69 1.25 3.35.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

function LinkedinIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}

export { GithubIcon, LinkedinIcon };

/** One person: photo, name, role, and how much of their code was accepted elsewhere. */
export function PersonCard({ person, role }: { person: TeamMember; role?: string }) {
  const linkedin = safeHref(person.linkedin);
  const href = person.github ? `https://github.com/${person.github}` : linkedin || safeHref(person.website);
  const subtitle = role ?? person.role;
  const card = 'group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card';
  const body = (
    <>
      <Portrait name={person.name} photo={safeHref(person.avatar)} github={person.github} className="aspect-square w-full" />
      <span className="block p-3">
        <span className="block text-sm leading-snug font-semibold tracking-tight text-balance [overflow-wrap:anywhere]">{person.name}</span>
        {subtitle && <span className="block text-sm text-muted-foreground">{subtitle}</span>}
        {person.github && person.github !== person.name && <span className="block truncate text-xs text-faint">@{person.github}</span>}
        {Boolean(person.prCount) && (
          <span className="mt-1 block text-xs font-semibold text-brand-strong">
            {person.prCount} merged PR{person.prCount === 1 ? '' : 's'}
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="min-w-0">
      {href ? (
        <a href={href} target="_blank" rel="noreferrer" className={cn(card, 'transition-[border-color,box-shadow] duration-300 hover:border-brand hover:shadow-[0_0_28px_2px_rgba(233,84,32,0.4)]')}>
          {body}
        </a>
      ) : (
        <div className={card}>{body}</div>
      )}
      {linkedin && linkedin !== href && (
        <a href={linkedin} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm text-faint hover:text-foreground" aria-label={`${person.name} on LinkedIn`}>
          <LinkedinIcon className="size-3.5" /> LinkedIn
        </a>
      )}
    </li>
  );
}

/** Small card for the Members list: square photo, name, GitHub. */
export function MemberCard({ member }: { member: TeamMember }) {
  const href = member.github ? `https://github.com/${member.github}` : safeHref(member.linkedin) || safeHref(member.website);
  const body = (
    <>
      <Portrait name={member.name} photo={safeHref(member.avatar)} github={member.github} className="aspect-square w-full rounded-xl ring-1 ring-border transition-shadow duration-300 group-hover:shadow-[0_0_28px_2px_rgba(233,84,32,0.45)] group-hover:ring-2 group-hover:ring-brand" />
      <p className="mt-2 truncate text-sm font-medium transition-colors group-hover:text-brand">{member.name}</p>
      {member.github && <p className="truncate text-xs text-faint">@{member.github}</p>}
      {Boolean(member.prCount) && (
        <p className="mt-0.5 text-xs text-brand">
          {member.prCount} merged PR{member.prCount === 1 ? '' : 's'}
        </p>
      )}
    </>
  );
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className="group block">
      {body}
    </a>
  ) : (
    <div className="group">{body}</div>
  );
}

export function RepoStats({ repo }: { repo: RepoInfo }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-faint">
      {repo.language && (
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: LANG_COLORS[repo.language] || '#8b8b8b' }} aria-hidden="true" />
          {repo.language}
        </span>
      )}
      <span className="inline-flex items-center gap-1" title="Stars">
        <Star className="size-3.5" aria-hidden="true" />
        <span className="sr-only">Stars: </span>
        {compact(repo.stars)}
      </span>
      <span className="inline-flex items-center gap-1" title="Forks">
        <GitFork className="size-3.5" aria-hidden="true" />
        <span className="sr-only">Forks: </span>
        {compact(repo.forks)}
      </span>
      {repo.license && <span>{repo.license}</span>}
    </p>
  );
}

/** Address of a club project's own page. */
export const projectPath = (p: Pick<Project, 'name'>) => `/projects/${slugify(p.name)}`;

// Logo colours, in turn, so neighbours always differ.
const COVERS = ['bg-aubergine text-brand', 'bg-brand text-aubergine', 'bg-plum text-amber'];

/** Club projects as posters: logo (or name) on artwork made from the name, what it is, and live repository numbers. */
export function ProjectGrid({ projects }: { projects: Project[] }) {
  return (
    <ul className="grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((p, i) => {
        const logo = projectLogo(p);
        return (
          <li key={p._id}>
            <SiteLink href={projectPath(p)} className="group flex h-full flex-col">
              <span className={cn('@container relative flex aspect-[12/8] items-center justify-center overflow-hidden rounded-3xl shadow-[0_24px_48px_-28px_rgba(0,0,0,0.85)] transition-shadow duration-500 group-hover:shadow-[0_40px_90px_-40px_rgba(233,84,32,0.6)]', COVERS[i % COVERS.length])}>
                <DotArt seed={p.name} className={cn('absolute inset-0 size-full transition-transform duration-700 ease-out group-hover:scale-[1.18] group-hover:-rotate-6', !logo && 'opacity-35')} />
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logo} alt="" loading="lazy" width={160} height={160} className="relative size-[38cqw] rounded-[9.5cqw] object-cover shadow-[0_1.5rem_3rem_-0.75rem_rgba(0,0,0,0.65)] transition-transform duration-500 ease-out group-hover:scale-110" />
                ) : (
                  // Sized so that any name fits on one line.
                  <span aria-hidden="true" className="display relative leading-none whitespace-nowrap text-cream transition-transform duration-500 ease-out group-hover:scale-105" style={{ fontSize: `${Math.min(26, 128 / p.name.length)}cqw` }}>
                    {p.name}
                  </span>
                )}
              </span>
              <h3 className="display mt-6 flex items-center justify-between text-3xl leading-none sm:text-4xl">
                {p.name}
                <ArrowUpRight className="size-7 shrink-0 text-faint transition-[transform,color] duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" aria-hidden="true" />
              </h3>
              <p className="mt-3 mb-4 leading-relaxed text-pretty text-muted-foreground">{p.description || p.github?.description}</p>
              {p.github && (
                <div className="mt-auto">
                  <RepoStats repo={p.github} />
                </div>
              )}
            </SiteLink>
          </li>
        );
      })}
    </ul>
  );
}

/** Other repositories of the club, on GitHub. */
export function RepoList({ repos }: { repos: RepoInfo[] }) {
  return (
    <ul className="grid gap-x-10 border-t border-border md:grid-cols-2">
      {repos.map((r) => (
        <li key={r.fullName} className="border-b border-border">
          <a href={r.url} target="_blank" rel="noreferrer" className="group block h-full py-5">
            <p className="font-mono font-semibold group-hover:text-brand-strong">{r.name}</p>
            {r.description && <p className="mt-1.5 mb-3 leading-relaxed text-pretty text-muted-foreground">{r.description}</p>}
            <RepoStats repo={r} />
          </a>
        </li>
      ))}
    </ul>
  );
}
