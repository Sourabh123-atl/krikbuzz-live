import { Prisma } from '@prisma/client';
import {
  calculateRequiredRunRate,
  calculateRunRate,
  formatOvers,
  type BallEventDTO,
  type InningsSnapshot,
  type MatchListItemDTO,
  type MatchSnapshotDTO,
  type PlayerSummary,
  type PredictionOption,
  type PredictionWindowDTO,
} from '@krikbuzz/shared';
import { prisma } from '../db/prisma.js';

type TxClient = Prisma.TransactionClient | typeof prisma;

export function mapBallEventToDTO(row: {
  id: string;
  matchId: string;
  cycleId: string;
  cycleNumber: number;
  inningsNumber: number;
  sequence: number;
  eventType: 'BALL' | 'INNINGS_CHANGE' | 'MATCH_COMPLETE' | 'MATCH_RESET';
  overNumber: number;
  ballInOver: number;
  legalBallIndex: number;
  overLabel: string;
  runsOffBat: number;
  extraRuns: number;
  totalRuns: number;
  extraType: 'NONE' | 'WIDE' | 'NO_BALL';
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
  createdAt: Date;
}): BallEventDTO {
  return {
    id: row.id,
    matchId: row.matchId,
    cycleId: row.cycleId,
    cycleNumber: row.cycleNumber,
    inningsNumber: row.inningsNumber,
    sequence: row.sequence,
    eventType: row.eventType,
    overNumber: row.overNumber,
    ballInOver: row.ballInOver,
    legalBallIndex: row.legalBallIndex,
    overLabel: row.overLabel,
    runsOffBat: row.runsOffBat,
    extraRuns: row.extraRuns,
    totalRuns: row.totalRuns,
    extraType: row.extraType,
    isWicket: row.isWicket,
    wicketType: row.wicketType,
    isBoundary: row.isBoundary,
    isSix: row.isSix,
    strikerId: row.strikerId,
    strikerName: row.strikerName,
    nonStrikerId: row.nonStrikerId,
    nonStrikerName: row.nonStrikerName,
    bowlerId: row.bowlerId,
    bowlerName: row.bowlerName,
    dismissedPlayerName: row.dismissedPlayerName,
    commentary: row.commentary,
    scoreSummary: row.scoreSummary,
    createdAt: row.createdAt.toISOString(),
    serverTs: row.createdAt.getTime(),
  };
}

export async function getOpenPredictionWindowsForMatch(
  db: TxClient,
  matchId: string,
  cycleId: string,
  userId?: string | null
): Promise<PredictionWindowDTO[]> {
  const windows = await db.predictionWindow.findMany({
    where: {
      matchId,
      cycleId,
      OR: [
        { status: { in: ['OPEN', 'LOCKED'] } },
        {
          status: 'SETTLED',
          settledAt: { gte: new Date(Date.now() - 25_000) },
        },
      ],
    },
    orderBy: [{ createdAt: 'desc' }],
    take: 12,
    include: userId
      ? {
          predictions: {
            where: { userId },
            take: 1,
          },
        }
      : undefined,
  });

  // Also include user's most recent picks on this match if logged in
  return windows.map((w) => {
    const userPrediction =
      'predictions' in w && Array.isArray(w.predictions) && w.predictions.length > 0
        ? w.predictions[0]
        : null;

    return {
      id: w.id,
      matchId: w.matchId,
      cycleId: w.cycleId,
      cycleNumber: w.cycleNumber,
      kind: w.kind,
      title: w.title,
      description: w.description,
      targetInnings: w.targetInnings,
      targetSequence: w.targetSequence,
      targetOver: w.targetOver,
      lockAtSequence: w.lockAtSequence,
      lockAtOver: w.lockAtOver,
      status: w.status,
      winningOption: w.winningOption,
      options: w.optionsJson as unknown as PredictionOption[],
      userPick: userPrediction
        ? {
            id: userPrediction.id,
            selectedOption: userPrediction.selectedOption,
            pointsAwarded: userPrediction.pointsAwarded,
            status: userPrediction.status,
            createdAt: userPrediction.createdAt.toISOString(),
          }
        : null,
      createdAt: w.createdAt.toISOString(),
    };
  });
}

export async function buildMatchSnapshot(
  matchId: string,
  userId?: string | null,
  db: TxClient = prisma
): Promise<MatchSnapshotDTO | null> {
  const match = await db.match.findUnique({
    where: { id: matchId },
    include: {
      homeTeam: true,
      awayTeam: true,
    },
  });
  if (!match || !match.activeCycleId) return null;

  const cycle = await db.matchCycle.findUnique({
    where: { id: match.activeCycleId },
    include: {
      innings: {
        orderBy: { inningsNumber: 'asc' },
        include: {
          battingTeam: true,
          bowlingTeam: true,
          playerStats: {
            orderBy: { battingSlot: 'asc' },
            include: { player: true },
          },
        },
      },
    },
  });

  if (!cycle) return null;

  const recentBallRows = await db.ballEvent.findMany({
    where: { matchId, cycleId: cycle.id },
    orderBy: { sequence: 'desc' },
    take: 30,
  });

  const recentBalls = recentBallRows.map(mapBallEventToDTO);
  const lastSixDeliveries = recentBalls
    .filter((b) => b.eventType === 'BALL' && b.inningsNumber === cycle.currentInningsNumber)
    .slice(0, 6)
    .reverse();

  const inningsSnapshots: InningsSnapshot[] = cycle.innings.map((inn) => {
    const mapStat = (s: (typeof inn.playerStats)[number]): PlayerSummary => ({
      id: s.playerId,
      name: s.player.name,
      shortName: s.player.shortName,
      role: s.player.role,
      runs: s.runs,
      ballsFaced: s.ballsFaced,
      fours: s.fours,
      sixes: s.sixes,
      isOut: s.isOut,
      dismissalText: s.dismissalText,
      oversBowledBalls: s.oversBowledBalls,
      runsConceded: s.runsConceded,
      wicketsTaken: s.wicketsTaken,
    });

    const batters = inn.playerStats.map(mapStat);
    const bowlers = inn.playerStats
      .filter((s) => s.oversBowledBalls > 0 || s.playerId === inn.currentBowlerId)
      .map(mapStat);

    const striker = batters.find((b) => b.id === inn.strikerPlayerId) ?? null;
    const nonStriker = batters.find((b) => b.id === inn.nonStrikerPlayerId) ?? null;
    const currentBowler =
      inn.playerStats
        .filter((s) => s.playerId === inn.currentBowlerId)
        .map(mapStat)[0] ?? null;

    return {
      id: inn.id,
      inningsNumber: inn.inningsNumber,
      battingTeamId: inn.battingTeamId,
      bowlingTeamId: inn.bowlingTeamId,
      battingTeamName: inn.battingTeam.name,
      battingTeamShort: inn.battingTeam.shortName,
      bowlingTeamName: inn.bowlingTeam.name,
      bowlingTeamShort: inn.bowlingTeam.shortName,
      runs: inn.runs,
      wickets: inn.wickets,
      legalBalls: inn.legalBalls,
      oversText: formatOvers(inn.legalBalls),
      extras: inn.extras,
      wides: inn.wides,
      noBalls: inn.noBalls,
      runRate: calculateRunRate(inn.runs, inn.legalBalls),
      target: inn.target,
      requiredRunRate: calculateRequiredRunRate(
        inn.target,
        inn.runs,
        inn.legalBalls,
        match.oversPerInnings
      ),
      status: inn.status,
      striker,
      nonStriker,
      currentBowler,
      batters,
      bowlers,
    };
  });

  const openWindows = await getOpenPredictionWindowsForMatch(db, matchId, cycle.id, userId);

  return {
    matchId: match.id,
    title: match.title,
    venue: match.venue,
    format: match.format,
    oversPerInnings: match.oversPerInnings,
    status: cycle.status,
    cycleId: cycle.id,
    cycleNumber: cycle.cycleNumber,
    latestSequence: match.latestSequence,
    resultText: cycle.resultText,
    winnerTeamId: cycle.winnerTeamId,
    homeTeam: {
      id: match.homeTeam.id,
      name: match.homeTeam.name,
      shortName: match.homeTeam.shortName,
      primaryColor: match.homeTeam.primaryColor,
      secondaryColor: match.homeTeam.secondaryColor,
    },
    awayTeam: {
      id: match.awayTeam.id,
      name: match.awayTeam.name,
      shortName: match.awayTeam.shortName,
      primaryColor: match.awayTeam.primaryColor,
      secondaryColor: match.awayTeam.secondaryColor,
    },
    currentInningsNumber: cycle.currentInningsNumber,
    innings: inningsSnapshots,
    recentBalls,
    lastSixDeliveries,
    openWindows,
    serverTs: Date.now(),
  };
}

export async function listMatches(): Promise<MatchListItemDTO[]> {
  const matches = await prisma.match.findMany({
    orderBy: [{ isFeatured: 'desc' }, { createdAt: 'asc' }],
    include: {
      homeTeam: true,
      awayTeam: true,
      cycles: {
        orderBy: { cycleNumber: 'desc' },
        take: 1,
        include: {
          innings: {
            orderBy: { inningsNumber: 'asc' },
          },
        },
      },
    },
  });

  return matches.map((m) => {
    const cycle = m.cycles[0];
    const inn1 = cycle?.innings.find((i) => i.inningsNumber === 1);
    const inn2 = cycle?.innings.find((i) => i.inningsNumber === 2);

    const scoreForTeam = (teamId: string): string => {
      if (inn1 && inn1.battingTeamId === teamId) {
        return `${inn1.runs}/${inn1.wickets} (${formatOvers(inn1.legalBalls)})`;
      }
      if (inn2 && inn2.battingTeamId === teamId) {
        return `${inn2.runs}/${inn2.wickets} (${formatOvers(inn2.legalBalls)})`;
      }
      return m.status === 'UPCOMING' ? 'Starts soon' : 'Yet to bat';
    };

    let statusNote = 'Match scheduled · Toss shortly';
    if (cycle) {
      if (cycle.resultText) {
        statusNote = cycle.resultText;
      } else if (inn2) {
        const needed = Math.max(0, (inn2.target ?? 0) - inn2.runs);
        const remBalls = Math.max(0, m.oversPerInnings * 6 - inn2.legalBalls);
        statusNote = `${m.homeTeam.id === inn2.battingTeamId ? m.homeTeam.shortName : m.awayTeam.shortName} need ${needed} runs from ${remBalls} balls`;
      } else if (inn1) {
        statusNote = `1st Innings · CRR ${calculateRunRate(inn1.runs, inn1.legalBalls).toFixed(2)}`;
      }
    }

    return {
      id: m.id,
      title: m.title,
      venue: m.venue,
      format: m.format,
      status: cycle?.status ?? m.status,
      isFeatured: m.isFeatured,
      homeTeam: {
        id: m.homeTeam.id,
        name: m.homeTeam.name,
        shortName: m.homeTeam.shortName,
        primaryColor: m.homeTeam.primaryColor,
        secondaryColor: m.homeTeam.secondaryColor,
      },
      awayTeam: {
        id: m.awayTeam.id,
        name: m.awayTeam.name,
        shortName: m.awayTeam.shortName,
        primaryColor: m.awayTeam.primaryColor,
        secondaryColor: m.awayTeam.secondaryColor,
      },
      homeScoreText: scoreForTeam(m.homeTeamId),
      awayScoreText: scoreForTeam(m.awayTeamId),
      statusNote,
      latestSequence: m.latestSequence,
    };
  });
}
