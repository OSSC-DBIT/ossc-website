import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, CalendarDays, Clock, Globe, MapPin } from 'lucide-react';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { eventLd, pageMeta } from '@/lib/seo';
import { getEvent, getSettings } from '@/lib/server-api';
import { JsonLd } from '@/components/site/JsonLd';
import { formatDate, formatDateTime, isUpcoming, safeHref } from '@/lib/utils';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const event = await getEvent((await params).slug);
  if (!event) return { title: 'Event not found' };
  return pageMeta({
    title: event.title,
    description: event.summary || `${event.title}, an event by OSSC, the student open source club at DBIT Bangalore.`,
    path: `/events/${encodeURIComponent(event.slug)}`,
    image: event.coverImage,
  });
}

export default async function EventPage({ params }: Props) {
  const event = await getEvent((await params).slug);
  if (!event) notFound();
  const college = (await getSettings())?.college || FALLBACK_SETTINGS.college;

  const upcoming = isUpcoming(event);
  const cover = safeHref(event.coverImage);
  const register = safeHref(event.registrationUrl);

  return (
    <article>
      <JsonLd data={eventLd(event, college)} />
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-0 glow" aria-hidden="true" />
        <div className="container-x relative py-12 sm:py-16">
          <Link href="/events" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-ink">
            <ArrowLeft className="size-4" aria-hidden="true" /> All events
          </Link>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            <span className={upcoming ? 'chip border-brand/30 text-brand' : 'chip'}>{upcoming ? 'Upcoming' : 'Past event'}</span>
            {event.category && <span className="chip">{event.category}</span>}
            <span className="chip capitalize">{event.mode}</span>
          </div>
          <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-gradient sm:text-5xl">{event.title}</h1>
          {event.summary && <p className="mt-4 max-w-2xl text-lg text-muted-foreground">{event.summary}</p>}
        </div>
      </section>

      <div className="container-x grid gap-10 py-12 lg:grid-cols-[1fr_320px]">
        <div>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="mb-10 w-full rounded-2xl border border-line object-cover" />
          )}
          {event.description ? (
            <div className="prose-ossc text-base">{event.description}</div>
          ) : (
            <p className="text-muted-foreground">More details will be shared soon.</p>
          )}
          {event.tags.length > 0 && (
            <div className="mt-8 flex flex-wrap gap-1.5">
              {event.tags.map((t) => (
                <span key={t} className="chip">
                  #{t}
                </span>
              ))}
            </div>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card space-y-4 p-6">
            <div className="flex gap-3">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium">{formatDate(event.date, { weekday: 'long' })}</p>
                {event.endDate && formatDate(event.endDate) !== formatDate(event.date) && (
                  <p className="text-sm text-muted-foreground">to {formatDate(event.endDate, { weekday: 'long' })}</p>
                )}
              </div>
            </div>
            <div className="flex gap-3">
              <Clock className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
              <p className="text-sm">{formatDateTime(event.date)} IST</p>
            </div>
            {event.location && (
              <div className="flex gap-3">
                {event.mode === 'online' ? (
                  <Globe className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                ) : (
                  <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                )}
                <p className="text-sm">{event.location}</p>
              </div>
            )}
            {register && upcoming && (
              <a href={register} target="_blank" rel="noreferrer" className="btn-primary w-full">
                Register <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
            )}
          </div>
        </aside>
      </div>
    </article>
  );
}
