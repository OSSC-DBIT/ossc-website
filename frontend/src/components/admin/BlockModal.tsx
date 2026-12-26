'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import type { BlockEntry } from '@/lib/types';
import { Field, Modal } from './ui';

type Target = { name: string; applicationId?: string; applicantId?: string };

/** Block a known person (`target`), or anyone by typed-in details when `target` is null. */
export function BlockModal({ target, onClose, onDone }: { target: Target | null; onClose: () => void; onDone: (b: BlockEntry) => void }) {
  const [f, setF] = useState({ name: '', email: '', usn: '', phone: '', github: '', reason: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const json = target ? { applicationId: target.applicationId, applicantId: target.applicantId, reason: f.reason } : f;
      onDone((await api<{ item: BlockEntry }>('/blocks', { method: 'POST', json })).item);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not block');
      setBusy(false);
    }
  }

  return (
    <Modal title={target ? `Block ${target.name}` : 'Block someone'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {target
            ? 'They cannot apply or edit an application, also not from another account with the same email, USN, phone or GitHub. Existing applications stay as they are.'
            : 'Fill in at least one of email, USN, phone or GitHub. Anyone matching one of them cannot apply.'}
        </p>
        {!target && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name (for your records)" htmlFor="b-name" className="sm:col-span-2">
              <input id="b-name" className="input" maxLength={100} value={f.name} onChange={set('name')} />
            </Field>
            <Field label="Email" htmlFor="b-email">
              <input id="b-email" type="email" className="input" value={f.email} onChange={set('email')} />
            </Field>
            <Field label="USN / registration number" htmlFor="b-usn">
              <input id="b-usn" className="input" maxLength={30} value={f.usn} onChange={set('usn')} />
            </Field>
            <Field label="Phone" htmlFor="b-phone">
              <input id="b-phone" type="tel" className="input" maxLength={30} value={f.phone} onChange={set('phone')} />
            </Field>
            <Field label="GitHub username" htmlFor="b-github">
              <input id="b-github" className="input" maxLength={100} value={f.github} onChange={set('github')} />
            </Field>
          </div>
        )}
        <Field label="Reason (admins only)" htmlFor="b-reason">
          <textarea id="b-reason" rows={3} maxLength={500} className="input" value={f.reason} onChange={set('reason')} />
        </Field>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-danger" disabled={busy}>
            {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Block
          </button>
        </div>
      </form>
    </Modal>
  );
}
