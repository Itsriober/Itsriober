import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longestStreak, render, toWeeks } from './matatu.mjs';

const days = (counts, from = '2026-01-04') =>
  counts.map((count, i) => {
    const date = new Date(`${from}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + i);
    return { date: date.toISOString().slice(0, 10), count };
  });

test('weeks start on Sunday and count active days', () => {
  const weeks = toWeeks(days([1, 0, 2, 0, 0, 0, 0, 5]));
  assert.deepEqual(weeks, [
    { start: '2026-01-04', total: 3, active: 2 },
    { start: '2026-01-11', total: 5, active: 1 },
  ]);
});

test('keeps at most 53 weeks', () => {
  assert.equal(toWeeks(days(Array(400).fill(1))).length, 53);
});

test('longest streak resets on an empty day', () => {
  assert.equal(longestStreak(days([1, 1, 0, 1, 1, 1, 0])), 3);
});

test('renders both themes with the totals', () => {
  for (const theme of ['light', 'dark']) {
    const svg = render(days(Array(370).fill(2)), theme);
    assert.match(svg, /740 contributions/);
    assert.match(svg, /prefers-reduced-motion/);
    assert.doesNotMatch(svg, /NaN|undefined/);
  }
});

test('an empty year still renders', () => {
  assert.doesNotMatch(render(days(Array(370).fill(0)), 'dark'), /NaN|undefined/);
});
