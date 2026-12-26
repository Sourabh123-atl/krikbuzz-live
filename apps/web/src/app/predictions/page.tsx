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

  return (
    <div className="min-h-dvh pb-20 md:pb-10">
      <Navbar connectionState={connectionState} latencyMs={latencyMs} />

      <main id="main-content" className="mx-auto max-w-5xl px-3 pt-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              Match Predictions &amp; History
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Server-issued windows tied to live deliveries, overs, and match cycles on{' '}
              <code className="font-mono font-bold text-electric-700">demo</code>.
            </p>
          </div>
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
            className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-6"
          >
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Sparkles className="h-5 w-5 text-vivid-600" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Your Prediction History
              </h2>
            </div>

            {!user ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                Sign in to view your prediction history and settled points.
              </div>
            ) : history.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                You haven&apos;t locked any predictions yet. Pick an option on the left!
              </div>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {history.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-900">
                        {item.windowTitle}
                      </div>
                      <div className="text-xs text-slate-600">
                        Pick: <span className="font-semibold">{item.selectedOption}</span>
                        {item.winningOption ? ` · Result: ${item.winningOption}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right text-xs font-bold">
                      {item.status === 'CORRECT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-limeaccent-100 px-2.5 py-1 text-limeaccent-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />+
                          {item.pointsAwarded} pts
                        </span>
                      ) : item.status === 'INCORRECT' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-rose-700">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          0 pts
                        </span>
                      ) : item.status === 'EXPIRED' ? (
                        <span className="rounded-full bg-slate-200 px-2.5 py-1 text-slate-600">
                          Expired
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-electric-100 px-2.5 py-1 text-electric-700">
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
