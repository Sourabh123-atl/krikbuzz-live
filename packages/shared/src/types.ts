export type MatchStatus = 'UPCOMING' | 'LIVE' | 'COMPLETED';
export type InningsStatus = 'LIVE' | 'COMPLETED';
export type ExtraType = 'NONE' | 'WIDE' | 'NO_BALL';
export type EventType = 'BALL' | 'INNINGS_CHANGE' | 'MATCH_COMPLETE' | 'MATCH_RESET';

export type PredictionKind = 'NEXT_DELIVERY' | 'NEXT_OVER' | 'MATCH_WINNER';
export type PredictionWindowStatus = 'OPEN' | 'LOCKED' | 'SETTLED' | 'EXPIRED';
export type PredictionOutcomeStatus = 'PENDING' | 'CORRECT' | 'INCORRECT' | 'EXPIRED';

export interface PlayerSummary {
  id: string;
  name: string;
  shortName: string;
  role: 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKET_KEEPER';
  runs: number;
  ballsFaced: number;
  fours: number;
  sixes: number;
  isOut: boolean;
  dismissalText?: string | null;
  oversBowledBalls: number;
  runsConceded: number;
  wicketsTaken: number;
}

export interface TeamSnapshot {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
}

export interface InningsSnapshot {
  id: string;
  inningsNumber: number;
  battingTeamId: string;
  bowlingTeamId: string;
  battingTeamName: string;
  battingTeamShort: string;
  bowlingTeamName: string;
  bowlingTeamShort: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  oversText: string;
  extras: number;
  wides: number;
  noBalls: number;
  runRate: number;
  target: number | null;
  requiredRunRate: number | null;
  status: InningsStatus;
  striker: PlayerSummary | null;
  nonStriker: PlayerSummary | null;
  currentBowler: PlayerSummary | null;
  batters: PlayerSummary[];
  bowlers: PlayerSummary[];
}

export interface BallEventDTO {
  id: string;
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  inningsNumber: number;
  sequence: number;
  eventType: EventType;
  overNumber: number;
  ballInOver: number;
  legalBallIndex: number;
  overLabel: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType: string | null;
  isBoundary: boolean;
  isSix: boolean;
  strikerId: string | null;
  strikerName: string | null;
  nonStrikerId: string | null;
  nonStrikerName: string | null;
  bowlerId: string | null;
  bowlerName: string | null;
  dismissedPlayerName: string | null;
  commentary: string;
  scoreSummary: string;
  createdAt: string;
  serverTs: number;
}

export interface PredictionOption {
  key: string;
  label: string;
  points: number;
}

export interface PredictionWindowDTO {
  id: string;
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  kind: PredictionKind;
  title: string;
  description: string;
  targetInnings: number | null;
  targetSequence: number | null;
  targetOver: number | null;
  lockAtSequence: number | null;
  lockAtOver: number | null;
  status: PredictionWindowStatus;
  winningOption: string | null;
  options: PredictionOption[];
  userPick?: {
    id: string;
    selectedOption: string;
    pointsAwarded: number;
    status: PredictionOutcomeStatus;
    createdAt: string;
  } | null;
  createdAt: string;
}

export interface MatchSnapshotDTO {
  matchId: string;
  title: string;
  venue: string;
  format: string;
  oversPerInnings: number;
  status: MatchStatus;
  cycleId: string;
  cycleNumber: number;
  latestSequence: number;
  resultText: string | null;
  winnerTeamId: string | null;
  homeTeam: TeamSnapshot;
  awayTeam: TeamSnapshot;
  currentInningsNumber: number;
  innings: InningsSnapshot[];
  recentBalls: BallEventDTO[];
  lastSixDeliveries: BallEventDTO[];
  openWindows: PredictionWindowDTO[];
  serverTs: number;
}

export interface MatchListItemDTO {
  id: string;
  title: string;
  venue: string;
  format: string;
  status: MatchStatus;
  isFeatured: boolean;
  homeTeam: TeamSnapshot;
  awayTeam: TeamSnapshot;
  homeScoreText: string;
  awayScoreText: string;
  statusNote: string;
  latestSequence: number;
}

export interface ChatMessageDTO {
  id: string;
  matchId: string;
  userId: string;
  username: string;
  displayName: string;
  content: string;
  moderated: boolean;
  createdAt: string;
}

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  username: string;
  displayName: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
}

export interface AuthUserDTO {
  id: string;
  username: string;
  displayName: string;
  name?: string;
  email: string;
  points: number;
  role: 'fan' | 'admin';
}

export interface AskMatchResponseDTO {
  answer: string;
  mode: 'gemini' | 'groq' | 'deterministic-fallback';
  model: string;
  computedStats: {
    scoreSummary: string;
    currentRunRate: number;
    requiredRunRate: number | null;
    target: number | null;
    runsLastTwoOvers: number;
    lastWicketText: string;
    strikerText: string;
    nonStrikerText: string;
    bowlerText: string;
  };
  generatedAt: string;
}

export interface ApiErrorDTO {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export const SOCKET_EVENTS = {
  SUBSCRIBE_MATCH: 'match:subscribe',
  UNSUBSCRIBE_MATCH: 'match:unsubscribe',
  MATCH_SNAPSHOT: 'match:snapshot',
  MATCH_EVENT: 'match:event',
  MATCH_REPLAY: 'match:replay',
  PREDICTION_UPDATE: 'prediction:update',
  LEADERBOARD_UPDATE: 'leaderboard:update',
  CHAT_MESSAGE: 'chat:message',
  PING_CHECK: 'client:ping',
  PONG_CHECK: 'server:pong',
} as const;
