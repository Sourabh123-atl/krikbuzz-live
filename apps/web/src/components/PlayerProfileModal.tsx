'use client';

import React, { useEffect, useRef } from 'react';
import { formatOvers, type InningsSnapshot, type PlayerSummary } from '@krikbuzz/shared';
import { X } from 'lucide-react';
import { PlayerAvatarBadge, TeamCrest } from './CricketVisuals';

export interface SelectedPlayerContext {
  player: PlayerSummary;
  teamName: string;
  teamShort: string;
  primaryColor: string;
  secondaryColor: string;
  innings: InningsSnapshot;
}

export function PlayerProfileModal({
  selected,
  onClose,
}: {
  selected: SelectedPlayerContext | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (selected && !dialog.open) {
      dialog.showModal();
    } else if (!selected && dialog.open) {
      dialog.close();
    }
  }, [selected]);

  if (!selected) {
    return <dialog ref={dialogRef} className="hidden" />;
  }

  const { player, teamName, teamShort, primaryColor, secondaryColor, innings } = selected;
  const isStriker = innings.striker?.id === player.id;
  const isNonStriker = innings.nonStriker?.id === player.id;
  const isCurrentBowler = innings.currentBowler?.id === player.id;

  const strikeRate =
    player.ballsFaced > 0 ? ((player.runs / player.ballsFaced) * 100).toFixed(1) : '0.0';
  const boundaryRuns = player.fours * 4 + player.sixes * 6;
  const boundaryPct =
    player.runs > 0 ? Math.round((boundaryRuns / player.runs) * 100) : 0;
  const economy =
    player.oversBowledBalls > 0
      ? ((player.runsConceded * 6) / player.oversBowledBalls).toFixed(2)
      : '0.00';

  let statusLabel = 'In Playing XI';
  let statusTone = 'border-white/15 bg-white/5 text-slate-300';
  if (isStriker) {
    statusLabel = 'Batting (On Strike *)';
    statusTone = 'border-[#b8f550]/50 bg-[#b8f550]/15 text-[#b8f550]';
  } else if (isNonStriker) {
    statusLabel = 'Batting (Non-Striker)';
    statusTone = 'border-[#35c8e8]/50 bg-[#35c8e8]/15 text-[#35c8e8]';
  } else if (isCurrentBowler) {
    statusLabel = 'Bowling Active Spell';
    statusTone = 'border-purple-400/50 bg-purple-500/15 text-purple-300';
  } else if (player.isOut) {
    statusLabel = `Dismissed (${player.dismissalText ?? 'out'})`;
    statusTone = 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  } else if (player.ballsFaced > 0) {
    statusLabel = 'Not Out';
    statusTone = 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300';
  }

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      aria-labelledby="player-profile-title"
      className="w-[min(94vw,480px)] rounded-2xl border border-white/15 bg-[#111827] p-0 text-slate-100 shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3.5">
            <PlayerAvatarBadge
              name={player.name}
              accentColor={isCurrentBowler ? '#a855f7' : '#b8f550'}
              isBowler={player.role === 'BOWLER'}
            />
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="player-profile-title"
                  className="font-display text-lg font-extrabold text-white"
                >
                  {player.name}
                </h2>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
                  <TeamCrest
                    shortName={teamShort}
                    primaryColor={primaryColor}
                    secondaryColor={secondaryColor}
                    size="sm"
                  />
                  {teamName}
                </span>
                <span className="rounded bg-[#172033] px-2 py-0.5 text-[10px] font-bold uppercase text-[#35c8e8]">
                  {player.role.replace('_', ' ')}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close player profile"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Match Status Pill & ESPNcricinfo-style Key Impact Grid */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${statusTone}`}
          >
            Status: {statusLabel}
          </span>
          <span className="rounded-full border border-white/10 bg-[#172033] px-2.5 py-0.5 text-[11px] font-bold text-[#b8f550] tabular-nums">
            Impact Score:{' '}
            {Math.round(
              player.runs * 1.4 +
                player.fours * 2 +
                player.sixes * 4 +
                player.wicketsTaken * 22
            )}
          </span>
        </div>

        {/* Active Head-to-Head / Matchup Strip */}
        {(isStriker || isNonStriker) && innings.currentBowler && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-[#35c8e8]/25 bg-[#172033] px-3.5 py-2.5 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#35c8e8]">
                Active Battle vs Bowler
              </div>
              <div className="mt-0.5 font-bold text-slate-100">
                {player.shortName} ({player.runs}r @ SR {strikeRate}) vs{' '}
                {innings.currentBowler.shortName}
              </div>
            </div>
            <div className="text-right font-bold text-[#b8f550] tabular-nums">
              {innings.currentBowler.wicketsTaken}/{innings.currentBowler.runsConceded} (
              {formatOvers(innings.currentBowler.oversBowledBalls)})
            </div>
          </div>
        )}
        {isCurrentBowler && innings.striker && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-purple-400/25 bg-[#172033] px-3.5 py-2.5 text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300">
                Active Battle vs Striker
              </div>
              <div className="mt-0.5 font-bold text-slate-100">
                {player.shortName} (ECON {economy}) vs {innings.striker.shortName}
              </div>
            </div>
            <div className="text-right font-bold text-[#b8f550] tabular-nums">
              {innings.striker.runs} ({innings.striker.ballsFaced})
            </div>
          </div>
        )}

        {/* Batting Match Stats */}
        <div className="mt-4 rounded-xl border border-white/10 bg-[#172033] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Current Match Batting
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5 text-center sm:grid-cols-6">
            <div>
              <div className="text-[10px] text-slate-400">RUNS</div>
              <div className="mt-0.5 font-display text-lg font-extrabold text-[#b8f550] tabular-nums">
                {player.runs}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">BALLS</div>
              <div className="mt-0.5 font-display text-lg font-bold text-white tabular-nums">
                {player.ballsFaced}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">4s</div>
              <div className="mt-0.5 font-display text-lg font-bold text-emerald-400 tabular-nums">
                {player.fours}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">6s</div>
              <div className="mt-0.5 font-display text-lg font-bold text-purple-400 tabular-nums">
                {player.sixes}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">SR</div>
              <div className="mt-0.5 font-display text-lg font-bold text-[#35c8e8] tabular-nums">
                {strikeRate}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">BDRY %</div>
              <div className="mt-0.5 font-display text-lg font-bold text-slate-200 tabular-nums">
                {boundaryPct}%
              </div>
            </div>
          </div>
        </div>

        {/* Bowling Match Stats */}
        <div className="mt-3 rounded-xl border border-white/10 bg-[#172033] p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Current Match Bowling
          </div>
          <div className="mt-3 grid grid-cols-4 gap-2.5 text-center">
            <div>
              <div className="text-[10px] text-slate-400">OVERS</div>
              <div className="mt-0.5 font-display text-lg font-bold text-white tabular-nums">
                {formatOvers(player.oversBowledBalls)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">RUNS</div>
              <div className="mt-0.5 font-display text-lg font-bold text-slate-200 tabular-nums">
                {player.runsConceded}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">WICKETS</div>
              <div className="mt-0.5 font-display text-lg font-extrabold text-[#b8f550] tabular-nums">
                {player.wicketsTaken}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">ECON</div>
              <div className="mt-0.5 font-display text-lg font-bold text-[#35c8e8] tabular-nums">
                {economy}
              </div>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
