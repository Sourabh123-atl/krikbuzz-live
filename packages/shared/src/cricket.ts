import type { ExtraType } from './types.js';

export function formatOvers(legalBalls: number): string {
  const safe = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safe / 6);
  const balls = safe % 6;
  return `${completedOvers}.${balls}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(
  target: number | null,
  currentRuns: number,
  legalBalls: number,
  oversPerInnings: number
): number | null {
  if (target === null) return null;
  const remainingRuns = Math.max(0, target - currentRuns);
  if (remainingRuns === 0) return 0;
  const totalBalls = oversPerInnings * 6;
  const remainingBalls = Math.max(0, totalBalls - legalBalls);
  if (remainingBalls <= 0) return null;
  return Number(((remainingRuns * 6) / remainingBalls).toFixed(2));
}

export function formatBallBadge(input: {
  runsOffBat: number;
  extraRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
}): string {
  if (input.isWicket) return 'W';
  if (input.extraType === 'WIDE') {
    return input.extraRuns > 1 ? `${input.extraRuns}Wd` : 'Wd';
  }
  if (input.extraType === 'NO_BALL') {
    const total = input.runsOffBat + input.extraRuns;
    return total > 1 ? `${total}Nb` : 'Nb';
  }
  return String(input.runsOffBat);
}

export interface CommentaryInput {
  bowlerName: string;
  strikerName: string;
  runsOffBat: number;
  extraRuns: number;
  extraType: ExtraType;
  isWicket: boolean;
  wicketType?: string | null;
  overLabel: string;
  seed?: number;
}

const FOUR_LINES = [
  'Cracking drive through extra cover! Races away to the fence for four.',
  'Short and wide, punched fiercely past point for a boundary!',
  'Elegant whip off the pads, beating deep mid-wicket all the way to the rope.',
  'Pitched up and lofted cleanly over mid-on for four runs!',
];

const SIX_LINES = [
  'MAXIMUM! Cleanly struck over long-on — sails high into the stands!',
  'Boom! Huge slog-sweep over deep square leg for six!',
  'Right out of the screws! Launches it straight down the ground for six.',
  'Dispatched! Short delivery pulled effortlessly over deep mid-wicket for six!',
];

const WICKET_LINES: Record<string, string[]> = {
  CAUGHT: [
    'OUT! Skies the pull straight to deep mid-wicket — safe hands under pressure!',
    'OUT! Thick outside edge and a sharp catch behind the stumps!',
    'OUT! Driven firmly in the air and taken cleanly at extra cover!',
  ],
  BOWLED: [
    'CLEAN BOWLED! Nips back sharply off the seam and rattles the timber!',
    'TIMBER! Beats the inside edge and crashes into middle stump!',
  ],
  LBW: [
    'OUT LBW! Trapped right in front of middle stump — umpire raises the finger immediately!',
    'PLUMB! Full and straight, rapped on the pads in line with off and middle!',
  ],
  RUN_OUT: [
    'RUN OUT! Tight second run attempted and a direct hit catches the batter short!',
  ],
};

const DOT_LINES = [
  'Good length on off stump, defended solidly back down the pitch.',
  'Tight channel outside off, shoulders arms and lets it go to the keeper.',
  'Back of a length, tucked straight to square leg for no run.',
  'Sharp yorker on the toes, dug out cleanly — dot ball.',
];

export function buildDeterministicCommentary(input: CommentaryInput): string {
  const idx = Math.abs(input.seed ?? input.overLabel.length * 7) % 10;
  const header = `${input.bowlerName} to ${input.strikerName}`;

  if (input.isWicket) {
    const kind = input.wicketType && WICKET_LINES[input.wicketType] ? input.wicketType : 'CAUGHT';
    const pool = WICKET_LINES[kind];
    return `${header}, ${pool[idx % pool.length]}`;
  }
  if (input.extraType === 'WIDE') {
    const extraNote = input.extraRuns > 1 ? ` Plus ${input.extraRuns - 1} bonus run(s).` : '';
    return `${header}, WIDE! Drifts down the leg side beyond the tramline.${extraNote}`;
  }
  if (input.extraType === 'NO_BALL') {
    const batNote = input.runsOffBat > 0 ? ` Batter helps himself to ${input.runsOffBat} run(s) — Free Hit coming up!` : ' Overstepped! Free Hit coming up.';
    return `${header}, NO BALL!${batNote}`;
  }
  if (input.runsOffBat === 6) {
    return `${header}, SIX! ${SIX_LINES[idx % SIX_LINES.length]}`;
  }
  if (input.runsOffBat === 4) {
    return `${header}, FOUR! ${FOUR_LINES[idx % FOUR_LINES.length]}`;
  }
  if (input.runsOffBat === 0) {
    return `${header}, no run. ${DOT_LINES[idx % DOT_LINES.length]}`;
  }
  if (input.runsOffBat === 1) {
    return `${header}, 1 run. Worked neatly into the gap for a brisk single.`;
  }
  if (input.runsOffBat === 2) {
    return `${header}, 2 runs. Placed softly into the deep — comfortable brace.`;
  }
  return `${header}, 3 runs. Good running between the wickets before the fielder cuts it off at the rope.`;
}

export function sanitizeUserText(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .replace(/\s+/g, ' ')
    .trim();
}
