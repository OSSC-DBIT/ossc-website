import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { SiteLink } from '@/components/site/SiteLink';
import { LegalPage } from '@/components/site/LegalPage';
import { getSettings } from '@/lib/server-api';
import { FALLBACK_SETTINGS } from '@/lib/fallback';

export const metadata: Metadata = pageMeta({
  title: 'Terms & Conditions',
  description: 'Terms for applying to and being a member of OSSC DBIT.',
  path: '/terms',
});

export default async function TermsPage() {
  const s = (await getSettings()) ?? FALLBACK_SETTINGS;
  return (
    <LegalPage title="Terms & Conditions">
      <section>
        <h2>1. Acceptance</h2>
        <p>
          By ticking the consent box and submitting an application, you agree to these terms and to the{' '}
          <SiteLink href="/privacy">Privacy Policy</SiteLink>.
        </p>
      </section>

      <section>
        <h2>2. Eligibility and selection</h2>
        <p>
          Membership is open to students of {s.college}, from every branch and year. Selection is on merit: application, a semester-wise
          screening test, an interview where required, a provisional first month, and confirmation after the first monthly evaluation.
        </p>
      </section>

      <section>
        <h2>3. Your account</h2>
        <ul>
          <li>Sign in only with your own Google, GitHub or LinkedIn accounts. One application per person in each drive.</li>
          <li>The GitHub and LinkedIn accounts you connect must be yours; they are shown to reviewers as your profiles.</li>
          <li>Provide accurate details. False information, duplicate applications or automated submissions can lead to rejection or removal.</li>
        </ul>
      </section>

      <section>
        <h2>4. Member obligations</h2>
        <ul>
          <li>
            Attend sessions{s.hours ? ` (${s.hours}` : ''}
            {s.location ? `, ${s.location})` : s.hours ? ')' : ''} and complete assigned work.
          </li>
          <li>Learn the Ubuntu/Linux baseline and route project work through Git and GitHub.</li>
          <li>
            Follow the code of conduct: respectful communication, zero tolerance for harassment or discrimination, no plagiarism, and respect
            for open-source licence terms.
          </li>
          <li>
            Every member is evaluated monthly. Persistent inactivity after a warning month leads to discontinuation; appeals go to the faculty
            coordinator.
          </li>
        </ul>
      </section>

      <section>
        <h2>5. Club projects</h2>
        <p>Club-owned projects are released under permissive open-source licences (MIT or Apache-2.0). Your public contributions remain attributed to you.</p>
      </section>

      <section>
        <h2>6. Withdrawal</h2>
        <p>You can withdraw your application at any time from the application page. Withdrawal or discontinuation has no academic consequence.</p>
      </section>

      <section>
        <h2>7. Liability and changes</h2>
        <p>
          This is a student-run website provided as is. The core team may update these terms with notice on Discord; you will be asked to
          accept the new version when you next save your application.
        </p>
      </section>
    </LegalPage>
  );
}
