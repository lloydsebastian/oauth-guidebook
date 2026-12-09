'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogIn, LogOut, UserCheck } from 'lucide-react';

export function AuthStatusNav() {
  const router = useRouter();
  const pathname = usePathname();
  const [auth, setAuth] = useState<{
    loaded: boolean;
    authenticated: boolean;
    email?: string;
  }>({ loaded: false, authenticated: false });

  useEffect(() => {
    let active = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setAuth({
          loaded: true,
          authenticated: Boolean(d.authenticated),
          email: d.email,
        });
      })
      .catch(() => {
        if (!active) return;
        setAuth({ loaded: true, authenticated: false });
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuth({ loaded: true, authenticated: false });
    router.push('/');
    router.refresh();
  }

  if (!auth.loaded) {
    return <span className="text-xs text-slate-400">...</span>;
  }

  if (auth.authenticated) {
    return (
      <div className="flex items-center gap-2">
        <span className="hidden items-center gap-1 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 sm:inline-flex">
          <UserCheck className="h-3.5 w-3.5" />
          {auth.email}
        </span>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </div>
    );
  }

  return (
    <Link
      href="/auth"
      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
      title="Optional: Sign in to sync your guides & MCP tokens across devices"
    >
      <LogIn className="h-3.5 w-3.5 text-slate-500" />
      Sign in / Save Workspace
    </Link>
  );
}
