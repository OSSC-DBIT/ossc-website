import type { Metadata } from 'next';
import { SiteLink } from '@/components/site/SiteLink';
import { ArrowUpRight, ChevronDown } from 'lucide-react';
import { getContributions, getCoreMembers, getEvents, getMembers, getProjects, getSettings } from '@/lib/server-api';
import { buildTeam } from '@/lib/team';
import { openDrives } from '@/lib/recruitment';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { byReach, getTracks, trackHighlights } from '@/lib/tracks';
import { BLOG_URL, formatDateTime, safeHref } from '@/lib/utils';
import { EventCard, PersonCard, ProjectGrid, Section } from '@/components/site/ui';
import { AuroraBackground, Counter, Reveal } from '@/components/fx';
import { ActivityPanel } from '@/components/site/ActivityPanel';
import { FacultyCards } from '@/components/site/FacultyCards';
import { HalftoneField } from '@/components/site/HalftoneField';
import { ClubBadge, ClubBento, MottoBand, TrackCards } from '@/components/site/HomeEffects';
import { JoinSteps } from '@/components/site/JoinSteps';
import { OrgMarquee } from '@/components/site/OrgMarquee';
import { JsonLd } from '@/components/site/JsonLd';
import Magnet from '@/components/Magnet';
import { buildFaqs, faqLd, organizationLd, pageMeta } from '@/lib/seo';

const TITLE = 'OSSC DBIT - Open Source Students Club, DBIT Bangalore';
export const metadata: Metadata = {
  ...pageMeta({
    title: TITLE,
    description:
      'OSSC is the OpenSource Students Club at Don Bosco Institute of Technology (DBIT), Bangalore: DSA, open source projects, Linux and AI, run by students.',
    path: '/',
  }),
  title: { absolute: TITLE },
};

/** Section title: one statement with a quieter follow-on sentence. */
function Heading({ title, lead, id, aside }: { title: string; lead?: string; id?: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-10 flex flex-col gap-5 sm:mb-14 sm:flex-row sm:items-end sm:justify-between">
      <h2 id={id} className="display max-w-3xl text-[2rem] leading-[1.08] text-balance sm:text-5xl">
        {title}
        {lead && <span className="text-muted-foreground"> {lead}</span>}
      </h2>
      {aside}
    </div>
  );
}

function TextLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <SiteLink href={href} className="inline-flex shrink-0 items-center gap-1 text-[15px] font-medium text-foreground underline decoration-border underline-offset-[6px] transition-colors hover:decoration-brand">
      {children}
    </SiteLink>
  );
}

const monthYear = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');

/** Counts up plain numbers; other values ("20-25") are shown as they are. */
const Stat = ({ value }: { value: string }) => (/^\d+$/.test(value.trim()) ? <Counter value={Number(value)} /> : <>{value}</>);

export default async function HomePage() {
  const [settingsRaw, upcoming, members, coreMembers, contributions, projects] = await Promise.all([
    getSettings(),
    getEvents('?status=upcoming&limit=3'),
    getMembers(),
    getCoreMembers(),
    getContributions(),
    getProjects(),
  ]);
  const s = settingsRaw ?? FALLBACK_SETTINGS;
  const team = buildTeam(members, coreMembers);
  const drives = openDrives(s);
  const open = drives.any;
  const faqs = buildFaqs(s, open);
  // Members first; when only the core team is recruiting, the page is about that.
  const coreDrive = drives.core && !drives.members;
  const applyHref = open ? `/apply?kind=${coreDrive ? 'core' : 'members'}` : '/apply';
  const applyLabel = coreDrive ? 'Apply for the core team' : 'Apply to OSSC';
  const deadline = coreDrive ? s.coreRecruitment.closesAt : drives.members ? s.recruitment.closesAt : '';
  const featured = projects.filter((p) => p.featured).slice(0, 6);
  const discord = safeHref(s.links.discord);
  const orgs = byReach(contributions);
  const tracks = getTracks(s);
  // The track pages show the ones about a track.
  const highlights = s.highlights.filter((h) => h.title && !tracks.some((t) => trackHighlights(t, [h]).length));
  const connect = [
    { title: 'Discord', href: discord, body: 'Ask when you are stuck, and hear about drives and events first.' },
    { title: 'GitHub', href: safeHref(s.links.github), body: 'Every club project in the open. Pick an issue and send a pull request.' },
    { title: 'The OSSC Journal', href: BLOG_URL, body: 'Essays, tutorials and project notes written by members.' },
    { title: 'LinkedIn', href: safeHref(s.links.linkedin), body: 'News from the club and the people in it.' },
    { title: 'Instagram', href: safeHref(s.links.instagram), body: 'Photos from sessions and events.' },
    { title: 'YouTube', href: safeHref(s.links.youtube), body: 'Recordings from the club.' },
  ].filter((l) => l.href);
  // Achievements: what admins record in Site content, then open-source milestones taken from
  // real merged pull requests (the most-followed organizations members have contributed to).
  const recorded = s.achievements.map((a) => ({ title: a.title, body: a.description, date: a.date, href: safeHref(a.link) }));
  const milestones = orgs.slice(0, Math.max(0, 6 - recorded.length)).map((o) => ({
    title: `Merged code into ${o.name}`,
    body: `${o.prCount} pull request${o.prCount === 1 ? '' : 's'} accepted, by ${o.contributors.map((c) => `@${c}`).join(', ')}.`,
    date: monthYear(o.lastMergedAt),
    href: o.url,
  }));
  const achievements = [...recorded, ...milestones];
  const hasActivity = Boolean(contributions && contributions.totals.prs > 0);

  // About the club, as a bento grid: who we are, the numbers, the mission and vision, where to find us.
  const stat = (st: { value: string; label: string }) => ({
    content: (
      <div className="flex h-full flex-col justify-between p-6 sm:p-7">
        <p className="text-sm text-muted-foreground">{st.label}</p>
        <p className="display text-5xl">
          <Stat value={st.value} />
        </p>
      </div>
    ),
  });
  const text = (title: string, body: string, className = 'sm:col-span-2') => ({
    className,
    content: (
      <div className="flex h-full flex-col justify-between gap-4 p-6 sm:p-7">
        <p className="text-sm text-muted-foreground">{title}</p>
        <p className="text-base leading-relaxed text-pretty text-foreground/90">{body}</p>
      </div>
    ),
  });
  const bento = [
    {
      className: 'sm:col-span-2 lg:row-span-2',
      content: (
        <div className="flex h-full flex-col justify-between gap-8 p-7 sm:p-9">
          <ClubBadge text="OPEN SOURCE STUDENTS CLUB * DBIT * " />
          <div>
            <h3 className="display text-3xl leading-tight sm:text-4xl">{s.name}</h3>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-muted-foreground">{s.about}</p>
          </div>
        </div>
      ),
    },
    ...s.stats.slice(0, 2).map(stat),
    text('Mission', s.mission),
    ...(s.vision ? [text('Vision', s.vision)] : []),
    ...s.stats.slice(2, 3).map(stat),
    ...(s.location ? [text('Find us', [s.location, s.hours].filter(Boolean).join(', '), '')] : []),
  ];

  return (
    <>
      <JsonLd data={organizationLd(s)} />
      <JsonLd data={faqLd(faqs)} />

      {/* Hero */}
      <section data-field className="relative isolate -mt-[4.25rem] overflow-hidden pt-[4.25rem]">
        <AuroraBackground />
        <HalftoneField className="max-sm:h-[92vw]" />
        <div className="container-x pt-12 pb-20 sm:pt-14 sm:pb-24">
          {/* The dots in HalftoneField spell the club name here. */}
          <div data-stage aria-hidden="true" className="h-[27vw] max-h-[21rem] w-full max-w-[71rem]" />
          <div className="mt-12 grid gap-8 sm:mt-16 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-16">
            <div className="animate-rise">
              <SiteLink
                href="/apply"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-sm text-muted-foreground transition-colors hover:border-white/20 hover:text-foreground"
              >
                <span className={open ? 'size-2 rounded-full bg-[#4ade80] shadow-[0_0_10px_#4ade80]' : 'size-2 rounded-full bg-faint'} aria-hidden="true" />
                {open ? (drives.members && drives.core ? 'Applications are open for members and the core team' : coreDrive ? 'Core team applications are open' : 'Applications are open for this drive') : 'Applications open with the next drive'}
              </SiteLink>
              <h1 className="mt-6">
                <span className="block text-lg font-medium text-amber">Open Source Students Club at DBIT, Bangalore</span>
                <span className="display mt-3 block pb-1 text-[2.75rem] leading-[1] text-balance text-gradient sm:text-7xl">{s.heroTitle}</span>
              </h1>
            </div>
            <div className="animate-rise [animation-delay:80ms]">
              <p className="max-w-lg text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">{s.heroSubtitle}</p>
              <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Magnet padding={50} magnetStrength={5} wrapperClassName="w-full sm:w-auto" innerClassName="w-full sm:w-auto">
                  <SiteLink eager href={applyHref} className="btn-primary w-full px-7 py-3 text-base sm:w-auto">
                    {applyLabel}
                  </SiteLink>
                </Magnet>
                {drives.members && drives.core && (
                  <SiteLink href="/apply?kind=core" className="btn-ghost px-7 py-3 text-base">
                    Join the core team
                  </SiteLink>
                )}
                <SiteLink href="/oss" className="btn-ghost px-7 py-3 text-base">
                  See what members ship
                </SiteLink>
              </div>
              {deadline && <p className="mt-4 text-sm text-faint">Applications close {formatDateTime(deadline)} IST</p>}
            </div>
          </div>
          {hasActivity && contributions && (
            <div className="mt-16 sm:mt-24">
              <ActivityPanel data={contributions} />
            </div>
          )}
        </div>
      </section>

      {/* Organizations, as a logo wall */}
      {orgs.length > 0 && (
        <section aria-labelledby="orgs-title" className="border-y border-border bg-[#1a0b18]">
          <div className="container-x flex flex-col items-center justify-between gap-2 py-5 text-center sm:flex-row sm:text-left">
            <h2 id="orgs-title" className="text-[15px] text-muted-foreground">
              Members have merged code into these organizations
            </h2>
            <TextLink href="/oss">All {orgs.length} organizations</TextLink>
          </div>
          <div className="border-t border-border">
            <OrgMarquee orgs={orgs.map((o) => ({ name: o.name, avatarUrl: o.avatarUrl, url: o.url }))} />
          </div>
        </section>
      )}

      {/* About the club */}
      <section id="about" aria-labelledby="about-title" className="container-x scroll-mt-24 pt-24 sm:pt-32">
        <Heading id="about-title" title="About the club." lead="Students who would rather build than watch slides." />
        <Reveal>
          <ClubBento items={bento} />
        </Reveal>
      </section>

      {/* Tracks: each card opens the track's page */}
      {tracks.length > 0 && (
        <section id="tracks" aria-labelledby="tracks-title" className="container-x scroll-mt-16 pt-24 sm:pt-32">
          <Heading id="tracks-title" title="What we work on." lead="Pick one to see what is in it." />
          <TrackCards tracks={tracks} />
        </section>
      )}
      <MottoBand words={['Learn.', 'Build.', 'Share.', 'Grow.']} />

      {/* Achievements */}
      {(achievements.length > 0 || hasActivity) && (
        <section aria-labelledby="achievements" className="container-x pb-24 sm:pb-32">
          <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 id="achievements" className="display text-[2rem] leading-[1.08] text-balance sm:text-5xl">
                Achievements.
                <span className="text-muted-foreground"> Code that made it upstream.</span>
              </h2>
              {contributions && hasActivity && (
                <dl className="mt-10 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-border bg-border">
                  {(
                    [
                      ['Merged PRs', contributions.totals.prs],
                      ['Organizations', contributions.totals.orgs],
                      ['Contributors', contributions.totals.contributors],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="bg-card p-4 sm:p-5">
                      <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
                      <dd className="display mt-2 text-3xl sm:text-4xl">
                        <Counter value={value} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="mt-6">
                <TextLink href="/oss">Every contribution, by organization and member</TextLink>
              </div>
            </div>

            <ol className="relative border-l border-border pl-8">
              {achievements.map((a, i) => {
                const body = (
                  <>
                    <span className="absolute top-1.5 -left-[2.4rem] size-3 rounded-full border-2 border-brand bg-background transition-colors group-hover:bg-brand" aria-hidden="true" />
                    {a.date && <p className="text-sm text-faint">{a.date}</p>}
                    <h3 className="mt-1 text-lg font-semibold transition-colors group-hover:text-brand">
                      {a.title}
                      {a.href && <ArrowUpRight className="ml-1 inline size-4 opacity-50" aria-hidden="true" />}
                    </h3>
                    {a.body && <p className="mt-1.5 leading-relaxed text-muted-foreground">{a.body}</p>}
                  </>
                );
                return (
                  <li key={`${a.title}-${i}`} className="relative pb-9 last:pb-0">
                    <Reveal delay={i * 0.05}>
                      {a.href ? (
                        <a href={a.href} target="_blank" rel="noreferrer" className="group block">
                          {body}
                        </a>
                      ) : (
                        <div className="group">{body}</div>
                      )}
                    </Reveal>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}

      {/* Projects marked for the home page in Admin > Projects */}
      {featured.length > 0 && (
        <section aria-labelledby="projects" className="container-x pb-24 sm:pb-32">
          <Heading id="projects" title="Club projects." lead="Built in public, by students." aside={<TextLink href="/oss#projects">All projects</TextLink>} />
          <ProjectGrid projects={featured} />
        </section>
      )}

      {/* How joining works */}
      <section aria-labelledby="joining" className="container-x pb-24 sm:pb-32">
        <Heading id="joining" title="How you get in." lead="Five steps to a confirmed member." aside={<TextLink href="/apply">{open ? 'Apply now' : 'About applying'}</TextLink>} />
        <JoinSteps />
        {highlights.length > 0 && (
          <ul className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {highlights.map((h) => (
              <li key={h.title} className="lit rounded-2xl p-6">
                <h3 className="text-lg font-semibold">{h.title}</h3>
                <p className="mt-2 leading-relaxed text-pretty text-muted-foreground">{h.description}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Faculty leads */}
      {team.faculty.length > 0 && (
        <section aria-labelledby="faculty" className="container-x pb-24 sm:pb-32">
          <Heading id="faculty" title="Faculty leads." lead="Guiding the club from the department." />
          <FacultyCards people={team.faculty} />
        </section>
      )}

      {/* Core team */}
      {team.core.length > 0 && (
        <Section id="team" title="The core team" lead="Students who plan the sessions, review the code and mentor new members." action={{ href: '/members', label: 'All members' }} className="container-x pb-24 sm:pb-32">
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            {team.core.map((m) => (
              <PersonCard key={m._id} person={m} role={/^core member$/i.test(m.role) ? '' : m.role} />
            ))}
          </ul>
        </Section>
      )}

      {/* Events */}
      <section aria-labelledby="events" className="container-x pb-24 sm:pb-32">
        <Heading id="events" title="Events." lead={upcoming.length ? undefined : 'The first ones are being planned.'} aside={upcoming.length ? <TextLink href="/events">All events</TextLink> : undefined} />
        {upcoming.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-3">
            {upcoming.map((e) => (
              <EventCard key={e._id} event={e} />
            ))}
          </div>
        ) : (
          <div className="flex flex-col gap-6 rounded-3xl border border-dashed border-line-strong p-8 sm:flex-row sm:items-center sm:justify-between sm:p-10">
            <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">Workshops, talks and contests will show up here, with a registration link.</p>
            {discord && (
              <a href={discord} target="_blank" rel="noreferrer" className="btn-ghost shrink-0">
                Follow on Discord
              </a>
            )}
          </div>
        )}
      </section>

      {/* Questions, answered in plain text for people, search and AI assistants */}
      <section aria-labelledby="faq" className="container-x pb-24 sm:pb-32">
        <Heading id="faq" title="Questions." lead="The short answers." />
        <div className="overflow-hidden rounded-3xl border border-border bg-card">
          {faqs.map((f, i) => (
            <details key={f.q} open={i === 0} className="group border-border [&:not(:first-child)]:border-t">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-6 py-5 transition-colors hover:bg-white/[0.02] sm:px-8 [&::-webkit-details-marker]:hidden">
                <h3 className="text-lg font-semibold">{f.q}</h3>
                <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="max-w-3xl px-6 pb-6 leading-relaxed text-muted-foreground sm:px-8">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Where to follow the club */}
      {connect.length > 0 && (
        <section aria-labelledby="connect" className="container-x pb-24 sm:pb-32">
          <Heading id="connect" title="Stay connected." />
          <ul className="grid gap-4 sm:grid-cols-2">
            {connect.map((l) => (
              <li key={l.title}>
                <a href={l.href} target="_blank" rel="noopener" className="group lit block h-full rounded-2xl p-6">
                  <h3 className="flex items-center justify-between text-lg font-semibold transition-colors group-hover:text-brand">
                    {l.title} <ArrowUpRight className="size-5 text-faint transition-colors group-hover:text-brand" aria-hidden="true" />
                  </h3>
                  <p className="mt-1.5 leading-relaxed text-pretty text-muted-foreground">{l.body}</p>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Closing call to action */}
      <section className="container-x">
        <div className="relative isolate overflow-hidden rounded-[2rem] border border-border px-6 py-16 text-center sm:px-14 sm:py-24">
          <AuroraBackground intensity={0.6} />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="display text-4xl leading-[1.05] text-balance sm:text-6xl">{open ? (coreDrive ? 'Help run the club.' : 'Your first pull request starts here.') : 'The next drive is coming.'}</h2>
            <p className="mx-auto mt-5 max-w-lg text-lg text-muted-foreground">{open ? (coreDrive ? 'Core team positions are open. Members and other DBIT students can apply.' : 'One application per student. Every branch and year is welcome.') : s.recruitment.closedMessage}</p>
            <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <SiteLink href={applyHref} className="btn-primary px-7 py-3 text-base">
                {applyLabel}
              </SiteLink>
              {discord && (
                <a href={discord} target="_blank" rel="noreferrer" className="btn-ghost inline-flex items-center gap-1.5 px-7 py-3 text-base">
                  Join the Discord <ArrowUpRight className="size-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
