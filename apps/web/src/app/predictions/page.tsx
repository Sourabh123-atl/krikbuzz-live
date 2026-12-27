'use client';

import React, { useEffect, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { PredictionPanel } from '@/components/PredictionPanel';
import { useLiveMatch } from '@/components/useLiveMatch';
import { api } from '@/lib/api';
import { useAuth } from '@/components/AuthProvider';
import { CheckCircle2, Clock, Sparkles, XCircle } from 'lucide-react';

export default function PredictionsPage() {
  const { user } = useAuth();
  const { snapshot, windows, connectionState, latencyMs, recordLocalPrediction } =
    useLiveMatch('demo');
  const [history, setHistory] = useState<
    Array<{
      id: string;
      windowId: string;
      windowTitle: string;
      kind: string;
      selectedOption: string;
      winningOption: string | null;
      pointsAwarded: number;
      status: string;
      createdAt: string;
    }>
  >([]);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      return;
    }
    api
      .getPredictions('demo')
      .then((res) => setHistory(res.history))
      .catch(() => {});
  }, [user, snapshot?.latestSequence]);

  const settled = history.filter((h) => h.status === 'CORRECT' || h.status === 'INCORRECT');
  const correctCount = history.filter((h) => h.status === 'CORRECT').length;
  const accuracyPct =
    settled.length > 0 ? Math.round((correctCount / settled.length) * 100) : 0;

  return (
    <div className="min-h-dvh pb-20 text-slate-100 md:pb-10">
      <Navbar connectionState={connectionState} latencyMs={latencyMs} />

      <main id="main-content" className="mx-auto max-w-5xl px-3 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-50">
              Match Predictions &amp; History
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Server-issued windows tied to live deliveries, overs, and match cycles on{' '}
              <code className="font-mono font-bold text-[#b8f550]">demo</code>.
            </p>
          </div>
          {user && (
            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
              <span className="rounded-lg border border-white/10 bg-[#111827] px-3 py-1.5 text-[#35c8e8]">
                Accuracy: {accuracyPct}%
              </span>
              <span className="rounded-lg border border-[#b8f550]/30 bg-[#b8f550]/10 px-3 py-1.5 text-[#b8f550]">
                {user.points} pts
              </span>
            </div>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <PredictionPanel
              windows={windows}
              latestSequence={snapshot?.latestSequence ?? 0}
              onSubmitted={recordLocalPrediction}
            />
          </div>

          <section
            aria-label="Prediction History"
            className="rounded-2xl border border-white/10 bg-[#111827] p-5 shadow-lg lg:col-span-6"
          >
            <div className="flex items-center gap-2 border-b border-white/10 pb-3">
              <Sparkles className="h-5 w-5 text-[#b8f550]" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-100">
                Your Prediction History
              </h2>
            </div>

            {!user ? (
              <div className="mt-4 rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-slate-400">
                Sign in to view your prediction history and settled points.
              </div>
            ) : history.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-white/15 p-6 text-center text-sm text-slate-400">
                You haven&apos;t locked any predictions yet. Pick an option on the left!
              </div>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/5 bg-[#172033] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-100">
                        {item.windowTitle}
                      </div>
                      <div className="text-xs text-slate-400">
                        Pick: <span className="font-semibold text-slate-200">{item.selectedOption}</span>
                        {item.winningOption ? ` · Result: ${item.winningOption}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs font-bold">
                      {item.status === 'CORRECT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#b8f550]/15 px-2.5 py-1 text-[#b8f550]">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />+
                          {item.pointsAwarded} pts
                        </span>
                      ) : item.status === 'INCORRECT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-1 text-rose-300">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          0 pts
                        </span>
                      ) : item.status === 'EXPIRED' ? (
                        <span className="rounded-full bg-white/10 px-2.5 py-1 text-slate-400">
                          Expired
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#35c8e8]/15 px-2.5 py-1 text-[#35c8e8]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          Pending
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
