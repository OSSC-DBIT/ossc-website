'use client';

import { ResourceManager, type FieldDef } from '@/components/admin/ResourceManager';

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

export default function ProjectsAdmin() {
  return (
    <ResourceManager
      title="Projects"
      intro="Curated open-source projects on the OSS page. All public org repos are listed there automatically too."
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
  );
}
