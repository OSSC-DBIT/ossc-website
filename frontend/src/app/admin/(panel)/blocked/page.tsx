'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ban, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { BlockEntry } from '@/lib/types';
import { formatDateTime } from '@/lib/utils';
import { PageTitle } from '@/components/admin/AdminShell';
import { BlockModal } from '@/components/admin/BlockModal';
import { useToast } from '@/components/admin/ui';

export default function BlockedAdmin() {
  const [items, setItems] = useState<BlockEntry[] | null>(null);
  const [adding, setAdding] = useState(false);
  const toast = useToast();

  const load = useCallback(
    () =>
      api<{ items: BlockEntry[] }>('/blocks')
        .then((r) => setItems(r.items))
        .catch((e) => {
          toast.show(e.message, 'error');
          setItems((p) => p ?? []);
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function unblock(b: BlockEntry) {
    if (!confirm(`Unblock ${b.name || 'this person'}? They will be able to apply again.`)) return;
    try {
      await api(`/blocks/${b._id}`, { method: 'DELETE' });
      toast.show('Unblocked');
      load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Could not unblock', 'error');
    }
  }

  return (
    <>
      <PageTitle title="Blocked" intro="People who cannot apply. They only see that they cannot apply, never the reason.">
        <button className="btn-primary" onClick={() => setAdding(true)}>
          <Ban className="size-4" aria-hidden="true" /> Block someone
        </button>
      </PageTitle>
      {!items ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
        </div>
      ) : items.length === 0 ? (
        <p className="card p-10 text-center text-sm text-muted-foreground">Nobody is blocked. You can also block someone from their application or sign-in.</p>
      ) : (
        <ul className="space-y-3">
          {items.map((b) => (
            <li key={b._id} className="card flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">{b.name || '(no name)'}</p>
                <p className="mt-1 text-xs break-words text-muted-foreground">{[...b.emails, ...b.usns, ...b.phones, ...b.githubLogins.map((l) => `@${l}`)].join(', ')}</p>
                {b.reason && <p className="mt-2 whitespace-pre-wrap break-words">{b.reason}</p>}
                <p className="mt-2 text-xs text-faint">
                  Blocked by {b.by}, {formatDateTime(b.createdAt)}
                </p>
              </div>
              <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => unblock(b)}>
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <BlockModal
          target={null}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            toast.show('Blocked');
            load();
          }}
        />
      )}
      {toast.node}
    </>
  );
}
