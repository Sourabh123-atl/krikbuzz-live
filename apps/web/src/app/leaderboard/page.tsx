'use client';

import React from 'react';
import { Navbar } from '@/components/Navbar';
import { LeaderboardPanel } from '@/components/LeaderboardPanel';
import { useLiveMatch } from '@/components/useLiveMatch';

export default function LeaderboardPage() {
  const { leaderboard, currentUserRank, connectionState, latencyMs } =
    useLiveMatch('demo');

  return (
    <div className="min-h-dvh pb-20 text-slate-100 md:pb-10">
      <Navbar connectionState={connectionState} latencyMs={latencyMs} />

      <main id="main-content" className="mx-auto max-w-4xl px-3 pt-6 sm:px-6">
        <div className="mb-5">
          <h1 className="font-display text-2xl font-extrabold text-slate-50">
            Fan Prediction Leaderboard
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Updated automatically in PostgreSQL whenever live prediction windows settle.
          </p>
        </div>

        <LeaderboardPanel entries={leaderboard} currentUserRank={currentUserRank} />
      </main>
    </div>
  );
}
