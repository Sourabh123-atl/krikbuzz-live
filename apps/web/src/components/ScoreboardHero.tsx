'use client';

import React from 'react';
import Link from 'next/link';
import {
  formatBallBadge,
  formatOvers,
  type BallEventDTO,
  type MatchSnapshotDTO,
} from '@krikbuzz/shared';
import { ArrowLeft, MapPin, Radio } from 'lucide-react';
import type { ConnectionState } from './Navbar';

interface ScoreboardHeroProps {
  snapshot: MatchSnapshotDTO;
  connectionState: ConnectionState;
  latestBall: BallEventDTO | null;
}

function getBallBadgeStyle(ball: BallEventDTO): string {
  if (ball.isWicket) return 'bg-rose-600 text-white ring-2 ring-rose-300/60';
  if (ball.extraType !== 'NONE') return 'bg-vivid-600 text-white ring-2 ring-vivid-300/50';
  if (ball.isSix) return 'bg-limeaccent-500 text-slate-950 font-extrabold ring-2 ring-limeaccent-400/60';
  if (ball.isBoundary) return 'bg-electric-600 text-white ring-2 ring-electric-400/60';
  if (ball.runsOffBat === 0) return 'bg-white/15 text-slate-200 border border-white/20';
  return 'bg-white text-slate-900 font-bold';
}

export function ScoreboardHero({
  snapshot,
  connectionState,
  latestBall,
}: ScoreboardHeroProps) {
  const currentInnings =
    snapshot.innings.find((i) => i.inningsNumber === snapshot.currentInningsNumber) ??
    snapshot.innings[0];
  const firstInnings = snapshot.innings.find((i) => i.inningsNumber === 1);

  const isChasing = currentInnings?.inningsNumber === 2 && currentInnings.target !== null;
  const remainingRuns =
    isChasing && currentInnings?.target !== null
      ? Math.max(0, currentInnings.target - currentInnings.runs)
      : null;
  const remainingBalls = currentInnings
    ? Math.max(0, snapshot.oversPerInnings * 6 - currentInnings.legalBalls)
    : snapshot.oversPerInnings * 6;

  const flashClass = latestBall?.isWicket
    ? 'animate-wicket-ring'
    : latestBall?.isSix
      ? 'animate-six-ring'
      : latestBall?.isBoundary
        ? 'animate-boundary-ring'
        : '';

  const liveAnnouncement = latestBall
    ? `${latestBall.overLabel}: ${latestBall.commentary}. Score ${latestBall.scoreSummary}.`
    : '';

  return (
    <section
      aria-label="Live Match Scoreboard"
      key={latestBall?.sequence ?? 0}
      className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1b3a] via-[#132959] to-[#1e1b4b] p-4 text-white shadow-xl shadow-electric-700/10 sm:p-6 ${flashClass}`}
    >
      {/* Subtle broadcast light accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-electric-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-vivid-500/20 blur-3xl"
      />

      {/* Polite live region for screen readers on key ball arrivals */}
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </p>

      {/* Top Meta Bar */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <Link
            href="/matches"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Matches</span>
          </Link>
          <span className="font-semibold text-white">{snapshot.title}</span>
          <span className="hidden items-center gap-1 text-slate-300 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-limeaccent-400" aria-hidden="true" />
            {snapshot.venue}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-200 tabular-nums">
            Cycle #{snapshot.cycleNumber} · Seq #{snapshot.latestSequence}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
              connectionState === 'live'
                ? 'bg-rose-600 text-white'
                : connectionState === 'reconnecting'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-600 text-white'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full bg-white ${
                connectionState === 'live' ? 'animate-live-dot' : ''
              }`}
              aria-hidden="true"
            />
            {connectionState === 'live'
              ? snapshot.status === 'COMPLETED'
                ? 'FINAL'
                : 'LIVE'
              : connectionState.toUpperCase()}
          </span>
        </div>
      </div>

      {/* Main Scoreline Grid */}
      <div className="relative mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
        {/* Batting Team Main Score */}
        <div className="lg:col-span-5">
          <div className="flex items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold text-white shadow-inner ring-1 ring-white/25"
              style={{
                background: `linear-gradient(135deg, ${
                  currentInnings?.battingTeamId === snapshot.homeTeam.id
                    ? snapshot.homeTeam.primaryColor
                    : snapshot.awayTeam.primaryColor
                }, #7c3aed)`,
              }}
            >
              {currentInnings?.battingTeamShort ?? snapshot.homeTeam.shortName}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                  {currentInnings?.battingTeamName ?? snapshot.homeTeam.name}
                </h1>
                <span className="rounded-md bg-limeaccent-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-limeaccent-400">
                  {currentInnings?.inningsNumber === 2 ? '2nd Inn' : '1st Inn'}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-2.5 tabular-nums">
                <span className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  {currentInnings ? `${currentInnings.runs}/${currentInnings.wickets}` : '0/0'}
                </span>
                <span className="text-sm font-semibold text-slate-300 sm:text-base">
                  ({currentInnings?.oversText ?? '0.0'} / {snapshot.oversPerInnings} ov)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Center Metrics Strip (CRR / Target / RRR) */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-white/5 p-3 lg:col-span-4">
          <div className="text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              CRR
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-white tabular-nums">
              {currentInnings ? currentInnings.runRate.toFixed(2) : '0.00'}
            </div>
          </div>
          <div className="border-x border-white/10 text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              {isChasing ? 'Target' : 'Extras'}
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-limeaccent-400 tabular-nums">
              {isChasing ? currentInnings.target : currentInnings?.extras ?? 0}
            </div>
          </div>
          <div className="text-center">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
              {isChasing ? 'RRR' : 'Format'}
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-amber-300 tabular-nums">
              {isChasing && currentInnings.requiredRunRate !== null
                ? currentInnings.requiredRunRate.toFixed(2)
                : snapshot.format}
            </div>
          </div>
        </div>

        {/* Bowling Team Summary */}
        <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/5 px-4 py-3 lg:col-span-3 lg:block lg:text-right">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-300">
            {currentInnings?.bowlingTeamName ?? snapshot.awayTeam.name}
          </div>
          <div className="mt-0.5 font-display text-lg font-bold text-white tabular-nums">
            {currentInnings?.inningsNumber === 2 && firstInnings
              ? `${firstInnings.runs}/${firstInnings.wickets} (${firstInnings.oversText} ov)`
              : 'Bowling'}
          </div>
        </div>
      </div>

      {/* Match Situation Banner */}
      <div className="relative mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/10 px-3.5 py-2 text-xs font-semibold sm:text-sm">
        <span className="text-limeaccent-400">
          {snapshot.resultText
            ? snapshot.resultText
            : isChasing && remainingRuns !== null
              ? `${currentInnings?.battingTeamShort} need ${remainingRuns} run${remainingRuns === 1 ? '' : 's'} from ${remainingBalls} ball${remainingBalls === 1 ? '' : 's'}`
              : `${currentInnings?.battingTeamName} batting first · Ball arrives every 2s`}
        </span>
        {latestBall && (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-200">
            <Radio className="h-3.5 w-3.5 text-limeaccent-400" aria-hidden="true" />
            <span>Last: {latestBall.overLabel} ov</span>
          </span>
        )}
      </div>

      {/* Striker / Non-Striker / Bowler / Last 6 Deliveries */}
      <div className="relative mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
        {/* Striker */}
        <div className="rounded-2xl border border-white/15 bg-white/10 px-3.5 py-2.5 lg:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-limeaccent-400">
            <span>Striker *</span>
            <span className="text-slate-300 tabular-nums">
              SR{' '}
              {currentInnings?.striker && currentInnings.striker.ballsFaced > 0
                ? ((currentInnings.striker.runs / currentInnings.striker.ballsFaced) * 100).toFixed(1)
                : '0.0'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold text-white">
              {currentInnings?.striker?.shortName ?? '—'}
            </span>
            <span className="shrink-0 font-display text-sm font-bold text-white tabular-nums">
              {currentInnings?.striker
                ? `${currentInnings.striker.runs} (${currentInnings.striker.ballsFaced})`
                : '0 (0)'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300 tabular-nums">
            {currentInnings?.striker
              ? `${currentInnings.striker.fours}×4 · ${currentInnings.striker.sixes}×6`
              : ''}
          </div>
        </div>

        {/* Non-Striker */}
        <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 lg:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <span>Non-Striker</span>
            <span className="tabular-nums">
              SR{' '}
              {currentInnings?.nonStriker && currentInnings.nonStriker.ballsFaced > 0
                ? (
                    (currentInnings.nonStriker.runs / currentInnings.nonStriker.ballsFaced) *
                    100
                  ).toFixed(1)
                : '0.0'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold text-white">
              {currentInnings?.nonStriker?.shortName ?? '—'}
            </span>
            <span className="shrink-0 font-display text-sm font-bold text-white tabular-nums">
              {currentInnings?.nonStriker
                ? `${currentInnings.nonStriker.runs} (${currentInnings.nonStriker.ballsFaced})`
                : '0 (0)'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300 tabular-nums">
            {currentInnings?.nonStriker
              ? `${currentInnings.nonStriker.fours}×4 · ${currentInnings.nonStriker.sixes}×6`
              : ''}
          </div>
        </div>

        {/* Current Bowler */}
        <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 lg:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-sky-300">
            <span>Bowler</span>
            <span className="text-slate-300 tabular-nums">
              ECON{' '}
              {currentInnings?.currentBowler &&
              currentInnings.currentBowler.oversBowledBalls > 0
                ? (
                    (currentInnings.currentBowler.runsConceded * 6) /
                    currentInnings.currentBowler.oversBowledBalls
                  ).toFixed(2)
                : '0.00'}
            </span>
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="truncate font-semibold text-white">
              {currentInnings?.currentBowler?.shortName ?? '—'}
            </span>
            <span className="shrink-0 font-display text-sm font-bold text-white tabular-nums">
              {currentInnings?.currentBowler
                ? `${formatOvers(currentInnings.currentBowler.oversBowledBalls)}-${currentInnings.currentBowler.runsConceded}-${currentInnings.currentBowler.wicketsTaken}`
                : '0.0-0-0'}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-300">Active spell</div>
        </div>

        {/* Last 6 Deliveries */}
        <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 lg:col-span-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Last 6 Deliveries
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {snapshot.lastSixDeliveries.length === 0 ? (
              <span className="text-xs text-slate-300">First ball arriving…</span>
            ) : (
              snapshot.lastSixDeliveries.map((b, i) => (
                <span
                  key={b.sequence}
                  title={`${b.overLabel} ov: ${b.commentary}`}
                  className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${getBallBadgeStyle(
                    b
                  )} ${i === snapshot.lastSixDeliveries.length - 1 ? 'animate-ball-pop' : ''}`}
                >
                  {formatBallBadge({
                    runsOffBat: b.runsOffBat,
                    extraRuns: b.extraRuns,
                    extraType: b.extraType,
                    isWicket: b.isWicket,
                  })}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
