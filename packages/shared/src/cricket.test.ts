import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicCommentary,
  calculateRequiredRunRate,
  calculateRunRate,
  formatBallBadge,
  formatOvers,
  sanitizeUserText,
} from './cricket.js';

describe('cricket formatting and math helpers', () => {
  it('formats legal balls into overs notation accurately', () => {
    assert.equal(formatOvers(0), '0.0');
    assert.equal(formatOvers(1), '0.1');
    assert.equal(formatOvers(6), '1.0');
    assert.equal(formatOvers(17), '2.5');
    assert.equal(formatOvers(120), '20.0');
  });

  it('computes current and required run rates safely', () => {
    assert.equal(calculateRunRate(0, 0), 0);
    assert.equal(calculateRunRate(36, 24), 9);
    assert.equal(calculateRequiredRunRate(null, 50, 30, 20), null);
    assert.equal(calculateRequiredRunRate(180, 120, 90, 20), 12);
    assert.equal(calculateRequiredRunRate(150, 152, 100, 20), 0);
  });

  it('formats ball badges for dots, runs, boundaries, wickets, wides, and no-balls', () => {
    assert.equal(formatBallBadge({ runsOffBat: 0, extraRuns: 0, extraType: 'NONE', isWicket: false }), '0');
    assert.equal(formatBallBadge({ runsOffBat: 4, extraRuns: 0, extraType: 'NONE', isWicket: false }), '4');
    assert.equal(formatBallBadge({ runsOffBat: 0, extraRuns: 1, extraType: 'WIDE', isWicket: false }), 'Wd');
    assert.equal(formatBallBadge({ runsOffBat: 1, extraRuns: 1, extraType: 'NO_BALL', isWicket: false }), '2Nb');
    assert.equal(formatBallBadge({ runsOffBat: 0, extraRuns: 0, extraType: 'NONE', isWicket: true }), 'W');
  });

  it('builds deterministic commentary and sanitizes user text', () => {
    const line = buildDeterministicCommentary({
      bowlerName: 'M. Siraj',
      strikerName: 'R. Sharma',
      runsOffBat: 6,
      extraRuns: 0,
      extraType: 'NONE',
      isWicket: false,
      overLabel: '1.3',
    });
    assert.match(line, /M\. Siraj to R\. Sharma, SIX!/);
    assert.equal(sanitizeUserText('  Hello <script>alert(1)</script>  '), 'Hello &lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
