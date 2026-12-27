'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import type { MatchListItemDTO } from '@krikbuzz/shared';
import { Activity, ArrowRight, Globe2, MapPin, Radio } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { TeamCrest } from '@/components/CricketVisuals';
import { api } from '@/lib/api';

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchListItemDTO[]>([]);
  const [externalFeed, setExternalFeed] = useState<Awaited<
    ReturnType<typeof api.getExternalLiveMatches>
  > | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'LIVE' | 'UPCOMING' | 'COMPLETED'>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      api
        .listMatches()
        .then((res) => {
          if (active) setMatches(res.matches);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    api
      .getExternalLiveMatches()
      .then((ext) => {
        if (active) setExternalFeed(ext);
      })
      .catch(() => {});
    const timer = window.setInterval(load, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const featured = matches.find((m) => m.id === 'demo') ?? matches[0];
  const filtered = matches.filter((m) => (filter === 'ALL' ? true : m.status === filter));

  return (
    <div className="min-h-dvh pb-20 text-slate-100 md:pb-10">
      <Navbar />

      <main id="main-content" className="mx-auto max-w-[1400px] px-3 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-50">
              Live Cricket Scores &amp; Match Center
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Always-live autonomous broadcast on Match ID{' '}
              <code className="font-mono font-bold text-[#b8f550]">demo</code>
            </p>
          </div>
        </div>

        {/* Featured Broadcast Card */}
        {featured && (
          <section
            aria-label="Featured Live Broadcast"
            className="relative mt-5 overflow-hidden rounded-2xl border border-white/10 bg-[#111827] p-5 text-white shadow-2xl sm:p-7"
          >
            <img
              src="/images/stadium-hero.jpg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#080d18]/92 via-[#111827]/80 to-[#172033]/92"
            />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white">
                <Radio className="h-3.5 w-3.5 animate-live-dot" aria-hidden="true" />
                {featured.status} · {featured.format}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-[#35c8e8]" aria-hidden="true" />
                {featured.venue}
              </span>
            </div>

            <div className="relative mt-5 grid grid-cols-1 gap-4 md:grid-cols-12 md:items-center">
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#172033]/80 p-4 md:col-span-4">
                <TeamCrest
                  shortName={featured.homeTeam.shortName}
                  primaryColor={featured.homeTeam.primaryColor}
                  secondaryColor={featured.homeTeam.secondaryColor}
                />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {featured.homeTeam.name}
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                    {featured.homeScoreText}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#172033]/80 p-4 md:col-span-4">
                <TeamCrest
                  shortName={featured.awayTeam.shortName}
                  primaryColor={featured.awayTeam.primaryColor}
                  secondaryColor={featured.awayTeam.secondaryColor}
                />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {featured.awayTeam.name}
                  </div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                    {featured.awayScoreText}
                  </div>
                </div>
              </div>
              <div className="flex flex-col justify-between gap-3 md:col-span-4 md:items-end">
                <p className="text-sm font-semibold text-[#b8f550] md:text-right">
                  {featured.statusNote}
                </p>
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#b8f550] px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg transition hover:brightness-110"
                >
                  <span>Open Live Match Centre</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Highlightly-style Live Cricket Scores Grid */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-100">All Matches</h2>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter matches">
            {(['ALL', 'LIVE', 'UPCOMING', 'COMPLETED'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilter(status)}
                className={`min-h-[36px] rounded-lg px-3.5 py-1 text-xs font-bold transition ${
                  filter === status
                    ? 'bg-[#b8f550] text-slate-950'
                    : 'border border-white/10 bg-[#111827] text-slate-300 hover:bg-[#172033]'
                }`}
              >
                {status === 'ALL' ? 'All' : status[0] + status.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {loading ? (
            <div className="h-44 animate-pulse rounded-2xl bg-[#111827]" />
          ) : filtered.length === 0 ? (
            <div className="col-span-full rounded-2xl border border-dashed border-white/15 bg-[#111827] p-8 text-center text-sm text-slate-400">
              No matches in this filter right now.
            </div>
          ) : (
            filtered.map((m) => (
              <article
                key={m.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#111827] p-5 shadow-md transition hover:border-[#35c8e8]/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-400">{m.title}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                        m.status === 'LIVE'
                          ? 'bg-rose-500/20 text-rose-400'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      <Activity className="h-3 w-3" aria-hidden="true" />
                      {m.status}
                    </span>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TeamCrest
                          shortName={m.homeTeam.shortName}
                          primaryColor={m.homeTeam.primaryColor}
                          secondaryColor={m.homeTeam.secondaryColor}
                          size="sm"
                        />
                        <span className="font-bold text-slate-100">{m.homeTeam.name}</span>
                      </div>
                      <span className="font-display text-sm font-extrabold text-[#b8f550] tabular-nums">
                        {m.homeScoreText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TeamCrest
                          shortName={m.awayTeam.shortName}
                          primaryColor={m.awayTeam.primaryColor}
                          secondaryColor={m.awayTeam.secondaryColor}
                          size="sm"
                        />
                        <span className="font-bold text-slate-100">{m.awayTeam.name}</span>
                      </div>
                      <span className="font-display text-sm font-extrabold text-[#35c8e8] tabular-nums">
                        {m.awayScoreText}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                  <span className="truncate text-xs font-medium text-slate-300">
                    {m.statusNote}
                  </span>
                  <Link
                    href={m.id === 'demo' ? '/' : `/matches/${m.id}`}
                    className="shrink-0 rounded-lg bg-[#35c8e8] px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:brightness-110"
                  >
                    Watch
                  </Link>
                </div>
              </article>
            ))
          )}
        </div>

        {/* Real-World Cricket Provider Live Feed */}
        <section aria-label="Real-World Cricket Feed" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe2 className="h-5 w-5 text-[#35c8e8]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-100">
                World Cricket Feed (External Provider Adapter)
              </h2>
            </div>
            {externalFeed?.configured ? (
              <span className="rounded-full bg-[#b8f550]/15 px-3 py-1 text-xs font-bold text-[#b8f550]">
                Connected: {externalFeed.provider}
              </span>
            ) : (
              <span className="rounded-full border border-white/10 bg-[#111827] px-3 py-1 text-xs font-bold text-slate-400">
                API Key Not Configured
              </span>
            )}
          </div>

          {!externalFeed?.configured ? (
            <div className="mt-3 rounded-2xl border border-dashed border-white/15 bg-[#111827] p-5 text-sm text-slate-300">
              <p className="font-semibold text-slate-100">
                Ready for real-world live matches (CricAPI, EntitySport, or Sportmonks).
              </p>
              <p className="mt-1 text-xs text-slate-400">
                To auto-discover real international, IPL, and domestic fixtures without fake scores, set{' '}
                <code className="font-mono font-bold text-[#35c8e8]">CRICKET_PROVIDER</code> and{' '}
                <code className="font-mono font-bold text-[#35c8e8]">CRICKET_API_KEY</code> on the backend service.
              </p>
            </div>
          ) : externalFeed.error ? (
            <div className="mt-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs font-semibold text-rose-300">
              Provider error: {externalFeed.error}
            </div>
          ) : externalFeed.fixtures.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-white/10 bg-[#111827] p-5 text-xs text-slate-400">
              No active external matches returned by {externalFeed.provider} at this moment.
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {externalFeed.fixtures.map((fx) => (
                <article
                  key={fx.externalId}
                  className="rounded-2xl border border-white/10 bg-[#111827] p-4 shadow-md"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#35c8e8]">{fx.matchType}</span>
                    <span className="rounded-full bg-[#172033] px-2 py-0.5 text-[11px] font-bold text-slate-200">
                      {fx.matchStarted && !fx.matchEnded ? 'LIVE' : fx.matchEnded ? 'ENDED' : 'UPCOMING'}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-slate-100">{fx.name}</h3>
                  <p className="mt-1 text-xs text-slate-400">{fx.venue}</p>
                  {fx.scores.length > 0 && (
                    <div className="mt-3 space-y-1 text-xs font-bold text-slate-200 tabular-nums">
                      {fx.scores.map((sc) => (
                        <div key={sc.inning} className="flex justify-between">
                          <span className="truncate pr-2 text-slate-400">{sc.inning}</span>
                          <span className="text-[#b8f550]">
                            {sc.runs}/{sc.wickets} ({sc.overs})
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="mt-3 border-t border-white/10 pt-2 text-xs font-semibold text-[#35c8e8]">
                    {fx.statusText}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
