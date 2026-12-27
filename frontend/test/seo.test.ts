import { describe, expect, it } from 'vitest';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { buildFaqs, eventLd, faqLd, ldJson, llmsText, organizationLd, pageMeta } from '@/lib/seo';
import type { EventItem } from '@/lib/types';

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
    expect(eventLd(event, s.college).image).toEqual(['https://ossc-dbit.org.in/banner.jpg']);
  });
  it('survives a malformed registration link', () => {
    expect(JSON.stringify(eventLd({ ...event, registrationUrl: 'https://[bad' }, s.college))).toContain('Git 101');
  });
  it('lists events in llms.txt', () => {
    expect(llmsText(s, buildFaqs(s, true), [event])).toContain('[Git 101](https://ossc-dbit.org.in/events/git-101): 2027-02-01');
  });
});
