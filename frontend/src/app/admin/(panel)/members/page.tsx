'use client';

import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { ResourceManager, type FieldDef } from '@/components/admin/ResourceManager';
import { Avatar } from '@/components/site/ui';

const GROUPS = [
  { value: 'core', label: 'Core member' },
  { value: 'member', label: 'Member' },
  { value: 'mentor', label: 'Mentor' },
  { value: 'faculty', label: 'Faculty leads' },
  { value: 'alumni', label: 'Alumni' },
];

const FIELDS: FieldDef[] = [
  { name: 'name', label: 'Name *', type: 'text' },
  { name: 'group', label: 'Section on the Members page', type: 'select', options: GROUPS },
  { name: 'role', label: 'Role / title', type: 'text', placeholder: 'President, DSA Lead, Member...' },
  { name: 'domain', label: 'Domain', type: 'text', placeholder: 'AI & Development' },
  { name: 'batch', label: 'Batch / year', type: 'text', placeholder: '2027 or 3rd year CSE' },
  { name: 'order', label: 'Sort order', type: 'number', hint: 'Lower numbers show first within a section.' },
  { name: 'github', label: 'GitHub', type: 'text', placeholder: 'github.com/username or username', hint: 'Paste the profile link or the username. Their GitHub photo is used when no photo is uploaded.' },
  { name: 'linkedin', label: 'LinkedIn', type: 'text', placeholder: 'linkedin.com/in/username', hint: 'Paste the profile link.' },
  { name: 'website', label: 'Website / portfolio', type: 'url', placeholder: 'https://', wide: true },
  { name: 'bio', label: 'Short bio', type: 'textarea', rows: 3 },
  { name: 'avatar', label: 'Photo', type: 'image' },
  { name: 'published', label: 'Show on the Members page', type: 'toggle' },
];

export default function MembersAdmin() {
  const [importing, setImporting] = useState(false);
  const [msg, setMsg] = useState('');

  return (
    <ResourceManager
      title="Members"
      intro="Everyone on the public Members page, in two main sections: Core members and Members. Edit a person to change their photo, details, GitHub and LinkedIn; changes show on the site straight away."
      endpoint="/members"
      singular="Member"
      fields={FIELDS}
      defaults={{ name: '', role: '', group: 'member', domain: '', batch: '', order: 0, github: '', linkedin: '', website: '', bio: '', avatar: '', published: true }}
      searchKeys={['name', 'role', 'domain', 'github']}
      filter={{ key: 'group', options: GROUPS }}
      actions={(reload) => (
        <>
          <button
            className="btn-ghost"
            disabled={importing}
            title="Add an entry for every OSSC-DBIT GitHub org member who does not have one yet"
            onClick={async () => {
              setImporting(true);
              setMsg('');
              try {
                const r = await api<{ created: number }>('/contributors/import-members', { method: 'POST' });
                setMsg(r.created ? `Imported ${r.created} core member${r.created === 1 ? '' : 's'} from GitHub.` : 'Everyone from the GitHub org is already listed.');
                await reload();
              } catch (e) {
                setMsg(e instanceof Error ? e.message : 'Import failed');
              } finally {
                setImporting(false);
              }
            }}
          >
            {importing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />} Import core members from GitHub
          </button>
          {msg && (
            <p role="status" className="w-full text-sm text-muted-foreground">
              {msg}
            </p>
          )}
        </>
      )}
      renderRow={(m) => (
        <div className="flex items-center gap-3">
          <Avatar size="sm" name={String(m.name)} src={String(m.avatar || (m.github ? `https://github.com/${m.github}.png?size=80` : ''))} />
          <div className="min-w-0">
            <p className="truncate font-medium">{String(m.name)}</p>
            <p className="truncate text-xs text-faint">
              {GROUPS.find((g) => g.value === m.group)?.label}
              {m.role ? ` - ${String(m.role)}` : ''}
              {m.github ? ` - @${String(m.github)}` : ''}
              {m.linkedin ? ' - LinkedIn' : ''}
              {!m.avatar && ' - no photo yet'}
            </p>
          </div>
        </div>
      )}
    />
  );
}
