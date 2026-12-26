'use client';

import React, { useState } from 'react';
import type { PredictionWindowDTO } from '@krikbuzz/shared';
import { CheckCircle2, Clock, Lock, Sparkles, XCircle } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from './AuthProvider';

interface PredictionPanelProps {
  windows: PredictionWindowDTO[];
  latestSequence: number;
  onSubmitted: (windowId: string, selectedOption: string, predId: string, createdAt: string) => void;
}

export function PredictionPanel({
  windows,
  latestSequence,
  onSubmitted,
}: PredictionPanelProps) {
  const { user, openAuthModal } = useAuth();
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  // Deduplicate: keep at most 1 latest NEXT_DELIVERY, 1 NEXT_OVER, 1 MATCH_WINNER for compact match centre display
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
      className="rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-vivid-100 text-vivid-700">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Live Predictions
            </h2>
            <p className="text-xs text-slate-500">
              Points-only fan league · Server-settled
            </p>
          </div>
        </div>
        {!user && (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="rounded-xl bg-electric-50 px-3 py-1.5 text-xs font-bold text-electric-700 hover:bg-electric-100"
          >
            Sign in to play
          </button>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
        >
          {errorMsg}
        </div>
      )}

      <div className="mt-4 space-y-3.5">
        {featuredWindows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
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
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{win.title}</h3>
                  {win.status === 'OPEN' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-limeaccent-100 px-2.5 py-0.5 text-[11px] font-bold text-limeaccent-700">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      {ballsUntilLock !== null
                        ? `Locks in ${ballsUntilLock} ball${ballsUntilLock === 1 ? '' : 's'}`
                        : 'Open'}
                    </span>
                  ) : win.status === 'LOCKED' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      <Lock className="h-3 w-3" aria-hidden="true" />
                      Locked
                    </span>
                  ) : win.status === 'SETTLED' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-electric-100 px-2.5 py-0.5 text-[11px] font-bold text-electric-700">
                      Settled
                    </span>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                      Expired
                    </span>
                  )}
                </div>

                <p className="mt-1 text-xs text-slate-600">{win.description}</p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  {win.options.map((opt) => {
                    const isPicked = pickedKey === opt.key;
                    const isWinner = win.winningOption === opt.key;
                    const disabled =
                      win.status !== 'OPEN' || Boolean(pickedKey) || submittingId === win.id;

                    let cardStyle =
                      'border-slate-200 bg-white text-slate-800 hover:border-electric-400 hover:bg-electric-50/50';
                    if (isPicked && pickStatus === 'CORRECT') {
                      cardStyle = 'border-limeaccent-600 bg-limeaccent-100 text-limeaccent-700 ring-1 ring-limeaccent-600';
                    } else if (isPicked && pickStatus === 'INCORRECT') {
                      cardStyle = 'border-rose-400 bg-rose-50 text-rose-800';
                    } else if (isPicked) {
                      cardStyle = 'border-electric-600 bg-electric-50 text-electric-700 ring-1 ring-electric-600';
                    } else if (isWinner) {
                      cardStyle = 'border-limeaccent-500 bg-limeaccent-100/40 text-slate-900';
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={disabled}
                        onClick={() => void handlePick(win, opt.key)}
                        className={`flex min-h-[46px] flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition disabled:cursor-not-allowed disabled:opacity-80 ${cardStyle}`}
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
                      <span className="inline-flex items-center gap-1 text-limeaccent-700">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Correct! +{win.userPick.pointsAwarded} points awarded
                      </span>
                    ) : win.userPick.status === 'INCORRECT' ? (
                      <span className="inline-flex items-center gap-1 text-rose-700">
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Missed this one — next window ready!
                      </span>
                    ) : win.userPick.status === 'EXPIRED' ? (
                      <span className="text-slate-500">Window expired</span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-electric-700">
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
