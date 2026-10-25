import type { Metadata } from 'next';
import { PageHero } from '@/components/site/ui';
import { ApplyFlow } from '@/components/apply/ApplyFlow';

export const metadata: Metadata = { title: 'Apply', description: 'Apply to join the OpenSource Students Club at DBIT.' };

export default function ApplyPage() {
  return (
    <>
      <PageHero
        eyebrow="Recruitment"
        title="Join OSSC"
        intro="One application per student, open to every branch and year. Sign in with Google, GitHub or LinkedIn, fill the form, and the decision reaches you by email."
      />
      <div className="container-x py-12">
        <ApplyFlow />
      </div>
    </>
  );
}
