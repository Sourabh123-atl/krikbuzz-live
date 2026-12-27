'use client';

import React from 'react';
import type { LeaderboardEntryDTO } from '@krikbuzz/shared';
import { useAuth } from './AuthProvider';

interface LeaderboardPanelProps {
  entries: LeaderboardEntryDTO[];
  currentUserRank?: LeaderboardEntryDTO | null;
}

export function LeaderboardPanel({ entries, currentUserRank }: LeaderboardPanelProps) {
  const { user } = useAuth();

  return (
    <section
      aria-label="Prediction Leaderboard"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2.5">
          <img
            src="/images/cricket-trophy.jpg"
            alt=""
            aria-hidden="true"
            className="h-9 w-9 rounded-xl border border-slate-200 object-cover"
          />
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Leaderboard</h2>
            <p className="text-xs text-slate-500">Top predictors across live cycles</p>
          </div>
        </div>
        {currentUserRank && (
          <span className="rounded-full bg-electric-50 px-2.5 py-0.5 text-xs font-bold text-electric-700 tabular-nums">
            Your Rank #{currentUserRank.rank}
          </span>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
          <img
            src="/images/cricket-trophy.jpg"
            alt="Championship cricket trophy"
            className="mx-auto h-20 w-20 rounded-2xl border border-slate-200 object-cover shadow-sm"
          />
          <h3 className="mt-3 font-display text-sm font-bold text-slate-900">
            No settled scores yet
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Lock a live prediction above to claim the #1 spot on the match leaderboard!
          </p>
        </div>
      ) : (
        <ol className="mt-3 space-y-2">
          {entries.slice(0, 10).map((entry) => {
            const isCurrent = user?.id === entry.userId;
            return (
              <li
                key={entry.userId}
                className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${
                  isCurrent
                    ? 'border-electric-300 bg-electric-50/80 ring-1 ring-electric-200'
                    : 'border-slate-100 bg-slate-50/70'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold tabular-nums ${
                      entry.rank === 1
                        ? 'bg-limeaccent-400 text-slate-950'
                        : entry.rank === 2
                          ? 'bg-electric-600 text-white'
                          : entry.rank === 3
                            ? 'bg-vivid-600 text-white'
                            : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    #{entry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {entry.displayName}
                      {isCurrent && (
                        <span className="ml-1.5 rounded bg-electric-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          YOU
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      @{entry.username} · {entry.correctPredictions}/{entry.totalPredictions} correct
                    </div>
                  </div>
                </div>
                <div className="shrink-0 font-display text-sm font-extrabold text-vivid-700 tabular-nums">
                  {entry.points} pts
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
