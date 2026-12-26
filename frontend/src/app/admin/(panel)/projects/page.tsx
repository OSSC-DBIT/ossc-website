'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Star } from 'lucide-react';
import { api } from '@/lib/api';
import type { GithubOverview, Project, RepoInfo } from '@/lib/types';
import { ResourceManager, type FieldDef } from '@/components/admin/ResourceManager';
import { useToast } from '@/components/admin/ui';

const FIELDS: FieldDef[] = [
  { name: 'name', label: 'Name *', type: 'text' },
  { name: 'repo', label: 'GitHub repo', type: 'text', placeholder: 'OSSC-DBIT/website', hint: 'owner/name. Stars, forks and language are pulled live.' },
  { name: 'description', label: 'Description', type: 'textarea', rows: 3, hint: 'Falls back to the GitHub description when empty.' },
  { name: 'homepage', label: 'Live URL', type: 'url', placeholder: 'https://' },
  {
    name: 'status',
    label: 'Status',
    type: 'select',
    options: [
      { value: 'active', label: 'Active' },
      { value: 'maintained', label: 'Maintained' },
      { value: 'archived', label: 'Archived' },
    ],
  },
  { name: 'order', label: 'Sort order', type: 'number' },
  { name: 'tags', label: 'Tags', type: 'tags' },
  { name: 'maintainers', label: 'Maintainers (GitHub usernames)', type: 'tags' },
  { name: 'image', label: 'Logo', type: 'image' },
  { name: 'featured', label: 'Featured on home page', type: 'toggle' },
  { name: 'published', label: 'Published', type: 'toggle' },
];

/** Public repositories of the club's GitHub organization that are not club projects yet. */
function PromoteRepos({ onAdded }: { onAdded: () => void }) {
  const [repos, setRepos] = useState<RepoInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const [github, projects] = await Promise.all([api<GithubOverview>('/github/overview'), api<{ items: Project[] }>('/projects?all=1')]);
      const added = new Set(projects.items.map((p) => p.repo.toLowerCase()));
      setRepos(github.repos.filter((r) => !added.has(r.fullName.toLowerCase())));
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function promote(r: RepoInfo, featured: boolean) {
    setBusy(r.fullName);
    try {
      await api('/projects', { method: 'POST', json: { name: r.name, repo: r.fullName, description: '', homepage: '', status: 'active', order: 0, tags: r.language ? [r.language] : [], maintainers: [], image: '', featured, published: true } });
      toast.show(featured ? `${r.name} is on the home page and the Open Source page` : `${r.name} is now a club project`);
      onAdded();
      await load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Could not add it', 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="card mb-8 p-5" aria-labelledby="promote">
      <h2 id="promote" className="font-semibold">Add from GitHub</h2>
      <p className="mt-1 text-sm text-muted-foreground">Repositories of the club&apos;s organization that are not club projects yet. For a repository somewhere else, use the button for a new project below.</p>
      {failed ? (
        <p className="mt-4 text-sm text-muted-foreground">GitHub is not available right now.</p>
      ) : !repos ? (
        <Loader2 className="mt-4 size-4 animate-spin" aria-label="Loading" />
      ) : !repos.length ? (
        <p className="mt-4 text-sm text-muted-foreground">Every repository is a club project already.</p>
      ) : (
        <ul className="mt-4 max-h-96 divide-y divide-line overflow-y-auto">
          {repos.map((r) => (
            <li key={r.fullName} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 basis-60">
                <p className="truncate font-mono text-sm">{r.name}</p>
                <p className="truncate text-xs text-faint">{r.description || 'No description on GitHub'}</p>
              </div>
              <div className="flex gap-2">
                <button className="btn-ghost px-3 py-1.5 text-xs" disabled={busy !== ''} onClick={() => promote(r, false)} aria-label={`Add ${r.name} as a club project`}>
                  <Plus className="size-3.5" aria-hidden="true" /> Club project
                </button>
                <button className="btn-ghost px-3 py-1.5 text-xs" disabled={busy !== ''} onClick={() => promote(r, true)} aria-label={`Add ${r.name} as a club project and show it on the home page`}>
                  <Star className="size-3.5" aria-hidden="true" /> + home page
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {toast.node}
    </section>
  );
}

export default function ProjectsAdmin() {
  // Remounts the list below after a repository was added.
  const [version, setVersion] = useState(0);
  return (
    <>
    <PromoteRepos onAdded={() => setVersion((v) => v + 1)} />
    <ResourceManager
      key={version}
      title="Projects"
      intro="Club projects, shown on the Open Source page. The ones marked Featured are on the home page too."
      endpoint="/projects"
      singular="Project"
      fields={FIELDS}
      defaults={{ name: '', repo: '', description: '', homepage: '', status: 'active', order: 0, tags: [], maintainers: [], image: '', featured: false, published: true }}
      searchKeys={['name', 'repo', 'description']}
      renderRow={(p) => {
        const gh = p.github as { stars?: number } | null | undefined;
        return (
          <div>
            <p className="truncate font-medium">{String(p.name)}</p>
            <p className="truncate font-mono text-xs text-faint">
              {String(p.repo || 'no repo')}
              {gh ? ` - ${gh.stars ?? 0} stars` : p.repo ? ' - repo not found on GitHub' : ''}
            </p>
          </div>
        );
      }}
    />
    </>
  );
}
