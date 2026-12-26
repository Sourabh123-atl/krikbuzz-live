'use client';

import React from 'react';
import type { BallEventDTO, InningsSnapshot, MatchSnapshotDTO } from '@krikbuzz/shared';

export function TeamCrest({
  shortName,
  primaryColor,
  secondaryColor,
  size = 'md',
}: {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'lg'
      ? 'h-14 w-14 text-sm'
      : size === 'sm'
        ? 'h-8 w-8 text-[10px]'
        : 'h-11 w-11 text-xs';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-2xl font-display font-extrabold tracking-tight text-white shadow-md ring-2 ring-white/25 ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-20"
        fill="none"
      >
        <path
          d="M20 3L34 9V20C34 28.5 27.8 34.8 20 37C12.2 34.8 6 28.5 6 20V9L20 3Z"
          stroke="white"
          strokeWidth="2"
        />
      </svg>
      <span className="relative z-10">{shortName}</span>
    </div>
  );
}

export function computeWinProbability(snapshot: MatchSnapshotDTO): {
  battingProb: number;
  bowlingProb: number;
  battingShort: string;
  bowlingShort: string;
} {
  const inn =
    snapshot.innings.find((i) => i.inningsNumber === snapshot.currentInningsNumber) ??
    snapshot.innings[0];
  if (!inn) {
    return {
      battingProb: 50,
      bowlingProb: 50,
      battingShort: snapshot.homeTeam.shortName,
      bowlingShort: snapshot.awayTeam.shortName,
    };
  }

  if (snapshot.status === 'COMPLETED' && snapshot.winnerTeamId) {
    const batWon = snapshot.winnerTeamId === inn.battingTeamId;
    return {
      battingProb: batWon ? 100 : 0,
      bowlingProb: batWon ? 0 : 100,
      battingShort: inn.battingTeamShort,
      bowlingShort: inn.bowlingTeamShort,
    };
  }

  let batProb = 50;
  if (inn.inningsNumber === 1) {
    // Compare run rate against T20 par (~8.2) minus wickets lost penalty
    const parDiff = inn.legalBalls > 6 ? inn.runRate - 8.2 : 0;
    const wicketPenalty = inn.wickets * 3.5;
    batProb = Math.round(Math.max(18, Math.min(82, 52 + parDiff * 4.5 - wicketPenalty)));
  } else if (inn.target !== null) {
    const remRuns = Math.max(0, inn.target - inn.runs);
    const remBalls = Math.max(1, snapshot.oversPerInnings * 6 - inn.legalBalls);
    const rrr = (remRuns * 6) / remBalls;
    const wicketsInHand = Math.max(0, 10 - inn.wickets);
    if (remRuns === 0) {
      batProb = 100;
    } else if (wicketsInHand === 0) {
      batProb = 0;
    } else {
      const pressure = rrr - inn.runRate;
      const wicketBoost = (wicketsInHand - 5) * 3.5;
      batProb = Math.round(Math.max(4, Math.min(96, 54 - pressure * 6.5 + wicketBoost)));
    }
  }

  return {
    battingProb: batProb,
    bowlingProb: 100 - batProb,
    battingShort: inn.battingTeamShort,
    bowlingShort: inn.bowlingTeamShort,
  };
}

export function ManhattanChart({
  balls,
  inningsNumber,
}: {
  balls: BallEventDTO[];
  inningsNumber: number;
}) {
  const innBalls = balls.filter(
    (b) => b.eventType === 'BALL' && b.inningsNumber === inningsNumber
  );

  const byOver = new Map<number, { runs: number; wickets: number }>();
  for (const b of innBalls) {
    const cur = byOver.get(b.overNumber) ?? { runs: 0, wickets: 0 };
    cur.runs += b.totalRuns;
    if (b.isWicket) cur.wickets += 1;
    byOver.set(b.overNumber, cur);
  }

  const overs = Array.from(byOver.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(-12);

  if (overs.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
        Over-by-over run graph will appear once the first over starts.
      </div>
    );
  }

  const maxRuns = Math.max(12, ...overs.map(([, v]) => v.runs));

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900">
            Manhattan Over-by-Over Runs
          </h3>
          <p className="text-xs text-slate-500">
            Recent overs (Innings {inningsNumber}) · Red dots mark wickets
          </p>
        </div>
        <span className="rounded-full bg-electric-100 px-2.5 py-0.5 text-[11px] font-bold text-electric-700">
          Live Chart
        </span>
      </div>

      <div className="mt-4 flex h-36 items-end gap-2 overflow-x-auto pb-1">
        {overs.map(([overNum, stat]) => {
          const pct = Math.max(8, Math.round((stat.runs / maxRuns) * 100));
          const isBigOver = stat.runs >= 12;
          return (
            <div
              key={overNum}
              className="flex min-w-[28px] flex-1 flex-col items-center justify-end gap-1"
            >
              {stat.wickets > 0 && (
                <span
                  title={`${stat.wickets} wicket(s)`}
                  className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-extrabold text-white"
                >
                  W
                </span>
              )}
              <span className="text-[10px] font-bold text-slate-600 tabular-nums">
                {stat.runs}
              </span>
              <div
                className={`w-full max-w-[26px] rounded-t-lg transition-all ${
                  isBigOver
                    ? 'bg-gradient-to-t from-electric-600 to-limeaccent-500'
                    : 'bg-gradient-to-t from-electric-600 to-vivid-500'
                }`}
                style={{ height: `${pct}%` }}
                aria-label={`Over ${overNum}: ${stat.runs} runs, ${stat.wickets} wickets`}
              />
              <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                O{overNum}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PitchVisualizer({
  latestBall,
  activeInnings,
}: {
  latestBall: BallEventDTO | null;
  activeInnings?: InningsSnapshot;
}) {
  // Deterministic angle around the oval based on sequence/runs so each delivery animates a realistic shot arc
  const seq = latestBall?.sequence ?? 1;
  const angleDeg = ((seq * 53) % 300) - 150;
  const rad = (angleDeg * Math.PI) / 180;
  const distance = latestBall?.isSix
    ? 66
    : latestBall?.isBoundary
      ? 60
      : latestBall && latestBall.runsOffBat > 0
        ? 36
        : 18;
  const endX = 80 + Math.sin(rad) * distance;
  const endY = 72 - Math.cos(rad) * distance * 0.72;

  const arcColor = latestBall?.isWicket
    ? '#e11d48'
    : latestBall?.isSix
      ? '#84cc16'
      : latestBall?.isBoundary
        ? '#3b82f6'
        : '#a78bfa';

  return (
    <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-electric-50/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900">
            Live Ground &amp; Delivery Radar
          </h3>
          <p className="text-xs text-slate-500">
            {latestBall
              ? `${latestBall.overLabel} ov · ${latestBall.bowlerName ?? ''} to ${latestBall.strikerName ?? ''}`
              : 'Waiting for delivery'}
          </p>
        </div>
        {activeInnings && (
          <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-slate-700 border border-slate-200 tabular-nums">
            Proj: {Math.round(activeInnings.runRate * 20)}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
        <svg
          viewBox="0 0 160 144"
          className="h-36 w-40 shrink-0"
          role="img"
          aria-label="Cricket field shot radar"
        >
          {/* Outfield */}
          <ellipse
            cx="80"
            cy="72"
            rx="72"
            ry="60"
            fill="#15803d"
            fillOpacity="0.14"
            stroke="#22c55e"
            strokeWidth="2"
          />
          {/* 30-yard circle */}
          <ellipse
            cx="80"
            cy="72"
            rx="42"
            ry="34"
            fill="none"
            stroke="#16a34a"
            strokeOpacity="0.4"
            strokeDasharray="4 3"
          />
          {/* Pitch strip */}
          <rect
            x="74"
            y="54"
            width="12"
            height="36"
            rx="2"
            fill="#fde68a"
            stroke="#d97706"
            strokeWidth="1"
          />
          {/* Stumps */}
          <circle cx="80" cy="60" r="2" fill="#0f172a" />
          <circle cx="80" cy="84" r="2" fill="#0f172a" />
          {/* Shot line */}
          {latestBall && (
            <>
              <line
                x1="80"
                y1="62"
                x2={endX}
                y2={endY}
                stroke={arcColor}
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx={endX} cy={endY} r="4.5" fill={arcColor} />
            </>
          )}
        </svg>

        <div className="grid flex-1 grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-slate-200 bg-white p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Latest Ball</div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-slate-900">
              {latestBall
                ? latestBall.isWicket
                  ? 'WICKET!'
                  : latestBall.isSix
                    ? 'SIX (6)'
                    : latestBall.isBoundary
                      ? 'FOUR (4)'
                      : `${latestBall.totalRuns} run(s)`
                : '—'}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Extras</div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-vivid-700 tabular-nums">
              {activeInnings ? `${activeInnings.extras} (${activeInnings.wides}W, ${activeInnings.noBalls}NB)` : '0'}
            </div>
          </div>
          <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Commentary Call</div>
            <div className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-700">
              {latestBall?.commentary ?? 'Match about to begin...'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
