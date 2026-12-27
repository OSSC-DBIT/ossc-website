import type { Metadata } from 'next';
import { SiteLink } from '@/components/site/SiteLink';
import { ArrowUpRight, Plus } from 'lucide-react';
import { getContributions, getCoreMembers, getEvents, getMembers, getProjects, getSettings } from '@/lib/server-api';
import { buildTeam } from '@/lib/team';
import { openDrives } from '@/lib/recruitment';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { byReach, getTracks, trackHighlights } from '@/lib/tracks';
import { BLOG_URL, formatDateTime, safeHref } from '@/lib/utils';
import { EventCard, Heading, PersonCard, ProjectGrid, Section } from '@/components/site/ui';
import { Counter, Reveal } from '@/components/fx';
import { DotGlyph } from '@/components/site/DotGlyph';
import { FacultyCards } from '@/components/site/FacultyCards';
import { HalftoneField } from '@/components/site/HalftoneField';
import { JoinSteps } from '@/components/site/JoinSteps';
import { OrgLedger, RecentMerges, peopleOf } from '@/components/site/Ledger';
import { PullRequestDots } from '@/components/site/PullRequestDots';
import { JsonLd } from '@/components/site/JsonLd';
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
  const applyLabel = coreDrive ? 'Apply for the core team' : open ? 'Apply to OSSC' : 'How to join';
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
  const status = open
    ? drives.members && drives.core
      ? 'Applications are open for members and the core team'
      : coreDrive
        ? 'Core team applications are open'
        : 'Applications are open'
    : 'Applications open with the next drive';

  return (
    <>
      <JsonLd data={organizationLd(s)} />
      <JsonLd data={faqLd(faqs)} />

      <section data-field className="relative isolate -mt-16 overflow-hidden pt-16">
        <HalftoneField className="max-sm:h-[88vw]" />
        <div className="container-x pt-14 pb-16 sm:pt-16 sm:pb-24">
          {/* The dots in HalftoneField spell the club name here. */}
          <div data-stage aria-hidden="true" className="h-[27vw] max-h-[21rem] w-full max-w-[71rem]" />
          <div className="mt-12 grid gap-8 sm:mt-16 lg:grid-cols-[1.25fr_1fr] lg:items-end lg:gap-16">
            <h1 className="animate-rise">
              <span className="block text-lg font-medium text-amber">Open Source Students Club at DBIT, Bangalore</span>
              <span className="display mt-4 block text-[2.75rem] leading-[0.96] text-balance text-cream sm:text-7xl">{s.heroTitle}</span>
            </h1>
            <div className="animate-rise [animation-delay:80ms]">
              <p className="max-w-lg text-lg leading-relaxed text-pretty text-muted-foreground sm:text-xl">{s.heroSubtitle}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <SiteLink eager href={applyHref} className="btn-primary px-7 py-3.5 text-lg">
                  {applyLabel}
                </SiteLink>
                {drives.members && drives.core ? (
                  <SiteLink href="/apply?kind=core" className="btn-ghost px-7 py-3.5 text-lg">
                    Join the core team
                  </SiteLink>
                ) : (
                  <SiteLink href="/oss" className="btn-ghost px-7 py-3.5 text-lg">
                    See what members ship
                  </SiteLink>
                )}
              </div>
              <p className="mt-5 flex items-center gap-2.5 text-[15px] text-muted-foreground">
                <span aria-hidden="true" className={open ? 'size-2.5 shrink-0 rounded-full bg-[#4ade80]' : 'size-2.5 shrink-0 rounded-full bg-faint'} />
                {status}
                {deadline && `, until ${formatDateTime(deadline)} IST`}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* The proof: merged pull requests, from GitHub */}
      {contributions && contributions.totals.prs > 0 && (
        <section aria-labelledby="merged" className="dusk py-20 sm:py-28">
          <div className="container-x">
            <h2 id="merged" className="display max-w-5xl text-[2.6rem] leading-[1.02] text-balance sm:text-7xl">
              <Counter value={contributions.totals.prs} className="text-brand" /> pull requests merged across {contributions.totals.orgs} open source organizations.
            </h2>
            <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-3 text-lg">
              {[
                [contributions.totals.contributors, 'members with merged code'],
                [projects.length, 'club projects'],
                [tracks.length, 'tracks'],
              ].map(
                ([value, label]) =>
                  Boolean(value) && (
                    <div key={label} className="flex items-baseline gap-2">
                      <dd className="display text-2xl">{value}</dd>
                      <dt className="order-last text-muted-foreground">{label}</dt>
                    </div>
                  ),
              )}
            </dl>
            <div className="mt-16">
              <PullRequestDots weeks={contributions.weekly ?? []} />
            </div>
            <div className="mt-20">
              <h3 className="mb-5 text-xl font-semibold">Latest merges</h3>
              <RecentMerges items={(contributions.recent ?? []).slice(0, 5)} />
            </div>
            {orgs.length > 0 && (
              <Reveal className="mt-20">
                <h3 className="mb-5 text-xl font-semibold">Where the code went</h3>
                <OrgLedger orgs={orgs.slice(0, 6)} people={peopleOf(contributions)} />
                <SiteLink href="/oss" className="link mt-6 inline-block">
                  Every contribution, by organization and member
                </SiteLink>
              </Reveal>
            )}
          </div>
        </section>
      )}

      {s.about && (
        <Section id="mission" title="Why we exist" lead={s.about} className="container-x py-28 sm:py-40">
          <div className="grid gap-10 sm:grid-cols-2 sm:gap-14">
            {[
              ['Mission', s.mission],
              ['Vision', s.vision],
            ].map(
              ([title, text]) =>
                text && (
                  <div key={title}>
                    <h3 className="font-semibold text-amber">{title}</h3>
                    <p className="mt-3 text-lg leading-relaxed text-pretty text-muted-foreground">{text}</p>
                  </div>
                ),
            )}
          </div>
          <p className="display mt-12 text-3xl leading-[1.35] sm:text-4xl">
            <span className="bg-brand box-decoration-clone px-2.5 py-1 text-brand-foreground">Learn, build, share, grow.</span>
          </p>
        </Section>
      )}

      {s.achievements.length > 0 && (
        <section aria-labelledby="achievements" className="container-x pb-28 sm:pb-40">
          <Heading id="achievements" title="Achievements" />
          <ul className="grid gap-x-10 gap-y-8 border-t border-border pt-8 sm:grid-cols-2 lg:grid-cols-3">
            {s.achievements.map((a) => {
              const href = safeHref(a.link);
              return (
                <li key={`${a.title}-${a.date}`}>
                  {a.date && <p className="text-sm text-faint">{a.date}</p>}
                  <h3 className="mt-1 text-xl font-semibold">
                    {href ? (
                      <a href={href} target="_blank" rel="noreferrer" className="link">
                        {a.title}
                      </a>
                    ) : (
                      a.title
                    )}
                  </h3>
                  {a.description && <p className="mt-2 leading-relaxed text-muted-foreground">{a.description}</p>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tracks.length > 0 && (
        <section id="tracks" aria-labelledby="tracks-title" className="scroll-mt-16 bg-aubergine pt-20 sm:pt-28">
          <div className="container-x">
            <Heading id="tracks-title" title="What we work on" intro="A Linux and Git baseline comes first, then you pick your track." />
          </div>
          <ul className="border-t border-plum/60">
            {tracks.map((t) => (
              <li key={t.slug} className="border-b border-plum/60 last:border-b-0">
                <SiteLink href={`/tracks/${t.slug}`} className="group halftone relative isolate block overflow-hidden transition-colors duration-300 focus-visible:text-brand-foreground [@media(hover:hover)]:hover:text-brand-foreground">
                  <div className="container-x grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-5 gap-y-3 py-7 sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1fr)] sm:gap-x-10 sm:py-8">
                    <DotGlyph kind={t.kind} className="w-full text-brand transition-colors duration-300 group-focus-visible:text-brand-foreground [@media(hover:hover)]:group-hover:text-brand-foreground" />
                    <h3 className="display text-3xl leading-none text-balance sm:text-5xl">{t.title}</h3>
                    <span className="col-start-2 leading-relaxed text-pretty opacity-80 sm:col-start-3 sm:text-lg">{t.description}</span>
                  </div>
                </SiteLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {featured.length > 0 && (
        <section aria-labelledby="projects" className="container-x pt-28 sm:pt-40">
          <Heading id="projects" title="Built by the club" intro="Projects students maintain in the club's public GitHub organization." action={{ href: '/oss#projects', label: 'All projects' }} />
          <Reveal>
            <ProjectGrid projects={featured} />
          </Reveal>
        </section>
      )}

      {upcoming.length > 0 && (
        <section aria-labelledby="events" className="container-x pt-28 sm:pt-40">
          <Heading id="events" title="Coming up" action={{ href: '/events', label: 'All events' }} />
          <div className="grid gap-5 md:grid-cols-3">
            {upcoming.map((e) => (
              <EventCard key={e._id} event={e} />
            ))}
          </div>
        </section>
      )}

      <Section id="joining" title="How you get in" lead="Five steps from applying to being a confirmed member. Every branch and year is welcome." action={{ href: '/apply', label: open ? 'Apply now' : 'About applying' }} className="container-x pt-28 sm:pt-40">
        <JoinSteps />
        {highlights.length > 0 && (
          <dl className="mt-14 grid gap-x-10 gap-y-8 sm:grid-cols-3">
            {highlights.map((h) => (
              <div key={h.title}>
                <dt className="text-xl font-semibold">{h.title}</dt>
                <dd className="mt-2 leading-relaxed text-pretty text-muted-foreground">{h.description}</dd>
              </div>
            ))}
          </dl>
        )}
      </Section>

      {team.faculty.length > 0 && (
        <section aria-labelledby="faculty" className="container-x pt-28 sm:pt-40">
          <Heading id="faculty" title="Guided by faculty" intro={s.department} />
          <FacultyCards people={team.faculty} />
        </section>
      )}

      {team.core.length > 0 && (
        <Section id="team" title="The core team" lead="Students who plan the sessions, review the code and mentor new members." action={{ href: '/members', label: 'All members' }} className="container-x pt-20 sm:pt-28">
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            {team.core.map((m) => (
              <PersonCard key={m._id} person={m} role={/^core member$/i.test(m.role) ? '' : m.role} />
            ))}
          </ul>
        </Section>
      )}

      {/* Questions, answered in plain text for people, search and AI assistants */}
      <Section id="faq" title="Good questions" className="container-x pt-28 sm:pt-40">
        <div className="border-t border-border">
          {faqs.map((f, i) => (
            <details key={f.q} open={i === 0} className="group border-b border-border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 [&::-webkit-details-marker]:hidden">
                <h3 className="text-xl font-semibold text-balance">{f.q}</h3>
                <Plus className="size-6 shrink-0 text-brand transition-transform duration-300 group-open:rotate-45" aria-hidden="true" />
              </summary>
              <p className="max-w-2xl pb-7 text-lg leading-relaxed text-pretty text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      {connect.length > 0 && (
        <Section id="connect" title="Stay connected" className="container-x pt-28 sm:pt-40">
          <ul className="grid gap-x-14 border-t border-border sm:grid-cols-2">
            {connect.map((l) => (
              <li key={l.title} className="border-b border-border">
                <a href={l.href} target="_blank" rel="noopener" className="group block h-full py-6">
                  <h3 className="flex items-center justify-between text-xl font-semibold group-hover:text-brand-strong">
                    {l.title} <ArrowUpRight className="size-5 text-faint transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand" aria-hidden="true" />
                  </h3>
                  <p className="mt-1.5 leading-relaxed text-pretty text-muted-foreground">{l.body}</p>
                </a>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <section data-field data-closing aria-labelledby="closing" className="flame relative isolate mt-28 overflow-hidden sm:mt-40">
        <HalftoneField tone="flame" className="[mask-image:linear-gradient(to_right,transparent,#000_80%)]" />
        <div className="container-x py-24 sm:py-36">
          <h2 id="closing" className="display max-w-3xl text-5xl leading-[0.95] text-balance text-cream sm:text-7xl">
            {open ? (coreDrive ? 'Help run the club' : 'Your first pull request starts here') : 'Come by before the next drive'}
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-muted-foreground">
            {open ? (coreDrive ? 'Core team positions are open. Members and other DBIT students can apply.' : 'One application per student. Every branch and year is welcome.') : s.recruitment.closedMessage}
            {s.location && ` We meet at ${s.location}${s.hours ? `, ${s.hours}` : ''}.`}
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            {(open || !discord) && (
              <SiteLink href={applyHref} className="btn-primary px-7 py-3.5 text-lg">
                {applyLabel}
              </SiteLink>
            )}
            {discord && (
              <a href={discord} target="_blank" rel="noreferrer" className={`${open ? 'btn-ghost' : 'btn-primary'} px-7 py-3.5 text-lg`}>
                Join the Discord <ArrowUpRight className="size-5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
