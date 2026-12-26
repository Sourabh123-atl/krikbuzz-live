'use client';

import React, { useState } from 'react';
import type { AskMatchResponseDTO } from '@krikbuzz/shared';
import { Bot, Loader2, Send, Sparkles } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api';

interface AskMatchPanelProps {
  matchId: string;
}

const SUGGESTED_QUESTIONS = [
  'What is the current run rate?',
  'Who is batting right now?',
  'How many runs in the last two overs?',
  'What does the batting team need to win?',
  'Who took the last wicket?',
];

export function AskMatchPanel({ matchId }: AskMatchPanelProps) {
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<AskMatchResponseDTO | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runQuery = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setQuestion(trimmed);
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setResponse(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to reach AI Match Assistant.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Ask the Match AI Assistant"
      className="rounded-3xl border border-electric-200/80 bg-gradient-to-br from-white via-electric-50/40 to-vivid-50/40 p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-electric-600 to-vivid-600 text-white shadow-sm">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Ask the Match
            </h2>
            <p className="text-xs text-slate-600">
              Grounded answers from live PostgreSQL match state &amp; ball history
            </p>
          </div>
        </div>
        {response && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              response.mode === 'deterministic-fallback'
                ? 'border border-amber-300 bg-amber-50 text-amber-800'
                : 'border border-limeaccent-500/40 bg-limeaccent-100 text-limeaccent-700'
            }`}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {response.mode === 'gemini'
              ? `Gemini (${response.model})`
              : response.mode === 'groq'
                ? `Groq (${response.model})`
                : 'Deterministic Stats Fallback'}
          </span>
        )}
      </div>

      {/* Suggested Question Chips */}
      <div className="no-scrollbar mt-3 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => void runQuery(chip)}
            className="min-h-[34px] rounded-full border border-electric-200 bg-white px-3 py-1 text-xs font-semibold text-electric-700 transition hover:border-electric-400 hover:bg-electric-50 disabled:opacity-60"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runQuery(question);
        }}
        className="mt-3 flex items-center gap-2"
      >
        <label htmlFor="ask-match-input" className="visually-hidden">
          Ask a question about the live match
        </label>
        <input
          id="ask-match-input"
          type="text"
          maxLength={300}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about run rate, batters, last wicket, or target..."
          className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:border-electric-500"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 2}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-electric-600 to-vivid-600 px-4 text-xs font-bold text-white shadow-sm transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700"
        >
          {errorMsg}
        </div>
      )}

      {loading && (
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="h-3 w-1/3 animate-pulse rounded bg-slate-200" />
          <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-slate-200" />
        </div>
      )}

      {!loading && response && (
        <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <p className="text-sm font-medium leading-relaxed text-slate-800">
            {response.answer}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2 border-t border-slate-100 pt-2.5 text-[11px] font-semibold text-slate-600 tabular-nums">
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              Score: {response.computedStats.scoreSummary}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              CRR: {response.computedStats.currentRunRate.toFixed(2)}
            </span>
            <span className="rounded-lg bg-slate-100 px-2 py-1">
              Last 2 ov: {response.computedStats.runsLastTwoOvers} runs
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
