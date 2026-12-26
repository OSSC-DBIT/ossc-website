'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Filter, Loader2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { PageTitle } from '@/components/admin/AdminShell';
import { BarList, CHART_COLORS, ChartCard, Columns, Donut, StackedBars } from '@/components/charts';
import { driveLabel, driveParam, useDrives } from '@/lib/drives';
import { PROFILE_OPTIONS } from '@/lib/filters';

interface Stats {
  total: number;
  byStatus: Record<string, number>;
  byYear: Record<string, number>;
  byCourse: Record<string, number>;
  byEntry: Record<string, number>;
  profiles: { github: number; linkedin: number; both: number; githubOnly: number; linkedinOnly: number; none: number; extraLinks: number };
  languages: { name: string; n: number }[];
  extraLabels: { name: string; n: number }[];
  statusByYear: Record<string, Record<string, number>>;
  daily: { date: string; n: number }[];
}

const STATUS = [
  { key: 'pending', label: 'Pending', color: '#a1a1aa' },
  { key: 'under_review', label: 'Under review', color: '#fb923c' },
  { key: 'shortlisted', label: 'Accepted (test)', color: '#60a5fa' },
  { key: 'accepted', label: 'Selected', color: '#4ade80' },
  { key: 'rejected', label: 'Rejected', color: '#f87171' },
];
const YEARS = ['1st', '2nd', '3rd', '4th'];
const BRANCHES = ['CSE', 'AI ML', 'AI DS', 'ISE', 'ECE', 'EEE', 'IOT', 'MECHANICAL', 'CIVIL', 'Other'];



const EMPTY = { drive: '', year: '', branch: '', status: '', entry: '', profiles: '', from: '', to: '' };

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '0%');

export default function InsightsPage() {
  const [f, setF] = useState(EMPTY);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const drives = useDrives();

  // Start on the drive in the URL (links from Drives), else the current one.
  useEffect(() => {
    if (!drives) return;
    const current = drives.find((d) => d.current);
    const drive = new URLSearchParams(window.location.search).get('drive') ?? (current ? driveParam(current.name) : '');
    setF((p) => ({ ...p, drive }));
    setReady(true);
  }, [drives]);
  const query = useMemo(() => new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString(), [f]);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const active = Object.entries(f).some(([k, v]) => k !== 'drive' && v);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    api<Stats>(`/applications/stats?${query}`)
      .then((s) => !cancelled && (setStats(s), setError('')))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [query, ready]);

  const s = stats;
  return (
    <>
      <PageTitle title="Insights" intro="Recruitment statistics. Every chart follows the filters below.">
        <a href={`/api/applications/export?${query}`} className="btn-ghost">
          <Download className="size-4" aria-hidden="true" /> Export filtered CSV
        </a>
        <Link href={`/admin/applications?${query}`} className="btn-primary">
          Open in Applications
        </Link>
      </PageTitle>

      <div className="card mb-6 flex flex-wrap items-end gap-3 p-4">
        <Filter className="mb-2.5 size-4 text-faint" aria-hidden="true" />
        <Select label="Drive" value={f.drive} onChange={(v) => set('drive', v)} options={[{ value: '', label: 'All drives' }, ...(drives ?? []).map((d) => ({ value: driveParam(d.name), label: `${driveLabel(d.name)}${d.current ? ' (current)' : ''}` }))]} />
        <Select label="Year" value={f.year} onChange={(v) => set('year', v)} options={[{ value: '', label: 'All years' }, ...YEARS.map((y) => ({ value: y, label: `${y} year` }))]} />
        <Select label="Branch" value={f.branch} onChange={(v) => set('branch', v)} options={[{ value: '', label: 'All branches' }, ...BRANCHES.map((b) => ({ value: b, label: b }))]} />
        <Select label="Status" value={f.status} onChange={(v) => set('status', v)} options={[{ value: '', label: 'Any status' }, ...STATUS.map((x) => ({ value: x.key, label: x.label }))]} />
        <Select label="Entry" value={f.entry} onChange={(v) => set('entry', v)} options={[{ value: '', label: 'Any entry' }, { value: 'regular', label: 'Regular' }, { value: 'lateral', label: 'Lateral' }]} />
        <Select label="Profiles" value={f.profiles} onChange={(v) => set('profiles', v)} options={PROFILE_OPTIONS} />
        <label className="text-xs text-faint">
          From
          <input type="date" className="input mt-1 py-2" value={f.from} onChange={(e) => set('from', e.target.value)} />
        </label>
        <label className="text-xs text-faint">
          To
          <input type="date" className="input mt-1 py-2" value={f.to} onChange={(e) => set('to', e.target.value)} />
        </label>
        {active && (
          <button className="btn-ghost mb-0.5 px-3 py-2 text-xs" onClick={() => setF({ ...EMPTY, drive: f.drive })}>
            <X className="size-3.5" aria-hidden="true" /> Clear
          </button>
        )}
      </div>

      {error && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
      {!s ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading statistics...
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi label="Applications" value={s.total} />
            <Kpi label="GitHub connected" value={s.profiles.github} sub={pct(s.profiles.github, s.total)} />
            <Kpi label="LinkedIn connected" value={s.profiles.linkedin} sub={pct(s.profiles.linkedin, s.total)} />
            <Kpi label="Both connected" value={s.profiles.both} sub={pct(s.profiles.both, s.total)} />
            <Kpi label="Selected" value={s.byStatus.accepted || 0} sub={pct(s.byStatus.accepted || 0, s.total)} />
          </div>

          <ChartCard title="Applications per day" subtitle="Last 60 days (IST)">
            <Columns title="Applications per day" data={s.daily.map((d) => ({ label: d.date.slice(5), value: d.n }))} />
          </ChartCard>

          <div className="grid gap-4 lg:grid-cols-2">
            <ChartCard title="Connected profiles" subtitle="Who added GitHub, LinkedIn, or both">
              <Donut
                title="Connected profiles"
                center={{ value: String(s.total), label: 'applicants' }}
                data={[
                  { label: 'GitHub and LinkedIn', value: s.profiles.both, color: '#4ade80' },
                  { label: 'GitHub only', value: s.profiles.githubOnly, color: '#a855f7' },
                  { label: 'LinkedIn only', value: s.profiles.linkedinOnly, color: '#60a5fa' },
                  { label: 'Neither', value: s.profiles.none, color: '#52525b' },
                ]}
              />
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4 text-xs">
                {PROFILE_OPTIONS.slice(1).map((o) => (
                  <Link key={o.value} href={`/admin/applications?${new URLSearchParams({ ...(f.drive ? { drive: f.drive } : {}), profiles: o.value })}`} className="chip hover:text-ink">
                    View: {o.label}
                  </Link>
                ))}
              </div>
            </ChartCard>

            <ChartCard title="Status" subtitle="Where applications are in review">
              <Donut
                title="Application status"
                center={{ value: String(s.total), label: 'total' }}
                data={STATUS.map((x) => ({ label: x.label, value: s.byStatus[x.key] || 0, color: x.color }))}
              />
            </ChartCard>

            <ChartCard title="Status by year">
              <StackedBars
                title="Status by academic year"
                keys={STATUS}
                rows={YEARS.filter((y) => s.statusByYear[y]).map((y) => ({ label: `${y} yr`, values: s.statusByYear[y] }))}
              />
            </ChartCard>

            <ChartCard title="Branches">
              <BarList title="Applications by branch" data={Object.entries(s.byCourse).map(([label, value]) => ({ label, value }))} />
            </ChartCard>

            <ChartCard title="Languages (first years)" subtitle="Top 12 picked on the form">
              <BarList title="Languages known" data={s.languages.map((l, i) => ({ label: l.name, value: l.n, color: CHART_COLORS[(i + 2) % CHART_COLORS.length] }))} />
            </ChartCard>

            <ChartCard title="Other profiles" subtitle={`${s.profiles.extraLinks} applicants added coding profiles`}>
              <BarList title="Extra profile links" data={s.extraLabels.map((l) => ({ label: l.name, value: l.n, color: '#22d3ee' }))} />
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
                <div>
                  <p className="text-faint">Regular entry</p>
                  <p className="text-lg font-semibold">{s.byEntry.regular || 0}</p>
                </div>
                <div>
                  <p className="text-faint">Lateral entry</p>
                  <p className="text-lg font-semibold">{s.byEntry.lateral || 0}</p>
                </div>
              </div>
            </ChartCard>
          </div>
        </div>
      )}
    </>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-2xl font-semibold">{value}</p>
      <p className="text-xs text-faint">
        {label}
        {sub && <span className="ml-1 text-brand">{sub}</span>}
      </p>
    </div>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <label className="text-xs text-faint">
      {label}
      <select className="input mt-1 py-2" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
