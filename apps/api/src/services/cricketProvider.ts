import { env } from '../config/env.js';

export interface ExternalFixtureDTO {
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
  scores: Array<{
    inning: string;
    runs: number;
    wickets: number;
    overs: number;
  }>;
}

export interface ExternalFeedResult {
  configured: boolean;
  provider: string | null;
  lastSyncedAt: string | null;
  cached: boolean;
  error: string | null;
  requiredEnvVars: string[];
  fixtures: ExternalFixtureDTO[];
}

interface CacheEntry {
  fetchedAt: number;
  data: ExternalFeedResult;
}

let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 30_000;

export async function fetchExternalLiveMatches(): Promise<ExternalFeedResult> {
  const provider = env.CRICKET_PROVIDER || null;
  const apiKey = env.CRICKET_API_KEY;

  if (!provider || !apiKey) {
    return {
      configured: false,
      provider,
      lastSyncedAt: null,
      cached: false,
      error: null,
      requiredEnvVars: ['CRICKET_PROVIDER', 'CRICKET_API_KEY'],
      fixtures: [],
    };
  }

  if (cache && Date.now() - cache.fetchedAt < CACHE_TTL_MS) {
    return { ...cache.data, cached: true };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let fixtures: ExternalFixtureDTO[] = [];

    if (provider === 'cricapi') {
      const base = env.CRICKET_API_BASE_URL || 'https://api.cricapi.com/v1';
      const url = `${base.replace(/\/$/, '')}/currentMatches?apikey=${encodeURIComponent(
        apiKey
      )}&offset=0`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`CricAPI responded with ${res.status}`);
      const json = (await res.json()) as {
        status?: string;
        reason?: string;
        data?: Array<{
          id: string;
          name: string;
          matchType?: string;
          status?: string;
          venue?: string;
          dateTimeGMT?: string;
          matchStarted?: boolean;
          matchEnded?: boolean;
          teams?: string[];
          score?: Array<{ inning: string; r: number; w: number; o: number }>;
        }>;
      };
      if (json.status !== 'success') {
        throw new Error(json.reason || 'CricAPI returned non-success status');
      }
      fixtures = (json.data ?? []).map((m) => ({
        externalId: m.id,
        provider: 'cricapi',
        name: m.name,
        matchType: (m.matchType ?? 'T20').toUpperCase(),
        statusText: m.status ?? 'Scheduled',
        venue: m.venue ?? 'TBA',
        dateTimeGmt: m.dateTimeGMT ?? '',
        matchStarted: Boolean(m.matchStarted),
        matchEnded: Boolean(m.matchEnded),
        teams: m.teams ?? [],
        scores: (m.score ?? []).map((s) => ({
          inning: s.inning,
          runs: s.r,
          wickets: s.w,
          overs: s.o,
        })),
      }));
    } else if (provider === 'entitysport') {
      const base = env.CRICKET_API_BASE_URL || 'https://rest.entitysport.com/v2';
      const url = `${base.replace(/\/$/, '')}/matches/?status=3&token=${encodeURIComponent(
        apiKey
      )}&per_page=20`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`EntitySport responded with ${res.status}`);
      const json = (await res.json()) as {
        response?: {
          items?: Array<{
            match_id: number;
            title: string;
            format_str?: string;
            status_note?: string;
            venue?: { name?: string };
            date_start?: string;
            status?: number;
            teama?: { name?: string; scores?: string };
            teamb?: { name?: string; scores?: string };
          }>;
        };
      };
      fixtures = (json.response?.items ?? []).map((m) => ({
        externalId: String(m.match_id),
        provider: 'entitysport',
        name: m.title,
        matchType: m.format_str ?? 'T20',
        statusText: m.status_note ?? 'Live',
        venue: m.venue?.name ?? 'TBA',
        dateTimeGmt: m.date_start ?? '',
        matchStarted: m.status === 3 || m.status === 2,
        matchEnded: m.status === 2,
        teams: [m.teama?.name ?? 'Team A', m.teamb?.name ?? 'Team B'],
        scores: [],
      }));
    } else if (provider === 'sportmonks') {
      const base = env.CRICKET_API_BASE_URL || 'https://cricket.sportmonks.com/api/v2.0';
      const url = `${base.replace(/\/$/, '')}/livescores?api_token=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) throw new Error(`Sportmonks responded with ${res.status}`);
      const json = (await res.json()) as {
        data?: Array<{
          id: number;
          round?: string;
          type?: string;
          note?: string;
          starting_at?: string;
          live?: boolean;
          status?: string;
        }>;
      };
      fixtures = (json.data ?? []).map((m) => ({
        externalId: String(m.id),
        provider: 'sportmonks',
        name: m.round ?? `Match #${m.id}`,
        matchType: m.type ?? 'T20',
        statusText: m.note ?? m.status ?? 'Live',
        venue: 'Official Venue',
        dateTimeGmt: m.starting_at ?? '',
        matchStarted: Boolean(m.live),
        matchEnded: m.status === 'Finished',
        teams: [],
        scores: [],
      }));
    }

    const result: ExternalFeedResult = {
      configured: true,
      provider,
      lastSyncedAt: new Date().toISOString(),
      cached: false,
      error: null,
      requiredEnvVars: [],
      fixtures,
    };
    cache = { fetchedAt: Date.now(), data: result };
    return result;
  } catch (err) {
    return {
      configured: true,
      provider,
      lastSyncedAt: cache ? new Date(cache.fetchedAt).toISOString() : null,
      cached: false,
      error: err instanceof Error ? err.message : 'Provider sync failed',
      requiredEnvVars: [],
      fixtures: cache?.data.fixtures ?? [],
    };
  }
}
