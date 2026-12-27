'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  formatBallBadge,
  formatOvers,
  type BallEventDTO,
  type MatchSnapshotDTO,
} from '@krikbuzz/shared';
import {
  BarChart3,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  History,
  Loader2,
  Pause,
  Play,
  Radio,
  Users,
} from 'lucide-react';
import { ManhattanChart, PitchMapPanel, PitchVisualizer } from './CricketVisuals';

interface CommentaryFeedProps {
  snapshot: MatchSnapshotDTO;
  balls: BallEventDTO[];
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
}

type FeedTab = 'commentary' | 'scorecard' | 'stats' | 'squads';
type CommentaryFilter = 'ALL' | 'HIGHLIGHTS' | 'WICKETS' | 'SIXES' | 'FOURS';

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
  const [filter, setFilter] = useState<CommentaryFilter>('ALL');
  const [autoScroll, setAutoScroll] = useState(true);
  const [collapsedOvers, setCollapsedOvers] = useState<Record<string, boolean>>({});
  const feedTopRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const tabOrder: FeedTab[] = ['commentary', 'scorecard', 'stats', 'squads'];

  useEffect(() => {
    if (autoScroll && activeTab === 'commentary' && balls.length > 0 && feedTopRef.current) {
      feedTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [balls[0]?.sequence, autoScroll, activeTab]);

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

  const activeCycleBalls = useMemo(
    () => balls.filter((b) => b.cycleId === snapshot.cycleId),
    [balls, snapshot.cycleId]
  );

  const filteredBalls = useMemo(() => {
    return activeCycleBalls.filter((b) => {
      if (filter === 'ALL') return true;
      if (filter === 'HIGHLIGHTS') {
        return b.eventType !== 'BALL' || b.isWicket || b.isBoundary || b.isSix;
      }
      if (filter === 'WICKETS') return b.isWicket;
      if (filter === 'SIXES') return b.isSix;
      if (filter === 'FOURS') return b.isBoundary;
      return true;
    });
  }, [activeCycleBalls, filter]);

  // Group deliveries by (inningsNumber, overNumber) preserving newest-first order
  const groupedOvers = useMemo(() => {
    const groups: Array<{
      key: string;
      inningsNumber: number;
      overNumber: number;
      totalRuns: number;
      wickets: number;
      endSummary: string;
      items: BallEventDTO[];
    }> = [];
    const map = new Map<string, (typeof groups)[number]>();

    for (const b of filteredBalls) {
      const key = `${b.inningsNumber}-${b.overNumber}`;
      let group = map.get(key);
      if (!group) {
        group = {
          key,
          inningsNumber: b.inningsNumber,
          overNumber: b.overNumber,
          totalRuns: 0,
          wickets: 0,
          endSummary: b.scoreSummary,
          items: [],
        };
        map.set(key, group);
        groups.push(group);
      }
      group.items.push(b);
      if (b.eventType === 'BALL') {
        group.totalRuns += b.totalRuns;
        if (b.isWicket) group.wickets += 1;
      }
    }
    return groups;
  }, [filteredBalls]);

  const boundaryCount = activeCycleBalls.filter((b) => b.eventType === 'BALL' && b.isBoundary).length;
  const sixCount = activeCycleBalls.filter((b) => b.eventType === 'BALL' && b.isSix).length;
  const wicketCount = activeCycleBalls.filter((b) => b.eventType === 'BALL' && b.isWicket).length;
  const latestBall = activeCycleBalls[0] ?? null;

  const toggleOver = (key: string) => {
    setCollapsedOvers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      aria-label="Match Feed, Scorecard, Analytics, and Squads"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      {/* Accessible Tablist */}
      <div className="border-b border-slate-200 px-3 pt-2 sm:px-5">
        <div
          role="tablist"
          aria-label="Match detail sections"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
        >
          {[
            { id: 'commentary', label: 'Commentary', icon: Radio },
            { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
            { id: 'stats', label: 'Analytics', icon: BarChart3 },
            { id: 'squads', label: 'Squads', icon: Users },
          ].map((t) => {
            const Icon = t.icon;
            const selected = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`tab-${t.id}`}
                aria-selected={selected}
                onClick={() => setActiveTab(t.id as FeedTab)}
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-2 px-4 py-2.5 text-sm font-bold transition ${
                  selected ? 'text-electric-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{t.label}</span>
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-electric-600"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Swipeable Panel Container */}
      <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} className="p-4 sm:p-5">
        {/* Commentary Panel */}
        <div role="tabpanel" aria-labelledby="tab-commentary" hidden={activeTab !== 'commentary'}>
          <div className="mb-4">
            <PitchVisualizer
              balls={activeCycleBalls}
              latestBall={latestBall}
              activeInnings={activeInnings}
            />
          </div>

          {/* CREX Filter Chips + Auto-Scroll Toggle */}
          <div ref={feedTopRef} className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" role="group" aria-label="Filter commentary">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'HIGHLIGHTS', label: 'Highlights' },
                  { id: 'WICKETS', label: 'Wickets' },
                  { id: 'SIXES', label: '6s' },
                  { id: 'FOURS', label: '4s' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`min-h-[34px] shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                    filter === chip.id
                      ? 'bg-electric-600 text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              {autoScroll ? (
                <>
                  <Pause className="h-3 w-3 text-electric-600" aria-hidden="true" />
                  <span>Pause Auto-Scroll</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 text-limeaccent-600" aria-hidden="true" />
                  <span>Resume Auto-Scroll</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-3">
            {groupedOvers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                {filter === 'ALL'
                  ? 'Waiting for the opening delivery from the simulator…'
                  : 'No deliveries match this filter yet in the active cycle.'}
              </div>
            ) : (
              groupedOvers.map((group, gIdx) => {
                const isCollapsed = Boolean(collapsedOvers[group.key]);
                return (
                  <div
                    key={group.key}
                    className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/50"
                  >
                    {group.overNumber > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleOver(group.key)}
                        aria-expanded={!isCollapsed}
                        className="flex w-full items-center justify-between gap-2 bg-slate-100/80 px-3.5 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-200/70"
                      >
                        <div className="flex items-center gap-2">
                          {isCollapsed ? (
                            <ChevronRight className="h-4 w-4 text-slate-500" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-500" aria-hidden="true" />
                          )}
                          <span>
                            INNINGS {group.inningsNumber} · OVER {group.overNumber}
                          </span>
                          <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-electric-700 border border-slate-200 tabular-nums">
                            {group.totalRuns} run{group.totalRuns === 1 ? '' : 's'}
                            {group.wickets > 0 ? ` · ${group.wickets}W` : ''}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {group.endSummary}
                        </span>
                      </button>
                    )}

                    {!isCollapsed && (
                      <div className="space-y-2 p-2.5">
                        {group.items.map((ball, index) => {
                          const overBadge =
                            ball.extraType === 'WIDE'
                              ? `${ball.overLabel} (Wd)`
                              : ball.extraType === 'NO_BALL'
                                ? `${ball.overLabel} (Nb)`
                                : `${ball.overLabel} ov`;

                          return (
                            <article
                              key={ball.sequence}
                              className={`rounded-xl border p-3 transition ${getCardHighlight(ball)} ${
                                gIdx === 0 && index === 0 ? 'animate-ball-pop' : ''
                              }`}
                            >
                              <div className="flex items-start gap-3">
                                <span
                                  className={`mt-0.5 inline-flex h-8 min-w-[36px] shrink-0 items-center justify-center rounded-xl px-1.5 text-xs font-bold tabular-nums ${getPillClass(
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
                                        {overBadge}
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
                                          {ball.extraType === 'WIDE'
                                            ? `WIDE (+${ball.extraRuns})`
                                            : `NO BALL (${ball.runsOffBat} bat + ${ball.extraRuns} extra)`}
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
                          );
                        })}
                      </div>
                    )}
                  </div>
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

        {/* Scorecard + Fall of Wickets Panel */}
        <div role="tabpanel" aria-labelledby="tab-scorecard" hidden={activeTab !== 'scorecard'}>
          <div className="space-y-6">
            {snapshot.innings.map((inn) => {
              const fowBalls = activeCycleBalls
                .filter(
                  (b) =>
                    b.eventType === 'BALL' &&
                    b.inningsNumber === inn.inningsNumber &&
                    b.isWicket
                )
                .sort((a, b) => a.sequence - b.sequence);

              return (
                <div key={inn.id} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5">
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

                  {/* Fall of Wickets Timeline */}
                  {fowBalls.length > 0 && (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Fall of Wickets
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {fowBalls.map((wb, idx) => (
                          <span
                            key={wb.sequence}
                            className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 font-semibold text-slate-800 tabular-nums"
                          >
                            <span className="font-bold text-rose-600">#{idx + 1}</span>{' '}
                            {wb.dismissedPlayerName ?? 'Batter'} ({wb.overLabel} ov)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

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
              );
            })}
          </div>
        </div>

        {/* Analytics Panel: Pitch Map + Manhattan + Run Progression Worm */}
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
                Fours (Cycle)
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-slate-900 tabular-nums">
                {boundaryCount}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Sixes (Cycle)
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
                {wicketCount} wicket(s)
              </div>
            </div>
          </div>

          <PitchMapPanel
            balls={activeCycleBalls}
            inningsNumber={snapshot.currentInningsNumber}
          />

          <ManhattanChart
            balls={activeCycleBalls}
            inningsNumber={snapshot.currentInningsNumber}
          />
        </div>

        {/* Squads / Players Panel */}
        <div role="tabpanel" aria-labelledby="tab-squads" hidden={activeTab !== 'squads'}>
          {activeInnings ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {activeInnings.battingTeamName} (Batting XI)
                </h3>
                <ul className="mt-3 space-y-2">
                  {activeInnings.batters.slice(0, 11).map((p) => (
                    <li
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{p.name}</span>
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {p.role.replace('_', ' ')}
                        </span>
                      </div>
                      <span className="font-bold text-electric-700 tabular-nums">
                        {p.ballsFaced > 0 ? `${p.runs} (${p.ballsFaced})` : 'Yet to bat'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {activeInnings.bowlingTeamName} (Bowling &amp; Field XI)
                </h3>
                <ul className="mt-3 space-y-2">
                  {activeInnings.bowlers.map((bw) => (
                    <li
                      key={bw.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{bw.name}</span>
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {bw.role.replace('_', ' ')}
                        </span>
                      </div>
                      <span className="font-bold text-vivid-700 tabular-nums">
                        {formatOvers(bw.oversBowledBalls)}-{bw.runsConceded}-{bw.wicketsTaken}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
