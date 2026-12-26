'use client';

import { useRef, useState } from 'react';
import { CheckCircle2, Link2, Loader2, Plus, X } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import type { Application, ApplyDrive, ApplyOptions, LinkedIdentity } from '@/lib/types';
import { needsRegistrationNumber, usnExample } from '@/lib/usn';
import { cn } from '@/lib/utils';
import { PROVIDERS } from './SignIn';
import { Captcha, type CaptchaHandle, type CaptchaSolution } from './Captcha';

// Draft survives the full-page redirect to GitHub / LinkedIn and back. Session storage only,
// keyed by the signed-in email, cleared after a successful save.
const DRAFT_KEY = (email: string) => `ossc-apply-draft:${email}`;

function loadDraft(email: string) {
  try {
    const raw = typeof window !== 'undefined' ? sessionStorage.getItem(DRAFT_KEY(email)) : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveDraft(email: string, data: unknown) {
  try {
    sessionStorage.setItem(DRAFT_KEY(email), JSON.stringify(data));
  } catch {
    /* storage full or disabled: the applicant just retypes */
  }
}

export function clearDraft(email: string) {
  try {
    sessionStorage.removeItem(DRAFT_KEY(email));
  } catch {
    /* ignore */
  }
}

interface FormState {
  fullName: string;
  year: string;
  entryType: 'regular' | 'lateral';
  section: string;
  course: string;
  courseOther: string;
  usn: string;
  phone: string;
  languages: string[];
  extraLinks: { label: string; url: string }[];
  about: string;
  position: string;
  experience: string;
  consent: boolean;
}

interface Props {
  options: ApplyOptions & Pick<ApplyDrive, 'kind' | 'positions'>;
  email: string;
  initial: Application | null;
  /** Connected accounts; GitHub / LinkedIn on the application come only from these. */
  identities: LinkedIdentity[];
  /** From the sign-in provider, used only for a new application. */
  prefill?: { fullName: string };
  onSaved: (app: Application, whatsapp: string) => void;
  onCancel?: () => void;
}

export function ApplicationForm({ options, email, initial, identities, prefill, onSaved, onCancel }: Props) {
  const knownCourse = initial ? options.courses.includes(initial.course) : true;
  const [f, setF] = useState<FormState>(() => {
    const base: FormState = {
      fullName: initial?.fullName ?? prefill?.fullName ?? '',
      year: initial?.year ?? '',
      entryType: initial?.entryType ?? 'regular',
      section: initial?.section ?? '',
      course: initial ? (knownCourse ? initial.course : 'Others') : '',
      courseOther: initial && !knownCourse ? initial.course : '',
      usn: initial?.usn ?? '',
      phone: initial?.phone ?? '',
      languages: initial?.languages ?? [],
      extraLinks: initial?.extraLinks?.length ? initial.extraLinks : [],
      about: initial?.about ?? '',
      position: initial?.position ?? '',
      experience: initial?.experience ?? '',
      // Consent is given again on every save, against the current policy version.
      consent: false,
    };
    // Restore what was typed before leaving to connect GitHub / LinkedIn.
    const draft = loadDraft(email) as Partial<FormState> | null;
    return draft ? { ...base, ...draft, consent: false } : base;
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [solution, setSolution] = useState<CaptchaSolution | null>(null);
  // Honeypot: visually hidden, never filled by people. Bots that fill every field reveal themselves.
  const [website, setWebsite] = useState('');
  const captcha = useRef<CaptchaHandle>(null);
  const missingProfile = options.profileProviders.length > 0 && !identities.some((i) => options.profileProviders.includes(i.provider));

  const set = <K extends keyof typeof f>(key: K, value: (typeof f)[K]) => setF((prev) => ({ ...prev, [key]: value }));
  const core = options.kind === 'core';
  const regNo = needsRegistrationNumber(f.year, f.entryType);
  const idLabel = regNo ? 'Registration number' : 'USN';

  function toggleLanguage(lang: string) {
    setF((prev) => {
      if (lang === options.noLanguage) return { ...prev, languages: prev.languages.includes(lang) ? [] : [lang] };
      const without = prev.languages.filter((l) => l !== options.noLanguage);
      if (without.includes(lang)) return { ...prev, languages: without.filter((l) => l !== lang) };
      if (without.length >= options.maxLanguages) return prev;
      return { ...prev, languages: [...without, lang] };
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    try {
      const res = await api<{ application: Application; whatsapp: string }>('/apply', { method: 'POST', json: { ...f, kind: options.kind, captcha: solution, website } });
      clearDraft(email);
      onSaved(res.application, res.whatsapp);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.fields) setErrors(err.fields);
      } else setError('Could not submit. Check your connection and try again.');
      // Captcha solutions are single use: the server consumed it, so solve a fresh one.
      if (solution) captcha.current?.reset();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  }

  const err = (k: string) =>
    errors[k] ? (
      <p id={`${k}-error`} className="mt-1.5 text-xs text-red-300">
        {errors[k]}
      </p>
    ) : null;
  const aria = (k: string) => (errors[k] ? { 'aria-invalid': true, 'aria-describedby': `${k}-error` } : {});

  return (
    <form onSubmit={submit} className="card relative space-y-8 p-6 sm:p-8" noValidate>
      <div>
        <h2 className="text-xl font-semibold">{initial ? 'Edit your application' : core ? 'Core team application' : 'Application form'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Applying as <span className="text-ink">{email}</span>. Fields marked * are required.
        </p>
        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}
      </div>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-lg font-semibold">About you</legend>
        <div className="sm:col-span-2">
          <label htmlFor="fullName" className="label">
            Full name *
          </label>
          <input id="fullName" className="input" autoComplete="name" value={f.fullName} onChange={(e) => set('fullName', e.target.value)} {...aria('fullName')} />
          {err('fullName')}
        </div>
        <div>
          <label htmlFor="phone" className="label">
            Mobile number *
          </label>
          <input id="phone" className="input" inputMode="tel" autoComplete="tel" placeholder="98765 43210" value={f.phone} onChange={(e) => set('phone', e.target.value)} {...aria('phone')} />
          {err('phone')}
        </div>
        <div>
          <label htmlFor="year" className="label">
            Academic year *
          </label>
          <select id="year" className="input" value={f.year} onChange={(e) => set('year', e.target.value)} {...aria('year')}>
            <option value="">Select</option>
            {options.years.map((y) => (
              <option key={y} value={y}>
                {y} year
              </option>
            ))}
          </select>
          {err('year')}
        </div>
        {f.year && f.year !== '1st' && (
          <div className="sm:col-span-2">
            <span className="label">How did you join? *</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Entry type">
              {[
                ['regular', 'Regular (1st year admission)'],
                ['lateral', 'Diploma lateral entry'],
              ].map(([v, l]) => (
                <label key={v} className={cn('chip cursor-pointer px-3 py-1.5 text-sm', f.entryType === v && 'border-brand/50 text-brand')}>
                  <input type="radio" name="entryType" className="sr-only" checked={f.entryType === v} onChange={() => set('entryType', v as 'regular' | 'lateral')} />
                  {l}
                </label>
              ))}
            </div>
          </div>
        )}
        <div>
          <label htmlFor="course" className="label">
            Branch *
          </label>
          <select id="course" className="input" value={f.course} onChange={(e) => set('course', e.target.value)} {...aria('course')}>
            <option value="">Select</option>
            {options.courses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          {err('course')}
        </div>
        <div>
          <label htmlFor="section" className="label">
            Section *
          </label>
          <input id="section" className="input uppercase" maxLength={5} value={f.section} onChange={(e) => set('section', e.target.value)} {...aria('section')} />
          {err('section')}
        </div>
        {f.course === 'Others' && (
          <div className="sm:col-span-2">
            <label htmlFor="courseOther" className="label">
              Your branch *
            </label>
            <input id="courseOther" className="input" maxLength={80} value={f.courseOther} onChange={(e) => set('courseOther', e.target.value)} {...aria('courseOther')} />
            {err('courseOther')}
          </div>
        )}
        <div className="sm:col-span-2">
          <label htmlFor="usn" className="label">
            {idLabel} *
          </label>
          <input
            id="usn"
            className="input font-mono uppercase"
            value={f.usn}
            onChange={(e) => set('usn', e.target.value)}
            placeholder={regNo ? 'College registration number' : usnExample(f.year, f.course, f.entryType, options.usn.branchCodes, options.usn.collegeCode)}
            aria-describedby={errors.usn ? 'usn-error' : 'usn-hint'}
            aria-invalid={errors.usn ? true : undefined}
          />
          {errors.usn ? (
            err('usn')
          ) : (
            <p id="usn-hint" className="mt-1.5 text-xs text-faint">
              {regNo
                ? 'Your USN is allotted later, so give the registration number from your college ID.'
                : `10 characters, like ${usnExample(f.year, f.course, f.entryType, options.usn.branchCodes, options.usn.collegeCode)}.`}
            </p>
          )}
        </div>
      </fieldset>

      {f.year === '1st' && (
        <fieldset>
          <legend className="mb-2 text-lg font-semibold">Languages you know *</legend>
          <p className="mb-3 text-sm text-muted-foreground">Pick up to {options.maxLanguages}, or &quot;{options.noLanguage}&quot; if you have not started yet. That is fine.</p>
          <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
            {options.languages.map((l) => {
              const on = f.languages.includes(l);
              return (
                <button
                  key={l}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleLanguage(l)}
                  className={cn('chip px-3 py-1 text-sm transition-colors', on ? 'border-brand/60 bg-brand/15 text-brand' : 'hover:text-ink')}
                >
                  {l}
                </button>
              );
            })}
          </div>
          {err('languages')}
        </fieldset>
      )}

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-2 text-lg font-semibold">Profiles</legend>
        <p className="text-sm text-muted-foreground sm:col-span-2">
          GitHub and LinkedIn come from your connected accounts, so reviewers see verified profiles.
          {options.profileProviders.length > 0 && ' At least one is required.'}
        </p>
        {options.profileProviders.map((p) => {
          const id = identities.find((i) => i.provider === p);
          const { label, icon: Icon } = PROVIDERS[p];
          return (
            <div key={p} className={cn('flex items-center gap-3 rounded-xl border px-4 py-3', id ? 'border-line-strong bg-bg' : 'border-dashed border-line')}>
              <Icon className="size-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{label}</p>
                <p className="truncate text-xs text-faint">
                  {id ? (p === 'github' ? `github.com/${id.login}` : `${id.name || 'Connected'}${id.email ? ` (${id.email})` : ''}`) : 'Not connected'}
                </p>
              </div>
              {id ? (
                <CheckCircle2 className="size-4 text-green-400" aria-label="Connected" />
              ) : (
                <a
                  href={`/api/apply/oauth/${p}/start?mode=connect`}
                  onClick={() => saveDraft(email, { ...f, consent: false })}
                  className="btn-ghost px-3 py-1.5 text-xs"
                >
                  <Link2 className="size-3.5" aria-hidden="true" /> Connect
                </a>
              )}
            </div>
          );
        })}
        {errors.profiles && <p className="text-xs text-red-300 sm:col-span-2">{errors.profiles}</p>}
        <div className="space-y-2 sm:col-span-2">
          <span className="label">Other profiles (LeetCode, Codeforces, portfolio...)</span>
          {f.extraLinks.map((link, i) => (
            <div key={i} className="flex gap-2">
              <select
                aria-label="Profile type"
                className="input w-40 shrink-0"
                value={link.label}
                onChange={(e) => set('extraLinks', f.extraLinks.map((l, j) => (j === i ? { ...l, label: e.target.value } : l)))}
              >
                {options.extraLabels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              <input
                aria-label="Profile URL"
                className="input"
                placeholder="https://"
                value={link.url}
                onChange={(e) => set('extraLinks', f.extraLinks.map((l, j) => (j === i ? { ...l, url: e.target.value } : l)))}
              />
              <button type="button" className="rounded-lg px-2 text-faint hover:text-ink" aria-label="Remove link" onClick={() => set('extraLinks', f.extraLinks.filter((_, j) => j !== i))}>
                <X className="size-4" />
              </button>
            </div>
          ))}
          {f.extraLinks.length < 3 && (
            <button type="button" className="inline-flex items-center gap-1 text-sm text-brand" onClick={() => set('extraLinks', [...f.extraLinks, { label: options.extraLabels[0], url: '' }])}>
              <Plus className="size-4" aria-hidden="true" /> Add a link
            </button>
          )}
          {err('extraLinks')}
        </div>
      </fieldset>

      {core && (
        <fieldset className="grid gap-5">
          <legend className="mb-4 text-lg font-semibold">Core team</legend>
          <div>
            <label htmlFor="position" className="label">
              Position *
            </label>
            <select id="position" className="input" value={f.position} onChange={(e) => set('position', e.target.value)} {...aria('position')}>
              <option value="">Select</option>
              {options.positions.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            {err('position')}
          </div>
          <div>
            <label htmlFor="experience" className="label">
              What have you done for this? *
            </label>
            <textarea
              id="experience"
              rows={4}
              maxLength={1000}
              className="input resize-y"
              placeholder="Projects, pull requests, events you ran, people you mentored."
              value={f.experience}
              onChange={(e) => set('experience', e.target.value)}
              {...aria('experience')}
            />
            <p className="mt-1.5 text-right text-xs text-faint">{f.experience.trim().length}/1000 (min 20)</p>
            {err('experience')}
          </div>
        </fieldset>
      )}

      <div>
        <label htmlFor="about" className="label">
          {core ? 'Why do you want this position? *' : 'Why do you want to join? *'}
        </label>
        <textarea
          id="about"
          rows={5}
          maxLength={1000}
          className="input resize-y"
          placeholder="What you have built or want to build, what you want to learn, how much time you can give."
          value={f.about}
          onChange={(e) => set('about', e.target.value)}
          {...aria('about')}
        />
        <p className="mt-1.5 text-right text-xs text-faint">{f.about.trim().length}/1000 (min 20)</p>
        {err('about')}
      </div>

      <div>
        <label className="flex items-start gap-3 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-[var(--color-brand)]"
            checked={f.consent}
            onChange={(e) => set('consent', e.target.checked)}
            aria-describedby={errors.consent ? 'consent-error' : undefined}
          />
          <span>
            I have read and agree to the{' '}
            <a href="/privacy" target="_blank" className="text-brand underline-offset-2 hover:underline">
              Privacy Policy
            </a>{' '}
            and{' '}
            <a href="/terms" target="_blank" className="text-brand underline-offset-2 hover:underline">
              Terms &amp; Conditions
            </a>
            , and confirm these details are correct. *
          </span>
        </label>
        {err('consent')}
      </div>

      <div>
        <Captcha ref={captcha} onSolved={setSolution} />
        {err('captcha')}
      </div>
      <div aria-hidden="true" className="absolute -left-[10000px] h-px w-px overflow-hidden">
        <label htmlFor="website">Leave this field empty</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <button className="btn-primary px-6 py-3" disabled={busy || !f.consent || missingProfile || !solution}>
          {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
          {initial ? 'Save changes' : 'Submit application'}
        </button>
        {onCancel && (
          <button type="button" className="btn-ghost px-6 py-3" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
