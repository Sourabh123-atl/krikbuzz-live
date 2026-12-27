'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Award,
  Clock,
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
          <linearGradient id="kb-logo-dark" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#35C8E8" />
            <stop offset="100%" stopColor="#B8F550" />
          </linearGradient>
        </defs>
        <rect width="36" height="36" rx="10" fill="#172033" stroke="url(#kb-logo-dark)" strokeWidth="1.5" />
        <circle cx="18" cy="18" r="9" stroke="#F8FAFC" strokeWidth="2" />
        <path
          d="M12.5 12.5C15.8 15.8 15.8 20.2 12.5 23.5M23.5 12.5C20.2 15.8 20.2 20.2 23.5 23.5"
          stroke="#B8F550"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="27" cy="9" r="3" fill="#B8F550" />
      </svg>
      <span className="flex items-center gap-1.5">
        <span className="font-display text-lg font-extrabold tracking-tight text-slate-50">
          KRIKBUZZ
        </span>
        <span className="rounded bg-[#b8f550] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950">
          LIVE
        </span>
      </span>
    </span>
  );
}

export function Navbar({ connectionState = 'live', latencyMs = null }: NavbarProps) {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useAuth();
  const [clockText, setClockText] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'Asia/Kolkata',
        }).format(new Date());
        setClockText(`${formatted.toUpperCase()} IST`);
      } catch {
        setClockText('LIVE IST');
      }
    };
    updateClock();
    const timer = setInterval(updateClock, 30_000);
    return () => clearInterval(timer);
  }, []);

  const navItems = [
    { href: '/', label: 'Match Centre', icon: Radio },
    { href: '/matches', label: 'Live Matches', icon: Activity },
    { href: '/predictions', label: 'Predictions', icon: Sparkles },
    { href: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#080d18]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1520px] items-center justify-between gap-3 px-3 sm:px-6">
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
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                    active
                      ? 'bg-[#172033] text-[#b8f550] ring-1 ring-[#b8f550]/30'
                      : 'text-slate-400 hover:bg-[#111827] hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {clockText && (
              <div className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-[#111827] px-2.5 py-1 text-[11px] font-bold text-slate-300 tabular-nums lg:inline-flex">
                <Clock className="h-3 w-3 text-[#35c8e8]" aria-hidden="true" />
                <span>{clockText}</span>
              </div>
            )}
            <div
              role="status"
              aria-live="polite"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                connectionState === 'live'
                  ? 'border-[#b8f550]/30 bg-[#b8f550]/10 text-[#b8f550]'
                  : connectionState === 'reconnecting'
                    ? 'border-amber-400/30 bg-amber-500/10 text-amber-300'
                    : 'border-rose-400/30 bg-rose-500/10 text-rose-300'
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
                <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#111827] px-3 py-1.5 sm:flex">
                  <UserCircle2 className="h-4 w-4 text-[#35c8e8]" aria-hidden="true" />
                  <span className="max-w-[110px] truncate text-xs font-bold text-slate-100">
                    {user.displayName}
                  </span>
                  <span className="inline-flex items-center gap-0.5 rounded bg-[#b8f550]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#b8f550] tabular-nums">
                    <Award className="h-3 w-3" aria-hidden="true" />
                    {user.points}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  aria-label="Sign out"
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-white/10 bg-[#111827] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-[#172033] hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="inline-flex min-h-[38px] items-center rounded-xl bg-[#b8f550] px-4 py-1.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-110 sm:text-sm"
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
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#080d18]/95 backdrop-blur-md md:hidden"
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
                  active ? 'text-[#b8f550]' : 'text-slate-400'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#b8f550]' : ''}`} aria-hidden="true" />
                <span>{item.label === 'Match Centre' ? 'Live' : item.label === 'Live Matches' ? 'Matches' : item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
