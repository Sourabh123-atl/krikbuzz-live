'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ChatMessageDTO } from '@krikbuzz/shared';
import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { api, ApiClientError } from '@/lib/api';
import { useAuth } from './AuthProvider';

interface FanChatPanelProps {
  matchId: string;
  messages: ChatMessageDTO[];
  onNewMessage: (msg: ChatMessageDTO) => void;
}

export function FanChatPanel({ matchId, messages, onNewMessage }: FanChatPanelProps) {
  const { user, openAuthModal } = useAuth();
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const pendingKeyRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      return;
    }
    const trimmed = draft.trim();
    if (!trimmed || sending) return;

    setErrorMsg(null);
    setSending(true);
    if (!pendingKeyRef.current) {
      pendingKeyRef.current = `${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    try {
      const res = await api.sendChat(matchId, trimmed, pendingKeyRef.current);
      onNewMessage(res.message);
      setDraft('');
      pendingKeyRef.current = null;
    } catch (err) {
      pendingKeyRef.current = null;
      setErrorMsg(
        err instanceof ApiClientError ? err.message : 'Unable to send message right now.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Fan Community Chat"
      className="flex flex-col rounded-3xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-electric-100 text-electric-700">
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Fan Community</h2>
            <p className="text-xs text-slate-500">Live match room · Moderated</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
          <ShieldCheck className="h-3 w-3 text-limeaccent-600" aria-hidden="true" />
          Safe chat
        </span>
      </div>

      <div
        ref={listRef}
        className="mt-3 max-h-[280px] min-h-[180px] space-y-2.5 overflow-y-auto pr-1"
      >
        {messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
            No fan messages yet. Start the match thread!
          </div>
        ) : (
          messages.map((m) => {
            const timeStr = new Date(m.createdAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={m.id}
                className="rounded-2xl border border-slate-100 bg-slate-50/80 px-3 py-2"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-electric-700">@{m.username}</span>
                  <span className="text-[11px] text-slate-400 tabular-nums">{timeStr}</span>
                </div>
                <p className="mt-0.5 break-words text-sm text-slate-800">{m.content}</p>
              </div>
            );
          })
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
        >
          {errorMsg}
        </div>
      )}

      {user ? (
        <form onSubmit={handleSend} className="mt-3 flex items-center gap-2">
          <label htmlFor="fan-chat-input" className="visually-hidden">
            Send a message to fan chat
          </label>
          <input
            id="fan-chat-input"
            type="text"
            maxLength={280}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Join the match thread..."
            className="min-h-[42px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-electric-500 focus:bg-white"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Send message"
            className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-electric-600 text-white shadow-sm transition hover:bg-electric-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
          <span className="text-xs text-slate-600">Sign in to post in fan chat.</span>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="rounded-lg bg-electric-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-electric-700"
          >
            Sign in
          </button>
        </div>
      )}
    </section>
  );
}
