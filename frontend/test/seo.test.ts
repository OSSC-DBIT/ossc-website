import { describe, expect, it } from 'vitest';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { breadcrumbLd, buildFaqs, eventLd, faqLd, ldJson, llmsText, organizationLd, pageMeta, projectLd, teamLd } from '@/lib/seo';
import type { EventItem, Member, Project } from '@/lib/types';
import { buildTeam } from '@/lib/team';
import { projectLogo } from '@/lib/projects';
import { getTracks, trackKind } from '@/lib/tracks';
import { displayName, slugify } from '@/lib/utils';

const s = { ...FALLBACK_SETTINGS, about: 'A club.', faqs: [{ q: 'Who can join?', a: 'Any DBIT student.' }, { q: '', a: '' }] };
const event = { title: 'Git 101', slug: 'git-101', summary: '', date: '2027-02-01T10:00:00Z', location: 'Lab A-306', mode: 'hybrid', coverImage: 'javascript:alert(1)', registrationUrl: '' } as EventItem;

describe('seo', () => {
  it('always points at the public address', () => {
    expect(pageMeta({ title: 'T', description: 'D', path: '/oss' }).alternates?.canonical).toBe('https://ossc-dbit.org.in/oss');
  });
  it('keeps admin text from closing the script tag', () => {
    const out = ldJson(faqLd([{ q: '</script><script>alert(1)</script>', a: 'x' }]));
    expect(out).not.toContain('<');
    expect(JSON.parse(out).mainEntity[0].name).toContain('</script>');
  });
  it('answers what the club is, then the admin questions, without empty ones', () => {
    const faqs = buildFaqs(s, false);
    expect(faqs[0].a).toContain('Don Bosco Institute of Technology, Bangalore (DBIT)');
    expect(faqs.at(-1)?.q).toBe('Who can join?');
    expect(faqs.every((f) => f.q && f.a)).toBe(true);
  });
  it('skips links that are empty or unsafe', () => {
    expect(organizationLd(s)['@graph'][0]).toHaveProperty('sameAs', ['https://github.com/OSSC-DBIT', 'https://blog.ossc-dbit.org.in']);
    expect(eventLd(event, s.college).image).toEqual(['https://ossc-dbit.org.in/og.png']);
  });
  it('survives a malformed registration link', () => {
    expect(JSON.stringify(eventLd({ ...event, registrationUrl: 'https://[bad' }, s.college))).toContain('Git 101');
  });
  it('lists events in llms.txt', () => {
    expect(llmsText(s, buildFaqs(s, true), [event])).toContain('[Git 101](https://ossc-dbit.org.in/events/git-101): 2027-02-01');
  });
  it('describes projects with only the facts it has', () => {
    const p = { name: 'My Router', description: '', repo: 'OSSC-DBIT/router', github: null } as Project;
    expect(projectLd(p)).toMatchObject({ url: 'https://ossc-dbit.org.in/projects/my-router', codeRepository: 'https://github.com/OSSC-DBIT/router' });
    expect(projectLd(p)).not.toHaveProperty('license');
  });
  it('uses an admin image, then the known logo, then none', () => {
    const p = { name: 'openqz', repo: 'OSSC-DBIT/openqz', image: '' };
    expect(projectLogo(p)).toBe('/projects/openqz.svg');
    expect(projectLogo({ ...p, image: '/uploads/new.png' })).toBe('/uploads/new.png');
    expect(projectLogo({ name: 'routinoq', repo: 'OSSC-DBIT/routinoq', image: 'javascript:alert(1)' })).toBeUndefined();
  });
  it('starts breadcrumbs at the home page', () => {
    expect(breadcrumbLd([{ name: 'Events', url: 'https://ossc-dbit.org.in/events' }]).itemListElement.map((i) => i.position)).toEqual([1, 2]);
  });
});

describe('tracks and names', () => {
  it('gives every track an address and a picture', () => {
    const domains = ['DSA', 'Open source projects', 'AI and agents', 'Web and app development', 'Linux and systems', 'Robotics'].map((title) => ({ title, description: '', tags: [] }));
    expect(getTracks({ domains }).map((t) => t.kind)).toEqual(['dsa', 'oss', 'ai', 'web', 'linux', 'other']);
    expect(getTracks({ domains })[1].slug).toBe('open-source-projects');
    expect(trackKind('Fair monthly evaluation')).toBe('other');
    expect(slugify('  C++ & Rust! ')).toBe('c-rust');
  });
  it('shows real names instead of GitHub usernames, and keeps names an admin typed', () => {
    const gh = { login: 'asha1', name: 'ASHA RAO K', avatarUrl: '', prCount: 2, orgCount: 1 };
    const entry = { _id: '1', name: 'asha1', github: 'asha1', group: 'core', order: 1, avatar: '', role: 'Lead', linkedin: '' } as Member;
    const team = buildTeam([entry], [gh]).core;
    expect(team[0].name).toBe('Asha Rao K');
    expect(buildTeam([{ ...entry, name: 'Asha R' }], [gh]).core[0].name).toBe('Asha R');
    expect(teamLd(team).member[0].member.sameAs).toEqual(['https://github.com/asha1']);
    expect(displayName('Yashas L')).toBe('Yashas L');
  });
});
