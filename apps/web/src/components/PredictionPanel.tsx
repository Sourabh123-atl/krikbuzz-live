'use client';

import React, { useState } from 'react';
import type { PredictionWindowDTO } from '@krikbuzz/shared';
import { CheckCircle2, Clock, Lock, Sparkles, XCircle } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from './AuthProvider';

interface PredictionPanelProps {
  windows: PredictionWindowDTO[];
  latestSequence: number;
  winProb?: {
    battingProb: number;
    bowlingProb: number;
    battingShort: string;
    bowlingShort: string;
  };
  onSubmitted: (windowId: string, selectedOption: string, predId: string, createdAt: string) => void;
}

export function PredictionPanel({
  windows,
  latestSequence,
  winProb,
  onSubmitted,
}: PredictionPanelProps) {
  const { user, openAuthModal } = useAuth();
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [oddsMode, setOddsMode] = useState<'PERCENT' | 'ODDS'>('PERCENT');

  const handlePick = async (win: PredictionWindowDTO, optionKey: string) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (win.status !== 'OPEN' || win.userPick) return;

    setErrorMsg(null);
    setSubmittingId(win.id);
    try {
      const idempotencyKey = `${user.id}:${win.id}:${optionKey}`;
      const res = await api.submitPrediction({
        windowId: win.id,
        selectedOption: optionKey,
        idempotencyKey,
      });
      onSubmitted(
        win.id,
        res.prediction.selectedOption,
        res.prediction.id,
        res.prediction.createdAt
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Could not lock prediction right now.'
      );
    } finally {
      setSubmittingId(null);
    }
  };

  const activeKinds = ['NEXT_DELIVERY', 'NEXT_OVER', 'MATCH_WINNER'] as const;
  const featuredWindows: PredictionWindowDTO[] = [];
  for (const kind of activeKinds) {
    const openMatch = windows.find((w) => w.kind === kind && w.status === 'OPEN');
    const lockedMatch = windows.find((w) => w.kind === kind && w.status === 'LOCKED');
    const settledMatch = windows.find((w) => w.kind === kind && w.status === 'SETTLED');
    const pick = openMatch ?? lockedMatch ?? settledMatch;
    if (pick) featuredWindows.push(pick);
  }

  return (
    <section
      aria-label="Live Predictions"
      className="rounded-2xl border border-white/10 bg-[#111827] p-4 text-slate-100 shadow-lg sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#b8f550]/15 text-[#b8f550]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-slate-100">
              Prediction Centre
            </h2>
            <p className="text-xs text-slate-400">
              Points-only fan league · Server-settled
            </p>
          </div>
        </div>
        {!user && (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="rounded-lg bg-[#b8f550] px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:brightness-110"
          >
            Sign in to play
          </button>
        )}
      </div>

      {/* CREX-style % View / Odds View Live Win Split */}
      {winProb && (
        <div className="mt-3 rounded-xl border border-white/10 bg-[#172033] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Live Win Projection
            </span>
            <div
              role="group"
              aria-label="Toggle probability or decimal odds view"
              className="inline-flex rounded-lg border border-white/10 bg-[#080d18] p-0.5 text-[10px] font-bold"
            >
              <button
                type="button"
                onClick={() => setOddsMode('PERCENT')}
                className={`rounded-md px-2 py-0.5 transition ${
                  oddsMode === 'PERCENT' ? 'bg-[#b8f550] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                % View
              </button>
              <button
                type="button"
                onClick={() => setOddsMode('ODDS')}
                className={`rounded-md px-2 py-0.5 transition ${
                  oddsMode === 'ODDS' ? 'bg-[#35c8e8] text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Odds
              </button>
            </div>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs font-extrabold tabular-nums">
            <span className="text-[#35c8e8]">
              {winProb.battingShort}{' '}
              {oddsMode === 'PERCENT'
                ? `${winProb.battingProb}%`
                : `${(100 / Math.max(5, winProb.battingProb)).toFixed(2)}x`}
            </span>
            <span className="text-[#b8f550]">
              {winProb.bowlingShort}{' '}
              {oddsMode === 'PERCENT'
                ? `${winProb.bowlingProb}%`
                : `${(100 / Math.max(5, winProb.bowlingProb)).toFixed(2)}x`}
            </span>
          </div>
          <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-[#080d18]">
            <div
              className="h-full bg-[#35c8e8] transition-all duration-500"
              style={{ width: `${winProb.battingProb}%` }}
            />
            <div
              className="h-full bg-[#b8f550] transition-all duration-500"
              style={{ width: `${winProb.bowlingProb}%` }}
            />
          </div>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {featuredWindows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-6 text-center text-xs text-slate-400">
            Prediction windows are initializing for the next delivery…
          </div>
        ) : (
          featuredWindows.map((win) => {
            const pickedKey = win.userPick?.selectedOption;
            const pickStatus = win.userPick?.status;
            const ballsUntilLock =
              win.lockAtSequence !== null
                ? Math.max(0, win.lockAtSequence - latestSequence)
                : null;

            return (
              <div
                key={win.id}
                className="rounded-xl border border-white/10 bg-[#172033] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-100">{win.title}</h3>
                  {win.status === 'OPEN' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#b8f550]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#b8f550]">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {ballsUntilLock !== null
                        ? `Locks in ${ballsUntilLock} ball${ballsUntilLock === 1 ? '' : 's'}`
                        : 'Open'}
                    </span>
                  ) : win.status === 'LOCKED' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Locked
                    </span>
                  ) : win.status === 'SETTLED' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#35c8e8]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#35c8e8]">
                      Settled
                    </span>
                  ) : (
                    <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-400">
                      Expired
                    </span>
                  )}
                </div>

                <p className="mt-1 text-xs text-slate-400">{win.description}</p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {win.options.map((opt) => {
                    const isPicked = pickedKey === opt.key;
                    const isWinner = win.winningOption === opt.key;
                    const disabled =
                      win.status !== 'OPEN' || Boolean(pickedKey) || submittingId === win.id;

                    let cardStyle =
                      'border-white/10 bg-[#111827] text-slate-200 hover:border-[#35c8e8]/60 hover:bg-[#080d18]';
                    if (isPicked && pickStatus === 'CORRECT') {
                      cardStyle =
                        'border-[#b8f550] bg-[#b8f550]/15 text-[#b8f550] ring-1 ring-[#b8f550]';
                    } else if (isPicked && pickStatus === 'INCORRECT') {
                      cardStyle = 'border-rose-500/50 bg-rose-500/15 text-rose-300';
                    } else if (isPicked) {
                      cardStyle =
                        'border-[#35c8e8] bg-[#35c8e8]/15 text-[#35c8e8] ring-1 ring-[#35c8e8]';
                    } else if (isWinner) {
                      cardStyle = 'border-emerald-500/50 bg-emerald-500/10 text-emerald-300';
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={disabled}
                        onClick={() => void handlePick(win, opt.key)}
                        className={`flex min-h-[46px] flex-col items-start justify-center rounded-lg border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-80 ${cardStyle}`}
                      >
                        <span className="text-xs font-bold leading-snug">{opt.label}</span>
                        <span className="mt-0.5 text-[11px] font-semibold opacity-80 tabular-nums">
                          +{opt.points} pts
                          {isPicked ? ' · Your pick' : ''}
                          {isWinner && !isPicked ? ' · Result' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {win.userPick && (
                  <div className="mt-2.5 flex items-center gap-1.5 text-xs font-bold">
                    {win.userPick.status === 'CORRECT' ? (
                      <span className="inline-flex items-center gap-1 text-[#b8f550]">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Correct! +{win.userPick.pointsAwarded} points awarded
                      </span>
                    ) : win.userPick.status === 'INCORRECT' ? (
                      <span className="inline-flex items-center gap-1 text-rose-400">
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Missed this one — next window ready!
                      </span>
                    ) : win.userPick.status === 'EXPIRED' ? (
                      <span className="text-slate-400">Window expired</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#35c8e8]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Locked in — awaiting result
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
