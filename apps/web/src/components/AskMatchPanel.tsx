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
      className="rounded-2xl border border-white/10 bg-[#111827] p-4 text-slate-100 shadow-lg sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#35c8e8]/15 text-[#35c8e8]">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-slate-100">
              AI Cricket Assistant
            </h2>
            <p className="text-xs text-slate-400">
              Grounded answers from live PostgreSQL match state &amp; ball history
            </p>
          </div>
        </div>
        {response && (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
              response.mode === 'deterministic-fallback'
                ? 'border border-amber-400/30 bg-amber-500/10 text-amber-300'
                : 'border border-[#b8f550]/30 bg-[#b8f550]/15 text-[#b8f550]'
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

      <div className="no-scrollbar mt-3 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => void runQuery(chip)}
            className="min-h-[32px] rounded-full border border-white/10 bg-[#172033] px-3 py-1 text-xs font-semibold text-[#35c8e8] transition hover:border-[#35c8e8]/50 hover:bg-white/10 disabled:opacity-60"
          >
            {chip}
          </button>
        ))}
      </div>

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
          className="min-h-[42px] flex-1 rounded-xl border border-white/10 bg-[#172033] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#b8f550]"
        />
        <button
          type="submit"
          disabled={loading || question.trim().length < 2}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#b8f550] px-4 text-xs font-extrabold text-slate-950 shadow-sm transition hover:brightness-110 disabled:opacity-50"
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
          className="mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {loading && (
        <div className="mt-3 rounded-xl border border-white/10 bg-[#172033] p-3.5">
          <div className="h-3 w-1/3 animate-pulse rounded bg-white/15" />
          <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-white/15" />
        </div>
      )}

      {!loading && response && (
        <div className="mt-3 rounded-xl border border-white/10 bg-[#172033] p-3.5">
          <p className="text-sm font-medium leading-relaxed text-slate-100">
            {response.answer}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2 border-t border-white/10 pt-2.5 text-[11px] font-semibold text-slate-300 tabular-nums">
            <span className="rounded-md bg-[#111827] px-2 py-1">
              Score: {response.computedStats.scoreSummary}
            </span>
            <span className="rounded-md bg-[#111827] px-2 py-1 text-[#35c8e8]">
              CRR: {response.computedStats.currentRunRate.toFixed(2)}
            </span>
            <span className="rounded-md bg-[#111827] px-2 py-1 text-[#b8f550]">
              Last 2 ov: {response.computedStats.runsLastTwoOvers} runs
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
