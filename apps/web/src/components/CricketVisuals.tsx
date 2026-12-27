'use client';

import React, { useEffect, useState } from 'react';
import type { BallEventDTO, InningsSnapshot, MatchSnapshotDTO } from '@krikbuzz/shared';

const CREST_IMAGE_MAP: Record<string, string> = {
  MUM: '/images/crest-mum.jpg',
  BLR: '/images/crest-blr.jpg',
};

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
        ? 'h-9 w-9 text-[10px]'
        : 'h-11 w-11 text-xs';

  const imgSrc = CREST_IMAGE_MAP[shortName.toUpperCase()];

  if (imgSrc) {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-2xl shadow-lg ring-1 ring-white/20 ${dims}`}
        aria-hidden="true"
      >
        <img src={imgSrc} alt="" className="h-full w-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-2xl font-display font-extrabold tracking-tight text-white shadow-lg ring-1 ring-white/20 ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
      }}
      aria-hidden="true"
    >
      <span>{shortName}</span>
    </div>
  );
}

export function PlayerAvatarBadge({
  name,
  accentColor = '#35c8e8',
  isBowler = false,
}: {
  name: string;
  accentColor?: string;
  isBowler?: boolean;
}) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#172033]"
      style={{ boxShadow: `0 0 0 2px ${accentColor}33` }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="h-full w-full">
        <defs>
          <linearGradient id={`jersey-${initials}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.9" />
            <stop offset="100%" stopColor="#111827" />
          </linearGradient>
        </defs>
        <circle cx="20" cy="14" r="6.5" fill="#cbd5e1" />
        <path
          d="M8 38C8 29 13 24 20 24C27 24 32 29 32 38"
          fill={`url(#jersey-${initials})`}
        />
        {!isBowler && (
          <path d="M13 12C13 8 27 8 27 12" stroke={accentColor} strokeWidth="2.5" fill="none" />
        )}
      </svg>
      <span className="absolute bottom-0.5 right-0.5 rounded bg-[#080d18]/90 px-1 text-[8px] font-extrabold text-slate-200">
        {initials}
      </span>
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

export function computeCurrentPartnership(
  balls: BallEventDTO[],
  inningsNumber: number
): { runs: number; balls: number } {
  const active = balls
    .filter((b) => b.eventType === 'BALL' && b.inningsNumber === inningsNumber)
    .sort((a, b) => b.sequence - a.sequence);

  let runs = 0;
  let legalOrFaced = 0;
  for (const b of active) {
    if (b.isWicket) break;
    runs += b.totalRuns;
    if (b.extraType !== 'WIDE') legalOrFaced += 1;
  }
  return { runs, balls: legalOrFaced };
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
    // Ignore audio errors
  }
}

export function ManhattanChart({
  balls,
  inningsNumber,
}: {
  balls: BallEventDTO[];
  inningsNumber: number;
}) {
  const [selectedOver, setSelectedOver] = useState<number | null>(null);
  const innBalls = balls.filter(
    (b) => b.eventType === 'BALL' && b.inningsNumber === inningsNumber
  );

  const byOver = new Map<number, { runs: number; wickets: number; extras: number }>();
  for (const b of innBalls) {
    const cur = byOver.get(b.overNumber) ?? { runs: 0, wickets: 0, extras: 0 };
    cur.runs += b.totalRuns;
    cur.extras += b.extraRuns;
    if (b.isWicket) cur.wickets += 1;
    byOver.set(b.overNumber, cur);
  }

  const overs = Array.from(byOver.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(-12);

  if (overs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-white/15 bg-[#172033]/50 p-6 text-center text-xs text-slate-400">
        Over-by-over Game Progress &amp; Manhattan chart will appear once the first over starts.
      </div>
    );
  }

  const maxRuns = Math.max(12, ...overs.map(([, v]) => v.runs));

  let cumulative = 0;
  let cumWickets = 0;
  const wormPoints = overs.map(([overNum, stat], idx) => {
    cumulative += stat.runs;
    cumWickets += stat.wickets;
    return {
      overNum,
      overRuns: stat.runs,
      cumulative,
      cumWickets,
      wickets: stat.wickets,
      rr: overNum > 0 ? (cumulative / overNum).toFixed(1) : cumulative.toFixed(1),
      idx,
    };
  });
  const maxCum = Math.max(10, cumulative);
  const activePoint =
    wormPoints.find((p) => p.overNum === selectedOver) ?? wormPoints[wormPoints.length - 1];

  return (
    <div className="space-y-4">
      {/* Crickiz-style Dual Game Progress Chart (Bars + Cumulative Worm + Wicket Dots) */}
      <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-100">
              Game Progress &amp; Run Progression
            </h3>
            <p className="text-xs text-slate-400">
              Innings {inningsNumber} cumulative score &amp; per-over runs · White dots = wickets
            </p>
          </div>
          <span className="rounded-md bg-[#b8f550]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#b8f550] tabular-nums">
            +{cumulative} runs
          </span>
        </div>

        {/* Crickiz-style Interactive Over Callout Pill */}
        {activePoint && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-xs">
            <span className="font-extrabold text-[#35c8e8] tabular-nums">
              Over {activePoint.overNum}.0 Snapshot
            </span>
            <span className="font-bold text-slate-200 tabular-nums">
              Score: {activePoint.cumulative}/{activePoint.cumWickets} · +{activePoint.overRuns} in over · CRR {activePoint.rr}
            </span>
          </div>
        )}

        {wormPoints.length >= 2 && (
          <svg
            viewBox="0 0 360 110"
            className="mt-3 h-28 w-full"
            role="img"
            aria-label="Game progress cumulative line and bar chart"
          >
            <defs>
              <linearGradient id="worm-grad-dark" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#35c8e8" />
                <stop offset="100%" stopColor="#b8f550" />
              </linearGradient>
            </defs>
            <line x1="12" y1="92" x2="348" y2="92" stroke="#334155" strokeWidth="1" />
            <line x1="12" y1="54" x2="348" y2="54" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
            <line x1="12" y1="18" x2="348" y2="18" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />

            {/* Subtle background over bars */}
            {overs.map(([overNum, stat], idx) => {
              const x = 18 + (idx / Math.max(1, overs.length - 1)) * 324;
              const barH = Math.max(4, (stat.runs / maxRuns) * 32);
              return (
                <rect
                  key={overNum}
                  x={x - 5}
                  y={92 - barH}
                  width="10"
                  height={barH}
                  rx="2"
                  fill={stat.runs >= 12 ? '#b8f550' : '#35c8e8'}
                  fillOpacity="0.35"
                />
              );
            })}

            {/* Cumulative progression line */}
            <polyline
              fill="none"
              stroke="url(#worm-grad-dark)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={wormPoints
                .map((p) => {
                  const x = 18 + (p.idx / (wormPoints.length - 1)) * 324;
                  const y = 88 - (p.cumulative / maxCum) * 70;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
            />
            {wormPoints.map((p) => {
              const x = 18 + (p.idx / (wormPoints.length - 1)) * 324;
              const y = 88 - (p.cumulative / maxCum) * 70;
              const isSelected = activePoint?.overNum === p.overNum;
              return (
                <g
                  key={p.overNum}
                  onMouseEnter={() => setSelectedOver(p.overNum)}
                  onClick={() => setSelectedOver(p.overNum)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSelected ? 5.2 : 3.4}
                    fill={isSelected ? '#b8f550' : '#35c8e8'}
                    stroke="#080d18"
                    strokeWidth="1.2"
                  />
                  {p.wickets > 0 && (
                    <circle cx={x} cy={y - 9} r="3.2" fill="#ef4444" stroke="#ffffff" strokeWidth="1" />
                  )}
                </g>
              );
            })}
          </svg>
        )}

        {/* Manhattan Over Bars */}
        <div className="mt-3 flex h-28 items-end gap-2 overflow-x-auto border-t border-white/10 pt-3">
          {overs.map(([overNum, stat]) => {
            const pct = Math.max(10, Math.round((stat.runs / maxRuns) * 100));
            const isBigOver = stat.runs >= 12;
            const isSelected = activePoint?.overNum === overNum;
            return (
              <button
                key={overNum}
                type="button"
                onClick={() => setSelectedOver(overNum)}
                className={`flex min-w-[26px] flex-1 flex-col items-center justify-end gap-1 rounded-t transition ${
                  isSelected ? 'bg-white/5' : ''
                }`}
                aria-label={`Inspect Over ${overNum}: ${stat.runs} runs, ${stat.wickets} wickets`}
              >
                {stat.wickets > 0 && (
                  <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-extrabold text-white">
                    W
                  </span>
                )}
                <span className="text-[10px] font-bold text-slate-300 tabular-nums">
                  {stat.runs}
                </span>
                <div
                  className={`w-full max-w-[22px] rounded-t ${
                    isBigOver ? 'bg-[#b8f550]' : 'bg-[#35c8e8]'
                  }`}
                  style={{ height: `${pct}%` }}
                />
                <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                  O{overNum}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function PitchMapPanel({
  balls,
  inningsNumber,
}: {
  balls: BallEventDTO[];
  inningsNumber: number;
}) {
  const recent = balls
    .filter((b) => b.eventType === 'BALL' && b.inningsNumber === inningsNumber)
    .slice(0, 18);

  if (recent.length === 0) return null;

  const markers = recent.map((b) => {
    const x = 22 + ((b.sequence * 37) % 96);
    const y =
      b.isWicket || b.runsOffBat === 0
        ? 45 + ((b.sequence * 19) % 55)
        : b.isSix
          ? 25 + ((b.sequence * 23) % 40)
          : 20 + ((b.sequence * 29) % 105);
    const color = b.isWicket
      ? '#ef4444'
      : b.isSix
        ? '#a855f7'
        : b.isBoundary
          ? '#22c55e'
          : b.extraType !== 'NONE'
            ? '#35c8e8'
            : '#94a3b8';
    return { seq: b.sequence, x, y, color, label: `${b.overLabel}: ${b.totalRuns}r` };
  });

  const dotBalls = recent.filter((b) => b.totalRuns === 0 && !b.isWicket).length;
  const boundaryPct = Math.round(
    (recent.filter((b) => b.isBoundary || b.isSix).length / recent.length) * 100
  );

  return (
    <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-100">
            Pro Pitch Map (Length &amp; Line)
          </h3>
          <p className="text-xs text-slate-400">
            Last {recent.length} deliveries · Dots: {dotBalls} · Boundaries: {boundaryPct}%
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
        <svg
          viewBox="0 0 140 150"
          className="h-44 w-36 shrink-0 rounded-xl border border-[#b8f550]/20 bg-[#111827]"
          role="img"
          aria-label="Cricket pitch map showing bowling length zones"
        >
          <rect x="20" y="14" width="100" height="128" rx="4" fill="#1e293b" stroke="#334155" />
          <line x1="20" y1="26" x2="120" y2="26" stroke="#64748b" strokeWidth="1.2" />
          <line x1="20" y1="56" x2="120" y2="56" stroke="#334155" strokeDasharray="3 3" />
          <line x1="20" y1="94" x2="120" y2="94" stroke="#334155" strokeDasharray="3 3" />
          <text x="26" y="48" fontSize="8" fill="#b8f550" fontWeight="700">
            FULL
          </text>
          <text x="26" y="86" fontSize="8" fill="#94a3b8" fontWeight="700">
            GOOD
          </text>
          <text x="26" y="128" fontSize="8" fill="#35c8e8" fontWeight="700">
            SHORT
          </text>
          <text x="8" y="80" fontSize="7" fill="#64748b" fontWeight="700" transform="rotate(-90 8 80)">
            OFF
          </text>
          <text x="131" y="80" fontSize="7" fill="#64748b" fontWeight="700" transform="rotate(90 131 80)">
            LEG
          </text>
          {markers.map((m) => (
            <circle key={m.seq} cx={m.x} cy={m.y} r="4.2" fill={m.color} stroke="#080d18" strokeWidth="1">
              <title>{m.label}</title>
            </circle>
          ))}
        </svg>

        <div className="flex-1 space-y-2.5 text-xs text-slate-300">
          <div className="rounded-lg border border-white/10 bg-[#111827] p-3">
            <div className="font-bold text-slate-100">Bowling Length Analysis</div>
            <p className="mt-1 leading-relaxed text-slate-400">
              {dotBalls} dot balls in the last {recent.length} deliveries (
              {Math.round((dotBalls / recent.length) * 100)}% dot rate) · {boundaryPct}% boundary shots.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 px-1 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1 text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Four
            </span>
            <span className="inline-flex items-center gap-1 text-purple-400">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-500" /> Six
            </span>
            <span className="inline-flex items-center gap-1 text-rose-400">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Wicket
            </span>
            <span className="inline-flex items-center gap-1 text-slate-400">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-400" /> Dot / 1-3
            </span>
          </div>
        </div>
      </div>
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
      ? { text: 'Blazing Momentum', tone: 'bg-[#b8f550]/15 text-[#b8f550] border-[#b8f550]/40' }
      : last6Runs <= 4 && recentShots.length >= 4
        ? { text: 'Bowling Squeeze', tone: 'bg-purple-500/15 text-purple-300 border-purple-400/30' }
        : { text: 'Balanced Battle', tone: 'bg-[#35c8e8]/15 text-[#35c8e8] border-[#35c8e8]/30' };

  return (
    <div className="rounded-xl border border-white/10 bg-[#172033] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-100">
            Live Wagon-Wheel &amp; Turf Radar
          </h3>
          <p className="text-xs text-slate-400">
            Last {recentShots.length || 0} deliveries plotted on mowed turf · Bright dot = latest shot
          </p>
        </div>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${momentumLabel.tone}`}>
          {momentumLabel.text}
        </span>
      </div>

      <div className="mt-3 flex flex-col items-center gap-4 sm:flex-row">
        <div className="relative h-44 w-44 shrink-0 overflow-hidden rounded-2xl border border-white/15 shadow-inner">
          <img
            src="/images/cricket-field.jpg"
            alt="Top-down cricket field"
            className="h-full w-full object-cover"
          />
          <svg
            viewBox="0 0 180 180"
            className="absolute inset-0 h-full w-full"
            role="img"
            aria-label="Cricket field wagon wheel showing last 12 deliveries"
          >
            <text x="90" y="16" textAnchor="middle" fontSize="8" fill="#ffffff" fillOpacity="0.7" fontWeight="700">
              STRAIGHT / V
            </text>
            <text x="16" y="92" fontSize="8" fill="#ffffff" fillOpacity="0.7" fontWeight="700">
              OFF
            </text>
            <text x="148" y="92" fontSize="8" fill="#ffffff" fillOpacity="0.7" fontWeight="700">
              LEG
            </text>
            {recentShots.map((b, idx) => {
              const isLatest = idx === recentShots.length - 1;
              const angleDeg = ((b.sequence * 57) % 320) - 160;
              const rad = (angleDeg * Math.PI) / 180;
              const dist = b.isSix
                ? 76
                : b.isBoundary
                  ? 68
                  : b.runsOffBat >= 2
                    ? 44
                    : b.runsOffBat === 1
                      ? 28
                      : 14;
              const endX = 90 + Math.sin(rad) * dist;
              const endY = 82 - Math.cos(rad) * dist;
              const color = b.isWicket
                ? '#ef4444'
                : b.isSix
                  ? '#a855f7'
                  : b.isBoundary
                    ? '#22c55e'
                    : b.extraType !== 'NONE'
                      ? '#35c8e8'
                      : '#f8fafc';

              return (
                <g key={b.sequence} opacity={isLatest ? 1 : 0.55}>
                  <line
                    x1="90"
                    y1="76"
                    x2={endX}
                    y2={endY}
                    stroke={color}
                    strokeWidth={isLatest ? 3.4 : 1.8}
                    strokeLinecap="round"
                  />
                  <circle
                    cx={endX}
                    cy={endY}
                    r={isLatest ? 5.2 : 2.6}
                    fill={color}
                    stroke="#080d18"
                    strokeWidth={isLatest ? 1.5 : 0.8}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2 text-xs">
          <div className="rounded-lg border border-white/10 bg-[#111827] p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Latest Ball
            </div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-slate-100">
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
          <div className="rounded-lg border border-white/10 bg-[#111827] p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Last 6 Balls
            </div>
            <div className="mt-0.5 font-display text-sm font-extrabold text-[#b8f550] tabular-nums">
              {last6Runs} runs
            </div>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-[#111827] px-3 py-2 text-[11px] font-semibold text-slate-300">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> 4s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-purple-500" /> 6s
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-500" /> Wicket
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#35c8e8]" /> Extra
            </span>
            {activeInnings && (
              <span className="ml-auto font-bold text-[#35c8e8] tabular-nums">
                Proj: {Math.round(activeInnings.runRate * 20)}
              </span>
            )}
          </div>
          <div className="col-span-2 rounded-lg border border-white/10 bg-[#111827] p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Scoring Zone Split
            </div>
            {(() => {
              const totalAngleRuns = Math.max(1, recentShots.reduce((s, b) => s + b.runsOffBat, 0));
              let offRuns = 0;
              let legRuns = 0;
              let straightRuns = 0;
              for (const b of recentShots) {
                const angleDeg = ((b.sequence * 57) % 320) - 160;
                if (angleDeg < -45) offRuns += b.runsOffBat;
                else if (angleDeg > 45) legRuns += b.runsOffBat;
                else straightRuns += b.runsOffBat;
              }
              const offPct = Math.round((offRuns / totalAngleRuns) * 100);
              const straightPct = Math.round((straightRuns / totalAngleRuns) * 100);
              const legPct = Math.max(0, 100 - offPct - straightPct);
              return (
                <div className="mt-1.5 space-y-1">
                  <div className="flex justify-between text-[10px] font-bold text-slate-300 tabular-nums">
                    <span className="text-[#35c8e8]">Off {offPct}%</span>
                    <span className="text-[#b8f550]">V / Straight {straightPct}%</span>
                    <span className="text-purple-400">Leg {legPct}%</span>
                  </div>
                  <div className="flex h-1.5 overflow-hidden rounded-full bg-[#080d18]">
                    <div className="bg-[#35c8e8]" style={{ width: `${offPct}%` }} />
                    <div className="bg-[#b8f550]" style={{ width: `${straightPct}%` }} />
                    <div className="bg-purple-500" style={{ width: `${legPct}%` }} />
                  </div>
                </div>
              );
            })()}
          </div>
          <div className="col-span-2 rounded-lg border border-white/10 bg-[#111827] p-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Broadcast Call
            </div>
            <div className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-300">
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
          ? 'border-[#b8f550] bg-[#b8f550]/15 text-[#b8f550]'
          : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
      }`}
    >
      <span>{soundOn ? 'SFX ON' : 'SFX OFF'}</span>
    </button>
  );
}
