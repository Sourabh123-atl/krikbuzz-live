'use client';

import React, { useState } from 'react';
import { Navbar } from './Navbar';
import { ScoreboardHero } from './ScoreboardHero';
import { CommentaryFeed } from './CommentaryFeed';
import { PredictionPanel } from './PredictionPanel';
import { FanChatPanel } from './FanChatPanel';
import { AskMatchPanel } from './AskMatchPanel';
import { LeaderboardPanel } from './LeaderboardPanel';
import { useLiveMatch } from './useLiveMatch';
import { AlertCircle, Bot, MessageSquare, Radio, RefreshCw, Sparkles, Trophy } from 'lucide-react';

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

  const latestBall = balls[0] ?? null;

  return (
    <div className="min-h-dvh pb-20 md:pb-10">
      <Navbar connectionState={connectionState} latencyMs={latencyMs} />

      <main id="main-content" className="mx-auto max-w-7xl px-3 pt-4 sm:px-6 sm:pt-6">
        {loading && !snapshot ? (
          <div className="space-y-4">
            <div className="h-56 animate-pulse rounded-3xl bg-slate-200/80" />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="h-80 animate-pulse rounded-3xl bg-slate-200/80 lg:col-span-7" />
              <div className="h-80 animate-pulse rounded-3xl bg-slate-200/80 lg:col-span-5" />
            </div>
          </div>
        ) : error && !snapshot ? (
          <div
            role="alert"
            className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm"
          >
            <AlertCircle className="mx-auto h-10 w-10 text-rose-600" aria-hidden="true" />
            <h1 className="mt-3 font-display text-lg font-bold text-slate-900">
              Unable to connect to Krikbuzz Live API
            </h1>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
            <button
              type="button"
              onClick={() => void reload()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-electric-600 px-4 py-2 text-sm font-bold text-white hover:bg-electric-700"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry Connection
            </button>
          </div>
        ) : snapshot ? (
          <div className="space-y-5">
            <ScoreboardHero
              snapshot={snapshot}
              connectionState={connectionState}
              latestBall={latestBall}
              balls={balls}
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
                  <div className="rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Top Batter
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-slate-900 sm:text-sm">
                      {topBatter && topBatter.ballsFaced > 0
                        ? `${topBatter.shortName} · ${topBatter.runs} (${topBatter.ballsFaced})`
                        : 'Opening Stand'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Lead Bowler
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-slate-900 sm:text-sm">
                      {bestBowler && bestBowler.oversBowledBalls > 0
                        ? `${bestBowler.shortName} · ${bestBowler.wicketsTaken}/${bestBowler.runsConceded}`
                        : 'Opening Spell'}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Innings Boundaries
                    </div>
                    <div className="mt-0.5 text-xs font-extrabold text-electric-700 tabular-nums sm:text-sm">
                      {innFours}×4 · {innSixes}×6
                    </div>
                  </div>
                  <div className="rounded-2xl border border-limeaccent-500/30 bg-limeaccent-100/40 px-3.5 py-2.5 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-limeaccent-700">
                      Autonomous Feed
                    </div>
                    <div className="mt-0.5 truncate text-xs font-extrabold text-slate-900 sm:text-sm">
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
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm"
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
                      className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        selected
                          ? 'bg-gradient-to-r from-electric-600 to-vivid-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Desktop 2-column Broadcast Layout & Mobile Conditional Sections */}
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
              {/* Left / Main Column */}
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
                  />
                </div>
              </div>

              {/* Right Column: Predictions, Fan Chat, Leaderboard */}
              <aside className="space-y-5 lg:col-span-5" aria-label="Match Interactive Panels">
                <div className={mobileSection === 'predict' ? 'block' : 'hidden lg:block'}>
                  <PredictionPanel
                    windows={windows}
                    latestSequence={snapshot.latestSequence}
                    onSubmitted={recordLocalPrediction}
                  />
                </div>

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
  );
}
