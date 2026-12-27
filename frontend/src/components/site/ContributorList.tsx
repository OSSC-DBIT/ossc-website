'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { ContributionPerson } from '@/lib/types';
import { displayName, formatDate } from '@/lib/utils';

/** Members and their merged pull requests. Search appears once the list is long. */
export function ContributorList({ people }: { people: ContributionPerson[] }) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = (c: ContributionPerson) => !q || [c.login, c.name, ...c.organizations.map((o) => o.owner)].some((t) => t.toLowerCase().includes(q));
  const none = !people.some(matches);
  return (
    <div>
      {people.length > 10 && <input type="search" className="input mb-8 max-w-md" placeholder="Search a member or organization" aria-label="Search contributors" value={query} onChange={(e) => setQuery(e.target.value)} />}
      <div className="border-t border-border">
        {people.map((c) => (
          // Hidden rather than removed, so opened rows stay open while searching.
          <details key={c.login} hidden={!matches(c)} className="group border-b border-border">
            <summary className="flex cursor-pointer list-none items-center gap-4 py-4 sm:gap-6 [&::-webkit-details-marker]:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.avatarUrl} alt="" loading="lazy" width={48} height={48} className="size-12 rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xl font-semibold sm:text-2xl">{displayName(c.name || c.login)}</span>
                <span className="block truncate text-sm text-faint">
                  @{c.login}, {c.orgCount} organization{c.orgCount === 1 ? '' : 's'}
                </span>
              </span>
              <span className="whitespace-nowrap">
                <span className="display text-3xl leading-none tabular-nums">{c.prCount}</span> <span className="text-sm text-muted-foreground">PR{c.prCount === 1 ? '' : 's'}</span>
              </span>
              <Plus className="size-6 shrink-0 text-brand transition-transform duration-300 group-open:rotate-45" aria-hidden="true" />
            </summary>
            <div className="grid gap-8 pt-2 pb-8 sm:grid-cols-[1fr_2fr] sm:pl-[4.5rem]">
              <ul className="space-y-1.5 text-muted-foreground">
                {c.organizations.map((o) => (
                  <li key={o.owner}>
                    <a href={`https://github.com/${o.owner}`} target="_blank" rel="noreferrer" className="hover:text-foreground">
                      {o.owner} <span className="font-semibold text-amber">{o.prCount}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <div>
                <ul className="space-y-4">
                  {c.recent.map((p) => (
                    <li key={p.url}>
                      <a href={p.url} target="_blank" rel="noreferrer" className="block hover:text-brand-strong">
                        <span className="block font-mono text-[15px] [overflow-wrap:anywhere]">{p.title}</span>
                        <span className="block text-sm text-faint">
                          {p.repo}#{p.number}, {formatDate(p.mergedAt)}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
                <a href={`https://github.com/pulls?q=${encodeURIComponent(`is:pr is:merged author:${c.login}`)}`} target="_blank" rel="noreferrer" className="link mt-6 inline-block text-[15px]">
                  All merged pull requests on GitHub
                </a>
              </div>
            </div>
          </details>
        ))}
        {none && <p className="border-b border-border py-6 text-muted-foreground">Nobody matches that search.</p>}
      </div>
    </div>
  );
}
