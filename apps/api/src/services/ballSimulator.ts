import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  buildDeterministicCommentary,
  formatOvers,
  type ExtraType,
} from '@krikbuzz/shared';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import {
  ensureAndSettlePredictionsForBall,
  NEXT_DELIVERY_OPTIONS,
  NEXT_OVER_OPTIONS,
} from './predictionService.js';
import { getOpenPredictionWindowsForMatch, mapBallEventToDTO } from './snapshotService.js';
import { realtimeBus } from './realtimeBus.js';
import { enrichBallCommentaryAsync } from './aiService.js';

export interface SimulatedDeliveryInput {
  runsOffBat: 0 | 1 | 2 | 3 | 4 | 6;
  extraType: ExtraType;
  extraRuns: number;
  isWicket: boolean;
  wicketType?: 'CAUGHT' | 'BOWLED' | 'LBW' | 'RUN_OUT' | null;
}

const REALISTIC_OUTCOMES: Array<{ weight: number; outcome: SimulatedDeliveryInput }> = [
  { weight: 28, outcome: { runsOffBat: 0, extraType: 'NONE', extraRuns: 0, isWicket: false } },
  { weight: 32, outcome: { runsOffBat: 1, extraType: 'NONE', extraRuns: 0, isWicket: false } },
  { weight: 10, outcome: { runsOffBat: 2, extraType: 'NONE', extraRuns: 0, isWicket: false } },
  { weight: 2, outcome: { runsOffBat: 3, extraType: 'NONE', extraRuns: 0, isWicket: false } },
  { weight: 13, outcome: { runsOffBat: 4, extraType: 'NONE', extraRuns: 0, isWicket: false } },
  { weight: 6, outcome: { runsOffBat: 6, extraType: 'NONE', extraRuns: 0, isWicket: false } },
  { weight: 3, outcome: { runsOffBat: 0, extraType: 'WIDE', extraRuns: 1, isWicket: false } },
  { weight: 2, outcome: { runsOffBat: 1, extraType: 'NO_BALL', extraRuns: 1, isWicket: false } },
  { weight: 4, outcome: { runsOffBat: 0, extraType: 'NONE', extraRuns: 0, isWicket: true, wicketType: 'CAUGHT' } },
];

const DETERMINISTIC_SEQUENCE: SimulatedDeliveryInput[] = [
  { runsOffBat: 1, extraType: 'NONE', extraRuns: 0, isWicket: false },
  { runsOffBat: 4, extraType: 'NONE', extraRuns: 0, isWicket: false },
  { runsOffBat: 0, extraType: 'WIDE', extraRuns: 1, isWicket: false },
  { runsOffBat: 0, extraType: 'NONE', extraRuns: 0, isWicket: false },
  { runsOffBat: 6, extraType: 'NONE', extraRuns: 0, isWicket: false },
  { runsOffBat: 2, extraType: 'NONE', extraRuns: 0, isWicket: false },
  { runsOffBat: 1, extraType: 'NO_BALL', extraRuns: 1, isWicket: false },
  { runsOffBat: 0, extraType: 'NONE', extraRuns: 0, isWicket: true, wicketType: 'BOWLED' },
  { runsOffBat: 3, extraType: 'NONE', extraRuns: 0, isWicket: false },
];

let deterministicCursor = 0;

export function pickNextDelivery(mode: 'realistic' | 'deterministic' = env.SIMULATOR_MODE): SimulatedDeliveryInput {
  if (mode === 'deterministic') {
    const item = DETERMINISTIC_SEQUENCE[deterministicCursor % DETERMINISTIC_SEQUENCE.length];
    deterministicCursor += 1;
    return item;
  }

  const totalWeight = REALISTIC_OUTCOMES.reduce((s, r) => s + r.weight, 0);
  let roll = Math.random() * totalWeight;
  for (const entry of REALISTIC_OUTCOMES) {
    roll -= entry.weight;
    if (roll <= 0) {
      if (entry.outcome.isWicket) {
        const wicketKinds: Array<'CAUGHT' | 'BOWLED' | 'LBW' | 'RUN_OUT'> = [
          'CAUGHT',
          'CAUGHT',
          'BOWLED',
          'LBW',
          'RUN_OUT',
        ];
        return {
          ...entry.outcome,
          wicketType: wicketKinds[Math.floor(Math.random() * wicketKinds.length)],
        };
      }
      return entry.outcome;
    }
  }
  return REALISTIC_OUTCOMES[0].outcome;
}

export async function createNewCycleForMatch(
  tx: Prisma.TransactionClient,
  matchId: string,
  prevCycleNumber: number,
  swapOrder: boolean
): Promise<{
  cycleId: string;
  cycleNumber: number;
  resetEvent: ReturnType<typeof mapBallEventToDTO>;
}> {
  const match = await tx.match.findUniqueOrThrow({
    where: { id: matchId },
    include: {
      homeTeam: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
      awayTeam: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
    },
  });

  const cycleNumber = prevCycleNumber + 1;
  const battingTeam = swapOrder ? match.awayTeam : match.homeTeam;
  const bowlingTeam = swapOrder ? match.homeTeam : match.awayTeam;

  const bowlers = bowlingTeam.players
    .filter((p) => p.bowlingOrder !== null)
    .sort((a, b) => (a.bowlingOrder ?? 99) - (b.bowlingOrder ?? 99));

  const openingStriker = battingTeam.players[0];
  const openingNonStriker = battingTeam.players[1];
  const openingBowler = bowlers[0] ?? bowlingTeam.players[bowlingTeam.players.length - 1];

  const cycle = await tx.matchCycle.create({
    data: {
      matchId,
      cycleNumber,
      status: 'LIVE',
      currentInningsNumber: 1,
    },
  });

  const innings1 = await tx.innings.create({
    data: {
      cycleId: cycle.id,
      inningsNumber: 1,
      battingTeamId: battingTeam.id,
      bowlingTeamId: bowlingTeam.id,
      status: 'LIVE',
      strikerPlayerId: openingStriker.id,
      nonStrikerPlayerId: openingNonStriker.id,
      currentBowlerId: openingBowler.id,
    },
  });

  // Initialize player stats for all batting & bowling players in innings 1
  const statsData: Prisma.InningsPlayerStatCreateManyInput[] = [
    ...battingTeam.players.map((p) => ({
      inningsId: innings1.id,
      playerId: p.id,
      battingSlot: p.battingOrder,
    })),
    ...bowlingTeam.players.map((p) => ({
      inningsId: innings1.id,
      playerId: p.id,
      battingSlot: 100 + p.battingOrder,
    })),
  ];
  await tx.inningsPlayerStat.createMany({ data: statsData });

  const nextSeq = match.latestSequence + 1;
  await tx.match.update({
    where: { id: matchId },
    data: {
      activeCycleId: cycle.id,
      latestSequence: nextSeq,
      status: 'LIVE',
    },
  });

  // Create initial prediction windows for the new cycle
  await tx.predictionWindow.createMany({
    data: [
      {
        matchId,
        cycleId: cycle.id,
        cycleNumber,
        kind: 'NEXT_DELIVERY',
        title: `Next Delivery Window (#${nextSeq + 2})`,
        description: `Predict the outcome of upcoming ball #${nextSeq + 2}. Locks 1 delivery before bowled.`,
        targetInnings: 1,
        targetSequence: nextSeq + 2,
        lockAtSequence: nextSeq + 1,
        status: 'OPEN',
        optionsJson: NEXT_DELIVERY_OPTIONS as unknown as Prisma.InputJsonValue,
      },
      {
        matchId,
        cycleId: cycle.id,
        cycleNumber,
        kind: 'NEXT_OVER',
        title: 'Over 2 Total Runs',
        description:
          'Predict total runs scored (or a wicket) in Innings 1, Over 2. Locks at end of Over 1.',
        targetInnings: 1,
        targetOver: 2,
        lockAtOver: 1,
        status: 'OPEN',
        optionsJson: NEXT_OVER_OPTIONS as unknown as Prisma.InputJsonValue,
      },
      {
        matchId,
        cycleId: cycle.id,
        cycleNumber,
        kind: 'MATCH_WINNER',
        title: `Match Winner · Cycle #${cycleNumber}`,
        description: `Pick who wins Cycle #${cycleNumber}. Locks at 75% of 2nd innings.`,
        targetInnings: 2,
        status: 'OPEN',
        optionsJson: [
          {
            key: 'HOME',
            label: `${match.homeTeam.name} (${match.homeTeam.shortName})`,
            points: 100,
          },
          {
            key: 'AWAY',
            label: `${match.awayTeam.name} (${match.awayTeam.shortName})`,
            points: 100,
          },
        ] as unknown as Prisma.InputJsonValue,
      },
    ],
  });

  const resetRow = await tx.ballEvent.create({
    data: {
      matchId,
      cycleId: cycle.id,
      cycleNumber,
      inningsId: innings1.id,
      inningsNumber: 1,
      sequence: nextSeq,
      eventType: 'MATCH_RESET',
      overNumber: 0,
      ballInOver: 0,
      legalBallIndex: 0,
      overLabel: '0.0',
      commentary: `New T20 cycle #${cycleNumber} underway! ${battingTeam.name} won the toss and elected to bat first against ${bowlingTeam.name}.`,
      scoreSummary: `${battingTeam.shortName} 0/0 (0.0)`,
      strikerId: openingStriker.id,
      strikerName: openingStriker.shortName,
      nonStrikerId: openingNonStriker.id,
      nonStrikerName: openingNonStriker.shortName,
      bowlerId: openingBowler.id,
      bowlerName: openingBowler.shortName,
    },
  });

  return {
    cycleId: cycle.id,
    cycleNumber,
    resetEvent: mapBallEventToDTO(resetRow),
  };
}

export async function ensureDemoMatchInitialized(): Promise<void> {
  const match = await prisma.match.findUnique({ where: { id: 'demo' } });
  if (!match) return;
  if (match.activeCycleId) {
    const existing = await prisma.matchCycle.findUnique({
      where: { id: match.activeCycleId },
    });
    if (existing) return;
  }

  await prisma.$transaction(async (tx) => {
    const latestCycle = await tx.matchCycle.findFirst({
      where: { matchId: 'demo' },
      orderBy: { cycleNumber: 'desc' },
    });
    const prevCycleNumber = latestCycle?.cycleNumber ?? 0;
    await createNewCycleForMatch(tx, 'demo', prevCycleNumber, prevCycleNumber % 2 === 1);
  });
}

export async function stepMatchSimulation(
  matchId = 'demo',
  forcedOutcome?: SimulatedDeliveryInput
): Promise<{
  event: ReturnType<typeof mapBallEventToDTO>;
  leaderboardUpdated: boolean;
}> {
  const txResult = await prisma.$transaction(
    async (tx) => {
      const match = await tx.match.findUniqueOrThrow({
        where: { id: matchId },
        include: {
          homeTeam: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
          awayTeam: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
        },
      });

      if (!match.activeCycleId) {
        const init = await createNewCycleForMatch(tx, matchId, 0, false);
        const openWindows = await getOpenPredictionWindowsForMatch(tx, matchId, init.cycleId);
        return {
          event: init.resetEvent,
          openWindows,
          leaderboardUpdated: false,
        };
      }

      const cycle = await tx.matchCycle.findUniqueOrThrow({
        where: { id: match.activeCycleId },
      });

      // If previous cycle is completed, start a fresh cycle keeping matchId = "demo"
      if (cycle.status === 'COMPLETED') {
        const reset = await createNewCycleForMatch(
          tx,
          matchId,
          cycle.cycleNumber,
          cycle.cycleNumber % 2 === 1
        );
        const openWindows = await getOpenPredictionWindowsForMatch(tx, matchId, reset.cycleId);
        return {
          event: reset.resetEvent,
          openWindows,
          leaderboardUpdated: false,
        };
      }

      const innings = await tx.innings.findUniqueOrThrow({
        where: {
          cycleId_inningsNumber: {
            cycleId: cycle.id,
            inningsNumber: cycle.currentInningsNumber,
          },
        },
        include: {
          battingTeam: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
          bowlingTeam: { include: { players: { orderBy: { battingOrder: 'asc' } } } },
          playerStats: { orderBy: { battingSlot: 'asc' }, include: { player: true } },
        },
      });

      const outcome = forcedOutcome ?? pickNextDelivery();
      const isLegal = outcome.extraType === 'NONE';
      const newLegalBalls = innings.legalBalls + (isLegal ? 1 : 0);
      const totalBallRuns = outcome.runsOffBat + outcome.extraRuns;
      const newRuns = innings.runs + totalBallRuns;
      const newWickets = innings.wickets + (outcome.isWicket ? 1 : 0);
      const newExtras = innings.extras + outcome.extraRuns;
      const newWides = innings.wides + (outcome.extraType === 'WIDE' ? outcome.extraRuns : 0);
      const newNoBalls =
        innings.noBalls + (outcome.extraType === 'NO_BALL' ? outcome.extraRuns : 0);

      const overNumber = isLegal
        ? Math.floor((newLegalBalls - 1) / 6) + 1
        : Math.floor(innings.legalBalls / 6) + 1;
      const ballInOver = isLegal
        ? ((newLegalBalls - 1) % 6) + 1
        : (innings.legalBalls % 6) + 1;
      const overLabel = formatOvers(newLegalBalls);

      const strikerStat = innings.playerStats.find(
        (s) => s.playerId === innings.strikerPlayerId
      );
      const nonStrikerStat = innings.playerStats.find(
        (s) => s.playerId === innings.nonStrikerPlayerId
      );
      const bowlerStat = innings.playerStats.find(
        (s) => s.playerId === innings.currentBowlerId
      );

      if (!strikerStat || !nonStrikerStat || !bowlerStat) {
        throw new Error('Innings active players missing in database.');
      }

      // Update striker batting stats (WIDE does not count as ball faced)
      const batterFacedIncrement = outcome.extraType === 'WIDE' ? 0 : 1;
      await tx.inningsPlayerStat.update({
        where: { id: strikerStat.id },
        data: {
          runs: { increment: outcome.runsOffBat },
          ballsFaced: { increment: batterFacedIncrement },
          fours: { increment: outcome.runsOffBat === 4 ? 1 : 0 },
          sixes: { increment: outcome.runsOffBat === 6 ? 1 : 0 },
          isOut: outcome.isWicket ? true : strikerStat.isOut,
          dismissalText: outcome.isWicket
            ? `${(outcome.wicketType ?? 'CAUGHT').toLowerCase()} b ${bowlerStat.player.shortName}`
            : strikerStat.dismissalText,
        },
      });

      // Update bowler stats
      await tx.inningsPlayerStat.update({
        where: { id: bowlerStat.id },
        data: {
          oversBowledBalls: { increment: isLegal ? 1 : 0 },
          runsConceded: { increment: totalBallRuns },
          wicketsTaken: {
            increment: outcome.isWicket && outcome.wicketType !== 'RUN_OUT' ? 1 : 0,
          },
        },
      });

      // Determine next striker, non-striker, and bowler
      let nextStrikerId = strikerStat.playerId;
      let nextNonStrikerId = nonStrikerStat.playerId;
      let dismissedPlayerId: string | null = null;
      let dismissedPlayerName: string | null = null;

      if (outcome.isWicket) {
        dismissedPlayerId = strikerStat.playerId;
        dismissedPlayerName = strikerStat.player.shortName;
        const nextBatter = innings.playerStats.find(
          (s) =>
            s.battingSlot < 100 &&
            !s.isOut &&
            s.playerId !== strikerStat.playerId &&
            s.playerId !== nonStrikerStat.playerId &&
            s.ballsFaced === 0 &&
            s.battingSlot > Math.max(strikerStat.battingSlot, nonStrikerStat.battingSlot)
        );
        if (nextBatter) {
          nextStrikerId = nextBatter.playerId;
        }
      } else {
        // Rotate strike on odd physical runs (1 or 3 runs off bat)
        if (outcome.runsOffBat % 2 === 1) {
          nextStrikerId = nonStrikerStat.playerId;
          nextNonStrikerId = strikerStat.playerId;
        }
      }

      // End of over check
      const isEndOfOver = isLegal && newLegalBalls > 0 && newLegalBalls % 6 === 0;
      let nextBowlerId = bowlerStat.playerId;

      if (isEndOfOver) {
        // Swap strike at end of over
        const tmp = nextStrikerId;
        nextStrikerId = nextNonStrikerId;
        nextNonStrikerId = tmp;

        // Rotate bowler so same bowler doesn't bowl consecutive overs
        const eligibleBowlers = innings.bowlingTeam.players
          .filter((p) => p.bowlingOrder !== null && p.id !== bowlerStat.playerId)
          .sort((a, b) => (a.bowlingOrder ?? 99) - (b.bowlingOrder ?? 99));
        if (eligibleBowlers.length > 0) {
          const completedOvers = Math.floor(newLegalBalls / 6);
          nextBowlerId = eligibleBowlers[completedOvers % eligibleBowlers.length].id;
        }
      }

      // Check innings/match completion conditions
      const maxLegalBalls = match.oversPerInnings * 6;
      const targetReached =
        innings.inningsNumber === 2 &&
        innings.target !== null &&
        newRuns >= innings.target;
      const inningsCompleted =
        newWickets >= 10 || newLegalBalls >= maxLegalBalls || targetReached;

      let matchCompleted = false;
      let winnerTeamId: string | null = null;
      let resultText: string | null = null;

      if (inningsCompleted && innings.inningsNumber === 2) {
        matchCompleted = true;
        const target = innings.target ?? newRuns + 1;
        if (newRuns >= target) {
          winnerTeamId = innings.battingTeamId;
          resultText = `${innings.battingTeam.name} won by ${10 - newWickets} wicket${10 - newWickets === 1 ? '' : 's'}`;
        } else if (newRuns === target - 1) {
          winnerTeamId = null;
          resultText = 'Match Tied after a thrilling finish!';
        } else {
          winnerTeamId = innings.bowlingTeamId;
          const margin = target - 1 - newRuns;
          resultText = `${innings.bowlingTeam.name} won by ${margin} run${margin === 1 ? '' : 's'}`;
        }
      }

      // Persist updated innings
      await tx.innings.update({
        where: { id: innings.id },
        data: {
          runs: newRuns,
          wickets: newWickets,
          legalBalls: newLegalBalls,
          extras: newExtras,
          wides: newWides,
          noBalls: newNoBalls,
          status: inningsCompleted ? 'COMPLETED' : 'LIVE',
          strikerPlayerId: nextStrikerId,
          nonStrikerPlayerId: nextNonStrikerId,
          currentBowlerId: nextBowlerId,
        },
      });

      // Advance sequence atomically on Match
      const nextSequence = match.latestSequence + 1;
      await tx.match.update({
        where: { id: matchId },
        data: { latestSequence: nextSequence },
      });

      const commentary = buildDeterministicCommentary({
        bowlerName: bowlerStat.player.shortName,
        strikerName: strikerStat.player.shortName,
        runsOffBat: outcome.runsOffBat,
        extraRuns: outcome.extraRuns,
        extraType: outcome.extraType,
        isWicket: outcome.isWicket,
        wicketType: outcome.wicketType,
        overLabel,
        seed: nextSequence,
      });

      const scoreSummary = `${innings.battingTeam.shortName} ${newRuns}/${newWickets} (${overLabel})`;

      const ballRow = await tx.ballEvent.create({
        data: {
          matchId,
          cycleId: cycle.id,
          cycleNumber: cycle.cycleNumber,
          inningsId: innings.id,
          inningsNumber: innings.inningsNumber,
          sequence: nextSequence,
          eventType: 'BALL',
          overNumber,
          ballInOver,
          legalBallIndex: newLegalBalls,
          overLabel,
          runsOffBat: outcome.runsOffBat,
          extraRuns: outcome.extraRuns,
          totalRuns: totalBallRuns,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          wicketType: outcome.wicketType ?? null,
          isBoundary: outcome.runsOffBat === 4,
          isSix: outcome.runsOffBat === 6,
          strikerId: strikerStat.playerId,
          strikerName: strikerStat.player.shortName,
          nonStrikerId: nonStrikerStat.playerId,
          nonStrikerName: nonStrikerStat.player.shortName,
          bowlerId: bowlerStat.playerId,
          bowlerName: bowlerStat.player.shortName,
          dismissedPlayerId,
          dismissedPlayerName,
          commentary,
          scoreSummary,
        },
      });

      // Settle / lock / issue prediction windows atomically in the same transaction
      const leaderboardUpdated = await ensureAndSettlePredictionsForBall(tx, {
        matchId,
        cycleId: cycle.id,
        cycleNumber: cycle.cycleNumber,
        inningsNumber: innings.inningsNumber,
        sequence: nextSequence,
        currentOverCompleted: Math.floor(newLegalBalls / 6),
        legalBallsInInnings: newLegalBalls,
        oversPerInnings: match.oversPerInnings,
        homeTeam: match.homeTeam,
        awayTeam: match.awayTeam,
        ballOutcome: {
          runsOffBat: outcome.runsOffBat,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          overNumber,
          ballInOver,
          isLegal,
        },
        inningsCompleted,
        matchCompleted,
        winnerTeamId,
      });

      // Handle transition to 2nd innings or match completion
      let emittedRow = ballRow;
      if (inningsCompleted && innings.inningsNumber === 1) {
        const target = newRuns + 1;
        const chasers = innings.bowlingTeam;
        const defenders = innings.battingTeam;
        const defBowlers = defenders.players
          .filter((p) => p.bowlingOrder !== null)
          .sort((a, b) => (a.bowlingOrder ?? 99) - (b.bowlingOrder ?? 99));

        const inn2Striker = chasers.players[0];
        const inn2NonStriker = chasers.players[1];
        const inn2Bowler = defBowlers[0] ?? defenders.players[defenders.players.length - 1];

        const innings2 = await tx.innings.create({
          data: {
            cycleId: cycle.id,
            inningsNumber: 2,
            battingTeamId: chasers.id,
            bowlingTeamId: defenders.id,
            target,
            status: 'LIVE',
            strikerPlayerId: inn2Striker.id,
            nonStrikerPlayerId: inn2NonStriker.id,
            currentBowlerId: inn2Bowler.id,
          },
        });

        await tx.inningsPlayerStat.createMany({
          data: [
            ...chasers.players.map((p) => ({
              inningsId: innings2.id,
              playerId: p.id,
              battingSlot: p.battingOrder,
            })),
            ...defenders.players.map((p) => ({
              inningsId: innings2.id,
              playerId: p.id,
              battingSlot: 100 + p.battingOrder,
            })),
          ],
        });

        await tx.matchCycle.update({
          where: { id: cycle.id },
          data: { currentInningsNumber: 2 },
        });

        const seq2 = nextSequence + 1;
        await tx.match.update({
          where: { id: matchId },
          data: { latestSequence: seq2 },
        });

        await tx.ballEvent.create({
          data: {
            matchId,
            cycleId: cycle.id,
            cycleNumber: cycle.cycleNumber,
            inningsId: innings2.id,
            inningsNumber: 2,
            sequence: seq2,
            eventType: 'INNINGS_CHANGE',
            overNumber: 0,
            ballInOver: 0,
            legalBallIndex: 0,
            overLabel: '0.0',
            commentary: `Innings break! ${defenders.name} posted ${newRuns}/${newWickets}. ${chasers.name} need ${target} runs from ${match.oversPerInnings} overs to win.`,
            scoreSummary: `${chasers.shortName} 0/0 (0.0) · Target ${target}`,
            strikerId: inn2Striker.id,
            strikerName: inn2Striker.shortName,
            nonStrikerId: inn2NonStriker.id,
            nonStrikerName: inn2NonStriker.shortName,
            bowlerId: inn2Bowler.id,
            bowlerName: inn2Bowler.shortName,
          },
        });

        // Open prediction windows for Innings 2
        await tx.predictionWindow.createMany({
          data: [
            {
              matchId,
              cycleId: cycle.id,
              cycleNumber: cycle.cycleNumber,
              kind: 'NEXT_DELIVERY',
              title: `Next Delivery Window (#${seq2 + 2})`,
              description: `Predict the outcome of upcoming ball #${seq2 + 2} in the chase.`,
              targetInnings: 2,
              targetSequence: seq2 + 2,
              lockAtSequence: seq2 + 1,
              status: 'OPEN',
              optionsJson: NEXT_DELIVERY_OPTIONS as unknown as Prisma.InputJsonValue,
            },
            {
              matchId,
              cycleId: cycle.id,
              cycleNumber: cycle.cycleNumber,
              kind: 'NEXT_OVER',
              title: 'Innings 2 · Over 2 Total Runs',
              description: 'Predict total runs scored in Innings 2, Over 2. Locks at end of Over 1.',
              targetInnings: 2,
              targetOver: 2,
              lockAtOver: 1,
              status: 'OPEN',
              optionsJson: NEXT_OVER_OPTIONS as unknown as Prisma.InputJsonValue,
            },
          ],
        });
      } else if (matchCompleted) {
        await tx.matchCycle.update({
          where: { id: cycle.id },
          data: {
            status: 'COMPLETED',
            winnerTeamId,
            resultText,
            completedAt: new Date(),
          },
        });

        const seqEnd = nextSequence + 1;
        await tx.match.update({
          where: { id: matchId },
          data: { latestSequence: seqEnd },
        });

        await tx.ballEvent.create({
          data: {
            matchId,
            cycleId: cycle.id,
            cycleNumber: cycle.cycleNumber,
            inningsId: innings.id,
            inningsNumber: 2,
            sequence: seqEnd,
            eventType: 'MATCH_COMPLETE',
            overNumber,
            ballInOver,
            legalBallIndex: newLegalBalls,
            overLabel,
            commentary: `MATCH COMPLETE! ${resultText}. A new match cycle will begin on the next delivery tick!`,
            scoreSummary,
          },
        });
      }

      const postEvents = await tx.ballEvent.findMany({
        where: { matchId, sequence: { gte: nextSequence } },
        orderBy: { sequence: 'asc' },
      });

      const openWindows = await getOpenPredictionWindowsForMatch(tx, matchId, cycle.id);

      return {
        event: mapBallEventToDTO(emittedRow),
        allEvents: postEvents.map(mapBallEventToDTO),
        openWindows,
        leaderboardUpdated,
      };
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );

  // Broadcast ONLY after the DB transaction has committed
  const eventsToEmit = 'allEvents' in txResult && txResult.allEvents ? txResult.allEvents : [txResult.event];
  for (const ev of eventsToEmit) {
    realtimeBus.emitMatchUpdate({
      matchId,
      event: ev,
      openWindows: txResult.openWindows,
      leaderboardUpdated: txResult.leaderboardUpdated,
    });
    enrichBallCommentaryAsync(ev);
  }

  return {
    event: txResult.event,
    leaderboardUpdated: txResult.leaderboardUpdated,
  };
}

export class BallSimulator {
  private readonly holderId = `sim-${process.pid}-${crypto.randomUUID().slice(0, 8)}`;
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;

  async tryAcquireLease(): Promise<boolean> {
    const now = new Date();
    const leaseDurationMs = Math.max(6000, env.SIMULATOR_INTERVAL_MS * 3);
    const nextExpiry = new Date(now.getTime() + leaseDurationMs);

    try {
      const acquired = await prisma.$transaction(async (tx) => {
        const current = await tx.simulatorLease.findUnique({ where: { key: 'demo' } });
        if (!current) {
          await tx.simulatorLease.create({
            data: { key: 'demo', holderId: this.holderId, expiresAt: nextExpiry },
          });
          return true;
        }
        if (current.holderId === this.holderId || current.expiresAt <= now) {
          const updated = await tx.simulatorLease.updateMany({
            where: {
              key: 'demo',
              OR: [{ holderId: this.holderId }, { expiresAt: { lte: now } }],
            },
            data: { holderId: this.holderId, expiresAt: nextExpiry },
          });
          return updated.count > 0;
        }
        return false;
      });
      return acquired;
    } catch {
      return false;
    }
  }

  async start(): Promise<void> {
    if (!env.SIMULATOR_ENABLED) {
      console.log('[simulator] Disabled via SIMULATOR_ENABLED=false');
      return;
    }

    await ensureDemoMatchInitialized();
    console.log(
      `[simulator] Started leader=${this.holderId} interval=${env.SIMULATOR_INTERVAL_MS}ms mode=${env.SIMULATOR_MODE}`
    );

    const runTick = async () => {
      if (this.isTicking) return;
      this.isTicking = true;
      try {
        const hasLease = await this.tryAcquireLease();
        if (!hasLease) return;
        await stepMatchSimulation('demo');
      } catch (err) {
        console.error('[simulator] Tick error:', err);
      } finally {
        this.isTicking = false;
      }
    };

    this.timer = setInterval(() => {
      void runTick();
    }, env.SIMULATOR_INTERVAL_MS);
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    try {
      await prisma.simulatorLease.deleteMany({
        where: { key: 'demo', holderId: this.holderId },
      });
    } catch {
      // Ignore shutdown cleanup errors
    }
  }
}

export const ballSimulator = new BallSimulator();
