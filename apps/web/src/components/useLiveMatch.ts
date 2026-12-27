'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type BallEventDTO,
  type ChatMessageDTO,
  type LeaderboardEntryDTO,
  type MatchSnapshotDTO,
  type PredictionWindowDTO,
} from '@krikbuzz/shared';
import { api, WS_BASE_URL } from '@/lib/api';
import type { ConnectionState } from '@/components/Navbar';
import { useAuth } from '@/components/AuthProvider';

export function useLiveMatch(matchId = 'demo') {
  const { user, updateUserPoints } = useAuth();
  const [snapshot, setSnapshot] = useState<MatchSnapshotDTO | null>(null);
  const [balls, setBalls] = useState<BallEventDTO[]>([]);
  const [windows, setWindows] = useState<PredictionWindowDTO[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDTO[]>([]);
  const [currentUserRank, setCurrentUserRank] = useState<LeaderboardEntryDTO | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('reconnecting');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMoreBalls, setHasMoreBalls] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const lastSequenceRef = useRef<number>(0);
  const activeCycleIdRef = useRef<string>('');
  const socketRef = useRef<Socket | null>(null);
  const userPickMapRef = useRef<Map<string, PredictionWindowDTO['userPick']>>(new Map());

  const mergeEventsAndRefresh = useCallback(
    async (incoming: BallEventDTO[]) => {
      if (incoming.length === 0) return;

      const sorted = [...incoming].sort((a, b) => a.sequence - b.sequence);
      const maxSeq = sorted[sorted.length - 1].sequence;

      // Detect sequence gaps -> replay from REST events endpoint
      if (
        lastSequenceRef.current > 0 &&
        sorted[0].sequence > lastSequenceRef.current + 1
      ) {
        try {
          const replay = await api.getEventsAfter(matchId, lastSequenceRef.current);
          if (replay.snapshot) {
            activeCycleIdRef.current = replay.snapshot.cycleId;
            setSnapshot(replay.snapshot);
            setBalls(
              replay.snapshot.recentBalls.filter(
                (b) => b.cycleId === replay.snapshot!.cycleId
              )
            );
            lastSequenceRef.current = replay.snapshot.latestSequence;
            return;
          }
          if (replay.events.length > 0) {
            sorted.splice(0, sorted.length, ...replay.events);
          }
        } catch {
          // Proceed with what we received; full refresh below will sync
        }
      }

      lastSequenceRef.current = Math.max(lastSequenceRef.current, maxSeq);

      // Refresh authoritative snapshot so batter/bowler/scorecard stats stay 100% accurate
      try {
        const snapRes = await api.getMatch(matchId);
        const nextSnap = snapRes.match;
        const cycleChanged =
          Boolean(activeCycleIdRef.current) &&
          nextSnap.cycleId !== activeCycleIdRef.current;
        activeCycleIdRef.current = nextSnap.cycleId;
        setSnapshot(nextSnap);
        setWindows(nextSnap.openWindows);
        lastSequenceRef.current = Math.max(
          lastSequenceRef.current,
          nextSnap.latestSequence
        );

        if (cycleChanged) {
          // Isolate new match cycle cleanly so previous cycle balls never mix with new 0.0 balls
          setBalls(
            nextSnap.recentBalls.filter((b) => b.cycleId === nextSnap.cycleId)
          );
          setHasMoreBalls(nextSnap.recentBalls.length >= 25);
        } else {
          setBalls((prev) => {
            const seen = new Set(prev.map((b) => b.sequence));
            const fresh = sorted.filter(
              (b) => b.cycleId === nextSnap.cycleId && !seen.has(b.sequence)
            );
            const activePrev = prev.filter((b) => b.cycleId === nextSnap.cycleId);
            if (fresh.length === 0 && activePrev.length === prev.length) return prev;
            return [...fresh.reverse(), ...activePrev].sort(
              (a, b) => b.sequence - a.sequence
            );
          });
        }
      } catch {
        setBalls((prev) => {
          const seen = new Set(prev.map((b) => b.sequence));
          const fresh = sorted.filter((b) => !seen.has(b.sequence));
          if (fresh.length === 0) return prev;
          return [...fresh.reverse(), ...prev].sort((a, b) => b.sequence - a.sequence);
        });
      }
    },
    [matchId]
  );

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matchRes, chatRes, lbRes] = await Promise.all([
        api.getMatch(matchId),
        api.getChat(matchId),
        api.getLeaderboard(),
      ]);

      activeCycleIdRef.current = matchRes.match.cycleId;
      setSnapshot(matchRes.match);
      setBalls(
        matchRes.match.recentBalls.filter(
          (b) => b.cycleId === matchRes.match.cycleId
        )
      );
      setWindows(matchRes.match.openWindows);
      for (const w of matchRes.match.openWindows) {
        if (w.userPick) userPickMapRef.current.set(w.id, w.userPick);
      }
      lastSequenceRef.current = matchRes.match.latestSequence;
      setHasMoreBalls(matchRes.match.recentBalls.length >= 20);
      setChatMessages(chatRes.messages);
      setLeaderboard(lbRes.entries);
      setCurrentUserRank(lbRes.currentUser);
      if (lbRes.currentUser) {
        updateUserPoints(lbRes.currentUser.points);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load match data.');
    } finally {
      setLoading(false);
    }
  }, [matchId, updateUserPoints]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  // Keep user's prediction picks hydrated when auth user changes
  useEffect(() => {
    if (!user) {
      userPickMapRef.current.clear();
      return;
    }
    api
      .getPredictions(matchId)
      .then((res) => {
        for (const w of res.windows) {
          if (w.userPick) userPickMapRef.current.set(w.id, w.userPick);
        }
        setWindows(res.windows);
      })
      .catch(() => {});
  }, [matchId, user]);

  useEffect(() => {
    const socket = io(WS_BASE_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 10000,
      randomizationFactor: 0.3,
    });
    socketRef.current = socket;

    const subscribe = () => {
      socket.emit(SOCKET_EVENTS.SUBSCRIBE_MATCH, {
        matchId,
        lastSequence: lastSequenceRef.current,
      });
      socket.emit(SOCKET_EVENTS.PING_CHECK, { clientTs: Date.now() });
    };

    socket.on('connect', () => {
      setConnectionState('live');
      subscribe();
    });

    socket.on('disconnect', () => {
      setConnectionState(navigator.onLine ? 'reconnecting' : 'offline');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionState('reconnecting');
    });

    socket.on(SOCKET_EVENTS.PONG_CHECK, (payload: { clientTs: number; serverTs: number }) => {
      const rtt = Math.max(1, Date.now() - payload.clientTs);
      setLatencyMs(Math.round(rtt / 2));
    });

    socket.on(SOCKET_EVENTS.MATCH_SNAPSHOT, (snap: MatchSnapshotDTO) => {
      activeCycleIdRef.current = snap.cycleId;
      setSnapshot(snap);
      setBalls(snap.recentBalls.filter((b) => b.cycleId === snap.cycleId));
      setWindows(snap.openWindows);
      lastSequenceRef.current = snap.latestSequence;
      setConnectionState('live');
    });

    socket.on(
      SOCKET_EVENTS.MATCH_REPLAY,
      async (payload: { matchId: string; events: BallEventDTO[]; serverTs: number }) => {
        if (payload.events.length > 0) {
          await mergeEventsAndRefresh(payload.events);
        }
        setConnectionState('live');
      }
    );

    socket.on(
      SOCKET_EVENTS.MATCH_EVENT,
      async (payload: {
        event: BallEventDTO;
        openWindows: PredictionWindowDTO[];
        serverTs: number;
      }) => {
        const deliveryDelay = Math.max(1, Date.now() - payload.event.serverTs);
        if (deliveryDelay < 10_000) {
          setLatencyMs(deliveryDelay);
        }
        await mergeEventsAndRefresh([payload.event]);
      }
    );

    socket.on(
      SOCKET_EVENTS.PREDICTION_UPDATE,
      (payload: { matchId: string; openWindows: PredictionWindowDTO[] }) => {
        setWindows((prev) => {
          const prevPickMap = new Map(
            prev.filter((w) => w.userPick).map((w) => [w.id, w.userPick])
          );
          return payload.openWindows.map((w) => ({
            ...w,
            userPick: w.userPick ?? userPickMapRef.current.get(w.id) ?? prevPickMap.get(w.id) ?? null,
          }));
        });
      }
    );

    socket.on(
      SOCKET_EVENTS.LEADERBOARD_UPDATE,
      (payload: { entries: LeaderboardEntryDTO[] }) => {
        setLeaderboard(payload.entries);
        // Refresh user's settled prediction status and points
        api
          .getPredictions(matchId)
          .then((res) => {
            for (const w of res.windows) {
              if (w.userPick) userPickMapRef.current.set(w.id, w.userPick);
            }
            setWindows(res.windows);
          })
          .catch(() => {});
        api
          .getLeaderboard()
          .then((lb) => {
            setLeaderboard(lb.entries);
            setCurrentUserRank(lb.currentUser);
            if (lb.currentUser) updateUserPoints(lb.currentUser.points);
          })
          .catch(() => {});
      }
    );

    socket.on(SOCKET_EVENTS.CHAT_MESSAGE, (msg: ChatMessageDTO) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev.slice(-79), msg];
      });
    });

    const handleOnline = () => {
      setConnectionState('reconnecting');
      if (!socket.connected) socket.connect();
    };
    const handleOffline = () => setConnectionState('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const heartbeatTimer = window.setInterval(() => {
      if (socket.connected) {
        socket.emit(SOCKET_EVENTS.PING_CHECK, { clientTs: Date.now() });
      }
    }, 15000);

    return () => {
      window.clearInterval(heartbeatTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      socket.emit(SOCKET_EVENTS.UNSUBSCRIBE_MATCH, { matchId });
      socket.disconnect();
    };
  }, [matchId, mergeEventsAndRefresh, updateUserPoints]);

  const loadOlderBalls = useCallback(async () => {
    if (loadingOlder || !hasMoreBalls || balls.length === 0) return;
    setLoadingOlder(true);
    try {
      const oldestSeq = balls[balls.length - 1].sequence;
      const res = await api.getBalls(matchId, oldestSeq, 25, snapshot?.cycleId);
      setHasMoreBalls(res.hasMore);
      if (res.balls.length > 0) {
        setBalls((prev) => {
          const seen = new Set(prev.map((b) => b.sequence));
          const extra = res.balls.filter((b) => !seen.has(b.sequence));
          return [...prev, ...extra];
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  }, [balls, hasMoreBalls, loadingOlder, matchId, snapshot?.cycleId]);

  const recordLocalPrediction = useCallback(
    (windowId: string, selectedOption: string, predId: string, createdAt: string) => {
      const pick: PredictionWindowDTO['userPick'] = {
        id: predId,
        selectedOption,
        pointsAwarded: 0,
        status: 'PENDING',
        createdAt,
      };
      userPickMapRef.current.set(windowId, pick);
      setWindows((prev) =>
        prev.map((w) => (w.id === windowId ? { ...w, userPick: pick } : w))
      );
    },
    []
  );

  const appendLocalChatMessage = useCallback((msg: ChatMessageDTO) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev.slice(-79), msg];
    });
  }, []);

  return {
    snapshot,
    balls,
    windows,
    chatMessages,
    leaderboard,
    currentUserRank,
    connectionState,
    latencyMs,
    loading,
    error,
    hasMoreBalls,
    loadingOlder,
    loadOlderBalls,
    recordLocalPrediction,
    appendLocalChatMessage,
    reload: loadInitial,
  };
}
