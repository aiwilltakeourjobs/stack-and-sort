// Save schema v1: fresh saves, corrupt data, stars, unlocks and the daily streak.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fresh, sanitize, setStars, nextLevel, isOpen, totalStars, levelsDone, recordDaily, liveStreak } from '../src/save-schema.js';

test('a fresh save starts at level 1 with nothing unlocked', () => {
  const s = fresh();
  assert.equal(nextLevel(s), 1);
  assert.ok(isOpen(s, 1));
  assert.ok(!isOpen(s, 2));
  assert.equal(totalStars(s), 0);
});

test('garbage and old data become a valid save', () => {
  for (const raw of [null, 7, 'x', [], { stars: 'abc3', run: { id: 5 } }, { settings: { sfx: 'no' }, daily: { stars: { bad: 3, '2026-12-01': 9 } } }]) {
    const s = sanitize(raw);
    assert.equal(s.v, 1);
    assert.match(s.stars, /^[0-3]*$/);
    assert.equal(typeof s.settings.sfx, 'boolean');
    assert.deepEqual(Object.keys(s.daily.stars).filter((k) => !/^\d{4}-\d\d-\d\d$/.test(k)), []);
  }
  const r = sanitize({ run: { id: 'L4', moves: [[0, 1], ['a', 2], [3]], undos: 1 } });
  assert.deepEqual(r.run.moves, [[0, 1]]);
});

test('a run keeps the "+5 moves bought" flag and the opened wraps; bad values are dropped', () => {
  const ok = sanitize({ run: { id: 'L25', moves: [[0, 1]], ad: true, hid: [[1, 0], [], [0]] } }).run;
  assert.equal(ok.ad, true);
  assert.deepEqual(ok.hid, [[1, 0], [], [0]]);
  const bad = sanitize({ run: { id: 'L25', moves: [], ad: 'yes', hid: [[2], 'x'] } }).run;
  assert.equal(bad.ad, false);
  assert.equal(bad.hid, null);
});

test('a run keeps its undone-move count (it counts for stars); old saves start at 0', () => {
  assert.equal(sanitize({ run: { id: 'L30', moves: [[0, 1]], undone: 3 } }).run.undone, 3);
  assert.equal(sanitize({ run: { id: 'L30', moves: [[0, 1]] } }).run.undone, 0);
  assert.equal(sanitize({ run: { id: 'L30', moves: [], undone: -2 } }).run.undone, 0);
});

test('stars keep the best result and open the next level', () => {
  const s = fresh();
  setStars(s, 1, 2);
  setStars(s, 1, 1);
  assert.equal(s.stars, '2');
  assert.ok(isOpen(s, 2));
  setStars(s, 3, 3); // skipping is impossible in the game, but the save stays consistent
  assert.equal(s.stars, '203');
  assert.equal(totalStars(s), 5);
  assert.equal(levelsDone(s), 2);
  assert.equal(nextLevel(s), 2);
});

test('bonus levels open after all 60', () => {
  const s = fresh();
  for (let n = 1; n <= 60; n++) setStars(s, n, 1);
  assert.equal(nextLevel(s), 61);
  assert.ok(isOpen(s, 61));
  assert.ok(!isOpen(s, 62));
  setStars(s, 61, 3);
  assert.equal(nextLevel(s), 62);
});

test('daily streak counts consecutive days and breaks after a gap', () => {
  const s = fresh();
  recordDaily(s, '2026-12-10', 2);
  recordDaily(s, '2026-12-11', 3);
  assert.equal(s.daily.streak, 2);
  recordDaily(s, '2026-12-11', 1); // same day again: no change, best stars kept
  assert.equal(s.daily.streak, 2);
  assert.equal(s.daily.stars['2026-12-11'], 3);
  assert.equal(liveStreak(s, '2026-12-12'), 2);
  assert.equal(liveStreak(s, '2026-12-14'), 0);
  recordDaily(s, '2026-12-14', 1);
  assert.equal(s.daily.streak, 1);
  assert.equal(s.daily.best, 2);
});

test('only the last 30 daily results are kept', () => {
  const s = fresh();
  for (let d = 0; d < 40; d++) recordDaily(s, new Date(Date.UTC(2026, 0, 1) + d * 864e5).toISOString().slice(0, 10), 1);
  assert.equal(Object.keys(s.daily.stars).length, 30);
  assert.equal(s.daily.streak, 40);
});
