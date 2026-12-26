'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Loader2, Send } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { driveLabel, driveParam, useDrives } from '@/lib/drives';
import type { ApplicationStatus } from '@/lib/types';
import { cn, formatDateTime } from '@/lib/utils';
import { PageTitle } from '@/components/admin/AdminShell';
import { Field, Modal, useToast } from '@/components/admin/ui';

type AudienceType = 'applicants' | 'not_applied' | 'admins' | 'emails';

interface MailItem {
  _id: string;
  subject: string;
  audience: string;
  by: string;
  status: 'sending' | 'done' | 'stopped';
  total: number;
  sent: number;
  failed: number;
  createdAt: string;
}

interface MailDetail extends Omit<MailItem, 'total' | 'sent' | 'failed'> {
  body: string;
  recipients: { email: string; name: string; status: 'queued' | 'sending' | 'sent' | 'failed'; error?: string }[];
}

const STATUSES: { value: ApplicationStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'under_review', label: 'Under review' },
  { value: 'shortlisted', label: 'Accepted (test)' },
  { value: 'accepted', label: 'Selected' },
  { value: 'rejected', label: 'Rejected' },
];
const MAIL_STATE = { sending: 'Sending', done: 'Finished', stopped: 'Stopped' };
const EMPTY = { subject: '', body: '', label: '', url: '' };

export default function MailAdmin() {
  const drives = useDrives();
  const [f, setF] = useState(EMPTY);
  const [type, setType] = useState<AudienceType>('applicants');
  const [drive, setDrive] = useState('');
  const [statuses, setStatuses] = useState<ApplicationStatus[]>([]);
  const [emails, setEmails] = useState('');
  const [reach, setReach] = useState<{ count: number; sample: { email: string; name: string }[] } | null>(null);
  const [reachError, setReachError] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState<'' | 'send' | 'test' | 'preview'>('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
  const [history, setHistory] = useState<{ configured: boolean; items: MailItem[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();

  const loadHistory = useCallback(() => api<{ configured: boolean; items: MailItem[] }>('/mail').then(setHistory), []);
  const sending = history?.items.some((m) => m.status === 'sending') ?? false;

  useEffect(() => {
    loadHistory().catch((e) => toast.show(e.message, 'error'));
    // Links from an application or sign-in: ?to=someone@example.com
    const to = new URLSearchParams(window.location.search).get('to');
    if (to) {
      setType('emails');
      setEmails(to);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!sending) return;
    const t = setInterval(() => loadHistory().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [sending, loadHistory]);

  // Start on the current drive, so nobody writes to every past applicant by accident.
  useEffect(() => {
    const current = drives?.find((d) => d.current);
    if (current) setDrive(driveParam(current.name));
  }, [drives]);

  const audience = useMemo(() => {
    if (type === 'applicants') return { type, drive, statuses };
    if (type === 'emails') return { type, emails: emails.split(/[\s,;]+/).filter(Boolean) };
    return { type };
  }, [type, drive, statuses, emails]);

  useEffect(() => {
    setReach(null);
    setReachError('');
    if (audience.type === 'emails' && !audience.emails.length) return;
    let cancelled = false;
    const t = setTimeout(() => {
      api<{ count: number; sample: { email: string; name: string }[] }>('/mail/audience', { method: 'POST', json: audience })
        .then((r) => !cancelled && setReach(r))
        .catch((e) => !cancelled && setReachError(e.message));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [audience]);

  const content = { subject: f.subject, body: f.body, button: { label: f.label, url: f.url } };

  async function act(kind: 'send' | 'test' | 'preview', run: () => Promise<void>) {
    setBusy(kind);
    setErrors({});
    try {
      await run();
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      toast.show(e instanceof Error ? e.message : 'Something went wrong', 'error');
    } finally {
      setBusy('');
    }
  }

  const showPreview = () => act('preview', async () => setPreview(await api('/mail/preview', { method: 'POST', json: content })));

  const sendTest = () =>
    act('test', async () => {
      await api('/mail/test', { method: 'POST', json: { ...content, to: testTo } });
      toast.show(`Test sent to ${testTo}`);
    });

  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!reach?.count) return;
    if (!confirm(`Send "${f.subject}" to ${reach.count} ${reach.count === 1 ? 'person' : 'people'}? This cannot be undone.`)) return;
    act('send', async () => {
      const res = await api<{ count: number }>('/mail', { method: 'POST', json: { ...content, audience, requestId } });
      toast.show(`Sending to ${res.count} ${res.count === 1 ? 'person' : 'people'}`);
      setF(EMPTY);
      setRequestId(crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);
      await loadHistory();
    });
  }

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const off = history !== null && !history.configured;

  return (
    <>
      <PageTitle title="Mail" intro="Write to applicants, admins or anyone. Each person gets their own email and never sees the other addresses." />

      {off && (
        <p role="alert" className="mb-6 rounded-xl border border-brand/40 bg-brand/10 px-4 py-3 text-sm">
          Email is not set up on the server yet, so nothing can be sent. Fill in <code>RESEND_API_KEY</code> or the <code>SMTP_*</code> values in <code>.env</code> and restart. You can already write and preview.
        </p>
      )}

      <form onSubmit={send} className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <section className="card space-y-4 p-6" aria-label="Message">
          <Field label="Subject" htmlFor="m-subject" error={errors.subject}>
            <input id="m-subject" className="input" maxLength={150} required value={f.subject} onChange={set('subject')} />
          </Field>
          <Field label="Message" htmlFor="m-body" error={errors.body} hint="{name} becomes their first name. An empty line starts a new paragraph. Links become clickable.">
            <textarea id="m-body" rows={11} maxLength={10000} required className="input resize-y" placeholder={'Hey {name},\n\n'} value={f.body} onChange={set('body')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Button text (optional)" htmlFor="m-label" error={errors.button}>
              <input id="m-label" className="input" maxLength={60} placeholder="Register" value={f.label} onChange={set('label')} />
            </Field>
            <Field label="Button link" htmlFor="m-url" error={errors['button.url']}>
              <input id="m-url" type="url" className="input" placeholder="https://" value={f.url} onChange={set('url')} />
            </Field>
          </div>
          <button type="button" className="btn-ghost" onClick={showPreview} disabled={busy !== '' || !f.subject.trim() || !f.body.trim()}>
            {busy === 'preview' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />} Preview
          </button>
        </section>

        <aside className="space-y-6">
          <section className="card space-y-4 p-5" aria-label="Recipients">
            <div role="group" aria-label="Send to" className="grid grid-cols-2 gap-2">
              {(
                [
                  ['A group', type !== 'emails', () => type === 'emails' && setType('applicants')],
                  ['Any email address', type === 'emails', () => setType('emails')],
                ] as const
              ).map(([label, on, pick]) => (
                <button key={label} type="button" aria-pressed={on} onClick={pick} className={cn('rounded-xl border px-3 py-2 text-sm', on ? 'border-brand/60 bg-brand/10' : 'border-line text-muted-foreground')}>
                  {label}
                </button>
              ))}
            </div>
            {type !== 'emails' && (
            <Field label="Group" htmlFor="m-type">
              <select id="m-type" className="input" value={type} onChange={(e) => setType(e.target.value as AudienceType)}>
                <option value="applicants">Applicants</option>
                <option value="not_applied">Signed in, never applied</option>
                <option value="admins">All admins</option>
              </select>
            </Field>
            )}
            {type === 'applicants' && (
              <>
                <Field label="Drive" htmlFor="m-drive">
                  <select id="m-drive" className="input" value={drive} onChange={(e) => setDrive(e.target.value)}>
                    <option value="">All drives</option>
                    {drives?.map((d) => (
                      <option key={d.name} value={driveParam(d.name)}>
                        {driveLabel(d.name)}
                        {d.current ? ' (current)' : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <fieldset>
                  <legend className="label">Status (none ticked: everyone)</legend>
                  <div className="space-y-1.5">
                    {STATUSES.map((s) => (
                      <label key={s.value} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="accent-[var(--color-brand)]"
                          checked={statuses.includes(s.value)}
                          onChange={(e) => setStatuses((p) => (e.target.checked ? [...p, s.value] : p.filter((x) => x !== s.value)))}
                        />
                        {s.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              </>
            )}
            {type === 'emails' && (
              <Field label="Email addresses" htmlFor="m-emails" hint="Anyone, also people who never used this site. For several, separate with commas, spaces or new lines.">
                <textarea id="m-emails" rows={5} className="input" value={emails} onChange={(e) => setEmails(e.target.value)} />
              </Field>
            )}
            <div className="border-t border-line pt-3 text-sm" aria-live="polite">
              {reachError ? (
                <p className="text-red-300">{reachError}</p>
              ) : reach ? (
                <>
                  <p className="font-semibold">
                    {reach.count} {reach.count === 1 ? 'person' : 'people'}
                  </p>
                  {reach.sample.length > 0 && (
                    <p className="mt-1 text-xs break-words text-faint">
                      {reach.sample.map((p) => p.name || p.email).join(', ')}
                      {reach.count > reach.sample.length && ` and ${reach.count - reach.sample.length} more`}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-faint">{type === 'emails' && !emails.trim() ? 'Enter at least one address' : 'Counting...'}</p>
              )}
              {(type === 'applicants' || type === 'not_applied') && <p className="mt-1 text-xs text-faint">Blocked people are left out.</p>}
            </div>
            <button className="btn-primary w-full" disabled={busy !== '' || off || !reach?.count}>
              {busy === 'send' ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />} Send
            </button>
          </section>

          <section className="card space-y-3 p-5" aria-label="Test">
            <Field label="Send a test first" htmlFor="m-test">
              <input id="m-test" type="email" className="input" placeholder="your@email.com" value={testTo} onChange={(e) => setTestTo(e.target.value)} />
            </Field>
            <button type="button" className="btn-ghost w-full" onClick={sendTest} disabled={busy !== '' || off || !testTo || !f.subject.trim() || !f.body.trim()}>
              {busy === 'test' && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Send test
            </button>
          </section>
        </aside>
      </form>

      <section className="card mt-6 p-6" aria-labelledby="m-history">
        <h2 id="m-history" className="font-semibold">
          Sent messages
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Decision emails are shown on each application instead. Kept for a year.</p>
        {!history ? (
          <p className="mt-4 text-sm text-faint">Loading...</p>
        ) : history.items.length === 0 ? (
          <p className="mt-4 text-sm text-faint">Nothing sent yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {history.items.map((m) => (
              <li key={m._id}>
                <button onClick={() => setOpen(m._id)} className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-left hover:text-brand">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium">{m.subject}</span>
                    <span className="block text-xs text-faint">
                      {m.audience}, {formatDateTime(m.createdAt)}, by {m.by}
                    </span>
                  </span>
                  <span className={cn('text-xs', m.failed || m.status === 'stopped' ? 'text-red-300' : 'text-muted-foreground')}>
                    {MAIL_STATE[m.status]}: {m.sent} of {m.total} sent{m.failed > 0 && `, ${m.failed} failed`}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {preview && (
        <Modal title={preview.subject} onClose={() => setPreview(null)} wide>
          <iframe title="Email preview" sandbox="" srcDoc={preview.html} className="h-[60vh] w-full rounded-xl border border-line" />
        </Modal>
      )}
      {open && (
        <SentMail
          id={open}
          onClose={() => setOpen(null)}
          onChanged={(msg, tone) => {
            toast.show(msg, tone);
            loadHistory().catch(() => {});
          }}
        />
      )}
      {toast.node}
    </>
  );
}

function SentMail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: (msg: string, tone?: 'ok' | 'error') => void }) {
  const [mail, setMail] = useState<MailDetail | null>(null);
  const load = useCallback(() => api<{ item: MailDetail }>(`/mail/${id}`).then((r) => setMail(r.item)), [id]);

  useEffect(() => {
    load().catch((e) => onChanged(e.message, 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  useEffect(() => {
    if (mail?.status !== 'sending') return;
    const t = setInterval(() => load().catch(() => {}), 3000);
    return () => clearInterval(t);
  }, [mail?.status, load]);

  async function act(action: 'stop' | 'resume') {
    try {
      await api(`/mail/${id}/${action}`, { method: 'POST' });
      onChanged(action === 'stop' ? 'Stopped' : 'Sending again');
      await load();
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Failed', 'error');
    }
  }

  const left = mail?.recipients.filter((r) => r.status === 'queued' || r.status === 'failed').length ?? 0;
  const order = { failed: 0, sending: 1, queued: 2, sent: 3 };
  return (
    <Modal title={mail?.subject ?? 'Loading...'} onClose={onClose} wide>
      {mail && (
        <div className="space-y-4 text-sm">
          <p className="rounded-xl border border-line bg-bg p-4 break-words whitespace-pre-wrap">{mail.body}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground">
              {MAIL_STATE[mail.status]}, {mail.recipients.filter((r) => r.status === 'sent').length} of {mail.recipients.length} sent
            </p>
            {mail.status === 'sending' ? (
              <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => act('stop')}>
                Stop
              </button>
            ) : left > 0 ? (
              <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => act('resume')}>
                Send to the remaining {left}
              </button>
            ) : null}
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto">
            {[...mail.recipients]
              .sort((a, b) => order[a.status] - order[b.status])
              .map((r) => (
                <li key={r.email} className="py-2">
                  <span className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">{r.name ? `${r.name} (${r.email})` : r.email}</span>
                    <span className={cn('shrink-0 text-xs', r.status === 'failed' ? 'text-red-300' : 'text-faint')}>{r.status}</span>
                  </span>
                  {r.error && <span className="block text-xs break-words text-red-300">{r.error}</span>}
                </li>
              ))}
          </ul>
        </div>
      )}
    </Modal>
  );
}
