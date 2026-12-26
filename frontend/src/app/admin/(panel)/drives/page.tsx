'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Download, Loader2, PencilLine, Plus, Trash2 } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { driveLabel, driveParam, type DriveInfo } from '@/lib/drives';
import type { DriveKind } from '@/lib/types';
import { cn, formatDateTime } from '@/lib/utils';
import { PageTitle } from '@/components/admin/AdminShell';
import { Field, Modal, TagsInput, useToast } from '@/components/admin/ui';
import { ChartCard, StackedBars } from '@/components/charts';

const STATUS = [
  { key: 'pending', label: 'Pending', color: '#a1a1aa' },
  { key: 'under_review', label: 'Under review', color: '#fb923c' },
  { key: 'shortlisted', label: 'Accepted (test)', color: '#60a5fa' },
  { key: 'accepted', label: 'Selected', color: '#4ade80' },
  { key: 'rejected', label: 'Rejected', color: '#f87171' },
];

const breakdown = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${k} ${n}`)
    .join(', ');

export default function DrivesAdmin() {
  const [drives, setDrives] = useState<DriveInfo[] | null>(null);
  const [editing, setEditing] = useState<{ from: DriveInfo | null } | null>(null);
  const toast = useToast();

  useEffect(() => {
    api<{ items: DriveInfo[] }>('/drives')
      .then((r) => setDrives(r.items))
      .catch((e) => {
        toast.show(e.message, 'error');
        setDrives([]);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function purge(d: DriveInfo) {
    const typed = prompt(
      `This permanently deletes the ${d.stored} stored applications of "${driveLabel(d.name)}". The statistics stay. Export the CSV first if you need the details.\n\nType DELETE to continue.`,
    );
    if (typed === null) return;
    if (typed.trim() !== 'DELETE') return toast.show('Nothing was deleted', 'error');
    try {
      const res = await api<{ deleted: number; items: DriveInfo[] }>('/drives/purge', { method: 'POST', json: { name: d.name } });
      setDrives(res.items);
      toast.show(`Deleted ${res.deleted} applications. The statistics were kept.`);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Delete failed', 'error');
    }
  }

  const current = drives?.filter((d) => d.current) ?? [];
  async function endCore(d: DriveInfo) {
    if (!confirm(`End "${driveLabel(d.name)}"? Nobody can apply to it any more. Its applications and numbers stay here.`)) return;
    try {
      setDrives((await api<{ items: DriveInfo[] }>('/drives/end-core', { method: 'POST' })).items);
      toast.show('The core team drive has ended');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Could not end it', 'error');
    }
  }

  const withData = drives?.filter((d) => d.total > 0) ?? [];

  return (
    <>
      <PageTitle title="Drives" intro="Every recruitment drive, with its applications and results. A members drive and a core team drive can run at the same time.">
        <button className="btn-primary" onClick={() => setEditing({ from: null })} disabled={!drives}>
          <Plus className="size-4" aria-hidden="true" /> Start a new drive
        </button>
      </PageTitle>

      {!drives ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
        </div>
      ) : (
        <div className="space-y-4">
          {withData.length > 1 && (
            <ChartCard title="Drives compared" subtitle="Applications by result">
              <StackedBars title="Applications by drive and result" keys={STATUS} rows={withData.map((d) => ({ label: driveLabel(d.name), values: d.byStatus }))} />
            </ChartCard>
          )}
          <ul className="space-y-4">
            {drives.map((d) => (
              <li key={d.name} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="flex flex-wrap items-center gap-2 font-semibold break-words">
                      {driveLabel(d.name)}
                      {d.kind === 'core' && <span className="chip">Core team</span>}
                      {d.current && <span className="chip border-brand/40 text-brand">Current</span>}
                      {d.current && <span className={cn('chip', d.open && 'border-green-500/40 text-green-300')}>{d.open ? 'Open' : 'Closed'}</span>}
                    </h2>
                    <p className="mt-1 text-xs text-faint">
                      {d.startedAt ? `Started ${formatDateTime(d.startedAt)}` : 'No applications yet'}
                      {d.endedAt && `, ended ${formatDateTime(d.endedAt)}`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setEditing({ from: d })}>
                      <PencilLine className="size-3.5" aria-hidden="true" /> {d.kind === 'core' ? 'Edit' : 'Rename'}
                    </button>
                    {d.stored > 0 && (
                      <>
                        <Link href={`/admin/applications?drive=${encodeURIComponent(driveParam(d.name))}`} className="btn-ghost px-3 py-1.5 text-xs">
                          Applications
                        </Link>
                        <Link href={`/admin/insights?drive=${encodeURIComponent(driveParam(d.name))}`} className="btn-ghost px-3 py-1.5 text-xs">
                          Insights
                        </Link>
                        <a href={`/api/applications/export?drive=${encodeURIComponent(driveParam(d.name))}`} className="btn-ghost px-3 py-1.5 text-xs">
                          <Download className="size-3.5" aria-hidden="true" /> CSV
                        </a>
                      </>
                    )}
                    {d.current && d.kind === 'core' && (
                      <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => endCore(d)}>
                        End drive
                      </button>
                    )}
                    {!d.current && d.stored > 0 && (
                      <button className="btn-danger px-3 py-1.5 text-xs" onClick={() => purge(d)}>
                        <Trash2 className="size-3.5" aria-hidden="true" /> Delete applications
                      </button>
                    )}
                  </div>
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
                  {[{ label: 'Applications', n: d.total }, ...STATUS.map((s) => ({ label: s.label, n: d.byStatus[s.key] ?? 0 }))].map((x) => (
                    <div key={x.label} className="flex flex-col-reverse">
                      <dt className="text-xs text-faint">{x.label}</dt>
                      <dd className="text-xl font-semibold">{x.n}</dd>
                    </div>
                  ))}
                </dl>
                {d.positions.length > 0 && <p className="mt-3 text-xs text-muted-foreground">Positions: {d.positions.join(', ')}.</p>}
                {d.total > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Years: {breakdown(d.byYear)}. Branches: {breakdown(d.byCourse)}.
                  </p>
                )}
                {d.purgedAt && <p className="mt-2 text-xs text-faint">Applications deleted {formatDateTime(d.purgedAt)}; statistics kept.</p>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {editing && (
        <DriveForm
          from={editing.from}
          current={current}
          onClose={() => setEditing(null)}
          onSaved={(items, msg) => {
            setDrives(items);
            setEditing(null);
            toast.show(msg);
          }}
        />
      )}
      {toast.node}
    </>
  );
}

const DEFAULT_POSITIONS = ['DSA lead', 'Open source lead', 'Web and app lead', 'AI lead', 'Linux and systems lead', 'Events and outreach'];

function DriveForm({ from, current: currents, onClose, onSaved }: { from: DriveInfo | null; current: DriveInfo[]; onClose: () => void; onSaved: (items: DriveInfo[], msg: string) => void }) {
  const [name, setName] = useState(from?.name ?? '');
  const [kind, setKind] = useState<DriveKind>(from?.kind ?? 'members');
  const [positions, setPositions] = useState<string[]>(from?.positions ?? DEFAULT_POSITIONS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // A new drive replaces the current one of the same kind only.
  const current = currents.find((d) => d.kind === kind);
  const undecided = (current?.byStatus.pending ?? 0) + (current?.byStatus.under_review ?? 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ items: DriveInfo[] }>(from === null ? '/drives' : '/drives/rename', { method: 'POST', json: from === null ? { name, kind, positions: kind === 'core' ? positions : [] } : { from: from.name, to: name, ...(kind === 'core' ? { positions } : {}) } });
      onSaved(res.items, from === null ? `${name.trim()} started. Open it in Site content.` : 'Drive saved');
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  return (
    <Modal title={from === null ? 'Start a new drive' : `Edit ${driveLabel(from.name)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name" htmlFor="drive-name" error={error} hint="For example 2027 January">
          <input id="drive-name" className="input" maxLength={60} required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        {from === null && (
          <fieldset>
            <legend className="label">Who is it for?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['members', 'New members', 'Joining the club, with the screening test.'],
                  ['core', 'Core team', 'Positions in the core team, with an interview. Current members can apply too.'],
                ] as const
              ).map(([value, label, hint]) => (
                <label key={value} className={cn('cursor-pointer rounded-xl border p-3', kind === value ? 'border-brand/60 bg-brand/10' : 'border-line')}>
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <input type="radio" name="kind" className="accent-[var(--color-brand)]" checked={kind === value} onChange={() => setKind(value)} />
                    {label}
                  </span>
                  <span className="mt-1 block text-xs text-faint">{hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {kind === 'core' && (
          <Field label="Positions" htmlFor="drive-positions" hint="Applicants pick one. Type a position and press Enter.">
            <TagsInput id="drive-positions" value={positions} onChange={setPositions} />
          </Field>
        )}
        {from === null && (
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              {current ? `This ends "${driveLabel(current.name)}". ` : ''}
              {current?.total ? `The ${current.total} applications in "${driveLabel(current.name)}" are kept and stay visible here.` : 'New applications will go into this drive.'} {kind === 'core' ? 'Anyone can apply, also members who were selected before.' : 'Everyone who was not selected can apply again.'}
            </p>
            {undecided > 0 && <p className="text-brand">{undecided} applications are still undecided. You can still decide them after starting the new drive.</p>}
            {currents.some((d) => d.kind !== kind) && <p>The {kind === 'core' ? 'members' : 'core team'} drive keeps running.</p>}
            <p>
              Opening and closing the form is separate: see <Link href="/admin/settings" className="text-brand hover:underline">Site content</Link>.
            </p>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy || !name.trim() || (kind === 'core' && !positions.length)}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} {from === null ? 'Start drive' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
