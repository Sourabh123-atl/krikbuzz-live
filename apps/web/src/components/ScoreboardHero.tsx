'use client';

import React from 'react';
import Link from 'next/link';
import {
  formatBallBadge,
  formatOvers,
  type BallEventDTO,
  type MatchSnapshotDTO,
} from '@krikbuzz/shared';
import { ArrowLeft, Flame, MapPin, Radio, Users, Zap } from 'lucide-react';
import type { ConnectionState } from './Navbar';
import {
  StadiumSoundToggle,
  TeamCrest,
  computeCurrentPartnership,
  computeWinProbability,
} from './CricketVisuals';

interface ScoreboardHeroProps {
  snapshot: MatchSnapshotDTO;
  connectionState: ConnectionState;
  latestBall: BallEventDTO | null;
  balls?: BallEventDTO[];
}

function getBallBadgeStyle(ball: BallEventDTO): string {
  if (ball.isWicket) return 'bg-rose-600 text-white ring-2 ring-rose-300/70 shadow-sm shadow-rose-500/40';
  if (ball.extraType !== 'NONE') return 'bg-vivid-600 text-white ring-2 ring-vivid-300/50';
  if (ball.isSix) return 'bg-limeaccent-500 text-slate-950 font-extrabold ring-2 ring-limeaccent-400/70 shadow-sm shadow-limeaccent-500/40';
  if (ball.isBoundary) return 'bg-electric-500 text-white ring-2 ring-electric-400/60 shadow-sm shadow-electric-500/40';
  if (ball.runsOffBat === 0) return 'bg-white/15 text-slate-200 border border-white/20';
  return 'bg-white text-slate-900 font-bold';
}

function getHeroOutcomeCallout(ball: BallEventDTO | null): {
  text: string;
  sub: string;
  className: string;
} {
  if (!ball || ball.eventType !== 'BALL') {
    return {
      text: 'LIVE',
      sub: 'Ball in play',
      className: 'border-white/20 bg-white/10 text-limeaccent-400',
    };
  }
  if (ball.isWicket) {
    return {
      text: 'W',
      sub: ball.wicketType ?? 'WICKET',
      className: 'border-rose-400/60 bg-rose-600/90 text-white shadow-lg shadow-rose-600/40',
    };
  }
  if (ball.isSix) {
    return {
      text: '6',
      sub: 'MAXIMUM',
      className: 'border-limeaccent-400/70 bg-limeaccent-500 text-slate-950 shadow-lg shadow-limeaccent-500/40',
    };
  }
  if (ball.isBoundary) {
    return {
      text: '4',
      sub: 'FOUR',
      className: 'border-electric-400/70 bg-electric-600 text-white shadow-lg shadow-electric-600/40',
    };
  }
  if (ball.extraType !== 'NONE') {
    return {
      text: ball.extraType === 'WIDE' ? 'Wd' : 'Nb',
      sub: `${ball.runsOffBat}+${ball.extraRuns} extra`,
      className: 'border-vivid-400/60 bg-vivid-600 text-white shadow-lg shadow-vivid-600/30',
    };
  }
  return {
    text: String(ball.runsOffBat),
    sub: ball.runsOffBat === 0 ? 'DOT BALL' : ball.runsOffBat === 1 ? '1 RUN' : `${ball.runsOffBat} RUNS`,
    className: 'border-white/20 bg-white/10 text-white',
  };
}

export function ScoreboardHero({
  snapshot,
  connectionState,
  latestBall,
  balls = snapshot.recentBalls,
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

  const projectedScore = currentInnings
    ? Math.round(currentInnings.runRate * snapshot.oversPerInnings)
    : 0;

  const winProb = computeWinProbability(snapshot);
  const partnership = currentInnings
    ? computeCurrentPartnership(balls, currentInnings.inningsNumber)
    : { runs: 0, balls: 0 };

  const battingTeamObj =
    currentInnings?.battingTeamId === snapshot.homeTeam.id
      ? snapshot.homeTeam
      : snapshot.awayTeam;
  const bowlingTeamObj =
    currentInnings?.bowlingTeamId === snapshot.homeTeam.id
      ? snapshot.homeTeam
      : snapshot.awayTeam;

  const flashClass = latestBall?.isWicket
    ? 'animate-wicket-ring'
    : latestBall?.isSix
      ? 'animate-six-ring'
      : latestBall?.isBoundary
        ? 'animate-boundary-ring'
        : '';

  const eventBanner = latestBall?.isWicket
    ? { label: 'WICKET!', tone: 'bg-rose-600 text-white' }
    : latestBall?.isSix
      ? { label: 'MAXIMUM SIX!', tone: 'bg-limeaccent-400 text-slate-950' }
      : latestBall?.isBoundary
        ? { label: 'CRACKING FOUR!', tone: 'bg-electric-500 text-white' }
        : latestBall?.extraType === 'NO_BALL'
          ? { label: 'NO BALL · FREE HIT', tone: 'bg-vivid-500 text-white' }
          : null;

  const callout = getHeroOutcomeCallout(latestBall);

  const liveAnnouncement = latestBall
    ? `${latestBall.overLabel}: ${latestBall.commentary}. Score ${latestBall.scoreSummary}.`
    : '';

  return (
    <section
      aria-label="Live Match Scoreboard"
      key={latestBall?.sequence ?? 0}
      className={`relative overflow-hidden rounded-3xl bg-[#07142c] p-4 text-white shadow-2xl shadow-slate-900/20 sm:p-6 ${flashClass}`}
    >
      <img
        src="/images/stadium-hero.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#07142c]/95 via-[#0f244f]/82 to-[#1c1a47]/92"
      />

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
            <span>All Matches</span>
          </Link>
          <span className="font-bold text-white">{snapshot.title}</span>
          <span className="hidden items-center gap-1 text-slate-300 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-limeaccent-400" aria-hidden="true" />
            {snapshot.venue}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {eventBanner && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider shadow-md animate-ball-pop ${eventBanner.tone}`}
            >
              <Zap className="h-3 w-3" aria-hidden="true" />
              {eventBanner.label}
            </span>
          )}
          <StadiumSoundToggle latestBall={latestBall} />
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

      {/* Main Broadcast Scoreline + CREX Center Outcome Callout */}
      <div className="relative mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <div className="flex items-center gap-3.5">
            <TeamCrest
              shortName={battingTeamObj.shortName}
              primaryColor={battingTeamObj.primaryColor}
              secondaryColor={battingTeamObj.secondaryColor}
              size="lg"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-white sm:text-xl">
                  {currentInnings?.battingTeamName ?? snapshot.homeTeam.name}
                </h1>
                <span className="rounded-md bg-limeaccent-400/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-limeaccent-400">
                  {currentInnings?.inningsNumber === 2 ? 'Chasing' : '1st Inn'}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-2.5 tabular-nums">
                <span className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                  {currentInnings ? `${currentInnings.runs}/${currentInnings.wickets}` : '0/0'}
                </span>
                <span className="text-sm font-semibold text-slate-300 sm:text-base">
                  ({currentInnings?.oversText ?? '0.0'} / {snapshot.oversPerInnings} ov)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Center CREX Ball Callout + Telemetry */}
        <div className="flex items-center gap-3 lg:col-span-4">
          <div
            className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border px-2 text-center animate-ball-pop ${callout.className}`}
          >
            <span className="font-display text-3xl font-extrabold leading-none tabular-nums">
              {callout.text}
            </span>
            <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider opacity-90">
              {callout.sub}
            </span>
          </div>

          <div className="grid flex-1 grid-cols-3 gap-1.5 rounded-2xl border border-white/15 bg-white/10 p-2.5 backdrop-blur-sm">
            <div className="text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                CRR
              </div>
              <div className="mt-0.5 font-display text-base font-extrabold text-white tabular-nums">
                {currentInnings ? currentInnings.runRate.toFixed(2) : '0.00'}
              </div>
            </div>
            <div className="border-x border-white/15 text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {isChasing ? 'Target' : 'Proj'}
              </div>
              <div className="mt-0.5 font-display text-base font-extrabold text-limeaccent-400 tabular-nums">
                {isChasing ? currentInnings.target : projectedScore}
              </div>
            </div>
            <div className="text-center">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {isChasing ? 'RRR' : 'Extras'}
              </div>
              <div className="mt-0.5 font-display text-base font-extrabold text-amber-300 tabular-nums">
                {isChasing && currentInnings.requiredRunRate !== null
                  ? currentInnings.requiredRunRate.toFixed(2)
                  : currentInnings?.extras ?? 0}
              </div>
            </div>
          </div>
        </div>

        {/* Bowling Team Box */}
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 lg:col-span-3 lg:justify-end">
          <div className="lg:text-right">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-300">
              {currentInnings?.bowlingTeamName ?? snapshot.awayTeam.name}
            </div>
            <div className="mt-0.5 font-display text-lg font-bold text-white tabular-nums">
              {currentInnings?.inningsNumber === 2 && firstInnings
                ? `${firstInnings.runs}/${firstInnings.wickets} (${firstInnings.oversText} ov)`
                : 'Bowling'}
            </div>
          </div>
          <TeamCrest
            shortName={bowlingTeamObj.shortName}
            primaryColor={bowlingTeamObj.primaryColor}
            secondaryColor={bowlingTeamObj.secondaryColor}
            size="sm"
          />
        </div>
      </div>

      {/* Live Win Probability Bar + Partnership + Equation Strip */}
      <div className="relative mt-4 rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5 text-limeaccent-400">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            {snapshot.resultText
              ? snapshot.resultText
              : isChasing && remainingRuns !== null
                ? `${currentInnings?.battingTeamShort} need ${remainingRuns} run${remainingRuns === 1 ? '' : 's'} from ${remainingBalls} ball${remainingBalls === 1 ? '' : 's'}`
                : `${currentInnings?.battingTeamName} batting first · Projected ${projectedScore} at CRR ${currentInnings?.runRate.toFixed(2) ?? '0.00'}`}
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-200 tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5">
              <Users className="h-3 w-3 text-limeaccent-400" aria-hidden="true" />
              Partnership: {partnership.runs}* ({partnership.balls}b)
            </span>
            <span>
              Win Prob: {winProb.battingShort} {winProb.battingProb}% · {winProb.bowlingShort}{' '}
              {winProb.bowlingProb}%
            </span>
          </div>
        </div>
        <div
          className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-white/15"
          role="img"
          aria-label={`Win probability: ${winProb.battingShort} ${winProb.battingProb} percent, ${winProb.bowlingShort} ${winProb.bowlingProb} percent`}
        >
          <div
            className="h-full bg-gradient-to-r from-electric-500 to-limeaccent-400 transition-all duration-500"
            style={{ width: `${winProb.battingProb}%` }}
          />
          <div
            className="h-full bg-vivid-500 transition-all duration-500"
            style={{ width: `${winProb.bowlingProb}%` }}
          />
        </div>
      </div>

      {/* Striker / Non-Striker / Bowler / Recent Balls */}
      <div className="relative mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
        <div className="rounded-2xl border border-limeaccent-400/35 bg-white/10 px-3.5 py-2.5 lg:col-span-3">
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

        <div className="rounded-2xl border border-white/10 bg-white/5 px-3.5 py-2.5 lg:col-span-3">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-300">
            <span>Last 6 Balls</span>
            {latestBall && (
              <span className="inline-flex items-center gap-1 text-[10px] text-limeaccent-400 tabular-nums">
                <Radio className="h-3 w-3" aria-hidden="true" />
                {latestBall.overLabel}
                {latestBall.extraType !== 'NONE' ? ` (${latestBall.extraType === 'WIDE' ? 'Wd' : 'Nb'})` : ''}
              </span>
            )}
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
