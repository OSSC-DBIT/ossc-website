import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { CalendarDays, History } from 'lucide-react';
import { getEvents } from '@/lib/server-api';
import { EmptyState, EventCard, PageHero } from '@/components/site/ui';

export const metadata: Metadata = pageMeta({
  title: 'Events, workshops and hackathons',
  description: 'Workshops, talks, coding contests and hackathons by OSSC, the student open source club at DBIT Bangalore.',
  path: '/events',
});

export default async function EventsPage() {
  const [upcoming, past] = await Promise.all([getEvents('?status=upcoming'), getEvents('?status=past')]);

  return (
    <>
      <PageHero
        eyebrow="Events"
        title="Workshops, talks and contests"
        intro="Hands-on sessions on Linux, Git, open source, DSA and AI. Real skills, not slides."
      />
      <div className="container-x space-y-20 py-16">
        <section aria-labelledby="upcoming">
          <h2 id="upcoming" className="mb-6 flex items-center gap-2 text-xl font-semibold">
            <span className="size-2 rounded-full bg-brand" aria-hidden="true" /> Upcoming
            <span className="text-sm font-normal text-faint">({upcoming.length})</span>
          </h2>
          {upcoming.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((e) => (
                <EventCard key={e._id} event={e} />
              ))}
            </div>
          ) : (
            <EmptyState icon={CalendarDays} title="Nothing scheduled yet" body="New events are announced on Discord first. Check back soon." />
          )}
        </section>

        <section aria-labelledby="past">
          <h2 id="past" className="mb-6 flex items-center gap-2 text-xl font-semibold">
            <History className="size-4 text-faint" aria-hidden="true" /> Past events
            <span className="text-sm font-normal text-faint">({past.length})</span>
          </h2>
          {past.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((e) => (
                <EventCard key={e._id} event={e} past />
              ))}
            </div>
          ) : (
            <EmptyState icon={History} title="No past events yet" body="Once events wrap up, they show up here." />
          )}
        </section>
      </div>
    </>
  );
}
