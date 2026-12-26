'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, LogOut, PencilLine, ShieldCheck, Trash2 } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import type { Application, ApplicantSession, ApplyOptions, DriveKind, OAuthProvider } from '@/lib/types';
import { cn, formatDateTime, safeHref } from '@/lib/utils';
import { ApplicationForm } from './ApplicationForm';
import { ConnectedAccounts } from './ConnectedAccounts';
import { PROVIDERS, SIGNIN_ERRORS, SignInOptions } from './SignIn';

type Step = 'loading' | 'signin' | 'status' | 'form' | 'done';

export const STATUS_LABEL: Record<Application['status'], string> = {
  pending: 'Submitted',
  under_review: 'Under review',
  shortlisted: 'Accepted for the test',
  accepted: 'Selected',
  rejected: 'Not selected this drive',
};

// Survives the round trip to the sign-in provider.
const KIND_KEY = 'ossc-apply-kind';
const asKind = (v: string | null): DriveKind | undefined => (v === 'members' || v === 'core' ? v : undefined);

export function ApplyFlow() {
  const [kind, setKind] = useState<DriveKind | null>(null);
  const [options, setOptions] = useState<ApplyOptions | null>(null);
  const [step, setStep] = useState<Step>('loading');
  const [session, setSession] = useState<ApplicantSession | null>(null);
  const [application, setApplication] = useState<Application | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const email = session?.email ?? '';

  const loadMine = useCallback(async (wanted?: DriveKind) => {
    try {
      const res = await api<ApplicantSession>(`/apply/mine${wanted ? `?kind=${wanted}` : ''}`);
      setKind(res.kind);
      setSession(res);
      setApplication(res.application);
      setStep(res.application ? 'status' : 'form');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) setStep('signin');
      else setError('Could not reach the server. Try again shortly.');
    }
  }, []);

  useEffect(() => {
    // The OAuth callback returns here with ?error=<code>, ?linked=<provider> or ?connected=<provider>.
    const params = new URLSearchParams(window.location.search);
    const code = params.get('error');
    const linked = params.get('linked') ?? params.get('connected');
    if (code) setError(SIGNIN_ERRORS[code] ?? SIGNIN_ERRORS.invalid_request);
    if (linked && linked in PROVIDERS) {
      const label = PROVIDERS[linked as OAuthProvider].label;
      setNotice(
        params.has('linked')
          ? `Your ${label} account has the same verified email, so it is now linked to your existing application.`
          : `${label} connected.`,
      );
    }
    const asked = asKind(params.get('kind')) ?? asKind(sessionStorage.getItem(KIND_KEY));
    if (code || linked) window.history.replaceState(null, '', window.location.pathname);
    api<ApplyOptions>('/apply/options')
      .then((o) => {
        setOptions(o);
        // A link or an earlier choice may name a drive that has ended since.
        const wanted = o.drives.some((d) => d.kind === asked) ? asked : undefined;
        if (wanted) sessionStorage.setItem(KIND_KEY, wanted);
        else sessionStorage.removeItem(KIND_KEY);
        setKind(wanted ?? o.drives.find((d) => d.window.open)?.kind ?? 'members');
        return loadMine(wanted);
      })
      .catch(() => setError('Could not load the application form. Try again shortly.'));
  }, [loadMine]);

  async function choose(next: DriveKind) {
    if (next === kind) return;
    sessionStorage.setItem(KIND_KEY, next);
    setKind(next);
    setError('');
    setNotice('');
    if (step === 'signin') return;
    setApplication(null);
    setStep('loading');
    await loadMine(next);
  }

  async function signOut() {
    await api('/apply/logout', { method: 'POST' }).catch(() => {});
    setApplication(null);
    setSession(null);
    setStep('signin');
  }

  async function removePast(id: string, drive: string) {
    if (!confirm(`Delete your application from ${drive || 'an earlier drive'}? This cannot be undone.`)) return;
    try {
      await api(`/apply/mine/${id}`, { method: 'DELETE' });
      setSession((s) => s && { ...s, past: s.past.filter((a) => a._id !== id) });
      setNotice('The earlier application was deleted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete it');
    }
  }

  async function withdraw() {
    const warning = decided ? ' It was already decided, so you cannot apply again in this drive.' : '';
    if (!confirm(`Withdraw your application? This deletes it permanently.${warning}`)) return;
    setBusy(true);
    try {
      await api(`/apply/mine?kind=${kind}`, { method: 'DELETE' });
      setApplication(null);
      await loadMine(kind ?? undefined);
      setNotice('Your application was withdrawn.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not withdraw');
    } finally {
      setBusy(false);
    }
  }

  const slot = options?.drives.find((d) => d.kind === kind);
  const win = slot?.window;
  const core = kind === 'core';
  // Drives to choose from: the open ones, and those this person already applied in.
  const choices = options?.drives.filter((d) => d.window.open || session?.applied.includes(d.kind)) ?? [];
  const statusText = (a: Pick<Application, 'status' | 'kind'>) => (a.status === 'shortlisted' && a.kind === 'core' ? 'Accepted for the interview' : STATUS_LABEL[a.status]);
  const decided = application && ['shortlisted', 'accepted', 'rejected'].includes(application.status);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        {choices.length > 1 && step !== 'loading' && (
          <div role="group" aria-label="What are you applying for?" className="mb-6 grid gap-3 sm:grid-cols-2">
            {choices.map((d) => (
              <button
                key={d.kind}
                type="button"
                aria-pressed={d.kind === kind}
                onClick={() => choose(d.kind)}
                className={cn('rounded-xl border p-4 text-left transition-colors', d.kind === kind ? 'border-brand/60 bg-brand/10' : 'border-line hover:border-line-strong')}
              >
                <span className="flex items-center justify-between gap-2 font-medium">
                  {d.kind === 'core' ? 'Core team' : 'Join the club'}
                  {session?.applied.includes(d.kind) && <span className="chip">Applied</span>}
                </span>
                <span className="mt-1 block text-sm text-muted-foreground">
                  {d.kind === 'core' ? 'Take a position and help run the club.' : 'Become a member, from any branch or year.'}
                </span>
              </button>
            ))}
          </div>
        )}
        {win && !win.open && step !== 'status' && (
          <div className="card mb-6 border-brand/30 p-5">
            <p className="font-medium">Applications are closed</p>
            <p className="mt-1 text-sm text-muted-foreground">{win.message}</p>
            <p className="mt-2 text-sm text-faint">Already applied? Sign in to see your application.</p>
          </div>
        )}
        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="mb-6 rounded-xl border border-line-strong bg-elevated px-4 py-3 text-sm text-muted-foreground">
            {notice}
          </div>
        )}

        {step === 'loading' && (
          <div className="card flex items-center gap-3 p-8 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
          </div>
        )}

        {step === 'signin' && (
          <div className="card max-w-lg p-6 sm:p-8">
            <ShieldCheck className="size-6 text-brand" aria-hidden="true" />
            <h2 className="mt-4 text-xl font-semibold">Sign in to apply</h2>
            <p className="mt-1 mb-6 text-sm text-muted-foreground">
              Use any of these. We only read your name and verified email. Sign in the same way later to check or edit your application.
            </p>
            {options ? (
              <SignInOptions providers={options.providers} />
            ) : (
              <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Loading sign-in options" />
            )}
            <p className="mt-6 text-xs text-faint">
              One application per person and drive. Accounts with the same verified email are linked automatically, and you can connect GitHub or LinkedIn after signing in.
            </p>
          </div>
        )}

        {step === 'status' && application && (
          <div className="card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm text-faint">Your application</p>
                <h2 className="mt-1 text-2xl font-semibold">{application.fullName}</h2>
                <p className="text-sm text-muted-foreground">
                  {application.position && `${application.position} - `}
                  {application.year} year - {application.course} - Section {application.section} - {application.usn}
                </p>
              </div>
              <span
                className={cn(
                  'chip py-1 text-sm',
                  application.status === 'shortlisted' && 'border-sky-500/40 text-sky-300',
                  application.status === 'accepted' && 'border-green-500/40 text-green-300',
                  application.status === 'rejected' && 'border-red-500/30 text-red-300',
                  !decided && 'border-brand/30 text-brand',
                )}
              >
                {statusText(application)}
              </span>
            </div>
            <p className="mt-4 text-sm text-faint">
              Submitted {formatDateTime(application.createdAt)}
              {application.updatedAt !== application.createdAt && `, last edited ${formatDateTime(application.updatedAt)}`}.
            </p>
            {application.status === 'shortlisted' && (
              <div className="mt-4 rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 text-sm">
                <p className="font-medium">{application.kind === 'core' ? 'You are invited to the interview.' : 'You can write the screening test.'}</p>
                <p className="mt-1 text-muted-foreground">
                  {application.test?.date ? [application.test.date, application.test.time, application.test.venue].filter(Boolean).join(', ') : 'The date will be announced.'}
                </p>
              </div>
            )}
            {decided ? (
              <p className="mt-4 text-sm text-muted-foreground">{application.emailed
                  ? 'A decision has been made and emailed to you.'
                  : 'A decision has been made. If you have not received an email about it, contact the core team.'}{' '}
                The application can no longer be edited.
              </p>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">You can edit until a reviewer makes a decision. The decision reaches you by email.</p>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              {!session?.locked && !session?.blocked && win?.open && (
                <button className="btn-primary" onClick={() => setStep('form')}>
                  <PencilLine className="size-4" aria-hidden="true" /> Edit application
                </button>
              )}
              <button className="btn-danger" onClick={withdraw} disabled={busy}>
                <Trash2 className="size-4" aria-hidden="true" /> Withdraw
              </button>
            </div>
          </div>
        )}

        {step === 'form' && options && slot && (
          session?.blocked ? (
            <div className="card p-6 text-sm text-muted-foreground">You cannot apply at the moment. Contact the core team if you think this is a mistake.</div>
          ) : session?.locked === 'accepted' ? (
            <div className="card p-6 text-sm text-muted-foreground">You were already selected{core ? ' in this drive' : ''}, so there is no need to apply again.</div>
          ) : session?.locked ? (
            <div className="card p-6 text-sm text-muted-foreground">
              Your application in this drive was already decided, so you cannot submit another one. You can apply again in the next drive.
            </div>
          ) : win?.open ? (
            <ApplicationForm
              key={slot.kind}
              options={{ ...options, kind: slot.kind, positions: slot.positions }}
              email={email}
              initial={application}
              identities={session?.identities ?? []}
              prefill={{ fullName: session?.name ?? '' }}
              onCancel={application ? () => setStep('status') : undefined}
              onSaved={(app, link) => {
                setApplication(app);
                setSession((prev) => prev && { ...prev, applied: [...new Set([...prev.applied, slot.kind])] });
                setWhatsapp(link);
                setNotice('');
                setStep('done');
              }}
            />
          ) : (
            <div className="card p-6 text-sm text-muted-foreground">You have no application on file, and the form opens with the next drive.</div>
          )
        )}

        {(step === 'form' || step === 'status') && session && session.past.length > 0 && (
          <section className="card mt-6 p-6">
            <h2 className="font-semibold">Earlier applications</h2>
            <ul className="mt-3 divide-y divide-line text-sm">
              {session.past.map((a) => (
                <li key={a._id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate">{a.drive || 'Earlier drive'}</span>
                    <span className="text-xs text-faint">
                      {a.status === 'rejected' ? 'Not selected' : a.status === 'accepted' ? 'Selected' : a.status === 'shortlisted' ? 'Accepted for the test' : 'Not decided'}, submitted {formatDateTime(a.createdAt)}
                    </span>
                  </span>
                  <button onClick={() => removePast(a._id, a.drive)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label={`Delete the application from ${a.drive || 'an earlier drive'}`}>
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {step === 'done' && (
          <div className="card p-8 text-center">
            <CheckCircle2 className="mx-auto size-10 text-brand" aria-hidden="true" />
            <h2 className="mt-4 text-2xl font-semibold">Application saved</h2>
            <p className="mx-auto mt-2 max-w-md text-muted-foreground">
              Join the WhatsApp group for announcements about the {core ? 'interviews' : 'screening test'}. The decision reaches you by email.
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
              {safeHref(whatsapp || options?.whatsapp) && (
                <a href={safeHref(whatsapp || options?.whatsapp)} target="_blank" rel="noreferrer" className="btn-primary">
                  Join the WhatsApp group
                </a>
              )}
              <button className="btn-ghost" onClick={() => setStep('status')}>
                View my application
              </button>
            </div>
          </div>
        )}
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        {email && step !== 'signin' && step !== 'loading' && session && (
          <>
            <div className="card flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-xs text-faint">Signed in as</p>
                <p className="truncate text-sm">{email}</p>
              </div>
              <button onClick={signOut} className="rounded-lg p-2 text-faint hover:bg-white/5 hover:text-ink" aria-label="Sign out">
                <LogOut className="size-4" />
              </button>
            </div>
            {options && (
              <ConnectedAccounts
                session={session}
                providers={options.providers}
                profileProviders={options.profileProviders}
                onChange={setSession}
                onError={setError}
              />
            )}
          </>
        )}
        <div className="card p-5">
          <p className="text-sm font-medium">How selection works</p>
          <ol className="mt-3 space-y-3 text-sm text-muted-foreground">
            {(core
              ? [
                  'Sign in with Google, GitHub or LinkedIn, pick a position and submit the form.',
                  'The core team and faculty leads review what you have done.',
                  'Shortlisted people get an email with the interview date.',
                  'The result reaches you by email.',
                ]
              : [
              'Sign in with Google, GitHub or LinkedIn and submit the form.',
              'Screening test: programming fundamentals for 1st-3rd sem, DSA, DBMS and networks for 5th-7th sem.',
              'Short interview where required.',
              'Provisional first month: Ubuntu, Git and your first PR.',
              'Confirmed on merit after the first monthly evaluation.',
            ]).map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand/15 text-[11px] font-semibold text-brand">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>
          {win?.open && win.closesAt && (
            <p className="mt-4 border-t border-line pt-4 text-sm text-muted-foreground">
              Closes <span className="text-ink">{formatDateTime(win.closesAt)} IST</span>
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
