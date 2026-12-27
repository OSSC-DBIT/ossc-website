import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { getEvents, getSettings } from '@/lib/server-api';
import { safeHref } from '@/lib/utils';
import { EmptyState, EventCard, Heading, PageHero } from '@/components/site/ui';

export const metadata: Metadata = pageMeta({
  title: 'Events, workshops and hackathons',
  description: 'Workshops, talks, coding contests and hackathons by OSSC, the student open source club at DBIT Bangalore.',
  path: '/events',
});

export default async function EventsPage() {
  const [upcoming, past, settings] = await Promise.all([getEvents('?status=upcoming'), getEvents('?status=past'), getSettings()]);
  const discord = safeHref(settings?.links.discord);

  return (
    <>
      <PageHero title="Workshops, talks and contests" intro="Hands-on sessions on Linux, Git, open source, DSA and AI." path="/events" />
      <div className="container-x space-y-28 pt-20 sm:pt-28">
        <section aria-labelledby="upcoming">
          <Heading id="upcoming" title="Coming up" />
          {upcoming.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((e) => (
                <EventCard key={e._id} event={e} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="Nothing scheduled yet"
              body={`New events are announced on Discord first, then listed here with a registration link.${settings?.location ? ` Until then, find the club at ${settings.location}${settings.hours ? `, ${settings.hours}` : ''}.` : ''}`}
              action={
                discord && (
                  <a href={discord} target="_blank" rel="noreferrer" className="btn-primary">
                    Follow on Discord
                  </a>
                )
              }
            />
          )}
        </section>
        {past.length > 0 && (
          <section aria-labelledby="past">
            <Heading id="past" title="Past events" />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {past.map((e) => (
                <EventCard key={e._id} event={e} past />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
