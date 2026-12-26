'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Award,
  LogOut,
  Radio,
  Sparkles,
  Trophy,
  UserCircle2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from './AuthProvider';

export type ConnectionState = 'live' | 'reconnecting' | 'offline';

interface NavbarProps {
  connectionState?: ConnectionState;
  latencyMs?: number | null;
  onJumpToSection?: (section: 'commentary' | 'predictions' | 'chat' | 'ask') => void;
}

export function KrikbuzzLogo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="kb-logo-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="60%" stopColor="#7C3AED" />
            <stop offset="100%" stopColor="#84CC16" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="11" fill="url(#kb-logo-grad)" />
        <circle cx="18" cy="18" r="9.5" stroke="#FFFFFF" strokeWidth="2.2" />
        <path
          d="M12.5 12.5C15.8 15.8 15.8 20.2 12.5 23.5M23.5 12.5C20.2 15.8 20.2 20.2 23.5 23.5"
          stroke="#A3E635"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="27" cy="9" r="3" fill="#A3E635" />
      </svg>
      <span className="flex items-center gap-1.5">
        <span className="font-display text-lg font-extrabold tracking-tight text-slate-900">
          KRIKBUZZ
        </span>
        <span className="rounded-md bg-gradient-to-r from-electric-600 to-vivid-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
          LIVE
        </span>
      </span>
    </span>
  );
}

export function Navbar({
  connectionState = 'live',
  latencyMs = null,
}: NavbarProps) {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useAuth();

  const navItems = [
    { href: '/', label: 'Match Centre', icon: Radio },
    { href: '/matches', label: 'Matches', icon: Activity },
    { href: '/predictions', label: 'Predictions', icon: Sparkles },
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-3 sm:px-6">
          <Link href="/" className="shrink-0 rounded-xl py-1" aria-label="Krikbuzz Live home">
            <KrikbuzzLogo />
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/' || pathname.startsWith('/matches/demo')
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition ${
                    active
                      ? 'bg-electric-50 text-electric-700 ring-1 ring-electric-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                connectionState === 'live'
                  ? 'border-limeaccent-500/30 bg-limeaccent-100/70 text-limeaccent-700'
                  : connectionState === 'reconnecting'
                    ? 'border-amber-300 bg-amber-50 text-amber-800'
                    : 'border-rose-300 bg-rose-50 text-rose-700'
              }`}
            >
              {connectionState === 'offline' ? (
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {connectionState === 'live'
                  ? latencyMs !== null
                    ? `Live · ${latencyMs}ms`
                    : 'Live'
                  : connectionState === 'reconnecting'
                    ? 'Reconnecting'
                    : 'Offline'}
              </span>
            </div>

            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:flex">
                  <UserCircle2 className="h-4 w-4 text-electric-600" aria-hidden="true" />
                  <span className="max-w-[110px] truncate text-xs font-bold text-slate-800">
                    {user.displayName}
                  </span>
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-vivid-100 px-1.5 py-0.5 text-[11px] font-bold text-vivid-700 tabular-nums">
                    <Award className="h-3 w-3" aria-hidden="true" />
                    {user.points}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex min-h-[38px] items-center rounded-xl bg-gradient-to-r from-electric-600 to-vivid-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-electric-600/20 transition hover:brightness-110 sm:text-sm"
              >
                Sign in
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile sticky bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-4">
          {navItems.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/' || pathname.startsWith('/matches/demo')
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[54px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                  active ? 'text-electric-700' : 'text-slate-500'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-electric-600' : ''}`} aria-hidden="true" />
                <span>{item.label === 'Match Centre' ? 'Live' : item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
