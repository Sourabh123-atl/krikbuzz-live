import type { AskMatchResponseDTO, BallEventDTO, MatchSnapshotDTO } from '@krikbuzz/shared';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

const BLOCKED_TERMS = [
  'spam_link_test',
  'http://',
  'https://',
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'slut',
  'whore',
  'idiot',
  'moron',
  'dick',
  'cunt',
  'kill yourself',
];

export async function moderateChatContent(
  content: string
): Promise<{ allowed: boolean; reason?: string; method: 'ai' | 'fallback' }> {
  const lower = content.toLowerCase();
  for (const term of BLOCKED_TERMS) {
    if (lower.includes(term)) {
      return {
        allowed: false,
        reason: 'Message blocked by community safety filter (links or abusive terms are not permitted).',
        method: 'fallback',
      };
    }
  }

  // Optional AI moderation via Gemini or Groq when key is configured
  if (env.GEMINI_API_KEY) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          env.GEMINI_MODEL
        )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Classify this live sports fan chat message as SAFE or UNSAFE (hate speech, harassment, slurs, spam). Reply with only one word: SAFE or UNSAFE.\nMessage: ${JSON.stringify(
                      content
                    )}`,
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0, maxOutputTokens: 8 },
          }),
        }
      );
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const verdict = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim().toUpperCase();
        if (verdict?.includes('UNSAFE')) {
          return {
            allowed: false,
            reason: 'Message flagged by AI moderation for community safety.',
            method: 'ai',
          };
        }
        return { allowed: true, method: 'ai' };
      }
    } catch {
      // Safe fallback to deterministic filter result
    }
  }

  return { allowed: true, method: 'fallback' };
}

export function computeGroundedMatchStats(snapshot: MatchSnapshotDTO) {
  const activeInnings =
    snapshot.innings.find((i) => i.inningsNumber === snapshot.currentInningsNumber) ??
    snapshot.innings[snapshot.innings.length - 1];

  const activeBalls = snapshot.recentBalls.filter(
    (b) => b.eventType === 'BALL' && b.inningsNumber === activeInnings.inningsNumber
  );

  // Calculate runs in last 2 completed/current overs
  const currentOverNum =
    activeBalls.length > 0 ? activeBalls[0].overNumber : 1;
  const twoOverCutoff = Math.max(1, currentOverNum - 1);
  const lastTwoOverBalls = activeBalls.filter((b) => b.overNumber >= twoOverCutoff);
  const runsLastTwoOvers = lastTwoOverBalls.reduce((sum, b) => sum + b.totalRuns, 0);

  const lastWicketBall = activeBalls.find((b) => b.isWicket) ??
    snapshot.recentBalls.find((b) => b.eventType === 'BALL' && b.isWicket);

  const lastWicketText = lastWicketBall
    ? `${lastWicketBall.dismissedPlayerName ?? 'Batter'} at ${lastWicketBall.overLabel} ov, bowled by ${lastWicketBall.bowlerName ?? 'bowler'} (${lastWicketBall.wicketType ?? 'OUT'})`
    : 'No wickets have fallen yet in the recent deliveries.';

  const strikerText = activeInnings.striker
    ? `${activeInnings.striker.name} ${activeInnings.striker.runs}* (${activeInnings.striker.ballsFaced}b, ${activeInnings.striker.fours}x4, ${activeInnings.striker.sixes}x6)`
    : 'Unavailable';

  const nonStrikerText = activeInnings.nonStriker
    ? `${activeInnings.nonStriker.name} ${activeInnings.nonStriker.runs} (${activeInnings.nonStriker.ballsFaced}b)`
    : 'Unavailable';

  const bowlerText = activeInnings.currentBowler
    ? `${activeInnings.currentBowler.name} (${Math.floor(
        activeInnings.currentBowler.oversBowledBalls / 6
      )}.${activeInnings.currentBowler.oversBowledBalls % 6}-${activeInnings.currentBowler.runsConceded}-${activeInnings.currentBowler.wicketsTaken})`
    : 'Unavailable';

  const topScorer = [...activeInnings.batters].sort(
    (a, b) => b.runs - a.runs || a.ballsFaced - b.ballsFaced
  )[0];
  const topScorerText =
    topScorer && topScorer.ballsFaced > 0
      ? `${topScorer.name} with ${topScorer.runs} runs (${topScorer.ballsFaced} balls, ${topScorer.fours}x4, ${topScorer.sixes}x6)`
      : 'No runs have been scored yet in the active innings.';

  const bestBowler = [...activeInnings.bowlers].sort(
    (a, b) => b.wicketsTaken - a.wicketsTaken || a.runsConceded - b.runsConceded
  )[0];
  const bestBowlerText =
    bestBowler && bestBowler.oversBowledBalls > 0
      ? `${bestBowler.name} with ${bestBowler.wicketsTaken}/${bestBowler.runsConceded} in ${Math.floor(
          bestBowler.oversBowledBalls / 6
        )}.${bestBowler.oversBowledBalls % 6} overs`
      : 'No overs bowled yet in the active innings.';

  const scoreSummary = `${activeInnings.battingTeamName} ${activeInnings.runs}/${activeInnings.wickets} (${activeInnings.oversText} ov)`;

  return {
    activeInnings,
    scoreSummary,
    currentRunRate: activeInnings.runRate,
    requiredRunRate: activeInnings.requiredRunRate,
    target: activeInnings.target,
    runsLastTwoOvers,
    lastWicketText,
    strikerText,
    nonStrikerText,
    bowlerText,
    topScorerText,
    bestBowlerText,
  };
}

export function buildDeterministicAnswer(
  question: string,
  snapshot: MatchSnapshotDTO
): AskMatchResponseDTO {
  const stats = computeGroundedMatchStats(snapshot);
  const q = question.toLowerCase();
  const inn = stats.activeInnings;

  let answer: string;
  if (
    q.includes('weather') ||
    q.includes('rain') ||
    q.includes('temperature') ||
    q.includes('salary') ||
    q.includes('auction') ||
    q.includes('ticket') ||
    q.includes('coach') ||
    q.includes('umpires') ||
    q.includes('crowd attendance') ||
    q.includes('2019') ||
    q.includes('2023') ||
    q.includes('bitcoin')
  ) {
    answer =
      'I cannot answer that because that information is not present in the stored live match scorecard or ball-by-ball database.';
  } else if (
    q.includes('top scorer') ||
    q.includes('highest scorer') ||
    q.includes('leading scorer') ||
    q.includes('most runs')
  ) {
    answer = `The top scorer for ${inn.battingTeamName} in this innings is ${stats.topScorerText}.`;
  } else if (q.includes('top bowler') || q.includes('best bowler') || q.includes('most wickets')) {
    answer = `The leading bowler in this innings is ${stats.bestBowlerText}.`;
  } else if (q.includes('run rate') || q.includes('crr') || q.includes('rrr') || q.includes('required')) {
    if (inn.target !== null) {
      const remRuns = Math.max(0, inn.target - inn.runs);
      const remBalls = Math.max(0, snapshot.oversPerInnings * 6 - inn.legalBalls);
      answer = `${inn.battingTeamName} are at ${inn.runs}/${inn.wickets} (${inn.oversText} ov). Current Run Rate is ${inn.runRate.toFixed(
        2
      )}, and Required Run Rate is ${(inn.requiredRunRate ?? 0).toFixed(
        2
      )} (${remRuns} needed from ${remBalls} balls).`;
    } else {
      answer = `${inn.battingTeamName} are currently scoring at ${inn.runRate.toFixed(
        2
      )} runs per over (${inn.runs}/${inn.wickets} in ${inn.oversText} overs, 1st innings).`;
    }
  } else if (q.includes('batting') || q.includes('crease') || q.includes('striker') || q.includes('batter')) {
    answer = `At the crease for ${inn.battingTeamName}: Striker is ${stats.strikerText}, and Non-Striker is ${stats.nonStrikerText}. Facing bowler ${stats.bowlerText}.`;
  } else if (q.includes('bowler') || q.includes('bowling')) {
    answer = `Current bowler for ${inn.bowlingTeamName} is ${stats.bowlerText}.`;
  } else if (q.includes('last two over') || q.includes('last 2 over') || q.includes('recent') || q.includes('momentum')) {
    answer = `In the last two overs (from over ${Math.max(
      1,
      Math.floor(inn.legalBalls / 6)
    )}), ${inn.battingTeamName} have scored ${stats.runsLastTwoOvers} runs. Overall score is ${stats.scoreSummary} at CRR ${inn.runRate.toFixed(2)}.`;
  } else if (q.includes('need') || q.includes('win') || q.includes('target') || q.includes('chase')) {
    if (snapshot.resultText) {
      answer = `Match result: ${snapshot.resultText}.`;
    } else if (inn.target !== null) {
      const remRuns = Math.max(0, inn.target - inn.runs);
      const remBalls = Math.max(0, snapshot.oversPerInnings * 6 - inn.legalBalls);
      answer = `${inn.battingTeamName} need ${remRuns} more run${
        remRuns === 1 ? '' : 's'
      } from ${remBalls} ball${remBalls === 1 ? '' : 's'} to chase the target of ${
        inn.target
      } (RRR ${(inn.requiredRunRate ?? 0).toFixed(2)}).`;
    } else {
      answer = `This is the 1st innings, so no target is set yet. ${inn.battingTeamName} are ${inn.runs}/${inn.wickets} after ${inn.oversText} overs.`;
    }
  } else if (q.includes('wicket') || q.includes('out') || q.includes('dismiss')) {
    answer = `Last wicket: ${stats.lastWicketText}. Total wickets fallen in current innings: ${inn.wickets}.`;
  } else {
    const chaseBit =
      inn.target !== null
        ? ` Target is ${inn.target} (need ${Math.max(0, inn.target - inn.runs)} off ${Math.max(
            0,
            snapshot.oversPerInnings * 6 - inn.legalBalls
          )} balls, RRR ${(inn.requiredRunRate ?? 0).toFixed(2)}).`
        : ' Currently in the 1st innings.';
    answer = `${stats.scoreSummary} · CRR ${inn.runRate.toFixed(
      2
    )}.${chaseBit} Striker: ${stats.strikerText}. Bowler: ${stats.bowlerText}. Last 2 overs: ${
      stats.runsLastTwoOvers
    } runs.`;
  }

  return {
    answer,
    mode: 'deterministic-fallback',
    model: 'grounded-stats-engine',
    computedStats: {
      scoreSummary: stats.scoreSummary,
      currentRunRate: stats.currentRunRate,
      requiredRunRate: stats.requiredRunRate,
      target: stats.target,
      runsLastTwoOvers: stats.runsLastTwoOvers,
      lastWicketText: stats.lastWicketText,
      strikerText: stats.strikerText,
      nonStrikerText: stats.nonStrikerText,
      bowlerText: stats.bowlerText,
    },
    generatedAt: new Date().toISOString(),
  };
}

export async function askMatchAssistant(
  question: string,
  snapshot: MatchSnapshotDTO
): Promise<AskMatchResponseDTO> {
  const fallback = buildDeterministicAnswer(question, snapshot);
  const stats = computeGroundedMatchStats(snapshot);

  const structuredContext = {
    matchTitle: snapshot.title,
    venue: snapshot.venue,
    cycleNumber: snapshot.cycleNumber,
    status: snapshot.status,
    resultText: snapshot.resultText,
    inningsNumber: stats.activeInnings.inningsNumber,
    battingTeam: stats.activeInnings.battingTeamName,
    bowlingTeam: stats.activeInnings.bowlingTeamName,
    score: `${stats.activeInnings.runs}/${stats.activeInnings.wickets}`,
    overs: `${stats.activeInnings.oversText} / ${snapshot.oversPerInnings}`,
    currentRunRate: stats.currentRunRate,
    target: stats.target,
    requiredRunRate: stats.requiredRunRate,
    runsNeeded:
      stats.target !== null ? Math.max(0, stats.target - stats.activeInnings.runs) : null,
    ballsRemaining: Math.max(
      0,
      snapshot.oversPerInnings * 6 - stats.activeInnings.legalBalls
    ),
    runsInLastTwoOvers: stats.runsLastTwoOvers,
    striker: stats.strikerText,
    nonStriker: stats.nonStrikerText,
    currentBowler: stats.bowlerText,
    lastWicket: stats.lastWicketText,
    topScorer: stats.topScorerText,
    bestBowler: stats.bestBowlerText,
    batters: stats.activeInnings.batters
      .filter((b) => b.ballsFaced > 0 || b.isOut)
      .map((b) => ({ name: b.name, runs: b.runs, balls: b.ballsFaced, fours: b.fours, sixes: b.sixes, out: b.isOut })),
    bowlers: stats.activeInnings.bowlers
      .filter((bw) => bw.oversBowledBalls > 0)
      .map((bw) => ({ name: bw.name, oversBalls: bw.oversBowledBalls, runs: bw.runsConceded, wickets: bw.wicketsTaken })),
    recentDeliveries: snapshot.recentBalls.slice(0, 12).map((b) => ({
      seq: b.sequence,
      over: b.overLabel,
      runs: b.totalRuns,
      extra: b.extraType,
      wicket: b.isWicket,
      commentary: b.commentary,
    })),
  };

  const systemPrompt =
    'You are the Krikbuzz Live AI Match Assistant. Answer the fan question concisely in 1-3 sentences using ONLY the exact factual JSON match snapshot provided. Never invent players, scores, wickets, or outcomes. If a fact is not in the JSON snapshot, explicitly say that information is unavailable.';

  if (env.GEMINI_API_KEY) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          env.GEMINI_MODEL
        )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              {
                parts: [
                  {
                    text: `MATCH SNAPSHOT:\n${JSON.stringify(
                      structuredContext
                    )}\n\nFAN QUESTION: ${question}`,
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0.2, maxOutputTokens: 220 },
          }),
        }
      );
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return {
            ...fallback,
            answer: text,
            mode: 'gemini',
            model: env.GEMINI_MODEL,
          };
        }
      }
    } catch {
      // Fall through to Groq or deterministic fallback
    }
  }

  if (env.GROQ_API_KEY) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.GROQ_API_KEY}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: env.GROQ_MODEL,
          temperature: 0.2,
          max_tokens: 220,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `MATCH SNAPSHOT:\n${JSON.stringify(
                structuredContext
              )}\n\nFAN QUESTION: ${question}`,
            },
          ],
        }),
      });
      clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content?.trim();
        if (text) {
          return {
            ...fallback,
            answer: text,
            mode: 'groq',
            model: env.GROQ_MODEL,
          };
        }
      }
    } catch {
      // Fall through to deterministic fallback
    }
  }

  return fallback;
}

/**
 * Fire-and-forget 1-line AI ball commentary generated strictly from committed ball facts.
 * Never blocks live broadcast or DB transactions.
 */
export function enrichBallCommentaryAsync(ball: BallEventDTO): void {
  if (ball.eventType !== 'BALL' || (!env.GEMINI_API_KEY && !env.GROQ_API_KEY)) {
    return;
  }

  void (async () => {
    try {
      const prompt = `Write exactly 1 crisp broadcast cricket commentary sentence (max 22 words) from ONLY these facts: Over ${ball.overLabel}, bowler ${ball.bowlerName ?? 'bowler'}, batter ${ball.strikerName ?? 'batter'}, runsOffBat=${ball.runsOffBat}, extraType=${ball.extraType}, isWicket=${ball.isWicket}, wicketType=${ball.wicketType ?? 'none'}, score=${ball.scoreSummary}. Do not invent anything else.`;
      let aiLine: string | undefined;

      if (env.GEMINI_API_KEY) {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3000);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            env.GEMINI_MODEL
          )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4, maxOutputTokens: 60 },
            }),
          }
        );
        clearTimeout(t);
        if (res.ok) {
          const j = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          aiLine = j.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        }
      } else if (env.GROQ_API_KEY) {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3000);
        const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.GROQ_API_KEY}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: env.GROQ_MODEL,
            temperature: 0.4,
            max_tokens: 60,
            messages: [{ role: 'user', content: prompt }],
          }),
        });
        clearTimeout(t);
        if (res.ok) {
          const j = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
          aiLine = j.choices?.[0]?.message?.content?.trim();
        }
      }

      if (aiLine) {
        await prisma.ballEvent.update({
          where: { id: ball.id },
          data: { commentary: aiLine.slice(0, 260) },
        });
      }
    } catch {
      // Never impact live feed on AI failure or timeout
    }
  })();
}
