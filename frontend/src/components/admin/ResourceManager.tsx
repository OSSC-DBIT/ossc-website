'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { EyeOff, Loader2, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { PageTitle } from './AdminShell';
import { Field, ImageField, Modal, TagsInput, Toggle, fromLocalInput, toLocalInput, useToast } from './ui';

export type FieldDef = {
  name: string;
  label: string;
  type: 'text' | 'textarea' | 'url' | 'number' | 'datetime' | 'select' | 'tags' | 'image' | 'toggle';
  options?: { value: string; label: string }[];
  hint?: string;
  placeholder?: string;
  wide?: boolean;
  rows?: number;
};

type Item = { _id: string; published?: boolean; featured?: boolean } & Record<string, unknown>;

interface Props {
  title: string;
  intro: string;
  endpoint: string;
  singular: string;
  fields: FieldDef[];
  defaults: Record<string, unknown>;
  searchKeys: string[];
  renderRow: (item: Item) => React.ReactNode;
  filter?: { key: string; options: { value: string; label: string }[] };
  /** Extra header buttons; receives a function that reloads the list. */
  actions?: (reload: () => Promise<void>) => React.ReactNode;
}

export function ResourceManager({ title, intro, endpoint, singular, fields, defaults, searchKeys, renderRow, filter, actions }: Props) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('');
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      setItems((await api<{ items: Item[] }>(`${endpoint}?all=1`)).items);
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Could not load', 'error');
      setItems([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endpoint]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (items ?? []).filter(
      (it) =>
        (!filter || !group || it[filter.key] === group) &&
        (!needle || searchKeys.some((k) => String(it[k] ?? '').toLowerCase().includes(needle))),
    );
  }, [items, q, group, filter, searchKeys]);

  function openNew() {
    setErrors({});
    setFormError('');
    setEditing({ ...defaults });
  }

  function openEdit(item: Item) {
    setErrors({});
    setFormError('');
    setEditing({ ...item });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    setErrors({});
    setFormError('');
    const body: Record<string, unknown> = {};
    for (const f of fields) {
      let v = editing[f.name];
      if (f.type === 'number') v = Number(v) || 0;
      if (f.type === 'datetime') v = v ? String(v) : f.name === 'endDate' ? null : '';
      body[f.name] = v;
    }
    try {
      const id = editing._id as string | undefined;
      if (id) await api(`${endpoint}/${id}`, { method: 'PATCH', json: body });
      else await api(endpoint, { method: 'POST', json: body });
      setEditing(null);
      toast.show(`${singular} saved`);
      await load();
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        if (err.fields) setErrors(err.fields);
      } else setFormError('Save failed');
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: Item) {
    if (!confirm(`Delete this ${singular.toLowerCase()}? This cannot be undone.`)) return;
    try {
      await api(`${endpoint}/${item._id}`, { method: 'DELETE' });
      toast.show(`${singular} deleted`);
      await load();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  }

  const set = (name: string, value: unknown) => setEditing((prev) => (prev ? { ...prev, [name]: value } : prev));

  return (
    <>
      <PageTitle title={title} intro={intro}>
        {actions?.(load)}
        <button className="btn-primary" onClick={openNew}>
          <Plus className="size-4" aria-hidden="true" /> New {singular.toLowerCase()}
        </button>
      </PageTitle>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" aria-hidden="true" />
          <input className="input pl-9" placeholder="Search" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {filter && (
          <select className="input sm:w-48" aria-label="Filter" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All</option>
            {filter.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="card divide-y divide-line overflow-hidden">
        {items === null ? (
          <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading...
          </div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            {items.length ? 'Nothing matches.' : `No ${title.toLowerCase()} yet. Create the first one.`}
          </div>
        ) : (
          visible.map((item) => (
            <div key={item._id} className="flex items-center gap-4 p-4 hover:bg-white/[0.02]">
              <div className="min-w-0 flex-1">{renderRow(item)}</div>
              <div className="flex shrink-0 items-center gap-1.5">
                {item.featured && <Star className="size-4 text-brand" aria-label="Featured" />}
                {item.published === false && (
                  <span className="chip">
                    <EyeOff className="size-3" aria-hidden="true" /> Hidden
                  </span>
                )}
                <button onClick={() => openEdit(item)} className="rounded-lg p-2 text-faint hover:bg-white/5 hover:text-ink" aria-label="Edit">
                  <Pencil className="size-4" />
                </button>
                <button onClick={() => remove(item)} className="rounded-lg p-2 text-faint hover:bg-red-500/10 hover:text-red-300" aria-label="Delete">
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {editing && (
        <Modal title={`${editing._id ? 'Edit' : 'New'} ${singular.toLowerCase()}`} onClose={() => setEditing(null)} wide>
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
            {formError && (
              <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200 sm:col-span-2">
                {formError}
              </p>
            )}
            {fields.map((f) => {
              const id = `f-${f.name}`;
              const value = editing[f.name];
              const wide = f.wide || ['textarea', 'tags', 'image'].includes(f.type);
              if (f.type === 'toggle') {
                return (
                  <div key={f.name} className="flex items-center">
                    <Toggle checked={Boolean(value)} onChange={(v) => set(f.name, v)} label={f.label} />
                  </div>
                );
              }
              let control: React.ReactNode;
              switch (f.type) {
                case 'textarea':
                  control = <textarea id={id} rows={f.rows || 4} className="input resize-y" placeholder={f.placeholder} value={String(value ?? '')} onChange={(e) => set(f.name, e.target.value)} />;
                  break;
                case 'select':
                  control = (
                    <select id={id} className="input" value={String(value ?? '')} onChange={(e) => set(f.name, e.target.value)}>
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  );
                  break;
                case 'datetime':
                  control = <input id={id} type="datetime-local" className="input" value={toLocalInput(value as string)} onChange={(e) => set(f.name, fromLocalInput(e.target.value))} />;
                  break;
                case 'tags':
                  control = <TagsInput id={id} value={(value as string[]) ?? []} onChange={(v) => set(f.name, v)} placeholder={f.placeholder} />;
                  break;
                case 'image':
                  control = <ImageField id={id} value={String(value ?? '')} onChange={(v) => set(f.name, v)} />;
                  break;
                default:
                  control = (
                    <input
                      id={id}
                      type={f.type === 'number' ? 'number' : f.type === 'url' ? 'url' : 'text'}
                      className="input"
                      placeholder={f.placeholder}
                      value={String(value ?? '')}
                      onChange={(e) => set(f.name, e.target.value)}
                    />
                  );
              }
              return (
                <Field key={f.name} label={f.label} htmlFor={id} error={errors[f.name]} hint={f.hint} className={cn(wide && 'sm:col-span-2')}>
                  {control}
                </Field>
              );
            })}
            <div className="flex justify-end gap-2 border-t border-line pt-4 sm:col-span-2">
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button className="btn-primary" disabled={busy}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden="true" />} Save
              </button>
            </div>
          </form>
        </Modal>
      )}
      {toast.node}
    </>
  );
}
