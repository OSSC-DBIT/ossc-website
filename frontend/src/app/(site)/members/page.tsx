import type { Metadata } from 'next';
import { pageMeta, teamLd } from '@/lib/seo';
import { ChevronDown } from 'lucide-react';
import { getCoreMembers, getMembers } from '@/lib/server-api';
import type { MemberGroup } from '@/lib/types';
import { buildTeam } from '@/lib/team';
import { FacultyCards } from '@/components/site/FacultyCards';
import { JsonLd } from '@/components/site/JsonLd';
import { MemberCard, PageHero } from '@/components/site/ui';

export const metadata: Metadata = pageMeta({
  title: 'Members and core team',
  description: 'Faculty leads, core team and members of OSSC, the student open source club at DBIT Bangalore.',
  path: '/members',
});

// Sections in the order they appear; empty optional sections are hidden.
const GROUPS: { key: MemberGroup; title: string; intro: string; always?: boolean; empty?: string }[] = [
  { key: 'faculty', title: 'Faculty leads', intro: 'Guiding the club from the department.' },
  { key: 'core', title: 'Core members', intro: 'The team that runs OSSC: sessions, reviews, mentoring and the club\'s GitHub organization.', always: true, empty: 'The core team list is being put together.' },
  { key: 'member', title: 'Members', intro: 'Confirmed on merit after the first month, and scored every month.', always: true, empty: 'Members are announced after the recruitment drive.' },
  { key: 'mentor', title: 'Mentors', intro: 'Seniors who own problem sets and guide domain tracks.' },
  { key: 'alumni', title: 'Alumni', intro: 'Where OSSC people went next.' },
];

export default async function MembersPage() {
  const [members, core] = await Promise.all([getMembers(), getCoreMembers()]);
  const team = buildTeam(members, core);
  const sections = GROUPS.filter((g) => g.always || team[g.key].length);

  return (
    <>
      <JsonLd data={teamLd(GROUPS.flatMap((g) => team[g.key]))} />
      <PageHero path="/members" title="Members" intro="A student-run community. Every name here ships code, mentors someone, or both." />
      <div className="container-x py-14 sm:py-20">
        {/* Accordion of sections, in the style of pointblank.club/members. */}
        <div className="overflow-hidden rounded-3xl border border-border bg-card">
          {sections.map((g, i) => {
            const list = team[g.key];
            return (
              <details key={g.key} id={`g-${g.key}`} open={i === 0 || g.key === 'core'} className="group/section scroll-mt-24 border-border [&:not(:first-child)]:border-t">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-6 py-7 transition-colors hover:bg-white/[0.02] sm:px-8 sm:py-8 [&::-webkit-details-marker]:hidden">
                  <span>
                    <span className="display block text-2xl font-semibold sm:text-4xl">
                      {g.title} <span className="text-lg font-normal text-faint sm:text-2xl">{list.length}</span>
                    </span>
                    <span className="mt-1 block text-[15px] text-muted-foreground">{g.intro}</span>
                  </span>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full border border-line-strong transition-[transform,background-color,border-color] duration-300 group-open/section:rotate-180 group-open/section:border-brand group-open/section:bg-brand group-open/section:text-white">
                    <ChevronDown className="size-5" aria-hidden="true" />
                  </span>
                </summary>
                <div className="px-6 pt-2 pb-10 sm:px-8">
                  {g.key === 'faculty' ? (
                    <FacultyCards people={list} />
                  ) : list.length ? (
                    <div className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 sm:gap-x-4 lg:grid-cols-6">
                      {list.map((m) => (
                        <MemberCard key={m._id} member={m} />
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-line-strong p-6 text-muted-foreground">{g.empty}</p>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </div>
    </>
  );
}
