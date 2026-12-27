import { Prisma } from '@prisma/client';
import type { PredictionOption } from '@krikbuzz/shared';

type Tx = Prisma.TransactionClient;

export const NEXT_DELIVERY_OPTIONS: PredictionOption[] = [
  { key: 'DOT', label: 'Dot Ball', points: 20 },
  { key: 'SINGLE_TRIPLE', label: '1–3 Runs', points: 20 },
  { key: 'BOUNDARY', label: 'Four or Six', points: 35 },
  { key: 'WICKET_OR_EXTRA', label: 'Wicket / Extra', points: 50 },
];

export const NEXT_OVER_OPTIONS: PredictionOption[] = [
  { key: '0_6', label: '0–6 Runs', points: 25 },
  { key: '7_11', label: '7–11 Runs', points: 30 },
  { key: '12_PLUS', label: '12+ Runs', points: 45 },
  { key: 'WICKET_OVER', label: 'Wicket in Over', points: 50 },
];

export const CONTRACT_BUCKET_OPTIONS: PredictionOption[] = [
  { key: '0-5', label: '0-5 Runs', points: 10 },
  { key: '6-10', label: '6-10 Runs', points: 10 },
  { key: '11+', label: '11+ Runs', points: 10 },
];

const BUCKET_ORDER = ['0-5', '6-10', '11+'] as const;

export function getBucketForRuns(runs: number): '0-5' | '6-10' | '11+' {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function evaluateDeliveryOutcome(ball: {
  runsOffBat: number;
  extraType: 'NONE' | 'WIDE' | 'NO_BALL';
  isWicket: boolean;
}): string {
  if (ball.isWicket || ball.extraType !== 'NONE') return 'WICKET_OR_EXTRA';
  if (ball.runsOffBat === 4 || ball.runsOffBat === 6) return 'BOUNDARY';
  if (ball.runsOffBat === 0) return 'DOT';
  return 'SINGLE_TRIPLE';
}

export async function ensureAndSettlePredictionsForBall(
  tx: Tx,
  params: {
    matchId: string;
    cycleId: string;
    cycleNumber: number;
    inningsNumber: number;
    sequence: number;
    currentOverCompleted: number; // 0-indexed completed overs count after this ball? Let's pass legalBalls after this ball
    legalBallsInInnings: number;
    oversPerInnings: number;
    homeTeam: { id: string; shortName: string; name: string };
    awayTeam: { id: string; shortName: string; name: string };
    ballOutcome: {
      runsOffBat: number;
      extraType: 'NONE' | 'WIDE' | 'NO_BALL';
      isWicket: boolean;
      overNumber: number; // 1-based over of this ball
      ballInOver: number;
      isLegal: boolean;
    };
    inningsCompleted: boolean;
    matchCompleted: boolean;
    winnerTeamId: string | null;
  }
): Promise<boolean> {
  let leaderboardChanged = false;

  // 1. Lock any OPEN windows whose lock threshold has been reached BEFORE or AT this sequence
  await tx.predictionWindow.updateMany({
    where: {
      matchId: params.matchId,
      cycleId: params.cycleId,
      status: 'OPEN',
      lockAtSequence: { not: null, lte: params.sequence },
    },
    data: { status: 'LOCKED' },
  });

  const currentCompletedOvers = Math.floor(params.legalBallsInInnings / 6);
  // Lock NEXT_OVER windows whose lockAtOver <= currentCompletedOvers (once over N-1 completes, over N window locks)
  await tx.predictionWindow.updateMany({
    where: {
      matchId: params.matchId,
      cycleId: params.cycleId,
      kind: 'NEXT_OVER',
      status: 'OPEN',
      targetInnings: params.inningsNumber,
      lockAtOver: { not: null, lte: currentCompletedOvers },
    },
    data: { status: 'LOCKED' },
  });

  // Lock MATCH_WINNER once 2nd innings reaches 75% of overs
  if (
    params.inningsNumber === 2 &&
    currentCompletedOvers >= Math.max(1, Math.floor(params.oversPerInnings * 0.75))
  ) {
    await tx.predictionWindow.updateMany({
      where: {
        matchId: params.matchId,
        cycleId: params.cycleId,
        kind: 'MATCH_WINNER',
        status: 'OPEN',
      },
      data: { status: 'LOCKED' },
    });
  }

  // 2. Settle NEXT_DELIVERY window matching this sequence
  const deliveryWindow = await tx.predictionWindow.findFirst({
    where: {
      matchId: params.matchId,
      cycleId: params.cycleId,
      kind: 'NEXT_DELIVERY',
      targetSequence: params.sequence,
      status: { in: ['OPEN', 'LOCKED'] },
    },
  });

  if (deliveryWindow) {
    const winningOption = evaluateDeliveryOutcome(params.ballOutcome);
    const options = deliveryWindow.optionsJson as unknown as PredictionOption[];
    const reward = options.find((o) => o.key === winningOption)?.points ?? 20;
    const settled = await settleWindow(tx, deliveryWindow.id, winningOption, reward);
    if (settled) leaderboardChanged = true;
  }

  // 3. Settle NEXT_OVER windows if the target over just completed (6th legal ball or innings ended during that over)
  const isOverComplete =
    params.ballOutcome.isLegal &&
    params.legalBallsInInnings > 0 &&
    params.legalBallsInInnings % 6 === 0;

  if (isOverComplete || params.inningsCompleted) {
    const overWindows = await tx.predictionWindow.findMany({
      where: {
        matchId: params.matchId,
        cycleId: params.cycleId,
        kind: 'NEXT_OVER',
        targetInnings: params.inningsNumber,
        status: { in: ['OPEN', 'LOCKED'] },
        targetOver: { lte: params.ballOutcome.overNumber },
      },
    });

    for (const ow of overWindows) {
      if (!ow.targetOver) continue;
      const overBalls = await tx.ballEvent.findMany({
        where: {
          cycleId: params.cycleId,
          inningsNumber: params.inningsNumber,
          eventType: 'BALL',
          overNumber: ow.targetOver,
        },
      });

      if (overBalls.length === 0 && params.inningsCompleted) {
        // Target over never happened because innings ended early -> expire
        await expireWindow(tx, ow.id);
        continue;
      }

      const legalCount = overBalls.filter((b) => b.extraType === 'NONE').length;
      if (legalCount >= 6 || params.inningsCompleted) {
        const hadWicket = overBalls.some((b) => b.isWicket);
        const totalOverRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
        const options = ow.optionsJson as unknown as PredictionOption[];
        const isBucketWindow = options.some((o) => o.key === '0-5');

        if (isBucketWindow) {
          const winningBucket = getBucketForRuns(totalOverRuns);
          const settled = await settleBucketWindow(tx, ow.id, winningBucket);
          if (settled) leaderboardChanged = true;
        } else {
          let winningOption = '0_6';
          if (hadWicket) winningOption = 'WICKET_OVER';
          else if (totalOverRuns >= 12) winningOption = '12_PLUS';
          else if (totalOverRuns >= 7) winningOption = '7_11';

          const reward = options.find((o) => o.key === winningOption)?.points ?? 25;
          const settled = await settleWindow(tx, ow.id, winningOption, reward);
          if (settled) leaderboardChanged = true;
        }
      }
    }
  }

  // Expire remaining open/locked NEXT_DELIVERY or NEXT_OVER windows of this innings if innings completed
  if (params.inningsCompleted) {
    const leftover = await tx.predictionWindow.findMany({
      where: {
        matchId: params.matchId,
        cycleId: params.cycleId,
        kind: { in: ['NEXT_DELIVERY', 'NEXT_OVER'] },
        targetInnings: params.inningsNumber,
        status: { in: ['OPEN', 'LOCKED'] },
      },
    });
    for (const w of leftover) {
      await expireWindow(tx, w.id);
    }
  }

  // 4. Settle MATCH_WINNER if match completed
  if (params.matchCompleted) {
    const winnerWindows = await tx.predictionWindow.findMany({
      where: {
        matchId: params.matchId,
        cycleId: params.cycleId,
        kind: 'MATCH_WINNER',
        status: { in: ['OPEN', 'LOCKED'] },
      },
    });
    for (const mw of winnerWindows) {
      if (!params.winnerTeamId) {
        await expireWindow(tx, mw.id);
      } else {
        const winKey =
          params.winnerTeamId === params.homeTeam.id ? 'HOME' : 'AWAY';
        const options = mw.optionsJson as unknown as PredictionOption[];
        const reward = options.find((o) => o.key === winKey)?.points ?? 100;
        const settled = await settleWindow(tx, mw.id, winKey, reward);
        if (settled) leaderboardChanged = true;
      }
    }
  }

  // 5. Issue fresh prediction windows if match is still live and innings didn't just end
  if (!params.matchCompleted && !params.inningsCompleted) {
    // Ensure a NEXT_DELIVERY window is open for sequence + 3 (locks at sequence + 2 so users have ~4s to pick!)
    const activeDelivery = await tx.predictionWindow.findFirst({
      where: {
        matchId: params.matchId,
        cycleId: params.cycleId,
        kind: 'NEXT_DELIVERY',
        status: 'OPEN',
      },
    });

    if (!activeDelivery) {
      const targetSeq = params.sequence + 3;
      const lockAtSeq = params.sequence + 2;
      await tx.predictionWindow.create({
        data: {
          matchId: params.matchId,
          cycleId: params.cycleId,
          cycleNumber: params.cycleNumber,
          kind: 'NEXT_DELIVERY',
          title: `Next Delivery Window (#${targetSeq})`,
          description: `Predict the outcome of upcoming ball #${targetSeq}. Locks 1 delivery before bowled.`,
          targetInnings: params.inningsNumber,
          targetSequence: targetSeq,
          lockAtSequence: lockAtSeq,
          status: 'OPEN',
          optionsJson: NEXT_DELIVERY_OPTIONS as unknown as Prisma.InputJsonValue,
        },
      });
    }

    // Ensure a NEXT_OVER window is open for over (currentOver + 1) or (currentOver + 2)
    const nextTargetOver = currentCompletedOvers + 2;
    if (nextTargetOver <= params.oversPerInnings) {
      const activeOver = await tx.predictionWindow.findFirst({
        where: {
          matchId: params.matchId,
          cycleId: params.cycleId,
          kind: 'NEXT_OVER',
          targetInnings: params.inningsNumber,
          status: 'OPEN',
        },
      });
      if (!activeOver) {
        await tx.predictionWindow.create({
          data: {
            matchId: params.matchId,
            cycleId: params.cycleId,
            cycleNumber: params.cycleNumber,
            kind: 'NEXT_OVER',
            title: `Over ${nextTargetOver} Total Runs`,
            description: `Predict total runs scored (or a wicket) in Innings ${params.inningsNumber}, Over ${nextTargetOver}. Locks at end of Over ${nextTargetOver - 1}.`,
            targetInnings: params.inningsNumber,
            targetOver: nextTargetOver,
            lockAtOver: nextTargetOver - 1,
            status: 'OPEN',
            optionsJson: NEXT_OVER_OPTIONS as unknown as Prisma.InputJsonValue,
          },
        });
      }
    }

    // Ensure MATCH_WINNER window exists for this cycle
    const existingWinnerWindow = await tx.predictionWindow.findFirst({
      where: {
        matchId: params.matchId,
        cycleId: params.cycleId,
        kind: 'MATCH_WINNER',
      },
    });
    if (!existingWinnerWindow) {
      const winnerOptions: PredictionOption[] = [
        { key: 'HOME', label: `${params.homeTeam.name} (${params.homeTeam.shortName})`, points: 100 },
        { key: 'AWAY', label: `${params.awayTeam.name} (${params.awayTeam.shortName})`, points: 100 },
      ];
      await tx.predictionWindow.create({
        data: {
          matchId: params.matchId,
          cycleId: params.cycleId,
          cycleNumber: params.cycleNumber,
          kind: 'MATCH_WINNER',
          title: `Match Winner · Cycle #${params.cycleNumber}`,
          description: `Pick who wins Cycle #${params.cycleNumber}. Locks at 75% of 2nd innings.`,
          targetInnings: 2,
          status: 'OPEN',
          optionsJson: winnerOptions as unknown as Prisma.InputJsonValue,
        },
      });
    }
  }

  return leaderboardChanged;
}

async function settleWindow(
  tx: Tx,
  windowId: string,
  winningOption: string,
  rewardPoints: number
): Promise<boolean> {
  const now = new Date();
  await tx.predictionWindow.update({
    where: { id: windowId },
    data: {
      status: 'SETTLED',
      winningOption,
      settledAt: now,
    },
  });

  const pendingPredictions = await tx.prediction.findMany({
    where: { windowId, status: 'PENDING' },
  });

  let anyPointsAwarded = false;
  for (const pred of pendingPredictions) {
    const isCorrect = pred.selectedOption === winningOption;
    const pts = isCorrect ? rewardPoints : 0;
    await tx.prediction.update({
      where: { id: pred.id },
      data: {
        status: isCorrect ? 'CORRECT' : 'INCORRECT',
        pointsAwarded: pts,
        settledAt: now,
      },
    });
    if (isCorrect) {
      anyPointsAwarded = true;
      await tx.user.update({
        where: { id: pred.userId },
        data: { points: { increment: pts } },
      });
    }
  }

  return anyPointsAwarded;
}

async function settleBucketWindow(
  tx: Tx,
  windowId: string,
  winningBucket: '0-5' | '6-10' | '11+'
): Promise<boolean> {
  const now = new Date();
  await tx.predictionWindow.update({
    where: { id: windowId },
    data: {
      status: 'SETTLED',
      winningOption: winningBucket,
      settledAt: now,
    },
  });

  const pendingPredictions = await tx.prediction.findMany({
    where: { windowId, status: 'PENDING' },
  });

  const winIdx = BUCKET_ORDER.indexOf(winningBucket);
  let anyPointsAwarded = false;

  for (const pred of pendingPredictions) {
    const pickIdx = BUCKET_ORDER.indexOf(pred.selectedOption as (typeof BUCKET_ORDER)[number]);
    let pts = 0;
    let status: 'CORRECT' | 'INCORRECT' = 'INCORRECT';

    if (pickIdx === winIdx) {
      pts = 10;
      status = 'CORRECT';
    } else if (pickIdx >= 0 && Math.abs(pickIdx - winIdx) === 1) {
      pts = 3;
      status = 'CORRECT';
    }

    await tx.prediction.update({
      where: { id: pred.id },
      data: {
        status,
        pointsAwarded: pts,
        settledAt: now,
      },
    });

    if (pts > 0) {
      anyPointsAwarded = true;
      await tx.user.update({
        where: { id: pred.userId },
        data: { points: { increment: pts } },
      });
    }
  }

  return anyPointsAwarded;
}

async function expireWindow(tx: Tx, windowId: string): Promise<void> {
  const now = new Date();
  await tx.predictionWindow.update({
    where: { id: windowId },
    data: { status: 'EXPIRED', settledAt: now },
  });
  await tx.prediction.updateMany({
    where: { windowId, status: 'PENDING' },
    data: { status: 'EXPIRED', settledAt: now },
  });
}
