'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import {
  Archive,
  Ban,
  BarChart3,
  CalendarDays,
  ClipboardList,
  ExternalLink,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import type { Admin } from '@/lib/types';
import { cn } from '@/lib/utils';

const AdminContext = createContext<Admin | null>(null);
export const useAdmin = () => useContext(AdminContext);

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/insights', label: 'Insights', icon: BarChart3 },
  { href: '/admin/applications', label: 'Applications', icon: ClipboardList },
  { href: '/admin/drives', label: 'Drives', icon: Archive },
  { href: '/admin/signins', label: 'Sign-ins', icon: LogIn },
  { href: '/admin/blocked', label: 'Blocked', icon: Ban },
  { href: '/admin/mail', label: 'Mail', icon: Mail },
  { href: '/admin/contributors', label: 'Contributors', icon: GitPullRequest },
  { href: '/admin/events', label: 'Events', icon: CalendarDays },
  { href: '/admin/members', label: 'Members', icon: Users },
  { href: '/admin/projects', label: 'Projects', icon: FolderGit2 },
  { href: '/admin/settings', label: 'Site content', icon: Settings },
  { href: '/admin/account', label: 'Admins & account', icon: ShieldCheck },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [open, setOpen] = useState(false);

  // UI guard only; every admin API call is authorised server-side.
  useEffect(() => {
    api<{ admin: Admin }>('/auth/me')
      .then((r) => setAdmin(r.admin))
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) router.replace('/admin/login');
      });
  }, [router]);

  useEffect(() => setOpen(false), [pathname]);

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    router.replace('/admin/login');
  }

  if (!admin) {
    return (
      <div className="flex min-h-dvh items-center justify-center text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Loading" />
      </div>
    );
  }

  const active = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

  const nav = (
    <nav aria-label="Admin" className="flex flex-1 flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={active(href) ? 'page' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors',
            active(href) ? 'bg-brand/10 text-brand' : 'text-muted-foreground hover:bg-white/[0.04] hover:text-ink',
          )}
        >
          <Icon className="size-4" aria-hidden="true" />
          {label}
        </Link>
      ))}
      <div className="mt-auto space-y-1 border-t border-line pt-4">
        <a href="/" target="_blank" className="flex items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground hover:text-ink">
          <ExternalLink className="size-4" aria-hidden="true" /> View site
        </a>
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-muted-foreground hover:text-ink">
          <LogOut className="size-4" aria-hidden="true" /> Sign out
        </button>
        <p className="truncate px-3 pt-2 text-xs text-faint">{admin.email}</p>
      </div>
    </nav>
  );

  return (
    <AdminContext.Provider value={admin}>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface/60 p-4 lg:flex">
          <Link href="/admin" className="mb-6 flex items-center gap-2.5 px-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpg" alt="" className="size-8 rounded-full ring-1 ring-brand/40" />
            <span className="font-semibold">OSSC Admin</span>
          </Link>
          {nav}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-bg/80 px-4 backdrop-blur lg:hidden">
            <span className="font-semibold">OSSC Admin</span>
            <button onClick={() => setOpen(true)} className="rounded-lg p-2 text-muted-foreground" aria-label="Open menu" aria-expanded={open}>
              <Menu className="size-5" />
            </button>
          </header>
          {open && (
            <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
              <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
              <div className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-line bg-surface p-4">
                <button onClick={() => setOpen(false)} className="mb-4 self-end rounded-lg p-2 text-muted-foreground" aria-label="Close menu">
                  <X className="size-5" />
                </button>
                {nav}
              </div>
            </div>
          )}
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 p-5 sm:p-8">
            {children}
          </main>
        </div>
      </div>
    </AdminContext.Provider>
  );
}

export function PageTitle({ title, intro, children }: { title: string; intro?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
