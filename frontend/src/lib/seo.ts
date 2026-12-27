import type { Metadata } from 'next';
import type { EventItem, Project, SiteSettings } from './types';
import type { TeamMember } from './team';
import { getTracks } from './tracks';
import { BLOG_URL, safeHref, slugify } from './utils';

/** The one public address. Staging and local copies point search engines here too. */
export const SITE_URL = 'https://ossc-dbit.org.in';
const ORG_ID = `${SITE_URL}/#organization`;
const DEFAULT_IMAGE = '/og.png';

/** Full address of a path or link. Links typed by admins may be malformed: those give the home page. */
export function absolute(path: string) {
  return (URL.canParse(path, SITE_URL) ? new URL(path, SITE_URL) : new URL(SITE_URL)).toString();
}

/** Title, description, canonical address and link previews for one public page. */
export function pageMeta({ title, description, path, image }: { title: string; description: string; path: string; image?: string }): Metadata {
  const own = safeHref(image);
  const images = [own ? { url: absolute(own), alt: title } : { url: absolute(DEFAULT_IMAGE), width: 1200, height: 630, alt: 'OSSC, the open source students club at DBIT Bangalore' }];
  return {
    title,
    description,
    alternates: { canonical: absolute(path) },
    openGraph: { type: 'website', siteName: 'OSSC DBIT', locale: 'en_IN', title, description, url: absolute(path), images },
    twitter: { card: 'summary_large_image', title, description, images },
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

export function breadcrumbLd(trail: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'OSSC DBIT', url: `${SITE_URL}/` }, ...trail].map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
  };
}

export function projectLd(p: Project) {
  const repo = p.github?.url || (p.repo ? `https://github.com/${p.repo}` : '');
  const description = p.description || p.github?.description;
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareSourceCode',
    name: p.name,
    url: absolute(`/projects/${slugify(p.name)}`),
    ...(description && { description }),
    ...(repo && { codeRepository: repo }),
    ...(p.github?.language && { programmingLanguage: p.github.language }),
    ...(p.github?.license && { license: `https://spdx.org/licenses/${p.github.license}.html` }),
    ...(p.github?.topics.length && { keywords: p.github.topics.join(', ') }),
    author: { '@id': ORG_ID, '@type': 'Organization', name: 'OSSC DBIT', url: `${SITE_URL}/` },
  };
}

/** The club with the people who run it, for the members page. */
export function teamLd(people: TeamMember[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORG_ID,
    name: 'OSSC DBIT',
    url: `${SITE_URL}/`,
    member: people.map((m) => ({
      '@type': 'OrganizationRole',
      ...(m.role && { roleName: m.role }),
      member: {
        '@type': 'Person',
        name: m.name,
        ...((m.github || safeHref(m.linkedin)) && { sameAs: [m.github && `https://github.com/${m.github}`, safeHref(m.linkedin)].filter(Boolean) }),
      },
    })),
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
    eventStatus: 'https://schema.org/EventScheduled',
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
export function llmsText(s: SiteSettings, faqs: Faq[], events: EventItem[], projects: Project[] = []) {
  const line = (t: string) => t.replace(/\s+/g, ' ').trim();
  return [
    `# ${s.shortName} DBIT: ${s.name}`,
    `> ${line(`${s.shortName} is the ${s.name} at ${s.college}. ${s.heroSubtitle}`)}`,
    [s.about, s.mission && `Mission: ${s.mission}`, s.department && `Department: ${s.department}`].filter(Boolean).map((t) => line(t as string)).join('\n\n'),
    s.domains.length ? `## What the club works on\n\n${getTracks(s).map((d) => `- [${line(d.title)}](${absolute(`/tracks/${d.slug}`)}): ${line(d.description)}`).join('\n')}` : '',
    `## Pages\n\n${[
      ['/', 'Home', 'about the club, achievements, core team and FAQ'],
      ['/oss', 'Open source', 'merged pull requests by members, and club projects'],
      ['/events', 'Events', 'workshops, talks, contests and hackathons'],
      ['/members', 'Members', 'faculty leads, core team and members'],
      ['/apply', 'Apply', 'recruitment for DBIT students'],
    ].map(([p, t, d]) => `- [${t}](${absolute(p)}): ${d}`).join('\n')}\n- [The OSSC Journal](${BLOG_URL}): the club blog`,
    projects.length ? `## Club projects\n\n${projects.map((p) => `- [${line(p.name)}](${absolute(`/projects/${slugify(p.name)}`)}): ${line(p.description || p.github?.description || 'A club project')}`).join('\n')}` : '',
    s.location && `## Where and when\n\n${line([s.location, s.hours].filter(Boolean).join(', '))}, ${line(s.college)}`,
    events.length ? `## Events\n\n${events.slice(0, 20).map((e) => `- [${line(e.title)}](${absolute(`/events/${encodeURIComponent(e.slug)}`)}): ${e.date.slice(0, 10)}${e.summary ? `, ${line(e.summary)}` : ''}`).join('\n')}` : '',
    `## Questions and answers\n\n${faqs.map((f) => `### ${line(f.q)}\n\n${line(f.a)}`).join('\n\n')}`,
  ].filter(Boolean).join('\n\n') + '\n';
}
