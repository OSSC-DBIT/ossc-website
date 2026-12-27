import type { Metadata } from 'next';
import type { EventItem, SiteSettings } from './types';
import { BLOG_URL, safeHref } from './utils';

/** The one public address. Staging and local copies point search engines here too. */
export const SITE_URL = 'https://ossc-dbit.org.in';
const ORG_ID = `${SITE_URL}/#organization`;
const DEFAULT_IMAGE = '/banner.jpg';

/** Full address of a path or link. Links typed by admins may be malformed: those give the home page. */
export function absolute(path: string) {
  return (URL.canParse(path, SITE_URL) ? new URL(path, SITE_URL) : new URL(SITE_URL)).toString();
}

/** Title, description, canonical address and link previews for one public page. */
export function pageMeta({ title, description, path, image }: { title: string; description: string; path: string; image?: string }): Metadata {
  const images = [absolute(safeHref(image) || DEFAULT_IMAGE)];
  return {
    title,
    description,
    alternates: { canonical: absolute(path) },
    openGraph: { type: 'website', siteName: 'OSSC DBIT', locale: 'en_IN', title, description, url: absolute(path), images },
    twitter: { card: 'summary', title, description, images },
  };
}

export type Faq = { q: string; a: string };

/** Questions people ask about the club: answers built from the site content, then the admin's own. */
export function buildFaqs(s: SiteSettings, open: boolean): Faq[] {
  const own = s.faqs.filter((f) => f.q.trim() && f.a.trim());
  const topics = s.domains.map((d) => d.title).filter(Boolean);
  const basics: Faq[] = [
    { q: `What is ${s.shortName} DBIT?`, a: `${s.shortName} is the ${s.name} at ${s.college} (DBIT). ${s.about}`.trim() },
    ...(topics.length ? [{ q: `What does the ${s.shortName} club at DBIT work on?`, a: `${topics.join(', ')}.` }] : []),
    {
      q: `How do I join ${s.shortName} at DBIT?`,
      a: `Members join through recruitment drives, on the Apply page at ${absolute('/apply')}. ${open ? 'Applications are open now.' : 'Applications are closed right now and open again with the next drive.'}`,
    },
  ];
  const asked = new Set(own.map((f) => f.q.trim().toLowerCase()));
  return [...basics.filter((f) => !asked.has(f.q.toLowerCase())), ...own];
}

export function organizationLd(s: SiteSettings) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORG_ID,
        name: `${s.name}, DBIT`,
        alternateName: [`${s.shortName} DBIT`, s.shortName, 'Open Source Students Club DBIT', 'DBIT open source club'],
        url: `${SITE_URL}/`,
        logo: absolute('/logo.jpg'),
        ...(s.about && { description: s.about }),
        ...(s.email && { email: s.email }),
        parentOrganization: {
          '@type': 'CollegeOrUniversity',
          name: s.college,
          alternateName: ['DBIT', 'DBIT Bangalore', 'DBIT Bengaluru'],
          sameAs: 'https://en.wikipedia.org/wiki/Don_Bosco_Institute_of_Technology,_Bangalore',
          address: { '@type': 'PostalAddress', addressLocality: 'Bengaluru', addressRegion: 'Karnataka', addressCountry: 'IN' },
        },
        ...(s.domains.length && { knowsAbout: s.domains.map((d) => d.title) }),
        sameAs: [s.links.github, s.links.linkedin, s.links.instagram, s.links.youtube, BLOG_URL].filter((u) => safeHref(u)),
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: `${SITE_URL}/`,
        name: 'OSSC DBIT',
        alternateName: `${s.name}, DBIT`,
        inLanguage: 'en-IN',
        publisher: { '@id': ORG_ID },
      },
    ],
  };
}

export function faqLd(faqs: Faq[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
  };
}

export function eventLd(e: EventItem, college: string) {
  const url = absolute(`/events/${encodeURIComponent(e.slug)}`);
  const online = { '@type': 'VirtualLocation', url: safeHref(e.registrationUrl) ? absolute(e.registrationUrl) : url };
  const place = { '@type': 'Place', name: e.location || college, address: { '@type': 'PostalAddress', streetAddress: college, addressLocality: 'Bengaluru', addressRegion: 'Karnataka', addressCountry: 'IN' } };
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: e.title,
    url,
    startDate: e.date,
    ...(e.endDate && { endDate: e.endDate }),
    ...(e.summary && { description: e.summary }),
    image: [absolute(safeHref(e.coverImage) || DEFAULT_IMAGE)],
    eventAttendanceMode: `https://schema.org/${{ offline: 'Offline', online: 'Online', hybrid: 'Mixed' }[e.mode]}EventAttendanceMode`,
    location: e.mode === 'online' ? online : e.mode === 'hybrid' ? [place, online] : place,
    organizer: { '@type': 'Organization', '@id': ORG_ID, name: 'OSSC DBIT', url: `${SITE_URL}/` },
  };
}

/** JSON for a <script> tag: "<" is escaped, so admin text cannot close the tag. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

/** llms.txt: a plain summary of the club for AI assistants (https://llmstxt.org). */
export function llmsText(s: SiteSettings, faqs: Faq[], events: EventItem[]) {
  const line = (t: string) => t.replace(/\s+/g, ' ').trim();
  return [
    `# ${s.shortName} DBIT: ${s.name}`,
    `> ${line(`${s.shortName} is the ${s.name} at ${s.college}. ${s.heroSubtitle}`)}`,
    [s.about, s.mission && `Mission: ${s.mission}`, s.department && `Department: ${s.department}`].filter(Boolean).map((t) => line(t as string)).join('\n\n'),
    s.domains.length ? `## What the club works on\n\n${s.domains.map((d) => `- **${line(d.title)}**: ${line(d.description)}`).join('\n')}` : '',
    `## Pages\n\n${[
      ['/', 'Home', 'about the club, achievements, core team and FAQ'],
      ['/oss', 'Open source', 'merged pull requests by members, and club projects'],
      ['/events', 'Events', 'workshops, talks, contests and hackathons'],
      ['/members', 'Members', 'faculty leads, core team and members'],
      ['/apply', 'Apply', 'recruitment for DBIT students'],
    ].map(([p, t, d]) => `- [${t}](${absolute(p)}): ${d}`).join('\n')}\n- [The OSSC Journal](${BLOG_URL}): the club blog`,
    events.length ? `## Events\n\n${events.slice(0, 20).map((e) => `- [${line(e.title)}](${absolute(`/events/${encodeURIComponent(e.slug)}`)}): ${e.date.slice(0, 10)}${e.summary ? `, ${line(e.summary)}` : ''}`).join('\n')}` : '',
    `## Questions and answers\n\n${faqs.map((f) => `### ${line(f.q)}\n\n${line(f.a)}`).join('\n\n')}`,
  ].filter(Boolean).join('\n\n') + '\n';
}
