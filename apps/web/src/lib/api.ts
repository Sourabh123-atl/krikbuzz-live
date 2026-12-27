import type {
  AskMatchResponseDTO,
  AuthUserDTO,
  BallEventDTO,
  ChatMessageDTO,
  LeaderboardEntryDTO,
  MatchListItemDTO,
  MatchSnapshotDTO,
  PredictionWindowDTO,
} from '@krikbuzz/shared';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, '') || API_BASE_URL;

const TOKEN_STORAGE_KEY = 'krikbuzz_auth_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errObj = (data as { error?: { message?: string; code?: string } }).error;
    throw new ApiClientError(
      errObj?.message || `Request failed with status ${res.status}`,
      errObj?.code || 'API_ERROR',
      res.status
    );
  }
  return data as T;
}

export const api = {
  getMe: () => apiFetch<{ user: AuthUserDTO | null }>('/api/auth/me'),
  login: (identifier: string, password: string) =>
    apiFetch<{ user: AuthUserDTO; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),
  register: (payload: {
    username: string;
    displayName: string;
    email: string;
    password: string;
  }) =>
    apiFetch<{ user: AuthUserDTO; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  listMatches: () => apiFetch<{ matches: MatchListItemDTO[] }>('/api/matches'),
  getMatch: (matchId = 'demo') =>
    apiFetch<{ match: MatchSnapshotDTO }>(`/api/matches/${encodeURIComponent(matchId)}`),
  getBalls: (matchId = 'demo', before?: number, limit = 30, cycleId?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before !== undefined) params.set('before', String(before));
    if (cycleId) params.set('cycleId', cycleId);
    return apiFetch<{ balls: BallEventDTO[]; hasMore: boolean; nextCursor: number | null }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?${params.toString()}`
    );
  },
  getEventsAfter: (matchId = 'demo', after = 0) =>
    apiFetch<{
      events: BallEventDTO[];
      latestSequence: number;
      snapshot: MatchSnapshotDTO | null;
    }>(`/api/matches/${encodeURIComponent(matchId)}/events?after=${after}`),

  getPredictions: (matchId = 'demo') =>
    apiFetch<{
      windows: PredictionWindowDTO[];
      history: Array<{
        id: string;
        windowId: string;
        windowTitle: string;
        kind: string;
        selectedOption: string;
        winningOption: string | null;
        pointsAwarded: number;
        status: string;
        createdAt: string;
      }>;
    }>(`/api/matches/${encodeURIComponent(matchId)}/predictions`),

  submitPrediction: (payload: {
    windowId: string;
    selectedOption: string;
    idempotencyKey: string;
  }) =>
    apiFetch<{
      prediction: {
        id: string;
        windowId: string;
        selectedOption: string;
        pointsAwarded: number;
        status: string;
        createdAt: string;
      };
      deduplicated: boolean;
    }>('/api/predictions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getLeaderboard: () =>
    apiFetch<{
      entries: LeaderboardEntryDTO[];
      currentUser: LeaderboardEntryDTO | null;
    }>('/api/leaderboard'),

  getChat: (matchId = 'demo') =>
    apiFetch<{ messages: ChatMessageDTO[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`
    ),

  sendChat: (matchId = 'demo', content: string, idempotencyKey: string) =>
    apiFetch<{ message: ChatMessageDTO; deduplicated: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: 'POST',
        body: JSON.stringify({ content, idempotencyKey }),
      }
    ),

  askMatch: (matchId = 'demo', question: string) =>
    apiFetch<AskMatchResponseDTO>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  getExternalLiveMatches: () =>
    apiFetch<{
      configured: boolean;
      provider: string | null;
      lastSyncedAt: string | null;
      cached: boolean;
      error: string | null;
      requiredEnvVars: string[];
      fixtures: Array<{
        externalId: string;
        provider: string;
        name: string;
        matchType: string;
        statusText: string;
        venue: string;
        dateTimeGmt: string;
        matchStarted: boolean;
        matchEnded: boolean;
        teams: string[];
        scores: Array<{ inning: string; runs: number; wickets: number; overs: number }>;
      }>;
    }>('/api/matches/external/live'),
};
