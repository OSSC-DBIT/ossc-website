import type { Metadata } from 'next';
import { pageMeta } from '@/lib/seo';
import { SiteLink } from '@/components/site/SiteLink';
import { LegalPage } from '@/components/site/LegalPage';
import { getSettings } from '@/lib/server-api';
import { FALLBACK_SETTINGS } from '@/lib/fallback';
import { safeHref } from '@/lib/utils';

export const metadata: Metadata = pageMeta({
  title: 'Privacy Policy',
  description: 'How OSSC DBIT handles applicant and member data.',
  path: '/privacy',
});

export default async function PrivacyPage() {
  const s = (await getSettings()) ?? FALLBACK_SETTINGS;
  const discord = safeHref(s.links.discord);
  return (
    <LegalPage title="Privacy Policy">
      <section>
        <h2>1. Who we are</h2>
        <p>
          This website is run by the {s.shortName} core team at {s.college} ({s.department}). For privacy questions, contact the core team
          {discord ? (
            <>
              {' '}
              on <a href={discord} target="_blank" rel="noreferrer">Discord</a>
            </>
          ) : null}
          {s.email ? (
            <>
              {' '}
              or at <a href={`mailto:${s.email}`}>{s.email}</a>
            </>
          ) : null}
          .
        </p>
      </section>

      <section>
        <h2>2. Data we collect</h2>
        <ul>
          <li>
            <strong>Sign-in:</strong> when you sign in or connect an account with Google, GitHub or LinkedIn, we receive your name, your
            verified email address and the provider&apos;s account id. From GitHub we also receive your username and public profile link. We
            never receive or store your passwords.
          </li>
          <li>
            <strong>Application:</strong> full name, academic year and entry type, section, branch, USN or registration number, mobile
            number, programming languages (first years), optional coding-profile links, your statement, and the GitHub and LinkedIn accounts
            you connected. For core team drives, also the position you apply for and what you have done.
          </li>
          <li>
            <strong>Consent:</strong> the date and version of this policy and the Terms when you accepted them, at sign-in and with each application.
          </li>
          <li>
            <strong>Technical:</strong> session cookies needed to keep you signed in, and short-lived request counters (by IP address) used
            to block abuse.
          </li>
        </ul>
      </section>

      <section>
        <h2>3. How we use it</h2>
        <ul>
          <li>To identify you, link your accounts to your applications, and prevent duplicate or automated applications.</li>
          <li>To review your application for the recruitment drive and email you the decision.</li>
          <li>To email you about recruitment and club activities. We keep a record of these emails for a year.</li>
          <li>To run the admin panel used by the core team (application review, status updates, CSV export).</li>
        </ul>
        <p className="mt-3">We do not sell personal data and do not use it for advertising.</p>
      </section>

      <section>
        <h2>4. Where it is stored and who processes it</h2>
        <p>
          Data is stored in a MongoDB database and a Redis cache on a server operated by the club. Google, GitHub and LinkedIn handle
          sign-in under their own privacy policies. The application form&apos;s anti-bot check runs on our own server: your browser solves a short
          computation, and nothing is sent to a third party. Emails are sent through the club&apos;s email provider.
          {' '}While the site is temporarily served through ngrok, traffic passes through ngrok&apos;s network.
        </p>
      </section>

      <section>
        <h2>5. Retention and deletion</h2>
        <p>
          Applications from past recruitment drives are kept as club records until the core team deletes them or you do. You can delete each of
          yours at any time from <SiteLink href="/apply">your application page</SiteLink>. If the current drive already decided your application, we keep
          only the outcome and the drive with your sign-in record, so that one drive has one decision. Statistics about a drive, such as the
          number of applicants per branch, are kept without names. You can also disconnect linked accounts there.
        </p>
        <p className="mt-3">
          If the core team blocks someone from applying, for example for false information, we keep their name, email addresses, USN, mobile
          number, linked account ids and the reason until the block is removed, even if their other data is deleted.
        </p>
      </section>

      <section>
        <h2>6. Your rights</h2>
        <p>
          You can access, correct or delete your data through the application page, or by contacting the core team. Only the core team
          members who run recruitment can see applications.
        </p>
      </section>

      <section>
        <h2>7. Changes</h2>
        <p>Material changes are announced on Discord before they take effect, and you will be asked to accept them again when you next sign in.</p>
      </section>
    </LegalPage>
  );
}
