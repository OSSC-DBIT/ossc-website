'use client';

import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { uploadImage } from '@/lib/api';
import { cn, safeHref } from '@/lib/utils';

export function Toast({ message, tone = 'ok', onDone }: { message: string; tone?: 'ok' | 'error'; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 4000);
    return () => clearTimeout(t);
  }, [message, onDone]);
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'fixed right-5 bottom-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm shadow-2xl',
        tone === 'error' ? 'border-red-500/40 bg-[#2a0f12] text-red-200' : 'border-brand/40 bg-elevated text-ink',
      )}
    >
      {message}
    </div>
  );
}

export function useToast() {
  const [toast, setToast] = useState<{ message: string; tone: 'ok' | 'error' } | null>(null);
  return {
    show: (message: string, tone: 'ok' | 'error' = 'ok') => setToast({ message, tone }),
    node: toast ? <Toast message={toast.message} tone={toast.tone} onDone={() => setToast(null)} /> : null,
  };
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  // Callers pass a new onClose on every render (inline arrows). Keep the latest one in a ref so the
  // effect below runs only when the modal opens. If it depended on onClose, it re-ran on every
  // keystroke and moved focus away from the field being typed in.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Start on the first form field, not the close button in the header.
    const root = ref.current;
    (root?.querySelector<HTMLElement>('[data-modal-body] input:not([type=hidden]),[data-modal-body] select,[data-modal-body] textarea') ?? root)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:p-8" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div ref={ref} tabIndex={-1} className={cn('card relative w-full bg-surface p-6 shadow-2xl outline-none', wide ? 'max-w-3xl' : 'max-w-xl')}>
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id="modal-title" className="text-lg font-semibold">
            {title}
          </h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-faint hover:bg-white/5 hover:text-ink" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div data-modal-body>{children}</div>
      </div>
    </div>
  );
}

export function Field({ label, htmlFor, error, hint, children, className }: { label: string; htmlFor?: string; error?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="label">
        {label}
      </label>
      {children}
      {error ? <p className="mt-1.5 text-xs text-red-300">{error}</p> : hint ? <p className="mt-1.5 text-xs text-faint">{hint}</p> : null}
    </div>
  );
}

export function TagsInput({ id, value, onChange, placeholder }: { id?: string; value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const parts = draft.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) onChange([...new Set([...value, ...parts])]);
    setDraft('');
  };
  return (
    <div className="input flex flex-wrap items-center gap-1.5 py-2">
      {value.map((t) => (
        <span key={t} className="chip gap-1 text-ink">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} aria-label={`Remove ${t}`} className="text-faint hover:text-ink">
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        id={id}
        className="min-w-24 flex-1 bg-transparent text-sm outline-none"
        value={draft}
        placeholder={value.length ? '' : placeholder || 'Type and press Enter'}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={add}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
        }}
      />
    </div>
  );
}

export function ImageField({ id, value, onChange }: { id?: string; value: string; onChange: (v: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const preview = safeHref(value);
  return (
    <div>
      <div className="flex items-center gap-3">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="size-14 rounded-xl border border-line object-cover" />
        ) : (
          <div className="flex size-14 items-center justify-center rounded-xl border border-dashed border-line-strong text-faint">
            <ImagePlus className="size-5" aria-hidden="true" />
          </div>
        )}
        <div className="flex flex-1 flex-col gap-2">
          <input id={id} className="input" placeholder="https://... or upload" value={value} onChange={(e) => onChange(e.target.value)} />
          <div className="flex gap-2">
            <label className="btn-ghost cursor-pointer px-3 py-1.5 text-xs">
              {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <ImagePlus className="size-3.5" aria-hidden="true" />}
              Upload
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                disabled={busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setBusy(true);
                  setError('');
                  try {
                    onChange(await uploadImage(file));
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Upload failed');
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
            {value && (
              <button type="button" className="btn-ghost px-3 py-1.5 text-xs" onClick={() => onChange('')}>
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
      {error && <p className="mt-1.5 text-xs text-red-300">{error}</p>}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-sm">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn('relative h-6 w-11 rounded-full border transition-colors', checked ? 'border-brand bg-brand/80' : 'border-line-strong bg-elevated')}
      >
        <span className={cn('absolute top-0.5 left-0.5 size-4.5 rounded-full bg-white transition-transform', checked && 'translate-x-5')} />
      </button>
      {label}
    </label>
  );
}

/** ISO string <-> value for <input type="datetime-local"> in the browser's timezone. */
export function toLocalInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60_000).toISOString().slice(0, 16);
}

export function fromLocalInput(v: string) {
  if (!v) return '';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}
