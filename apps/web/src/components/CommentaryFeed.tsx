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
  Flame,
  History,
  Info,
  Loader2,
  Pause,
  Play,
  Radio,
  Users,
} from 'lucide-react';
import {
  ManhattanChart,
  PitchMapPanel,
  PitchVisualizer,
  PlayerAvatarBadge,
} from './CricketVisuals';
import type { SelectedPlayerContext } from './PlayerProfileModal';

interface CommentaryFeedProps {
  snapshot: MatchSnapshotDTO;
  balls: BallEventDTO[];
  hasMore: boolean;
  loadingOlder: boolean;
  onLoadOlder: () => void;
  onSelectPlayer?: (ctx: SelectedPlayerContext) => void;
}

type FeedTab = 'commentary' | 'info' | 'scorecard' | 'stats' | 'squads' | 'highlights';
type CommentaryFilter = 'ALL' | 'HIGHLIGHTS' | 'WICKETS' | 'SIXES' | 'FOURS';

function getCardHighlight(ball: BallEventDTO): string {
  if (ball.eventType === 'MATCH_RESET' || ball.eventType === 'INNINGS_CHANGE') {
    return 'border-[#35c8e8]/30 bg-[#35c8e8]/10';
  }
  if (ball.eventType === 'MATCH_COMPLETE') {
    return 'border-[#b8f550]/40 bg-[#b8f550]/10';
  }
  if (ball.isWicket) return 'border-rose-500/35 bg-rose-500/10';
  if (ball.isSix) return 'border-purple-500/35 bg-purple-500/10';
  if (ball.isBoundary) return 'border-emerald-500/35 bg-emerald-500/10';
  if (ball.extraType !== 'NONE') return 'border-[#35c8e8]/30 bg-[#35c8e8]/10';
  return 'border-white/5 bg-[#111827]';
}

function getPillClass(ball: BallEventDTO): string {
  if (ball.eventType !== 'BALL') return 'bg-[#35c8e8] text-slate-950 font-extrabold';
  if (ball.isWicket) return 'bg-rose-600 text-white font-extrabold';
  if (ball.isSix) return 'bg-purple-600 text-white font-extrabold';
  if (ball.isBoundary) return 'bg-emerald-500 text-slate-950 font-extrabold';
  if (ball.extraType !== 'NONE') return 'bg-[#35c8e8] text-slate-950 font-extrabold';
  if (ball.runsOffBat === 0) return 'bg-slate-700 text-slate-200';
  return 'bg-slate-200 text-slate-950 font-bold';
}

export function CommentaryFeed({
  snapshot,
  balls,
  hasMore,
  loadingOlder,
  onLoadOlder,
  onSelectPlayer,
}: CommentaryFeedProps) {
  const [activeTab, setActiveTab] = useState<FeedTab>('commentary');
  const [filter, setFilter] = useState<CommentaryFilter>('ALL');
  const [autoScroll, setAutoScroll] = useState(false);
  const [selectedScorecardInn, setSelectedScorecardInn] = useState<number>(
    snapshot.currentInningsNumber
  );
  const [collapsedOvers, setCollapsedOvers] = useState<Record<string, boolean>>({});
  const feedScrollBoxRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const tabOrder: FeedTab[] = ['commentary', 'info', 'scorecard', 'stats', 'squads', 'highlights'];

  useEffect(() => {
    setSelectedScorecardInn(snapshot.currentInningsNumber);
  }, [snapshot.currentInningsNumber, snapshot.cycleNumber]);

  useEffect(() => {
    if (autoScroll && activeTab === 'commentary' && balls.length > 0 && feedScrollBoxRef.current) {
      feedScrollBoxRef.current.scrollTo({ top: 0, behavior: 'smooth' });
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

  const highlightMoments = useMemo(
    () =>
      activeCycleBalls
        .filter((b) => b.isWicket || b.isSix || b.isBoundary || b.eventType !== 'BALL')
        .slice(0, 8),
    [activeCycleBalls]
  );

  const boundaryCount = activeCycleBalls.filter((b) => b.eventType === 'BALL' && b.isBoundary).length;
  const sixCount = activeCycleBalls.filter((b) => b.eventType === 'BALL' && b.isSix).length;
  const wicketCount = activeCycleBalls.filter((b) => b.eventType === 'BALL' && b.isWicket).length;
  const latestBall = activeCycleBalls[0] ?? null;

  const toggleOver = (key: string) => {
    setCollapsedOvers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section
      aria-label="Match Feed, Scorecard, Analytics, Squads, and Highlights"
      className="rounded-2xl border border-white/10 bg-[#111827] text-slate-100 shadow-lg"
    >
      {/* CREX-style Clean Underline Tablist */}
      <div className="border-b border-white/10 px-3 pt-1 sm:px-5">
        <div
          role="tablist"
          aria-label="Match detail sections"
          className="no-scrollbar flex items-center gap-1 overflow-x-auto"
        >
          {[
            { id: 'commentary', label: 'Live', icon: Radio },
            { id: 'info', label: 'Info', icon: Info },
            { id: 'scorecard', label: 'Scorecard', icon: ClipboardList },
            { id: 'stats', label: 'Analytics', icon: BarChart3 },
            { id: 'squads', label: 'Squads', icon: Users },
            { id: 'highlights', label: 'Highlights', icon: Flame },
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
                className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3.5 py-2.5 text-xs font-bold transition sm:text-sm ${
                  selected ? 'text-[#b8f550]' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{t.label}</span>
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[3px] rounded-full bg-[#b8f550]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} className="p-4 sm:p-5">
        {/* Live Commentary Tab */}
        <div role="tabpanel" aria-labelledby="tab-commentary" hidden={activeTab !== 'commentary'}>
          <div className="mb-4">
            <PitchVisualizer
              balls={activeCycleBalls}
              latestBall={latestBall}
              activeInnings={activeInnings}
            />
          </div>

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto" role="group" aria-label="Filter commentary">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'HIGHLIGHTS', label: 'Highlights' },
                  { id: 'WICKETS', label: 'W' },
                  { id: 'SIXES', label: '6s' },
                  { id: 'FOURS', label: '4s' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`min-h-[32px] shrink-0 rounded-lg px-3 py-1 text-xs font-bold transition ${
                    filter === chip.id
                      ? 'bg-[#b8f550] text-slate-950'
                      : 'border border-white/10 bg-[#172033] text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#172033] px-3 py-1 text-xs font-semibold text-slate-300 hover:bg-white/10"
            >
              {autoScroll ? (
                <>
                  <Pause className="h-3 w-3 text-[#35c8e8]" aria-hidden="true" />
                  <span>Auto-Follow On</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 text-[#b8f550]" aria-hidden="true" />
                  <span>Auto-Follow Off</span>
                </>
              )}
            </button>
          </div>

          <div ref={feedScrollBoxRef} className="max-h-[680px] space-y-3 overflow-y-auto pr-1">
            {groupedOvers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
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
                    className="overflow-hidden rounded-xl border border-white/10 bg-[#172033]/50"
                  >
                    {group.overNumber > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleOver(group.key)}
                        aria-expanded={!isCollapsed}
                        className="flex w-full items-center justify-between gap-2 bg-[#172033] px-3.5 py-2 text-left text-xs font-bold text-slate-200 hover:bg-white/10"
                      >
                        <div className="flex items-center gap-2">
                          {isCollapsed ? (
                            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
                          )}
                          <span>
                            INN {group.inningsNumber} · OVER {group.overNumber}
                          </span>
                          <span className="rounded bg-[#080d18] px-2 py-0.5 text-[11px] font-bold text-[#b8f550] tabular-nums">
                            {group.totalRuns} run{group.totalRuns === 1 ? '' : 's'}
                            {group.wickets > 0 ? ` · ${group.wickets}W` : ''}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400 tabular-nums">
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
                                  className={`mt-0.5 inline-flex h-8 min-w-[36px] shrink-0 items-center justify-center rounded-lg px-1.5 text-xs tabular-nums ${getPillClass(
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
                                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-200">
                                      <span className="tabular-nums text-[#35c8e8]">
                                        {overBadge}
                                      </span>
                                      {ball.bowlerName && ball.strikerName && (
                                        <>
                                          <span className="text-slate-500">·</span>
                                          <span>
                                            {ball.bowlerName} to {ball.strikerName}
                                          </span>
                                        </>
                                      )}
                                      {ball.isWicket && (
                                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                                          WICKET
                                        </span>
                                      )}
                                      {ball.isSix && (
                                        <span className="rounded bg-purple-600 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                                          SIX
                                        </span>
                                      )}
                                      {ball.isBoundary && (
                                        <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-950">
                                          FOUR
                                        </span>
                                      )}
                                      {ball.extraType !== 'NONE' && (
                                        <span className="rounded bg-[#35c8e8] px-1.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-950">
                                          {ball.extraType === 'WIDE'
                                            ? `WIDE (+${ball.extraRuns})`
                                            : `NO BALL (${ball.runsOffBat} bat + ${ball.extraRuns} extra)`}
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                                      {ball.scoreSummary}
                                    </span>
                                  </div>

                                  <p className="mt-1 text-sm leading-relaxed text-slate-300">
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
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#172033] px-4 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10 disabled:opacity-60"
              >
                {loadingOlder ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <History className="h-3.5 w-3.5 text-[#35c8e8]" aria-hidden="true" />
                )}
                <span>{loadingOlder ? 'Loading...' : 'Load older deliveries'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Match Info Tab (MT vs DR style Venue, Format & Pitch Summary) */}
        <div role="tabpanel" aria-labelledby="tab-info" hidden={activeTab !== 'info'}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Match Fixture Info
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <dt className="text-slate-400">Series / Match</dt>
                  <dd className="font-bold text-slate-100">{snapshot.title}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <dt className="text-slate-400">Venue</dt>
                  <dd className="font-bold text-slate-100">{snapshot.venue}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <dt className="text-slate-400">Format</dt>
                  <dd className="font-bold text-[#35c8e8]">
                    {snapshot.format} · {snapshot.oversPerInnings} Overs / Innings
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Active Cycle</dt>
                  <dd className="font-bold text-[#b8f550] tabular-nums">
                    Cycle #{snapshot.cycleNumber} · Seq #{snapshot.latestSequence}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Broadcast &amp; Pitch Conditions
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <dt className="text-slate-400">Match Status</dt>
                  <dd className="font-bold text-slate-100">
                    {snapshot.resultText ?? `${snapshot.status} · Innings ${snapshot.currentInningsNumber}`}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <dt className="text-slate-400">Home / Away</dt>
                  <dd className="font-bold text-slate-100">
                    {snapshot.homeTeam.shortName} vs {snapshot.awayTeam.shortName}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-white/5 pb-1.5">
                  <dt className="text-slate-400">Feed Engine</dt>
                  <dd className="font-bold text-emerald-400">2s Autonomous + Replay</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Scorecard Rule</dt>
                  <dd className="font-bold text-slate-200">Tap any player for full stats</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Scorecard + Fall of Wickets Panel (with MT vs DR INN 1 / INN 2 Pill Switcher) */}
        <div role="tabpanel" aria-labelledby="tab-scorecard" hidden={activeTab !== 'scorecard'}>
          <div className="space-y-5">
            <div className="flex justify-center">
              <div
                role="group"
                aria-label="Select innings scorecard"
                className="inline-flex rounded-xl border border-white/10 bg-[#172033] p-1"
              >
                {snapshot.innings.map((inn) => {
                  const selected = selectedScorecardInn === inn.inningsNumber;
                  return (
                    <button
                      key={inn.id}
                      type="button"
                      onClick={() => setSelectedScorecardInn(inn.inningsNumber)}
                      className={`rounded-lg px-4 py-1.5 text-xs font-extrabold transition ${
                        selected
                          ? 'bg-[#b8f550] text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      INN {inn.inningsNumber} · {inn.battingTeamShort} ({inn.runs}/{inn.wickets})
                    </button>
                  );
                })}
              </div>
            </div>

            {snapshot.innings
              .filter((inn) => inn.inningsNumber === selectedScorecardInn)
              .map((inn) => {
              const battingTeamObj =
                inn.battingTeamId === snapshot.homeTeam.id
                  ? snapshot.homeTeam
                  : snapshot.awayTeam;
              const bowlingTeamObj =
                inn.bowlingTeamId === snapshot.homeTeam.id
                  ? snapshot.homeTeam
                  : snapshot.awayTeam;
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
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#172033] px-4 py-2.5">
                    <span className="font-display text-sm font-bold text-slate-100">
                      {inn.battingTeamName} ({inn.inningsNumber === 1 ? '1st Innings' : '2nd Innings'})
                    </span>
                    <span className="font-display text-sm font-extrabold text-[#b8f550] tabular-nums">
                      {inn.runs}-{inn.wickets} ({inn.oversText} ov)
                    </span>
                  </div>

                  {/* Batting Table */}
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full min-w-[460px] text-left text-xs sm:text-sm">
                      <caption className="visually-hidden">
                        {inn.battingTeamName} batting scorecard
                      </caption>
                      <thead className="bg-[#172033] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <tr>
                          <th scope="col" className="px-3.5 py-2.5">Batter</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">R</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">B</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">4s</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">6s</th>
                          <th scope="col" className="px-3.5 py-2.5 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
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
                                className={isAtCrease ? 'bg-[#b8f550]/5' : 'bg-[#111827]'}
                              >
                                <td className="px-3.5 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSelectPlayer?.({
                                        player: b,
                                        teamName: battingTeamObj.name,
                                        teamShort: battingTeamObj.shortName,
                                        primaryColor: battingTeamObj.primaryColor,
                                        secondaryColor: battingTeamObj.secondaryColor,
                                        innings: inn,
                                      })
                                    }
                                    className="text-left group"
                                  >
                                    <div className="font-semibold text-slate-100 group-hover:text-[#b8f550] transition">
                                      {b.name}
                                      {b.id === inn.striker?.id && (
                                        <span className="ml-1 text-[#b8f550]">*</span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                      {b.isOut
                                        ? b.dismissalText ?? 'out'
                                        : isAtCrease
                                          ? 'not out'
                                          : 'batting'}
                                    </div>
                                  </button>
                                </td>
                                <td className="px-2.5 py-2.5 text-right font-bold text-white tabular-nums">
                                  {b.runs}
                                </td>
                                <td className="px-2.5 py-2.5 text-right text-slate-300 tabular-nums">
                                  {b.ballsFaced}
                                </td>
                                <td className="px-2.5 py-2.5 text-right text-emerald-400 tabular-nums">
                                  {b.fours}
                                </td>
                                <td className="px-2.5 py-2.5 text-right text-purple-400 tabular-nums">
                                  {b.sixes}
                                </td>
                                <td className="px-3.5 py-2.5 text-right text-slate-300 tabular-nums">
                                  {sr}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  {/* Fall of Wickets */}
                  {fowBalls.length > 0 && (
                    <div className="rounded-xl border border-white/10 bg-[#172033]/70 p-3.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Fall of Wickets
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2 text-xs">
                        {fowBalls.map((wb, idx) => (
                          <span
                            key={wb.sequence}
                            className="rounded-lg border border-rose-500/30 bg-[#111827] px-2.5 py-1 font-semibold text-slate-200 tabular-nums"
                          >
                            <span className="font-bold text-rose-400">#{idx + 1}</span>{' '}
                            {wb.dismissedPlayerName ?? 'Batter'} ({wb.overLabel} ov)
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Bowling Table */}
                  <div className="overflow-x-auto rounded-xl border border-white/10">
                    <table className="w-full min-w-[420px] text-left text-xs sm:text-sm">
                      <caption className="visually-hidden">
                        {inn.bowlingTeamName} bowling figures
                      </caption>
                      <thead className="bg-[#172033] text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        <tr>
                          <th scope="col" className="px-3.5 py-2.5">Bowler</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">O</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">R</th>
                          <th scope="col" className="px-2.5 py-2.5 text-right">W</th>
                          <th scope="col" className="px-3.5 py-2.5 text-right">ECON</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {inn.bowlers.map((bw) => {
                          const econ =
                            bw.oversBowledBalls > 0
                              ? ((bw.runsConceded * 6) / bw.oversBowledBalls).toFixed(2)
                              : '0.00';
                          return (
                            <tr key={bw.id} className="bg-[#111827]">
                              <td className="px-3.5 py-2.5 font-semibold text-slate-100">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectPlayer?.({
                                      player: bw,
                                      teamName: bowlingTeamObj.name,
                                      teamShort: bowlingTeamObj.shortName,
                                      primaryColor: bowlingTeamObj.primaryColor,
                                      secondaryColor: bowlingTeamObj.secondaryColor,
                                      innings: inn,
                                    })
                                  }
                                  className="text-left hover:text-[#35c8e8] transition"
                                >
                                  {bw.name}
                                  {bw.id === inn.currentBowler?.id && (
                                    <span className="ml-1 text-[#35c8e8]">*</span>
                                  )}
                                </button>
                              </td>
                              <td className="px-2.5 py-2.5 text-right text-slate-300 tabular-nums">
                                {formatOvers(bw.oversBowledBalls)}
                              </td>
                              <td className="px-2.5 py-2.5 text-right text-slate-300 tabular-nums">
                                {bw.runsConceded}
                              </td>
                              <td className="px-2.5 py-2.5 text-right font-bold text-[#b8f550] tabular-nums">
                                {bw.wicketsTaken}
                              </td>
                              <td className="px-3.5 py-2.5 text-right text-slate-300 tabular-nums">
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

        {/* Analytics Tab */}
        <div
          role="tabpanel"
          aria-labelledby="tab-stats"
          hidden={activeTab !== 'stats'}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-[#172033] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Current Run Rate
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-[#35c8e8] tabular-nums">
                {activeInnings ? activeInnings.runRate.toFixed(2) : '0.00'}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#172033] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Fours (Cycle)
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-emerald-400 tabular-nums">
                {boundaryCount}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#172033] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Sixes (Cycle)
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-purple-400 tabular-nums">
                {sixCount}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#172033] p-3.5">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Extras Breakdown
              </div>
              <div className="mt-1 text-sm font-bold text-[#b8f550] tabular-nums">
                {activeInnings
                  ? `${activeInnings.extras} (${activeInnings.wides} Wd, ${activeInnings.noBalls} Nb)`
                  : '0'}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                {wicketCount} wicket(s)
              </div>
            </div>
          </div>

          {/* Pro Mode Side-by-Side Field Analysis: Pitch Map + Wagon Wheel */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <PitchMapPanel
              balls={activeCycleBalls}
              inningsNumber={snapshot.currentInningsNumber}
            />
            <PitchVisualizer
              balls={activeCycleBalls}
              latestBall={latestBall}
              activeInnings={activeInnings}
            />
          </div>

          <ManhattanChart
            balls={activeCycleBalls}
            inningsNumber={snapshot.currentInningsNumber}
          />
        </div>

        {/* Squads Tab (SportBuzz-style Interactive Player Profiles & Live Status) */}
        <div role="tabpanel" aria-labelledby="tab-squads" hidden={activeTab !== 'squads'}>
          {activeInnings && (() => {
            const battingTeamObj =
              activeInnings.battingTeamId === snapshot.homeTeam.id
                ? snapshot.homeTeam
                : snapshot.awayTeam;
            const bowlingTeamObj =
              activeInnings.bowlingTeamId === snapshot.homeTeam.id
                ? snapshot.homeTeam
                : snapshot.awayTeam;
            const battingXI = activeInnings.batters.slice(0, 11);
            const bowlingXI =
              activeInnings.batters.length > 11
                ? activeInnings.batters.slice(11, 22)
                : activeInnings.bowlers;

            const renderStatus = (p: (typeof battingXI)[number], isBowlingTeam: boolean) => {
              if (activeInnings.striker?.id === p.id) {
                return <span className="text-[#b8f550]">Batting * · {p.runs} ({p.ballsFaced})</span>;
              }
              if (activeInnings.nonStriker?.id === p.id) {
                return <span className="text-[#35c8e8]">Batting · {p.runs} ({p.ballsFaced})</span>;
              }
              if (activeInnings.currentBowler?.id === p.id) {
                return (
                  <span className="text-purple-300">
                    Bowling * · {p.wicketsTaken}/{p.runsConceded} ({formatOvers(p.oversBowledBalls)})
                  </span>
                );
              }
              if (p.isOut) {
                return <span className="text-rose-400">Out · {p.runs} ({p.ballsFaced})</span>;
              }
              if (isBowlingTeam && p.oversBowledBalls > 0) {
                return (
                  <span className="text-[#35c8e8]">
                    {formatOvers(p.oversBowledBalls)}-{p.runsConceded}-{p.wicketsTaken}
                  </span>
                );
              }
              if (p.ballsFaced > 0) {
                return <span className="text-slate-200">{p.runs} ({p.ballsFaced})</span>;
              }
              return <span className="text-slate-500">Ready · View Profile</span>;
            };

            return (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
                  <h3 className="font-display text-sm font-bold text-slate-100">
                    {activeInnings.battingTeamName} (Playing XI)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Tap any player for full profile &amp; match stats
                  </p>
                  <ul className="mt-3 space-y-2">
                    {battingXI.map((p) => (
                      <li key={p.id}>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPlayer?.({
                              player: p,
                              teamName: battingTeamObj.name,
                              teamShort: battingTeamObj.shortName,
                              primaryColor: battingTeamObj.primaryColor,
                              secondaryColor: battingTeamObj.secondaryColor,
                              innings: activeInnings,
                            })
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#111827] px-3 py-2 text-left text-xs transition hover:border-[#b8f550]/40 hover:bg-[#080d18]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PlayerAvatarBadge name={p.name} accentColor="#35c8e8" />
                            <div className="min-w-0">
                              <div className="truncate font-bold text-slate-100">{p.name}</div>
                              <span className="text-[10px] font-semibold uppercase text-slate-400">
                                {p.role.replace('_', ' ')}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 font-bold tabular-nums">
                            {renderStatus(p, false)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
                  <h3 className="font-display text-sm font-bold text-slate-100">
                    {activeInnings.bowlingTeamName} (Playing XI)
                  </h3>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    Tap any player for full profile &amp; match stats
                  </p>
                  <ul className="mt-3 space-y-2">
                    {bowlingXI.map((bw) => (
                      <li key={bw.id}>
                        <button
                          type="button"
                          onClick={() =>
                            onSelectPlayer?.({
                              player: bw,
                              teamName: bowlingTeamObj.name,
                              teamShort: bowlingTeamObj.shortName,
                              primaryColor: bowlingTeamObj.primaryColor,
                              secondaryColor: bowlingTeamObj.secondaryColor,
                              innings: activeInnings,
                            })
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/5 bg-[#111827] px-3 py-2 text-left text-xs transition hover:border-[#35c8e8]/40 hover:bg-[#080d18]"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <PlayerAvatarBadge
                              name={bw.name}
                              accentColor="#a855f7"
                              isBowler={bw.role === 'BOWLER'}
                            />
                            <div className="min-w-0">
                              <div className="truncate font-bold text-slate-100">{bw.name}</div>
                              <span className="text-[10px] font-semibold uppercase text-slate-400">
                                {bw.role.replace('_', ' ')}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 font-bold tabular-nums">
                            {renderStatus(bw, true)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Highlights Tab (Crickiz-style Key Match Moments) */}
        <div role="tabpanel" aria-labelledby="tab-highlights" hidden={activeTab !== 'highlights'}>
          <div className="space-y-3">
            {highlightMoments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
                Key boundaries, sixes, and wickets in this cycle will appear here.
              </div>
            ) : (
              highlightMoments.map((m) => (
                <div
                  key={m.sequence}
                  className="flex flex-col gap-3 overflow-hidden rounded-xl border border-white/10 bg-[#172033] p-3 sm:flex-row sm:items-center"
                >
                  <img
                    src={m.isWicket ? '/images/cricket-trophy.jpg' : '/images/stadium-hero.jpg'}
                    alt=""
                    aria-hidden="true"
                    className="h-24 w-full shrink-0 rounded-lg object-cover sm:w-36"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${getPillClass(
                          m
                        )}`}
                      >
                        {m.isWicket ? 'WICKET' : m.isSix ? 'SIX' : m.isBoundary ? 'FOUR' : m.eventType}
                      </span>
                      <span className="font-bold text-[#35c8e8] tabular-nums">{m.overLabel} ov</span>
                      <span className="text-slate-400 tabular-nums">{m.scoreSummary}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-slate-200">{m.commentary}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
