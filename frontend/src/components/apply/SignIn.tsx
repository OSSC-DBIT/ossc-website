import { useRef, useState } from 'react';
import type { OAuthProvider } from '@/lib/types';
import { cn } from '@/lib/utils';
import { GithubIcon, LinkedinIcon } from '@/components/site/ui';

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09Z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z" />
    </svg>
  );
}

export const PROVIDERS: Record<OAuthProvider, { label: string; icon: React.ElementType }> = {
  google: { label: 'Google', icon: GoogleIcon },
  github: { label: 'GitHub', icon: GithubIcon },
  linkedin: { label: 'LinkedIn', icon: LinkedinIcon },
};

// Error codes from the backend's OAuth callback (/apply?error=...). Never echo the raw query value.
export const SIGNIN_ERRORS: Record<string, string> = {
  consent_required: 'Tick the box to agree to the Terms and Privacy Policy, then sign in.',
  cancelled: 'Sign-in was cancelled. Pick a provider to try again.',
  unverified_email: 'That account has no verified email address. Verify your email with the provider, or use another sign-in option.',
  state_mismatch: 'The sign-in link was opened in a different browser or tab. Start again from this page.',
  expired: 'The sign-in took too long or was already used. Please try again.',
  provider_unavailable: 'That sign-in option is not available right now.',
  token_exchange_failed: 'The provider did not accept the sign-in. Please try again.',
  provider_error: 'Could not reach the provider. Please try again in a moment.',
  invalid_request: 'Something went wrong with the sign-in. Please try again.',
  session_expired: 'Your session expired. Sign in again, then connect the account.',
  account_in_use: 'That account is already linked to a different applicant. Sign in with it to see that application, or ask the core team.',
  not_admin: 'That account does not belong to an admin. Use the account you connected, or ask another admin to add your email.',
  provider_already_linked: 'You already have an account from that provider connected. Disconnect it first to use a different one.',
};

/** Applicants tick the Terms and Privacy Policy box first; the server refuses sign-ins without it. */
export function SignInOptions({ providers, mode }: { providers: OAuthProvider[]; mode?: 'admin' }) {
  const needsConsent = !mode;
  const [agreed, setAgreed] = useState(false);
  const [reminder, setReminder] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  if (!providers.length) {
    return <p className="text-sm text-muted-foreground">Sign-in is not configured yet. Please check back soon or ask the core team on Discord.</p>;
  }
  const blocked = needsConsent && !agreed;
  return (
    <div className="flex flex-col gap-3">
      {needsConsent && (
        <div className={cn('mb-2 rounded-xl border p-4', reminder && blocked ? 'border-red-500/50' : 'border-line')}>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-muted-foreground">
            <input
              ref={box}
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              aria-describedby={reminder && blocked ? 'consent-reminder' : undefined}
              className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]"
            />
            <span>
              I agree to the{' '}
              <a href="/terms" target="_blank" className="text-brand hover:underline">
                Terms & Conditions
              </a>{' '}
              and the{' '}
              <a href="/privacy" target="_blank" className="text-brand hover:underline">
                Privacy Policy
              </a>
              .
            </span>
          </label>
          {reminder && blocked && (
            <p id="consent-reminder" role="alert" className="mt-2 text-sm text-red-300">
              Tick this box to continue.
            </p>
          )}
        </div>
      )}
      {providers.map((p) => {
        const { label, icon: Icon } = PROVIDERS[p];
        return (
          // A real navigation (not fetch): the browser follows the redirect to the provider.
          <a
            key={p}
            href={`/api/apply/oauth/${p}/start?${mode ? `mode=${mode}` : 'consent=1'}`}
            onClick={(e) => {
              if (!blocked) return;
              e.preventDefault();
              setReminder(true);
              box.current?.focus();
            }}
            className={cn('btn-ghost w-full justify-start gap-3 px-4 py-3 text-base', blocked && 'opacity-60')}
          >
            <Icon className="size-5" />
            <span className="flex-1 text-left">Continue with {label}</span>
          </a>
        );
      })}
    </div>
  );
}
