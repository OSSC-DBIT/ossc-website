import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { PageHero } from '@/components/site/ui';
import { ApplyFlow } from '@/components/apply/ApplyFlow';
import { getSettings } from '@/lib/server-api';

export const metadata: Metadata = pageMeta({
  title: 'Join the open source club at DBIT',
  description: 'Apply to OSSC, the OpenSource Students Club at Don Bosco Institute of Technology (DBIT), Bangalore. Recruitment drives, how to apply and application status.',
  path: '/apply',
});

export default async function ApplyPage() {
  const core = (await getSettings())?.recruitment.kind === 'core';
  return (
    <>
      <PageHero
        eyebrow="Recruitment"
        title={core ? 'Join the core team' : 'Join OSSC'}
        intro={core ? 'Applications for core team positions. Club members and other DBIT students can apply. Sign in with Google, GitHub or LinkedIn, pick a position, and the decision reaches you by email.' : 'One application per student, open to every branch and year. Sign in with Google, GitHub or LinkedIn, fill the form, and the decision reaches you by email.'}
      />
      <div className="container-x py-12">
        <ApplyFlow />
      </div>
    </>
  );
}
