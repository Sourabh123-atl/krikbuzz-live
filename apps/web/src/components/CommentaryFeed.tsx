'use client';

import React, { useRef, useState } from 'react';
import {
  formatBallBadge,
  formatOvers,
  type BallEventDTO,
  type MatchSnapshotDTO,
} from '@krikbuzz/shared';
import { BarChart3, ClipboardList, History, Loader2, Radio } from 'lucide-react';
import { ManhattanChart, PitchVisualizer } from './CricketVisuals';

interface CommentaryFeedProps {
  snapshot: MatchSnapshotDTO;
  balls: BallEventDTO[];
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}

type FeedTab = 'commentary' | 'scorecard' | 'stats';

function getCardHighlight(ball: BallEventDTO): string {
  if (ball.eventType === 'MATCH_RESET' || ball.eventType === 'INNINGS_CHANGE') {
    return 'border-vivid-200 bg-vivid-50/70';
  }
  if (ball.eventType === 'MATCH_COMPLETE') {
    return 'border-limeaccent-500/40 bg-limeaccent-100/60';
  }
  if (ball.isWicket) return 'border-rose-200 bg-rose-50/85';
  if (ball.isSix) return 'border-limeaccent-500/50 bg-limeaccent-100/55';
  if (ball.isBoundary) return 'border-electric-200 bg-electric-50/80';
  if (ball.extraType !== 'NONE') return 'border-vivid-200 bg-vivid-50/50';
  return 'border-slate-200/80 bg-white';
}

function getPillClass(ball: BallEventDTO): string {
  if (ball.eventType !== 'BALL') return 'bg-vivid-600 text-white';
  if (ball.isWicket) return 'bg-rose-600 text-white';
  if (ball.isSix) return 'bg-limeaccent-500 text-slate-950 font-extrabold';
  if (ball.isBoundary) return 'bg-electric-600 text-white';
  if (ball.extraType !== 'NONE') return 'bg-vivid-600 text-white';
  if (ball.runsOffBat === 0) return 'bg-slate-200 text-slate-700';
  return 'bg-slate-900 text-white';
}

export function CommentaryFeed({
  snapshot,
  balls,
  hasMore,
  loadingOlder,
  onLoadOlder,
}: CommentaryFeedProps) {
  const [activeTab, setActiveTab] = useState<FeedTab>('commentary');
  const touchStartX = useRef<number | null>(null);
  const tabOrder: FeedTab[] = ['commentary', 'scorecard', 'stats'];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const diff = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(diff) < 60) return;
    const idx = tabOrder.indexOf(activeTab);
    if (diff < 0 && idx < tabOrder.length - 1) setActiveTab(tabOrder[idx + 1]);
    if (diff > 0 && idx > 0) setActiveTab(tabOrder[idx - 1]);
  };

  const activeInnings =
    snapshot.innings.find((i) => i.inningsNumber === snapshot.currentInningsNumber) ??
    snapshot.innings[0];

  const boundaryCount = balls.filter((b) => b.eventType === 'BALL' && b.isBoundary).length;
  const sixCount = balls.filter((b) => b.eventType === 'BALL' && b.isSix).length;
  const wicketCount = balls.filter((b) => b.eventType === 'BALL' && b.isWicket).length;
  const latestBall = balls[0] ?? null;

  return (
    <section
      aria-label="Match Feed and Scorecard"
      className="rounded-3xl border border-slate-200/90 bg-white shadow-sm"
    >
      {/* Accessible Tablist */}
      <div className="border-b border-slate-200 px-3 pt-2 sm:px-5">
        <div
          role="tablist"
          aria-label="Match detail sections"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
        >
          <button
            type="button"
            role="tab"
            id="tab-commentary"
            aria-selected={activeTab === 'commentary'}
            onClick={() => setActiveTab('commentary')}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-bold transition ${
              activeTab === 'commentary'
                ? 'text-electric-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <Radio className="h-4 w-4" aria-hidden="true" />
            <span>Live Commentary</span>
            {activeTab === 'commentary' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-electric-600"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            id="tab-scorecard"
            aria-selected={activeTab === 'scorecard'}
            onClick={() => setActiveTab('scorecard')}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-bold transition ${
              activeTab === 'scorecard'
                ? 'text-electric-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Scorecard</span>
            {activeTab === 'scorecard' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-electric-600"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            id="tab-stats"
            aria-selected={activeTab === 'stats'}
            onClick={() => setActiveTab('stats')}
            className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-bold transition ${
              activeTab === 'stats'
                ? 'text-electric-700'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            <span>Analytics &amp; Radar</span>
            {activeTab === 'stats' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-electric-600"
              />
            )}
          </button>
        </div>
      </div>

      {/* Swipeable Panel Container */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="p-4 sm:p-5"
      >
        {/* Commentary Panel */}
        <div
          role="tabpanel"
          aria-labelledby="tab-commentary"
          hidden={activeTab !== 'commentary'}
        >
          {/* Compact Live Wagon-Wheel Radar Banner at top of commentary */}
          <div className="mb-4">
            <PitchVisualizer balls={balls} latestBall={latestBall} activeInnings={activeInnings} />
          </div>

          <div className="space-y-2.5">
            {balls.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                Waiting for the opening delivery from the simulator…
              </div>
            ) : (
              balls.map((ball, index) => {
                const isOverComplete =
                  ball.eventType === 'BALL' &&
                  ball.extraType === 'NONE' &&
                  ball.ballInOver === 6;

                return (
                  <React.Fragment key={ball.sequence}>
                    {isOverComplete && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gradient-to-r from-electric-600 to-vivid-600 px-4 py-2 text-xs font-bold text-white shadow-sm">
                        <span>END OF OVER {ball.overNumber}</span>
                        <span className="tabular-nums">{ball.scoreSummary}</span>
                      </div>
                    )}
                    <article
                      className={`rounded-2xl border p-3.5 transition ${getCardHighlight(ball)} ${
                        index === 0 ? 'animate-ball-pop' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 inline-flex h-8 min-w-[34px] shrink-0 items-center justify-center rounded-xl px-1.5 text-xs font-bold tabular-nums ${getPillClass(
                            ball
                          )}`}
                        >
                          {ball.eventType === 'BALL'
                            ? formatBallBadge({
                                runsOffBat: ball.runsOffBat,
                                extraRuns: ball.extraRuns,
                                extraType: ball.extraType,
                                isWicket: ball.isWicket,
                              })
                            : ball.eventType === 'INNINGS_CHANGE'
                              ? 'INN'
                              : ball.eventType === 'MATCH_COMPLETE'
                                ? 'WIN'
                                : 'NEW'}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-800">
                              <span className="tabular-nums text-electric-700">
                                {ball.overLabel} ov
                              </span>
                              {ball.bowlerName && ball.strikerName && (
                                <>
                                  <span className="text-slate-400">·</span>
                                  <span>
                                    {ball.bowlerName} to {ball.strikerName}
                                  </span>
                                </>
                              )}
                              {ball.isWicket && (
                                <span className="rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                  WICKET
                                </span>
                              )}
                              {ball.isSix && (
                                <span className="rounded-md bg-limeaccent-500 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-slate-950">
                                  SIX
                                </span>
                              )}
                              {ball.isBoundary && (
                                <span className="rounded-md bg-electric-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                  FOUR
                                </span>
                              )}
                              {ball.extraType !== 'NONE' && (
                                <span className="rounded-md bg-vivid-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-white">
                                  {ball.extraType === 'WIDE' ? 'WIDE' : 'NO BALL'}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                              {ball.scoreSummary}
                            </span>
                          </div>

                          <p className="mt-1 text-sm leading-relaxed text-slate-700">
                            {ball.commentary}
                          </p>
                        </div>
                      </div>
                    </article>
                  </React.Fragment>
                );
              })
            )}
          </div>

          {hasMore && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={onLoadOlder}
                disabled={loadingOlder}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60"
              >
                {loadingOlder ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <History className="h-3.5 w-3.5 text-electric-600" aria-hidden="true" />
                )}
                <span>{loadingOlder ? 'Loading...' : 'Load older deliveries'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Scorecard Panel */}
        <div
          role="tabpanel"
          aria-labelledby="tab-scorecard"
          hidden={activeTab !== 'scorecard'}
        >
          <div className="space-y-6">
            {snapshot.innings.map((inn) => (
              <div key={inn.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 px-4 py-2.5 border border-slate-200/80">
                  <span className="font-display text-sm font-bold text-slate-900">
                    {inn.battingTeamName} ({inn.inningsNumber === 1 ? '1st Innings' : '2nd Innings'})
                  </span>
                  <span className="font-display text-sm font-extrabold text-electric-700 tabular-nums">
                    {inn.runs}/{inn.wickets} ({inn.oversText} ov)
                  </span>
                </div>

                {/* Batting Table */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                    <caption className="visually-hidden">
                      {inn.battingTeamName} batting scorecard
                    </caption>
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5">Batter</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">R</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">B</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">4s</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">6s</th>
                        <th scope="col" className="px-3.5 py-2.5 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inn.batters
                        .filter(
                          (b) =>
                            b.ballsFaced > 0 ||
                            b.isOut ||
                            b.id === inn.striker?.id ||
                            b.id === inn.nonStriker?.id
                        )
                        .map((b) => {
                          const isAtCrease =
                            b.id === inn.striker?.id || b.id === inn.nonStriker?.id;
                          const sr =
                            b.ballsFaced > 0
                              ? ((b.runs / b.ballsFaced) * 100).toFixed(1)
                              : '0.0';
                          return (
                            <tr
                              key={b.id}
                              className={isAtCrease ? 'bg-electric-50/40' : 'bg-white'}
                            >
                              <td className="px-3.5 py-2.5">
                                <div className="font-semibold text-slate-900">
                                  {b.name}
                                  {b.id === inn.striker?.id ? ' *' : ''}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {b.isOut
                                    ? b.dismissalText ?? 'out'
                                    : isAtCrease
                                      ? 'not out'
                                      : 'batting'}
                                </div>
                              </td>
                              <td className="px-2.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                                {b.runs}
                              </td>
                              <td className="px-2.5 py-2.5 text-right text-slate-600 tabular-nums">
                                {b.ballsFaced}
                              </td>
                              <td className="px-2.5 py-2.5 text-right text-slate-600 tabular-nums">
                                {b.fours}
                              </td>
                              <td className="px-2.5 py-2.5 text-right text-slate-600 tabular-nums">
                                {b.sixes}
                              </td>
                              <td className="px-3.5 py-2.5 text-right text-slate-600 tabular-nums">
                                {sr}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                {/* Bowling Table */}
                <div className="overflow-x-auto rounded-2xl border border-slate-200">
                  <table className="w-full min-w-[420px] text-left text-xs sm:text-sm">
                    <caption className="visually-hidden">
                      {inn.bowlingTeamName} bowling figures
                    </caption>
                    <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5">Bowler</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">O</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">R</th>
                        <th scope="col" className="px-2.5 py-2.5 text-right">W</th>
                        <th scope="col" className="px-3.5 py-2.5 text-right">ECON</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inn.bowlers.map((bw) => {
                        const econ =
                          bw.oversBowledBalls > 0
                            ? ((bw.runsConceded * 6) / bw.oversBowledBalls).toFixed(2)
                            : '0.00';
                        return (
                          <tr key={bw.id} className="bg-white">
                            <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                              {bw.name}
                              {bw.id === inn.currentBowler?.id ? ' *' : ''}
                            </td>
                            <td className="px-2.5 py-2.5 text-right text-slate-600 tabular-nums">
                              {formatOvers(bw.oversBowledBalls)}
                            </td>
                            <td className="px-2.5 py-2.5 text-right text-slate-600 tabular-nums">
                              {bw.runsConceded}
                            </td>
                            <td className="px-2.5 py-2.5 text-right font-bold text-slate-900 tabular-nums">
                              {bw.wicketsTaken}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-slate-600 tabular-nums">
                              {econ}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Analytics & Manhattan Chart Panel */}
        <div
          role="tabpanel"
          aria-labelledby="tab-stats"
          hidden={activeTab !== 'stats'}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Current Run Rate
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-electric-700 tabular-nums">
                {activeInnings ? activeInnings.runRate.toFixed(2) : '0.00'}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Fours (Recent)
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                {boundaryCount}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Sixes (Recent)
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-limeaccent-700 tabular-nums">
                {sixCount}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Extras Breakdown
              </div>
              <div className="mt-1 text-sm font-bold text-vivid-700 tabular-nums">
                {activeInnings
                  ? `${activeInnings.extras} (${activeInnings.wides} Wd, ${activeInnings.noBalls} Nb)`
                  : '0'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {wicketCount} recent wicket(s)
              </div>
            </div>
          </div>

          <ManhattanChart
            balls={balls}
            inningsNumber={snapshot.currentInningsNumber}
          />
        </div>
      </div>
    </section>
  );
}
