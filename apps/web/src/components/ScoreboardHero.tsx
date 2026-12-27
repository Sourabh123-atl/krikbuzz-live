'use client';

import React from 'react';
import Link from 'next/link';
import {
  formatBallBadge,
  formatOvers,
  type BallEventDTO,
  type MatchSnapshotDTO,
} from '@krikbuzz/shared';
import { ArrowLeft, Flame, MapPin, Users, Zap } from 'lucide-react';
import type { ConnectionState } from './Navbar';
import {
  PlayerAvatarBadge,
  StadiumSoundToggle,
  TeamCrest,
  computeCurrentPartnership,
  computeWinProbability,
} from './CricketVisuals';
import type { SelectedPlayerContext } from './PlayerProfileModal';

interface ScoreboardHeroProps {
  snapshot: MatchSnapshotDTO;
  connectionState: ConnectionState;
  latestBall: BallEventDTO | null;
  balls?: BallEventDTO[];
  onSelectPlayer?: (ctx: SelectedPlayerContext) => void;
}

function getBallBadgeStyle(ball: BallEventDTO): string {
  if (ball.isWicket) return 'bg-rose-600 text-white ring-1 ring-rose-300/70';
  if (ball.extraType !== 'NONE') return 'bg-[#35c8e8] text-slate-950 font-extrabold';
  if (ball.isSix) return 'bg-purple-600 text-white font-extrabold ring-1 ring-purple-300/70';
  if (ball.isBoundary) return 'bg-emerald-500 text-slate-950 font-extrabold ring-1 ring-emerald-300/70';
  if (ball.runsOffBat === 0) return 'bg-white/10 text-slate-300 border border-white/15';
  return 'bg-slate-200 text-slate-950 font-bold';
}

function getHeroOutcomeCallout(ball: BallEventDTO | null): {
  text: string;
  sub: string;
  className: string;
} {
  if (!ball || ball.eventType !== 'BALL') {
    return {
      text: 'LIVE',
      sub: 'In Play',
      className: 'border-white/15 bg-[#172033] text-[#b8f550]',
    };
  }
  if (ball.isWicket) {
    return {
      text: 'W',
      sub: ball.wicketType ?? 'WICKET',
      className: 'border-rose-400/50 bg-rose-600 text-white shadow-lg shadow-rose-600/30',
    };
  }
  if (ball.isSix) {
    return {
      text: '6',
      sub: 'SIX!',
      className: 'border-purple-400/50 bg-purple-600 text-white shadow-lg shadow-purple-600/30',
    };
  }
  if (ball.isBoundary) {
    return {
      text: '4',
      sub: 'FOUR!',
      className: 'border-emerald-400/50 bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30',
    };
  }
  if (ball.extraType !== 'NONE') {
    return {
      text: ball.extraType === 'WIDE' ? 'Wd' : `${ball.runsOffBat}+Nb`,
      sub: `${ball.totalRuns} extra`,
      className: 'border-[#35c8e8]/50 bg-[#35c8e8]/20 text-[#35c8e8]',
    };
  }
  return {
    text: String(ball.runsOffBat),
    sub: ball.runsOffBat === 0 ? 'DOT' : ball.runsOffBat === 1 ? '1 RUN' : `${ball.runsOffBat} RUNS`,
    className: 'border-white/15 bg-[#172033] text-[#b8f550]',
  };
}

export function ScoreboardHero({
  snapshot,
  connectionState,
  latestBall,
  balls = snapshot.recentBalls,
  onSelectPlayer,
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

  // Group this over & previous over balls like CREX
  const activeInnBalls = balls
    .filter(
      (b) =>
        b.cycleId === snapshot.cycleId &&
        b.eventType === 'BALL' &&
        b.inningsNumber === (currentInnings?.inningsNumber ?? 1)
    )
    .sort((a, b) => a.sequence - b.sequence);

  const currentOverNum =
    currentInnings && currentInnings.legalBalls > 0
      ? Math.floor(currentInnings.legalBalls / 6) + 1
      : 1;
  const thisOverBalls = activeInnBalls.filter((b) => b.overNumber === currentOverNum);
  const lastOverBalls =
    currentOverNum > 1 ? activeInnBalls.filter((b) => b.overNumber === currentOverNum - 1) : [];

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
      ? { label: 'MAXIMUM SIX!', tone: 'bg-purple-600 text-white' }
      : latestBall?.isBoundary
        ? { label: 'FOUR!', tone: 'bg-emerald-500 text-slate-950' }
        : latestBall?.extraType === 'NO_BALL'
          ? { label: 'NO BALL · FREE HIT', tone: 'bg-[#35c8e8] text-slate-950' }
          : null;

  const callout = getHeroOutcomeCallout(latestBall);

  const liveAnnouncement = latestBall
    ? `${latestBall.overLabel}: ${latestBall.commentary}. Score ${latestBall.scoreSummary}.`
    : '';

  return (
    <section
      aria-label="Live Match Scoreboard"
      key={latestBall?.sequence ?? 0}
      className={`relative overflow-hidden rounded-2xl border border-white/10 bg-[#111827] text-slate-50 shadow-2xl ${flashClass}`}
    >
      {/* Stadium Floodlight Photo Backdrop */}
      <img
        src="/images/stadium-hero.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0b1220]/90 via-[#111827]/88 to-[#111827]"
      />

      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </p>

      {/* Top Broadcast Meta Strip */}
      <div className="relative flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
          <Link
            href="/matches"
            className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 font-semibold text-slate-100 hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Matches</span>
          </Link>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
              connectionState === 'live'
                ? 'bg-rose-600 text-white'
                : connectionState === 'reconnecting'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-700 text-white'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full bg-white ${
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
          <span className="font-semibold text-slate-100">{snapshot.title}</span>
          <span className="hidden items-center gap-1 text-slate-400 sm:inline-flex">
            <MapPin className="h-3.5 w-3.5 text-[#35c8e8]" aria-hidden="true" />
            {snapshot.venue}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {eventBanner && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider animate-ball-pop ${eventBanner.tone}`}
            >
              <Zap className="h-3 w-3" aria-hidden="true" />
              {eventBanner.label}
            </span>
          )}
          <StadiumSoundToggle latestBall={latestBall} />
          <span className="rounded-md border border-white/10 bg-[#172033] px-2 py-0.5 text-[11px] font-semibold text-slate-300 tabular-nums">
            Cycle #{snapshot.cycleNumber} · Seq #{snapshot.latestSequence}
          </span>
        </div>
      </div>

      {/* CREX Hero Scoreline Row */}
      <div className="relative grid grid-cols-1 gap-4 px-4 py-4 sm:px-6 lg:grid-cols-12 lg:items-center">
        {/* Left: Batting Team + Big Score */}
        <div className="flex items-center gap-3.5 lg:col-span-5">
          <TeamCrest
            shortName={battingTeamObj.shortName}
            primaryColor={battingTeamObj.primaryColor}
            secondaryColor={battingTeamObj.secondaryColor}
            size="lg"
          />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-base font-bold text-slate-100 sm:text-lg">
                {currentInnings?.battingTeamName ?? snapshot.homeTeam.name}
              </h1>
              <span className="rounded bg-[#35c8e8]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#35c8e8]">
                {currentInnings?.inningsNumber === 2 ? '2nd Inn' : '1st Inn'}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline gap-2.5 tabular-nums">
              <span className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                {currentInnings ? `${currentInnings.runs}-${currentInnings.wickets}` : '0-0'}
              </span>
              <span className="text-sm font-semibold text-slate-300 sm:text-base">
                {currentInnings?.oversText ?? '0.0'}{' '}
                <span className="text-xs text-slate-400">/ {snapshot.oversPerInnings} ov</span>
              </span>
            </div>
            {currentInnings?.inningsNumber === 2 && firstInnings && (
              <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                {firstInnings.battingTeamShort}: {firstInnings.runs}-{firstInnings.wickets} ({firstInnings.oversText})
              </div>
            )}
          </div>
        </div>

        {/* Center: CREX Iconic Giant Ball Callout */}
        <div className="flex items-center justify-start gap-4 lg:col-span-3 lg:justify-center">
          <div
            className={`flex h-20 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border px-2 text-center animate-ball-pop ${callout.className}`}
          >
            <span className="font-display text-3xl font-extrabold leading-none tabular-nums">
              {callout.text}
            </span>
            <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider opacity-90">
              {callout.sub}
            </span>
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            <TeamCrest
              shortName={bowlingTeamObj.shortName}
              primaryColor={bowlingTeamObj.primaryColor}
              secondaryColor={bowlingTeamObj.secondaryColor}
              size="sm"
            />
            <span className="text-xs font-semibold text-slate-300">
              vs {bowlingTeamObj.name}
            </span>
          </div>
        </div>

        {/* Right: CRR / RRR / Target / Chase Equation */}
        <div className="flex flex-col items-start gap-1.5 lg:col-span-4 lg:items-end">
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold tabular-nums">
            <span className="text-slate-400">
              CRR: <span className="text-slate-100">{currentInnings ? currentInnings.runRate.toFixed(2) : '0.00'}</span>
            </span>
            {isChasing ? (
              <>
                <span className="text-slate-400">
                  Target: <span className="text-[#b8f550]">{currentInnings.target}</span>
                </span>
                <span className="text-slate-400">
                  RRR:{' '}
                  <span className="text-[#35c8e8]">
                    {currentInnings.requiredRunRate !== null
                      ? currentInnings.requiredRunRate.toFixed(2)
                      : '0.00'}
                  </span>
                </span>
              </>
            ) : (
              <>
                <span className="text-slate-400">
                  Proj: <span className="text-[#b8f550]">{projectedScore}</span>
                </span>
                <span className="text-slate-400">
                  Extras: <span className="text-[#35c8e8]">{currentInnings?.extras ?? 0}</span>
                </span>
              </>
            )}
          </div>
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[#b8f550]">
            <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {snapshot.resultText
                ? snapshot.resultText
                : isChasing && remainingRuns !== null
                  ? `Need ${remainingRuns} runs in ${remainingBalls} balls`
                  : `${currentInnings?.battingTeamShort} batting first · 2s live feed`}
            </span>
          </div>
        </div>
      </div>

      {/* CREX Player Strip: Striker, Non-Striker, Bowler (Clickable for Profile & Stats) */}
      <div className="relative grid grid-cols-1 divide-y divide-white/10 border-t border-white/10 bg-[#172033]/65 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {/* Striker */}
        <button
          type="button"
          disabled={!currentInnings?.striker}
          onClick={() => {
            if (currentInnings?.striker) {
              onSelectPlayer?.({
                player: currentInnings.striker,
                teamName: battingTeamObj.name,
                teamShort: battingTeamObj.shortName,
                primaryColor: battingTeamObj.primaryColor,
                secondaryColor: battingTeamObj.secondaryColor,
                innings: currentInnings,
              });
            }
          }}
          className="flex items-center gap-3 px-4 py-3 text-left transition hover:bg-white/5 sm:px-5"
        >
          <PlayerAvatarBadge
            name={currentInnings?.striker?.name ?? 'Batter'}
            accentColor="#b8f550"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-bold text-white">
                {currentInnings?.striker?.shortName ?? '—'}{' '}
                <span className="text-[#b8f550]">*</span>
              </span>
              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                SR{' '}
                {currentInnings?.striker && currentInnings.striker.ballsFaced > 0
                  ? ((currentInnings.striker.runs / currentInnings.striker.ballsFaced) * 100).toFixed(1)
                  : '0.0'}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 tabular-nums">
              <span className="font-display text-sm font-extrabold text-[#b8f550]">
                {currentInnings?.striker
                  ? `${currentInnings.striker.runs} (${currentInnings.striker.ballsFaced})`
                  : '0 (0)'}
              </span>
              <span className="text-[11px] text-slate-400">
                {currentInnings?.striker
                  ? `${currentInnings.striker.fours}×4 · ${currentInnings.striker.sixes}×6 · Profile`
                  : ''}
              </span>
            </div>
          </div>
        </button>

        {/* Non-Striker */}
        <button
          type="button"
          disabled={!currentInnings?.nonStriker}
          onClick={() => {
            if (currentInnings?.nonStriker) {
              onSelectPlayer?.({
                player: currentInnings.nonStriker,
                teamName: battingTeamObj.name,
                teamShort: battingTeamObj.shortName,
                primaryColor: battingTeamObj.primaryColor,
                secondaryColor: battingTeamObj.secondaryColor,
                innings: currentInnings,
              });
            }
          }}
          className="flex items-center gap-3 px-4 py-3 text-left transition hover:bg-white/5 sm:px-5"
        >
          <PlayerAvatarBadge
            name={currentInnings?.nonStriker?.name ?? 'Batter'}
            accentColor="#35c8e8"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-bold text-slate-200">
                {currentInnings?.nonStriker?.shortName ?? '—'}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                SR{' '}
                {currentInnings?.nonStriker && currentInnings.nonStriker.ballsFaced > 0
                  ? (
                      (currentInnings.nonStriker.runs / currentInnings.nonStriker.ballsFaced) *
                      100
                    ).toFixed(1)
                  : '0.0'}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 tabular-nums">
              <span className="font-display text-sm font-bold text-slate-100">
                {currentInnings?.nonStriker
                  ? `${currentInnings.nonStriker.runs} (${currentInnings.nonStriker.ballsFaced})`
                  : '0 (0)'}
              </span>
              <span className="text-[11px] text-slate-400">
                {currentInnings?.nonStriker
                  ? `${currentInnings.nonStriker.fours}×4 · ${currentInnings.nonStriker.sixes}×6 · Profile`
                  : ''}
              </span>
            </div>
          </div>
        </button>

        {/* Bowler */}
        <button
          type="button"
          disabled={!currentInnings?.currentBowler}
          onClick={() => {
            if (currentInnings?.currentBowler) {
              onSelectPlayer?.({
                player: currentInnings.currentBowler,
                teamName: bowlingTeamObj.name,
                teamShort: bowlingTeamObj.shortName,
                primaryColor: bowlingTeamObj.primaryColor,
                secondaryColor: bowlingTeamObj.secondaryColor,
                innings: currentInnings,
              });
            }
          }}
          className="flex items-center gap-3 px-4 py-3 text-left transition hover:bg-white/5 sm:px-5"
        >
          <PlayerAvatarBadge
            name={currentInnings?.currentBowler?.name ?? 'Bowler'}
            accentColor="#a855f7"
            isBowler
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-bold text-slate-200">
                {currentInnings?.currentBowler?.shortName ?? '—'}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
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
            <div className="mt-0.5 flex items-baseline justify-between gap-2 tabular-nums">
              <span className="font-display text-sm font-extrabold text-[#35c8e8]">
                {currentInnings?.currentBowler
                  ? `${currentInnings.currentBowler.wicketsTaken}-${currentInnings.currentBowler.runsConceded} (${formatOvers(
                      currentInnings.currentBowler.oversBowledBalls
                    )})`
                  : '0-0 (0.0)'}
              </span>
              <span className="text-[11px] text-slate-400">Active spell · Profile</span>
            </div>
          </div>
        </button>
      </div>

      {/* CREX Last Over / This Over + Partnership + Win Probability Bar */}
      <div className="relative flex flex-col gap-3 border-t border-white/10 bg-[#0b1220]/70 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {lastOverBalls.length > 0 && (
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-400">Last over:</span>
                {lastOverBalls.map((b) => (
                  <span
                    key={b.sequence}
                    className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-[11px] tabular-nums ${getBallBadgeStyle(
                      b
                    )}`}
                  >
                    {formatBallBadge({
                      runsOffBat: b.runsOffBat,
                      extraRuns: b.extraRuns,
                      extraType: b.extraType,
                      isWicket: b.isWicket,
                    })}
                  </span>
                ))}
                <span className="text-xs font-bold text-slate-300 tabular-nums">
                  = {lastOverBalls.reduce((s, b) => s + b.totalRuns, 0)}
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">This over:</span>
              {thisOverBalls.length === 0 ? (
                <span className="text-xs text-slate-500">New over starting…</span>
              ) : (
                <>
                  {thisOverBalls.map((b, idx) => (
                    <span
                      key={b.sequence}
                      className={`inline-flex h-6 min-w-[24px] items-center justify-center rounded-full px-1 text-[11px] tabular-nums ${getBallBadgeStyle(
                        b
                      )} ${idx === thisOverBalls.length - 1 ? 'animate-ball-pop' : ''}`}
                    >
                      {formatBallBadge({
                        runsOffBat: b.runsOffBat,
                        extraRuns: b.extraRuns,
                        extraType: b.extraType,
                        isWicket: b.isWicket,
                      })}
                    </span>
                  ))}
                  <span className="text-xs font-bold text-[#b8f550] tabular-nums">
                    = {thisOverBalls.reduce((s, b) => s + b.totalRuns, 0)}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-bold text-slate-300 tabular-nums">
            <span className="inline-flex items-center gap-1 text-slate-200">
              <Users className="h-3.5 w-3.5 text-[#b8f550]" aria-hidden="true" />
              Partnership: {partnership.runs}* ({partnership.balls}b)
            </span>
          </div>
        </div>

        {/* Win Probability / Result Odds Bar */}
        <div className="flex items-center gap-3">
          <span className="shrink-0 text-[11px] font-bold text-[#b8f550] tabular-nums">
            {winProb.battingShort} {winProb.battingProb}%
          </span>
          <div
            className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-white/10"
            role="img"
            aria-label={`Win probability: ${winProb.battingShort} ${winProb.battingProb}%, ${winProb.bowlingShort} ${winProb.bowlingProb}%`}
          >
            <div
              className="h-full bg-[#b8f550] transition-all duration-500"
              style={{ width: `${winProb.battingProb}%` }}
            />
            <div
              className="h-full bg-[#35c8e8] transition-all duration-500"
              style={{ width: `${winProb.bowlingProb}%` }}
            />
          </div>
          <span className="shrink-0 text-[11px] font-bold text-[#35c8e8] tabular-nums">
            {winProb.bowlingProb}% {winProb.bowlingShort}
          </span>
        </div>
      </div>
    </section>
  );
}
