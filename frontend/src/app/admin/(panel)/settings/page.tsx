'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import type { Recruitment, SiteSettings } from '@/lib/types';
import { cn, formatDateTime } from '@/lib/utils';
import { deadlinePassed, recruitmentOpen } from '@/lib/recruitment';
import { PageTitle } from '@/components/admin/AdminShell';
import { Field, TagsInput, Toggle, fromLocalInput, toLocalInput, useToast } from '@/components/admin/ui';

type ListKey = 'stats' | 'domains' | 'highlights' | 'faqs' | 'achievements';

function Section({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section className="card p-6">
      <h2 className="font-semibold">{title}</h2>
      {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function RecruitmentWindow({ id, value: r, onChange, dirty, error }: { id: string; value: Recruitment; onChange: (r: Recruitment) => void; dirty: boolean; error?: string }) {
  const live = recruitmentOpen(r);
  return (
    <>
      <div className="sm:col-span-2">
        <Toggle
          checked={r.open}
          // Turning applications on with a deadline that already passed would leave them closed,
          // so clear the old deadline.
          onChange={(open) => onChange({ ...r, open, closesAt: open && deadlinePassed({ ...r, open: true }) ? '' : r.closesAt })}
          label={r.open ? 'Applications switch is on' : 'Applications switch is off'}
        />
        <p role="status" className={cn('mt-3 rounded-lg border px-3 py-2 text-sm', live ? 'border-green-500/40 bg-green-500/10 text-green-300' : 'border-line-strong bg-elevated text-muted-foreground')}>
          {live
            ? r.closesAt
              ? `Live: accepting applications until ${formatDateTime(r.closesAt)} IST, then it closes automatically.`
              : 'Live: accepting applications, no deadline. It stays open until you switch it off.'
            : deadlinePassed(r)
              ? `Closed automatically: the deadline (${formatDateTime(r.closesAt)} IST) has passed. Clear or move the deadline to reopen.`
              : 'Closed: the form is not accepting applications.'}
          {dirty && ' (not saved yet)'}
        </p>
      </div>
      <Field label="Closes at (optional)" htmlFor={`closes-${id}`} hint="In your computer's time zone. Leave empty for no deadline." error={error}>
        <div className="flex gap-2">
          <input id={`closes-${id}`} type="datetime-local" className="input" value={toLocalInput(r.closesAt)} onChange={(e) => onChange({ ...r, closesAt: fromLocalInput(e.target.value) })} />
          {r.closesAt && (
            <button type="button" className="btn-ghost px-3 py-2 text-xs" onClick={() => onChange({ ...r, closesAt: '' })}>
              Clear
            </button>
          )}
        </div>
      </Field>
      <div>
        <p className="label">Current drive</p>
        <p className="text-sm">{r.drive || 'Unnamed drive'}</p>
        <Link href="/admin/drives" className="mt-1.5 inline-block text-xs text-brand hover:underline">
          Start a new drive or rename this one
        </Link>
      </div>
      <Field label="Message when closed" htmlFor={`closedMsg-${id}`} className="sm:col-span-2">
        <textarea id={`closedMsg-${id}`} rows={2} className="input" value={r.closedMessage} onChange={(e) => onChange({ ...r, closedMessage: e.target.value })} />
      </Field>
    </>
  );
}

export default function SettingsAdmin() {
  const [s, setS] = useState<SiteSettings | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const toast = useToast();

  useEffect(() => {
    api<{ settings: SiteSettings }>('/settings').then((r) => setS(r.settings));
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!s) {
    return (
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
      </div>
    );
  }

  const update = (patch: Partial<SiteSettings>) => {
    setS({ ...s, ...patch });
    setDirty(true);
  };

  async function save() {
    setBusy(true);
    setErrors({});
    try {
      const res = await api<{ settings: SiteSettings }>('/settings', { method: 'PUT', json: s });
      setS(res.settings);
      setDirty(false);
      toast.show('Site content saved. Changes are live.');
    } catch (e) {
      if (e instanceof ApiError && e.fields) setErrors(e.fields);
      toast.show(e instanceof Error ? e.message : 'Save failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  const text = (key: keyof SiteSettings, label: string, opts: { area?: boolean; rows?: number; hint?: string; wide?: boolean } = {}) => (
    <Field label={label} htmlFor={`s-${key}`} error={errors[key]} hint={opts.hint} className={cn((opts.area || opts.wide) && 'sm:col-span-2')}>
      {opts.area ? (
        <textarea id={`s-${key}`} rows={opts.rows ?? 3} className="input resize-y" value={String(s[key] ?? '')} onChange={(e) => update({ [key]: e.target.value } as Partial<SiteSettings>)} />
      ) : (
        <input id={`s-${key}`} className="input" value={String(s[key] ?? '')} onChange={(e) => update({ [key]: e.target.value } as Partial<SiteSettings>)} />
      )}
    </Field>
  );

  function moveItem<K extends ListKey>(key: K, i: number, dir: -1 | 1) {
    const list = [...(s![key] as unknown[])];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    update({ [key]: list } as Partial<SiteSettings>);
  }
  function setItem<K extends ListKey>(key: K, i: number, patch: Record<string, unknown>) {
    const list = (s![key] as Record<string, unknown>[]).map((it, j) => (j === i ? { ...it, ...patch } : it));
    update({ [key]: list } as Partial<SiteSettings>);
  }
  function removeItem(key: ListKey, i: number) {
    update({ [key]: (s![key] as unknown[]).filter((_, j) => j !== i) } as Partial<SiteSettings>);
  }
  function addItem(key: ListKey, blank: Record<string, unknown>) {
    update({ [key]: [...(s![key] as unknown[]), blank] } as Partial<SiteSettings>);
  }

  const itemControls = (k: ListKey, i: number, len: number) => (
    <div className="flex shrink-0 gap-1">
      <button type="button" className="rounded-lg p-1.5 text-faint hover:text-ink disabled:opacity-30" onClick={() => moveItem(k, i, -1)} disabled={i === 0} aria-label="Move up">
        <ArrowUp className="size-4" />
      </button>
      <button type="button" className="rounded-lg p-1.5 text-faint hover:text-ink disabled:opacity-30" onClick={() => moveItem(k, i, 1)} disabled={i === len - 1} aria-label="Move down">
        <ArrowDown className="size-4" />
      </button>
      <button type="button" className="rounded-lg p-1.5 text-faint hover:text-red-300" onClick={() => removeItem(k, i)} aria-label="Remove">
        <Trash2 className="size-4" />
      </button>
    </div>
  );

  const linkKeys = ['github', 'discord', 'linkedin', 'whatsapp', 'instagram', 'youtube'] as const;

  return (
    <>
      <PageTitle title="Site content" intro="Everything on the home page, footer and recruitment window.">
        <button className="btn-primary" onClick={save} disabled={busy || !dirty}>
          {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
          {dirty ? 'Save changes' : 'Saved'}
        </button>
      </PageTitle>

      <div className="space-y-6">
        <Section title="Recruitment: new members" intro="Whether people can apply to join the club.">
          <RecruitmentWindow id="members" value={s.recruitment} onChange={(recruitment) => update({ recruitment })} dirty={dirty} error={errors['recruitment.closesAt']} />
        </Section>

        <Section title="Recruitment: core team" intro="Separate from new members. Both can be open at the same time.">
          {s.coreRecruitment.drive ? (
            <RecruitmentWindow id="core" value={s.coreRecruitment} onChange={(coreRecruitment) => update({ coreRecruitment })} dirty={dirty} error={errors['coreRecruitment.closesAt']} />
          ) : (
            <p className="text-sm text-muted-foreground sm:col-span-2">
              There is no core team drive.{' '}
              <Link href="/admin/drives" className="text-brand hover:underline">
                Start one in Drives
              </Link>
              , then open it here.
            </p>
          )}
        </Section>

        <Section title="Identity">
          {text('name', 'Club name')}
          {text('shortName', 'Short name')}
          {text('tagline', 'Tagline', { wide: true })}
          {text('college', 'College')}
          {text('department', 'Department')}
        </Section>

        <Section title="Hero & about">
          {text('heroTitle', 'Hero headline', { wide: true })}
          {text('heroSubtitle', 'Hero subtitle', { area: true })}
          {text('about', 'About', { area: true, rows: 4 })}
          {text('mission', 'Mission', { area: true, rows: 4 })}
          {text('vision', 'Vision', { area: true, rows: 4 })}
        </Section>

        <Section title="Contact & links">
          {text('location', 'Where sessions happen')}
          {text('hours', 'Session hours')}
          {text('email', 'Contact email', { wide: true })}
          {linkKeys.map((k) => (
            <Field key={k} label={k[0].toUpperCase() + k.slice(1)} htmlFor={`l-${k}`} error={errors[`links.${k}`]}>
              <input id={`l-${k}`} className="input" placeholder="https://" value={s.links[k]} onChange={(e) => update({ links: { ...s.links, [k]: e.target.value } })} />
            </Field>
          ))}
        </Section>

        <Section title="Stats strip" intro="Up to 8 numbers shown under the hero.">
          <div className="space-y-2 sm:col-span-2">
            {s.stats.map((st, i) => (
              <div key={i} className="flex gap-2">
                <input aria-label="Value" className="input w-28" value={st.value} onChange={(e) => setItem('stats', i, { value: e.target.value })} />
                <input aria-label="Label" className="input" value={st.label} onChange={(e) => setItem('stats', i, { label: e.target.value })} />
                {itemControls('stats', i, s.stats.length)}
              </div>
            ))}
            {s.stats.length < 8 && (
              <button type="button" className="inline-flex items-center gap-1 text-sm text-brand" onClick={() => addItem('stats', { value: '', label: '' })}>
                <Plus className="size-4" aria-hidden="true" /> Add stat
              </button>
            )}
          </div>
        </Section>

        <Section title="Domain tracks">
          <div className="space-y-4 sm:col-span-2">
            {s.domains.map((d, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-line bg-bg p-4">
                <div className="flex gap-2">
                  <input aria-label="Title" className="input" value={d.title} onChange={(e) => setItem('domains', i, { title: e.target.value })} />
                  {itemControls('domains', i, s.domains.length)}
                </div>
                <textarea aria-label="Description" rows={3} className="input" value={d.description} onChange={(e) => setItem('domains', i, { description: e.target.value })} />
                <TagsInput value={d.tags} onChange={(tags) => setItem('domains', i, { tags })} placeholder="Tags" />
              </div>
            ))}
            <button type="button" className="inline-flex items-center gap-1 text-sm text-brand" onClick={() => addItem('domains', { title: '', description: '', tags: [] })}>
              <Plus className="size-4" aria-hidden="true" /> Add track
            </button>
          </div>
        </Section>

        <Section title="Highlights" intro="What members do in the club.">
          <div className="space-y-4 sm:col-span-2">
            {s.highlights.map((h, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-line bg-bg p-4">
                <div className="flex gap-2">
                  <input aria-label="Title" className="input" value={h.title} onChange={(e) => setItem('highlights', i, { title: e.target.value })} />
                  {itemControls('highlights', i, s.highlights.length)}
                </div>
                <textarea aria-label="Description" rows={2} className="input" value={h.description} onChange={(e) => setItem('highlights', i, { description: e.target.value })} />
              </div>
            ))}
            <button type="button" className="inline-flex items-center gap-1 text-sm text-brand" onClick={() => addItem('highlights', { title: '', description: '' })}>
              <Plus className="size-4" aria-hidden="true" /> Add highlight
            </button>
          </div>
        </Section>

        <Section title="Achievements" intro="Shown on the home page. Add wins, selections and milestones, newest first.">
          <div className="space-y-4 sm:col-span-2">
            {(s.achievements ?? []).map((a, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-line bg-bg p-4">
                <div className="flex gap-2">
                  <input aria-label="Title" placeholder="Smart India Hackathon 2026 finalists" className="input" value={a.title} onChange={(e) => setItem('achievements', i, { title: e.target.value })} />
                  {itemControls('achievements', i, (s.achievements ?? []).length)}
                </div>
                <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
                  <input aria-label="Date" placeholder="Mar 2026" className="input" value={a.date} onChange={(e) => setItem('achievements', i, { date: e.target.value })} />
                  <input aria-label="Link" placeholder="https:// (optional)" className="input" value={a.link} onChange={(e) => setItem('achievements', i, { link: e.target.value })} />
                </div>
                <textarea aria-label="Description" rows={2} placeholder="One or two sentences" className="input" value={a.description} onChange={(e) => setItem('achievements', i, { description: e.target.value })} />
              </div>
            ))}
            <button type="button" className="inline-flex items-center gap-1 text-sm text-brand" onClick={() => addItem('achievements', { title: '', description: '', date: '', link: '' })}>
              <Plus className="size-4" aria-hidden="true" /> Add achievement
            </button>
          </div>
        </Section>

        <Section title="FAQ">          <div className="space-y-4 sm:col-span-2">
            {s.faqs.map((f, i) => (
              <div key={i} className="space-y-2 rounded-xl border border-line bg-bg p-4">
                <div className="flex gap-2">
                  <input aria-label="Question" className="input" value={f.q} onChange={(e) => setItem('faqs', i, { q: e.target.value })} />
                  {itemControls('faqs', i, s.faqs.length)}
                </div>
                <textarea aria-label="Answer" rows={2} className="input" value={f.a} onChange={(e) => setItem('faqs', i, { a: e.target.value })} />
              </div>
            ))}
            <button type="button" className="inline-flex items-center gap-1 text-sm text-brand" onClick={() => addItem('faqs', { q: '', a: '' })}>
              <Plus className="size-4" aria-hidden="true" /> Add question
            </button>
          </div>
        </Section>
      </div>

      {Object.keys(errors).length > 0 && (
        <div role="alert" className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          <p className="font-medium">Fix these before saving:</p>
          <ul className="mt-2 list-disc pl-5">
            {Object.entries(errors).map(([k, v]) => (
              <li key={k}>
                <span className="font-mono">{k}</span>: {v}
              </li>
            ))}
          </ul>
        </div>
      )}
      {toast.node}
    </>
  );
}
