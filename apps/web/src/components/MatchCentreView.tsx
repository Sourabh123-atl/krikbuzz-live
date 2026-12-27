'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Navbar } from './Navbar';
import { ScoreboardHero } from './ScoreboardHero';
import { CommentaryFeed } from './CommentaryFeed';
import { PredictionPanel } from './PredictionPanel';
import { FanChatPanel } from './FanChatPanel';
import { AskMatchPanel } from './AskMatchPanel';
import { LeaderboardPanel } from './LeaderboardPanel';
import { computeWinProbability } from './CricketVisuals';
import { PlayerProfileModal, type SelectedPlayerContext } from './PlayerProfileModal';
import { useLiveMatch } from './useLiveMatch';
import {
  Activity,
  AlertCircle,
  Bot,
  Camera,
  Flame,
  MessageSquare,
  Radio,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';

type MobileSection = 'feed' | 'predict' | 'chat' | 'ask' | 'ranks';

export function MatchCentreView({ matchId = 'demo' }: { matchId?: string }) {
  const {
    snapshot,
    balls,
    windows,
    chatMessages,
    leaderboard,
    currentUserRank,
    connectionState,
    latencyMs,
    loading,
    error,
    hasMoreBalls,
    loadingOlder,
    loadOlderBalls,
    recordLocalPrediction,
    appendLocalChatMessage,
    reload,
  } = useLiveMatch(matchId);

  const [mobileSection, setMobileSection] = useState<MobileSection>('feed');
  const [selectedPlayer, setSelectedPlayer] = useState<SelectedPlayerContext | null>(null);

  const latestBall = balls[0] ?? null;
  const winProb = snapshot ? computeWinProbability(snapshot) : undefined;
  const recentMoments = balls
    .filter((b) => b.isWicket || b.isSix || b.isBoundary)
    .slice(0, 3);

  return (
    <div className="min-h-dvh pb-20 text-slate-100 md:pb-10">
      <Navbar connectionState={connectionState} latencyMs={latencyMs} />

      <div className="mx-auto flex max-w-[1520px] gap-5 px-3 pt-4 sm:px-6 sm:pt-5">
        {/* Crickiz-style Compact Left Broadcast Sidebar on XL Desktops */}
        <aside
          aria-label="Broadcast quick navigation"
          className="hidden w-52 shrink-0 flex-col gap-4 xl:flex"
        >
          <div className="overflow-hidden rounded-2xl border border-[#35c8e8]/30 bg-gradient-to-br from-[#35c8e8]/20 via-[#172033] to-[#b8f550]/15 p-3.5 shadow-lg">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#b8f550] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-950">
              Krikbuzz +
            </div>
            <div className="mt-2 font-display text-sm font-extrabold text-white">
              Pro Cricket Telemetry
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
              2s live ball engine, pitch radar, wagon wheel &amp; AI match centre.
            </p>
          </div>

          <nav className="rounded-2xl border border-white/10 bg-[#111827] p-2.5 text-xs font-semibold">
            <div className="px-2.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Broadcast Menu
            </div>
            <ul className="space-y-1">
              {[
                { href: '/', label: 'Match Centre', icon: Radio, active: true },
                { href: '/matches', label: 'Live Matches', icon: Activity, active: false },
                { href: '/predictions', label: 'Predictions', icon: Sparkles, active: false },
                { href: '/leaderboard', label: 'Leaderboard', icon: Trophy, active: false },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`flex items-center justify-between rounded-xl px-3 py-2 transition ${
                        item.active
                          ? 'bg-[#172033] font-bold text-[#b8f550] ring-1 ring-[#b8f550]/30'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {item.label}
                      </span>
                      {item.active && (
                        <span className="h-2 w-2 rounded-full bg-[#b8f550]" aria-hidden="true" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="rounded-2xl border border-white/10 bg-[#111827] p-3.5 text-xs">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#35c8e8]">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Live Cycle Feed
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              PostgreSQL persisted sequence replay ensures zero missed deliveries across reconnects.
            </p>
          </div>
        </aside>

        <main id="main-content" className="min-w-0 flex-1">
        {loading && !snapshot ? (
          <div className="space-y-4">
            <div className="h-56 animate-pulse rounded-2xl bg-[#111827]" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="h-80 animate-pulse rounded-2xl bg-[#111827] lg:col-span-7" />
              <div className="h-80 animate-pulse rounded-2xl bg-[#111827] lg:col-span-5" />
            </div>
          </div>
        ) : error && !snapshot ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/30 bg-[#111827] p-8 text-center shadow-lg"
          >
            <AlertCircle className="mx-auto h-10 w-10 text-rose-400" aria-hidden="true" />
            <h1 className="mt-3 font-display text-lg font-bold text-slate-100">
              Unable to connect to Krikbuzz Live API
            </h1>
            <p className="mt-1 text-sm text-slate-400">{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#b8f550] px-4 py-2 text-sm font-extrabold text-slate-950 hover:brightness-110"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry Connection
            </button>
          </div>
        ) : snapshot ? (
          <div className="space-y-4">
            <ScoreboardHero
              snapshot={snapshot}
              connectionState={connectionState}
              latestBall={latestBall}
              balls={balls}
              onSelectPlayer={setSelectedPlayer}
            />

            {/* Broadcast Highlights Telemetry Strip */}
            {(() => {
              const activeInn =
                snapshot.innings.find((i) => i.inningsNumber === snapshot.currentInningsNumber) ??
                snapshot.innings[0];
              const topBatter = activeInn
                ? [...activeInn.batters].sort((a, b) => b.runs - a.runs)[0]
                : null;
              const bestBowler = activeInn
                ? [...activeInn.bowlers].sort(
                    (a, b) => b.wicketsTaken - a.wicketsTaken || a.runsConceded - b.runsConceded
                  )[0]
                : null;
              const innFours = activeInn
                ? activeInn.batters.reduce((s, b) => s + b.fours, 0)
                : 0;
              const innSixes = activeInn
                ? activeInn.batters.reduce((s, b) => s + b.sixes, 0)
                : 0;
              return (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Top Batter
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-slate-100 sm:text-sm">
                      {topBatter && topBatter.ballsFaced > 0
                        ? `${topBatter.shortName} · ${topBatter.runs} (${topBatter.ballsFaced})`
                        : 'Opening Stand'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Lead Bowler
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-slate-100 sm:text-sm">
                      {bestBowler && bestBowler.oversBowledBalls > 0
                        ? `${bestBowler.shortName} · ${bestBowler.wicketsTaken}/${bestBowler.runsConceded}`
                        : 'Opening Spell'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#111827] px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Innings Boundaries
                    </div>
                    <div className="mt-0.5 text-xs font-extrabold text-[#35c8e8] tabular-nums sm:text-sm">
                      {innFours}×4 · {innSixes}×6
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#b8f550]/25 bg-[#172033] px-3.5 py-2.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#b8f550]">
                      Autonomous Feed
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-slate-100 sm:text-sm">
                      1 ball / 2s · Auto-Replay
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Mobile section quick-switcher (< lg) */}
            <div className="lg:hidden">
              <div
                role="tablist"
                aria-label="Mobile match centre sections"
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl border border-white/10 bg-[#111827] p-1.5"
              >
                {[
                  { id: 'feed', label: 'Ball Feed', icon: Radio },
                  { id: 'predict', label: 'Predict', icon: Sparkles },
                  { id: 'chat', label: 'Fan Chat', icon: MessageSquare },
                  { id: 'ask', label: 'Ask AI', icon: Bot },
                  { id: 'ranks', label: 'Ranks', icon: Trophy },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const selected = mobileSection === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setMobileSection(tab.id as MobileSection)}
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        selected
                          ? 'bg-[#b8f550] text-slate-950'
                          : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop Broadcast Grid */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              <div className="space-y-5 lg:col-span-7">
                <div className={mobileSection === 'ask' ? 'block' : 'hidden lg:block'}>
                  <AskMatchPanel matchId={matchId} />
                </div>

                <div className={mobileSection === 'feed' ? 'block' : 'hidden lg:block'}>
                  <CommentaryFeed
                    snapshot={snapshot}
                    balls={balls}
                    hasMore={hasMoreBalls}
                    loadingOlder={loadingOlder}
                    onLoadOlder={() => void loadOlderBalls()}
                    onSelectPlayer={setSelectedPlayer}
                  />
                </div>
              </div>

              <aside className="space-y-5 lg:col-span-5" aria-label="Match Interactive Panels">
                <div className={mobileSection === 'predict' ? 'block' : 'hidden lg:block'}>
                  <PredictionPanel
                    windows={windows}
                    latestSequence={snapshot.latestSequence}
                    winProb={winProb}
                    onSubmitted={recordLocalPrediction}
                  />
                </div>

                {/* Crickiz-style Match Photos & Live Moments Strip */}
                <section
                  aria-label="Match Moments Gallery"
                  className="hidden rounded-2xl border border-white/10 bg-[#111827] p-4 shadow-lg lg:block"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Camera className="h-4 w-4 text-[#35c8e8]" aria-hidden="true" />
                      <h2 className="font-display text-sm font-bold text-slate-100">
                        Match Moments &amp; Visuals
                      </h2>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#b8f550]">
                      Live Highlights
                    </span>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {[
                      {
                        img: '/images/stadium-hero.jpg',
                        tag: recentMoments[0]?.isWicket
                          ? 'WICKET'
                          : recentMoments[0]?.isSix
                            ? 'MAXIMUM'
                            : 'STADIUM LIVE',
                        caption:
                          recentMoments[0]?.commentary ??
                          `${snapshot.homeTeam.name} vs ${snapshot.awayTeam.name} under floodlights at ${snapshot.venue}.`,
                      },
                      {
                        img: '/images/cricket-field.jpg',
                        tag: recentMoments[1] ? `${recentMoments[1].overLabel} OV` : 'TURF RADAR',
                        caption:
                          recentMoments[1]?.commentary ??
                          'Fast outfield and true bounce encouraging stroke play across the V.',
                      },
                      {
                        img: '/images/cricket-trophy.jpg',
                        tag: `CYCLE #${snapshot.cycleNumber}`,
                        caption:
                          recentMoments[2]?.commentary ??
                          `${snapshot.title} — Fan Prediction Championship active.`,
                      },
                    ].map((card, idx) => (
                      <div
                        key={idx}
                        className="group relative flex items-center gap-3 overflow-hidden rounded-xl border border-white/10 bg-[#172033] p-2 transition hover:border-[#35c8e8]/40"
                      >
                        <img
                          src={card.img}
                          alt=""
                          aria-hidden="true"
                          className="h-14 w-20 shrink-0 rounded-lg object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="inline-block rounded bg-[#b8f550]/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-[#b8f550]">
                            {card.tag}
                          </span>
                          <p className="mt-1 line-clamp-2 text-[11px] font-medium leading-snug text-slate-200">
                            {card.caption}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <div className={mobileSection === 'chat' ? 'block' : 'hidden lg:block'}>
                  <FanChatPanel
                    matchId={matchId}
                    messages={chatMessages}
                    onNewMessage={appendLocalChatMessage}
                  />
                </div>

                <div className={mobileSection === 'ranks' ? 'block' : 'hidden lg:block'}>
                  <LeaderboardPanel
                    entries={leaderboard}
                    currentUserRank={currentUserRank}
                  />
                </div>
              </aside>
            </div>
          </div>
        ) : null}
        </main>
      </div>

      <PlayerProfileModal
        selected={selectedPlayer}
        onClose={() => setSelectedPlayer(null)}
      />
    </div>
  );
}
