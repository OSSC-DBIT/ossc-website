import type { Metadata } from 'next';
import { pageMeta, teamLd } from '@/lib/seo';
import { getCoreMembers, getMembers } from '@/lib/server-api';
import type { MemberGroup } from '@/lib/types';
import { buildTeam } from '@/lib/team';
import { FacultyCards } from '@/components/site/FacultyCards';
import { JsonLd } from '@/components/site/JsonLd';
import { EmptyState, Heading, PageHero, PersonCard } from '@/components/site/ui';

export const metadata: Metadata = pageMeta({
  title: 'Members and core team',
  description: 'Faculty leads, core team and members of OSSC, the student open source club at DBIT Bangalore.',
  path: '/members',
});

// Sections after the faculty leads, in order; empty ones are hidden.
const GROUPS: { key: MemberGroup; title: string; intro: string }[] = [
  { key: 'core', title: 'Core team', intro: "Runs sessions, reviews, mentoring and the club's GitHub organization." },
  { key: 'member', title: 'Members', intro: 'Confirmed on merit after the first month, and scored every month.' },
  { key: 'mentor', title: 'Mentors', intro: 'Seniors who own problem sets and guide domain tracks.' },
  { key: 'alumni', title: 'Alumni', intro: 'Where OSSC people went next.' },
];

export default async function MembersPage() {
  const [members, core] = await Promise.all([getMembers(), getCoreMembers()]);
  const team = buildTeam(members, core);

  return (
    <>
      <JsonLd data={teamLd([...team.faculty, ...GROUPS.flatMap((g) => team[g.key])])} />
      <PageHero title="The people" intro="A student-run community. Every name here ships code, mentors someone, or both." path="/members" />
      <div className="container-x space-y-24 pt-20 sm:space-y-32 sm:pt-28">
        {team.faculty.length > 0 && (
          <section id="g-faculty" aria-labelledby="t-faculty" className="scroll-mt-24">
            <Heading id="t-faculty" title="Faculty leads" intro="Guiding the club from the department." />
            <FacultyCards people={team.faculty} />
          </section>
        )}
        {GROUPS.filter((g) => team[g.key].length).map((g) => (
          <section key={g.key} id={`g-${g.key}`} aria-labelledby={`t-${g.key}`} className="grid scroll-mt-24 gap-8 lg:grid-cols-[1fr_3fr] lg:gap-16">
            <div className="lg:sticky lg:top-28 lg:self-start">
              <h2 id={`t-${g.key}`} className="display text-3xl leading-[1.05]">
                {g.title}
              </h2>
              <p className="mt-4 max-w-xs leading-relaxed text-pretty text-muted-foreground">{g.intro}</p>
            </div>
            <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {team[g.key].map((m) => (
                <PersonCard key={m._id} person={m} role={g.key === 'mentor' || !/^(core )?member$/i.test(m.role) ? m.role : ''} />
              ))}
            </ul>
          </section>
        ))}
        {!team.member.length && <EmptyState title="Members join through recruitment drives" body="Their names appear here once a drive ends and the first month is done." />}
      </div>
    </>
  );
}
