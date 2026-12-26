'use client';

import React, { useEffect, useState } from 'react';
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
      className={`relative flex shrink-0 items-center justify-center rounded-2xl font-display font-extrabold tracking-tight text-white shadow-lg ring-2 ring-white/30 ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
      }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 40 40"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
        fill="none"
      >
        <path
          d="M20 3L34 9V20C34 28.5 27.8 34.8 20 37C12.2 34.8 6 28.5 6 20V9L20 3Z"
          stroke="white"
          strokeWidth="2.2"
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

export function playBroadcastChime(kind: 'FOUR' | 'SIX' | 'WICKET') {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes =
      kind === 'SIX'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'FOUR'
          ? [440, 554.37, 659.25]
          : [311.13, 233.08];

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'WICKET' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.06, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.26);
    });
  } catch {
    // Ignore autoplay/audio restriction errors
  }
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

  // Cumulative worm points
  let cumulative = 0;
  const wormPoints = overs.map(([overNum, stat], idx) => {
    cumulative += stat.runs;
    return { overNum, cumulative, idx };
  });
  const maxCum = Math.max(10, cumulative);

  return (
    <div className="space-y-4">
      {/* Manhattan Bar Chart */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Manhattan Over-by-Over Runs
            </h3>
            <p className="text-xs text-slate-500">
              Recent overs (Innings {inningsNumber}) · Lime gradient = 12+ big over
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

      {/* Cumulative Run Worm SVG */}
      {wormPoints.length >= 2 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Scoring Worm (Recent Over Progression)
            </h3>
            <span className="text-xs font-bold text-vivid-700 tabular-nums">
              +{cumulative} runs in window
            </span>
          </div>
          <svg
            viewBox="0 0 320 90"
            className="mt-3 h-24 w-full"
            role="img"
            aria-label="Cumulative scoring worm chart"
          >
            <defs>
              <linearGradient id="worm-grad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#2563eb" />
                <stop offset="60%" stopColor="#7c3aed" />
                <stop offset="100%" stopColor="#84cc16" />
              </linearGradient>
            </defs>
            <line x1="10" y1="75" x2="310" y2="75" stroke="#e2e8f0" strokeWidth="1" />
            <line x1="10" y1="42" x2="310" y2="42" stroke="#f1f5f9" strokeDasharray="3 3" strokeWidth="1" />
            <polyline
              fill="none"
              stroke="url(#worm-grad)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={wormPoints
                .map((p) => {
                  const x = 14 + (p.idx / (wormPoints.length - 1)) * 292;
                  const y = 74 - (p.cumulative / maxCum) * 60;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
            />
            {wormPoints.map((p) => {
              const x = 14 + (p.idx / (wormPoints.length - 1)) * 292;
              const y = 74 - (p.cumulative / maxCum) * 60;
              return <circle key={p.overNum} cx={x} cy={y} r="3.2" fill="#2563eb" />;
            })}
          </svg>
        </div>
      )}
    </div>
  );
}

export function PitchVisualizer({
  balls,
  latestBall,
  activeInnings,
}: {
  balls: BallEventDTO[];
  latestBall: BallEventDTO | null;
  activeInnings?: InningsSnapshot;
}) {
  const recentShots = balls.filter((b) => b.eventType === 'BALL').slice(0, 12).reverse();
  const last6Runs = recentShots.slice(-6).reduce((s, b) => s + b.totalRuns, 0);
  const momentumLabel =
    last6Runs >= 14
      ? { text: 'Blazing Momentum', tone: 'bg-limeaccent-100 text-limeaccent-700 border-limeaccent-500/40' }
      : last6Runs <= 4 && recentShots.length >= 4
        ? { text: 'Tight Bowling Squeeze', tone: 'bg-vivid-100 text-vivid-700 border-vivid-300' }
        : { text: 'Balanced Battle', tone: 'bg-electric-50 text-electric-700 border-electric-200' };

  return (
    <div className="rounded-2xl border border-electric-200/70 bg-gradient-to-br from-white via-electric-50/40 to-vivid-50/40 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900">
            Live Wagon-Wheel &amp; Ground Radar
          </h3>
          <p className="text-xs text-slate-500">
            Last {recentShots.length || 0} deliveries mapped · Bright dot = latest shot
          </p>
        </div>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${momentumLabel.tone}`}
        >
          {momentumLabel.text}
        </span>
      </div>

      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
        <svg
          viewBox="0 0 180 156"
          className="h-40 w-44 shrink-0"
          role="img"
          aria-label="Cricket ground wagon wheel showing last 12 deliveries"
        >
          <defs>
            <radialGradient id="turf-grad" cx="50%" cy="50%" r="55%">
              <stop offset="0%" stopColor="#16a34a" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#15803d" stopOpacity="0.08" />
            </radialGradient>
          </defs>
          {/* Stadium Outer Ring */}
          <ellipse
            cx="90"
            cy="78"
            rx="82"
            ry="68"
            fill="url(#turf-grad)"
            stroke="#22c55e"
            strokeWidth="2"
          />
          {/* 30-yard Inner Circle */}
          <ellipse
            cx="90"
            cy="78"
            rx="47"
            ry="38"
            fill="none"
            stroke="#16a34a"
            strokeOpacity="0.45"
            strokeDasharray="4 3"
          />
          {/* Pitch */}
          <rect
            x="83"
            y="58"
            width="14"
            height="40"
            rx="3"
            fill="#fde68a"
            stroke="#d97706"
            strokeWidth="1.2"
          />
          <circle cx="90" cy="65" r="2.2" fill="#0f172a" />
          <circle cx="90" cy="91" r="2.2" fill="#0f172a" />

          {/* Multi-delivery Wagon Wheel lines */}
          {recentShots.map((b, idx) => {
            const isLatest = idx === recentShots.length - 1;
            const angleDeg = ((b.sequence * 57) % 320) - 160;
            const rad = (angleDeg * Math.PI) / 180;
            const dist = b.isSix
              ? 74
              : b.isBoundary
                ? 68
                : b.runsOffBat >= 2
                  ? 44
                  : b.runsOffBat === 1
                    ? 28
                    : 14;
            const endX = 90 + Math.sin(rad) * dist;
            const endY = 76 - Math.cos(rad) * dist * 0.78;
            const color = b.isWicket
              ? '#e11d48'
              : b.isSix
                ? '#84cc16'
                : b.isBoundary
                  ? '#2563eb'
                  : b.extraType !== 'NONE'
                    ? '#7c3aed'
                    : '#64748b';

            return (
              <g key={b.sequence} opacity={isLatest ? 1 : 0.42}>
                <line
                  x1="90"
                  y1="66"
                  x2={endX}
                  y2={endY}
                  stroke={color}
                  strokeWidth={isLatest ? 3.2 : 1.6}
                  strokeLinecap="round"
                />
                <circle
                  cx={endX}
                  cy={endY}
                  r={isLatest ? 5 : 2.4}
                  fill={color}
                  stroke={isLatest ? '#ffffff' : 'none'}
                  strokeWidth={isLatest ? 1.5 : 0}
                />
              </g>
            );
          })}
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
            <div className="text-[10px] font-bold uppercase text-slate-400">Last 6 Balls</div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-electric-700 tabular-nums">
              {last6Runs} runs
            </div>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-electric-600" /> 4s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-limeaccent-500" /> 6s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Wicket
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-vivid-600" /> Extra
            </span>
            {activeInnings && (
              <span className="ml-auto font-bold text-slate-800 tabular-nums">
                Proj: {Math.round(activeInnings.runRate * 20)}
              </span>
            )}
          </div>
          <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-2.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Live Call</div>
            <div className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-700">
              {latestBall?.commentary ?? 'Match about to begin...'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function StadiumSoundToggle({
  latestBall,
}: {
  latestBall: BallEventDTO | null;
}) {
  const [soundOn, setSoundOn] = useState(false);

  useEffect(() => {
    if (!soundOn || !latestBall) return;
    if (latestBall.isWicket) playBroadcastChime('WICKET');
    else if (latestBall.isSix) playBroadcastChime('SIX');
    else if (latestBall.isBoundary) playBroadcastChime('FOUR');
  }, [latestBall?.sequence, soundOn]);

  return (
    <button
      type="button"
      onClick={() => setSoundOn((v) => !v)}
      aria-pressed={soundOn}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition ${
        soundOn
          ? 'border-limeaccent-400 bg-limeaccent-400/20 text-limeaccent-300'
          : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
      }`}
    >
      <span>{soundOn ? 'SFX ON' : 'SFX OFF'}</span>
    </button>
  );
}
