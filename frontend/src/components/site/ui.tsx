import Link from 'next/link';
import { ArrowUpRight, Clock, FolderGit2, GitFork, MapPin, Star } from 'lucide-react';
import type { EventItem, Member, Project, RepoInfo } from '@/lib/types';
import { LANG_COLORS, cn, compact, dateParts, initials, safeHref } from '@/lib/utils';
import { AuroraBackground } from '@/components/fx';

/** Section title: one statement, optionally followed by a quieter sentence. */
export function SectionHeading({
  title,
  lead,
  intro,
  action,
}: {
  title: string;
  lead?: string;
  intro?: string;
  action?: { href: string; label: string };
  eyebrow?: string;
  ghost?: string;
  center?: boolean;
}) {
  return (
    <div className="mb-10 flex flex-col gap-5 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
      <div className="max-w-3xl">
        <h2 className="display text-[1.85rem] leading-[1.1] font-semibold text-balance sm:text-4xl">
          {title}
          {lead && <span className="text-muted-foreground"> {lead}</span>}
        </h2>
        {intro && <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{intro}</p>}
      </div>
      {action && (
        <Link href={action.href} className="shrink-0 text-[15px] font-medium underline decoration-border underline-offset-[6px] hover:decoration-brand">
          {action.label}
        </Link>
      )}
    </div>
  );
}

/** Top of inner pages: title and a short description over a soft brand light. */
export function PageHero({ title, intro, children }: { eyebrow?: string; title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <section className="relative -mt-[4.25rem] overflow-hidden border-b border-border pt-[4.25rem]">
      <AuroraBackground intensity={0.6} />
      <div className="container-x relative py-16 sm:py-24">
        <h1 className="display max-w-4xl animate-rise text-[2.6rem] leading-[1.02] font-semibold text-balance text-gradient sm:text-7xl">{title}</h1>
        {intro && <p className="mt-6 max-w-2xl animate-rise text-lg leading-relaxed text-pretty text-muted-foreground [animation-delay:100ms]">{intro}</p>}
        {children && <div className="mt-8 animate-rise [animation-delay:180ms]">{children}</div>}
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
    <Link href={`/events/${event.slug}`} className={cn('group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-line-strong', past && 'opacity-80 hover:opacity-100')}>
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
    </Link>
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

/** Team card: large photo, name, role, and their links. */
export function MemberCard({ member, compact = false }: { member: Member & { prCount?: number; orgCount?: number }; compact?: boolean }) {
  const photo = safeHref(member.avatar) || (member.github ? `https://github.com/${member.github}.png?size=480` : '');
  const linkedin = safeHref(member.linkedin);
  const website = safeHref(member.website);
  if (compact) {
    // Small card for the general Members list: square photo, name, GitHub.
    const href = member.github ? `https://github.com/${member.github}` : linkedin || website;
    const body = (
      <>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" className="aspect-square w-full rounded-xl border border-border object-cover grayscale-[40%] transition duration-500 group-hover:grayscale-0" />
        ) : (
          <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-gradient-to-br from-[#5e2750] to-[#2c001e] text-xl font-semibold text-white/70">{initials(member.name)}</div>
        )}
        <p className="mt-2 truncate text-sm font-medium transition-colors group-hover:text-brand">{member.name}</p>
        {member.group === 'faculty' && member.role && <p className="truncate text-xs text-muted-foreground">{member.role}</p>}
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
  return (
    <article className="group flex h-full flex-col">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" loading="lazy" className="aspect-[4/5] w-full object-cover grayscale-[30%] transition duration-500 group-hover:scale-[1.03] group-hover:grayscale-0" />
        ) : (
          <div className="flex aspect-[4/5] w-full items-center justify-center bg-gradient-to-br from-[#5e2750] to-[#2c001e] text-4xl font-semibold text-white/70">{initials(member.name)}</div>
        )}
        {Boolean(member.prCount) && (
          <Link href="/oss" className="absolute bottom-3 left-3 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white backdrop-blur-md hover:bg-black/75">
            {member.prCount} merged PR{member.prCount === 1 ? '' : 's'}
          </Link>
        )}
      </div>
      <h3 className="mt-4 truncate text-lg font-semibold">{member.name}</h3>
      {member.role && <p className="truncate text-[15px] text-muted-foreground">{member.role}</p>}
      {(member.domain || member.batch) && <p className="mt-0.5 truncate text-sm text-faint">{[member.domain, member.batch].filter(Boolean).join(', ')}</p>}
      {member.bio && <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{member.bio}</p>}
      {(member.github || linkedin || website) && (
        <div className="mt-3 flex items-center gap-1 text-faint">
          {member.github && (
            <a href={`https://github.com/${member.github}`} target="_blank" rel="noreferrer" className="inline-flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-white/[0.05] hover:text-foreground" aria-label={`${member.name} on GitHub`}>
              <GithubIcon className="size-[18px]" />
            </a>
          )}
          {linkedin && (
            <a href={linkedin} target="_blank" rel="noreferrer" className="inline-flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-white/[0.05] hover:text-foreground" aria-label={`${member.name} on LinkedIn`}>
              <LinkedinIcon className="size-[18px]" />
            </a>
          )}
          {website && (
            <a href={website} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-sm transition-colors hover:bg-white/[0.05] hover:text-foreground">
              Website <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      )}
    </article>
  );
}
export function RepoStats({ repo }: { repo: RepoInfo }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-faint">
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

export function ProjectCard({ project }: { project: Project }) {
  const gh = project.github;
  const href = safeHref(project.homepage) || gh?.url || (project.repo ? `https://github.com/${project.repo}` : undefined);
  const image = safeHref(project.image);
  return (
    <article className="card card-hover group relative flex h-full flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt="" className="size-10 rounded-xl object-cover ring-1 ring-line" />
          ) : (
            <div className="flex size-10 items-center justify-center rounded-xl border border-line bg-elevated text-brand">
              <FolderGit2 className="size-5" aria-hidden="true" />
            </div>
          )}
          <div>
            <h3 className="font-semibold">
              {href ? (
                <a href={href} target="_blank" rel="noreferrer" className="after:absolute after:inset-0 group-hover:text-brand">
                  {project.name}
                </a>
              ) : (
                project.name
              )}
            </h3>
            {project.repo && <p className="font-mono text-xs text-faint">{project.repo}</p>}
          </div>
        </div>
        <span className={cn('chip', project.status === 'active' && 'border-brand/30 text-brand')}>{project.status}</span>
      </div>
      <p className="mt-4 line-clamp-3 text-sm text-muted-foreground">{project.description || gh?.description}</p>
      {project.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {project.tags.map((t) => (
            <span key={t} className="chip">
              {t}
            </span>
          ))}
        </div>
      )}
      <div className="mt-auto pt-5">{gh && <RepoStats repo={gh} />}</div>
    </article>
  );
}

export function StatTile({ value, label, icon: Icon }: { value: string; label: string; icon?: React.ElementType }) {
  return (
    <div className="card p-5">
      {Icon && <Icon className="mb-3 size-4 text-brand" aria-hidden="true" />}
      <p className="text-3xl font-semibold tracking-tight">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{label}</p>
    </div>
  );
}
