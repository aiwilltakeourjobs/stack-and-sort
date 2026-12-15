// Unit tests for the puzzle logic: rules, the A* solver, the generator and every level.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, cloneStacks, isSolved, isStuck, legalMoves, moveCount, revealTops, topRun } from '../src/logic/rules.js';
import { solve, quickSolve, heuristic } from '../src/logic/solver.js';
import { deal, limitsFor, starsFor, hideItems, solvable, stuckScore, locksNeeded } from '../src/logic/generator.js';
import { getLevel, getDaily, MAIN_LEVELS, mechanicsOf, permuteKinds, randomPerm } from '../src/logic/levels.js';
import { CHAPTERS, PLAN, chapterOf } from '../src/logic/plan.js';
import LEVELS from '../src/logic/levels-data.js';
import { rng, shuffle } from '../src/logic/rng.js';

const shelf = (cap = 4) => ({ kind: 'shelf', cap });
const puzzle = (specs, stacks, K = 4) => ({ K, types: 9, specs, stacks, hidden: null });

function replay(p, moves) {
  const s = cloneStacks(p.stacks);
  for (const [i, j] of moves) assert.ok(applyMove(p, s, i, j) > 0, `illegal move ${i}->${j}`);
  return s;
}

// ---------------------------------------------------------------- rules
test('a move carries the whole top run, as much as fits', () => {
  const p = puzzle([shelf(), shelf(), shelf()], [[1, 0, 0, 0], [0], []]);
  assert.equal(topRun(p.stacks[0]), 3);
  assert.equal(moveCount(p, p.stacks, 0, 1), 3);
  assert.equal(moveCount(p, p.stacks, 0, 2), 3);
  const s = cloneStacks(p.stacks);
  applyMove(p, s, 0, 1);
  assert.deepEqual(s, [[1], [0, 0, 0, 0], []]);
});

test('items only go on a matching top or an empty spot', () => {
  const p = puzzle([shelf(), shelf()], [[1, 2], [3]]);
  assert.equal(moveCount(p, p.stacks, 0, 1), 0);
  assert.equal(applyMove(p, cloneStacks(p.stacks), 0, 1), 0);
});

test('a finished stack is frozen; the puzzle is solved when every item is in one', () => {
  const p = puzzle([shelf(), shelf(), shelf()], [[0, 0, 0, 0], [1, 1, 1], [1]]);
  assert.equal(moveCount(p, p.stacks, 0, 2), 0, 'cannot take from a finished stack');
  assert.equal(isSolved(p, p.stacks), false);
  const s = cloneStacks(p.stacks);
  applyMove(p, s, 2, 1);
  assert.ok(isSolved(p, s));
});

test('labelled shelf takes only its type', () => {
  const p = puzzle([shelf(), { kind: 'tag', cap: 4, tag: 2 }], [[1, 2], []]);
  assert.equal(moveCount(p, p.stacks, 0, 1), 1);
  const q = puzzle([shelf(), { kind: 'tag', cap: 4, tag: 2 }], [[2, 1], []]);
  assert.equal(moveCount(q, q.stacks, 0, 1), 0);
});

test('a label is a goal: its kind only finishes (and the puzzle only ends) on its label', () => {
  const tag = { kind: 'tag', cap: 4, tag: 1 };
  const p = puzzle([shelf(), shelf(), tag], [[0, 0, 0, 0], [1, 1, 1, 1], []]);
  assert.equal(isSolved(p, p.stacks), false, 'hearts on a plain shelf are not finished');
  assert.equal(moveCount(p, p.stacks, 1, 2), 4, 'so the full run can still move to its label');
  assert.equal(moveCount(p, p.stacks, 0, 1), 0, 'other finished stacks stay locked');
  const s = cloneStacks(p.stacks);
  applyMove(p, s, 1, 2);
  assert.ok(isSolved(p, s));
});

test('the stuck check: proven dead positions say so, every level start is alive', () => {
  // one free spot short: 0s and 1s are interleaved with nowhere to park
  const dead = puzzle([shelf(2), shelf(2)], [[0, 1], [1, 0]], 2);
  assert.equal(solvable(dead, dead.stacks), false);
  for (const lv of LEVELS) assert.equal(solvable(lv, lv.stacks), true, `level ${lv.n}`);
});

test('the careful-player stuck score is 0 for a giveaway and higher for a trap', () => {
  const easy = puzzle([shelf(), shelf(), shelf()], [[0, 0, 0, 1], [1, 1, 1, 0], []]);
  assert.equal(stuckScore(easy, { playouts: 10, opt: 3 }), 0);
  const lv = LEVELS.find((l) => l.n === 14);
  assert.ok(stuckScore(lv, { playouts: 30, opt: lv.opt }) > 0.5);
});

test('shuffling the kinds of a wrapped level keeps it the same puzzle', () => {
  const lv = LEVELS.find((l) => l.hidden && l.specs.some((s) => s.kind === 'tag'));
  const perm = randomPerm(lv.types, rng(5));
  const q = permuteKinds(lv, perm);
  assert.notEqual(q, lv);
  assert.equal(solve(q, q.stacks, { maxNodes: 2e6 }).moves.length, lv.opt);
  const t = lv.specs.findIndex((s) => s.kind === 'tag');
  assert.equal(q.specs[t].tag, perm[lv.specs[t].tag]);
  assert.equal(permuteKinds(lv, null), lv);
});

test('padlocks matter: no main lock level (without a cubby) can be finished without a locked shelf', () => {
  const locked = LEVELS.filter((lv) => lv.specs.some((s) => s.kind === 'lock') && !lv.specs.some((s) => s.kind === 'cubby'));
  assert.ok(locked.length >= 8);
  for (const lv of locked) {
    const n = lv.specs.filter((s) => s.kind === 'lock').length;
    assert.ok(locksNeeded(lv, { some: n > 1 }), `level ${lv.n}: its lock is decoration`);
  }
});

test('padlocked shelf opens once its key type is finished', () => {
  const specs = [shelf(), shelf(), { kind: 'lock', cap: 4, key: 0 }];
  const p = puzzle(specs, [[0, 0, 0, 1], [0], []]);
  assert.equal(moveCount(p, p.stacks, 0, 2), 0, 'locked');
  const s = cloneStacks(p.stacks);
  applyMove(p, s, 1, 0); // nothing: 1 is on top of stack 0
  assert.deepEqual(s, p.stacks);
  const q = puzzle(specs, [[0, 0, 0], [0, 1], []]);
  const t = cloneStacks(q.stacks);
  assert.equal(moveCount(q, t, 1, 2), 0);
  applyMove(q, t, 1, 0); // no: 1 on top of stack 1, stack 0 top is 0
  assert.equal(moveCount(q, t, 1, 2), 0);
  const r = puzzle(specs, [[0, 0, 0], [1, 0], []]);
  const u = cloneStacks(r.stacks);
  applyMove(r, u, 1, 0); // finishes the 0 stack -> lock opens
  assert.equal(moveCount(r, u, 1, 2), 1);
});

test('conveyor: items come off, nothing goes on', () => {
  const p = puzzle([shelf(), { kind: 'belt', cap: 3 }], [[], [2, 1, 1]]);
  assert.equal(moveCount(p, p.stacks, 1, 0), 2);
  const q = puzzle([shelf(), { kind: 'belt', cap: 3 }], [[1], [2]]);
  assert.equal(moveCount(q, q.stacks, 0, 1), 0);
});

test('cubby holds 1-2 items and never counts as a finished stack', () => {
  const p = puzzle([shelf(2), { kind: 'cubby', cap: 2 }], [[1, 1], []], 2);
  assert.equal(moveCount(p, p.stacks, 0, 1), 0, 'the shelf is finished (K = 2)');
  const q = puzzle([shelf(), { kind: 'cubby', cap: 1 }], [[1, 1, 1], []]);
  assert.equal(moveCount(q, q.stacks, 0, 1), 1);
  const r = puzzle([shelf(), { kind: 'cubby', cap: 1 }], [[], [1]], 1);
  assert.equal(isSolved(r, r.stacks), false);
});

test('stuck = not solved and no legal move', () => {
  const p = puzzle([shelf(2), shelf(2)], [[0, 1], [1, 0]], 2);
  assert.ok(isStuck(p, p.stacks));
});

test('mystery items reveal when they reach the top, and stay revealed', () => {
  const stacks = [[1, 2, 3], []];
  let hidden = [[true, true, false], []];
  const p = puzzle([shelf(), shelf()], stacks);
  applyMove(p, stacks, 0, 1);
  hidden = revealTops(stacks, hidden);
  assert.deepEqual(hidden, [[true, false], [false]]);
});

test('an item is never hidden under an item of its own type', () => {
  for (const lv of LEVELS.filter((l) => l.hidden)) {
    lv.hidden.forEach((h, i) =>
      h.forEach((on, k) => {
        if (on) assert.notEqual(lv.stacks[i][k], lv.stacks[i][k + 1], `level ${lv.n} spot ${i} item ${k}`);
      }),
    );
  }
  const p = deal({ types: 5, K: 4, filled: 5, empty: 2, hidden: 'all' }, 7);
  assert.deepEqual(hideItems(p, 'all'), p.hidden);
});

// ---------------------------------------------------------------- solver
test('A* is optimal: same length as uniform-cost search on 120 random deals', () => {
  let solvable = 0;
  for (const [n, K, S] of [[3, 3, 4], [4, 4, 5], [4, 4, 6], [5, 4, 6], [5, 4, 7]]) {
    for (let seed = 1; seed <= 24; seed++) {
      const r = rng(seed * 7919 + n * 31 + K);
      const pool = [];
      for (let t = 0; t < n; t++) for (let k = 0; k < K; k++) pool.push(t);
      shuffle(r, pool);
      const stacks = Array.from({ length: S }, () => []);
      pool.forEach((t, i) => {
        let s = i % (S - 1);
        while (stacks[s].length >= K) s = (s + 1) % S;
        stacks[s].push(t);
      });
      const p = puzzle(stacks.map(() => shelf(K)), stacks, K);
      const a = solve(p, stacks, { maxNodes: 3e6 });
      const b = solve(p, stacks, { weight: 0, maxNodes: 3e6 });
      assert.equal(a.solved, b.solved);
      assert.equal(a.moves.length, b.moves.length);
      if (a.solved) {
        solvable++;
        assert.ok(isSolved(p, replay(p, a.moves)));
        assert.ok(heuristic(p, stacks) <= a.moves.length, 'heuristic never overestimates');
      }
    }
  }
  assert.ok(solvable > 60);
});

test('the solver reports a dead position as unsolvable', () => {
  const p = puzzle([shelf(2), shelf(2)], [[0, 1], [1, 0]], 2);
  const r = solve(p);
  assert.equal(r.solved, false);
  assert.equal(r.gaveUp, undefined);
});

// ---------------------------------------------------------------- levels
test('there are 60 main levels, numbered 1-60, in 7 chapters that tile them', () => {
  assert.equal(MAIN_LEVELS, 60);
  assert.equal(CHAPTERS[0].from, 1);
  assert.equal(CHAPTERS.at(-1).to, 60);
  CHAPTERS.forEach((c, k) => k && assert.equal(c.from, CHAPTERS[k - 1].to + 1));
  LEVELS.forEach((lv, i) => {
    assert.equal(lv.n, i + 1);
    assert.equal(lv.ch, chapterOf(i + 1).id);
  });
});

test('new mechanics arrive early: the first twist by level 10, then one every 8 levels or sooner', () => {
  const firsts = CHAPTERS.filter((c) => c.mechanic && c.mechanic !== 'mix').map((c) => c.from);
  assert.ok(firsts[0] <= 10, `first twist at ${firsts[0]}`);
  firsts.forEach((f, k) => k && assert.ok(f - firsts[k - 1] <= 8, `gap before level ${f}`));
});

test('labels are a constraint: a labelled shelf never adds an extra empty spot', () => {
  for (const lv of LEVELS) {
    const plain = lv.specs.filter((s, i) => s.kind === 'shelf' && !lv.stacks[i].length).length;
    const tagsEmpty = lv.specs.filter((s, i) => s.kind === 'tag' && !lv.stacks[i].length).length;
    const plan = PLAN[lv.n - 1];
    if (!plan) continue;
    assert.equal(plain + tagsEmpty, plan.empty, `level ${lv.n}: free spots`);
    // a label on a full shelf is never its own bottom piece's kind (it must be cleared first)
    lv.specs.forEach((s, i) => s.kind === 'tag' && lv.stacks[i].length && assert.notEqual(lv.stacks[i][0], s.tag, `level ${lv.n} spot ${i}`));
  }
});

test('the move budget gets tight early: from level 4, at most +45% over the fewest moves (more only when wrapped)', () => {
  for (const lv of LEVELS.slice(3)) {
    const cap = Math.max(lv.opt + 3, Math.ceil(lv.opt * (lv.hidden ? 1.6 : 1.45)));
    assert.ok(lv.limit <= cap, `level ${lv.n}: limit ${lv.limit} for ${lv.opt}`);
  }
});

test('every main level is solvable in exactly its stated fewest moves', () => {
  for (const lv of LEVELS) {
    assert.equal(isSolved(lv, lv.stacks), false, `level ${lv.n} starts solved`);
    const r = solve(lv, lv.stacks, { maxNodes: 2e6 });
    assert.ok(r.solved, `level ${lv.n} unsolvable`);
    assert.equal(r.moves.length, lv.opt, `level ${lv.n} fewest moves`);
    assert.ok(isSolved(lv, replay(lv, r.moves)), `level ${lv.n} replay`);
  }
});

test('move limits and stars are whole numbers in order: fewest <= 3★ < 2★ < limit', () => {
  for (const lv of LEVELS) {
    for (const k of ['opt', 'par3', 'par2', 'limit']) assert.ok(Number.isInteger(lv[k]), `${lv.n} ${k}`);
    assert.ok(lv.opt <= lv.par3 && lv.par3 < lv.par2 && lv.par2 < lv.limit, `level ${lv.n}`);
    assert.equal(starsFor(lv, lv.opt), 3);
    assert.equal(starsFor(lv, lv.limit), 1);
    assert.equal(starsFor(lv, lv.limit + 1), 0);
  }
});

test('items per type match the stack size, and every spot fits its items', () => {
  for (const lv of LEVELS) {
    const count = new Map();
    lv.stacks.forEach((s, i) => {
      assert.ok(s.length <= lv.specs[i].cap, `level ${lv.n} spot ${i} overfull`);
      for (const t of s) count.set(t, (count.get(t) || 0) + 1);
    });
    assert.equal(count.size, lv.types);
    for (const c of count.values()) assert.equal(c, lv.K);
  }
});

test('the first minute is easy: level 1 is 3 moves, levels 1-3 have almost nothing to get wrong', () => {
  assert.equal(LEVELS[0].opt, 3);
  for (const lv of LEVELS.slice(0, 3)) assert.ok(lv.stuck <= 0.4, `level ${lv.n} stuck ${lv.stuck}`);
});

test('a smooth curve: no walls, no giveaways, short early chapters', () => {
  for (const lv of LEVELS) {
    const target = PLAN[lv.n - 1]?.stuck ?? 0;
    assert.ok(Math.abs(lv.stuck - target) <= 0.45, `level ${lv.n}: stuck ${lv.stuck}, target ${target}`);
    if (lv.n <= 30) assert.ok(lv.stuck <= 2.5 && lv.opt <= 19, `level ${lv.n} too hard for its chapter (${lv.stuck}, ${lv.opt} moves)`);
  }
  // inside a chapter no level is much harder than the harder of the two before it (a planned
  // breather may sit between two harder levels)
  for (let n = 2; n <= LEVELS.length; n++) {
    const from = chapterOf(n).from;
    if (from === n) continue;
    const before = Math.max(LEVELS[n - 2].stuck, n - 3 >= from - 1 ? LEVELS[n - 3].stuck : 0);
    assert.ok(LEVELS[n - 1].stuck - before <= 0.8, `jump at level ${n}`);
  }
});

test('3 stars is within 0-1 of the fewest from chapter 2 (wraps: +1, or +2 when all wrapped); 2 stars ~40% of the way to the limit', () => {
  for (const lv of LEVELS) {
    const allow = lv.par3 - lv.opt;
    if (lv.hidden) assert.ok(allow >= 1 && allow <= 2, `level ${lv.n}: +${allow}`);
    else if (lv.n <= 6) assert.ok(allow <= 1, `level ${lv.n}`);
    else assert.equal(allow, 0, `level ${lv.n}`);
    assert.ok(lv.par2 - lv.par3 >= Math.min(2, lv.limit - lv.par3 - 1), `level ${lv.n} 2-star band`);
    assert.equal(lv.par2, Math.min(lv.limit - 1, lv.par3 + Math.max(1, Math.ceil((lv.limit - lv.par3) * 0.4))), `level ${lv.n} 2-star target`);
    assert.ok(lv.limit - lv.opt >= 3, `level ${lv.n}: the move limit stays generous`);
  }
});

test('each chapter introduces its mechanic in its first level, and nothing appears before its chapter', () => {
  for (const c of CHAPTERS.filter((c) => c.mechanic && c.mechanic !== 'mix')) {
    assert.ok(mechanicsOf(LEVELS[c.from - 1]).has(c.mechanic), `chapter ${c.id}`);
    for (const lv of LEVELS.slice(0, c.from - 1)) assert.ok(!mechanicsOf(lv).has(c.mechanic), `level ${lv.n} uses ${c.mechanic} early`);
  }
});

test('the daily puzzle is the same for everyone, solvable and quick to make (400 days)', () => {
  let worst = 0;
  for (let d = 0; d < 400; d++) {
    const key = new Date(Date.UTC(2026, 11, 1) + d * 864e5).toISOString().slice(0, 10);
    const t = performance.now();
    const lv = getDaily(key);
    worst = Math.max(worst, performance.now() - t);
    const r = quickSolve(lv);
    assert.ok(r.solved, `daily ${key}`);
    assert.ok(r.moves.length <= lv.par3, `daily ${key}: par reachable`);
    assert.ok(lv.opt <= lv.par3 && lv.par3 < lv.par2 && lv.par2 < lv.limit);
  }
  assert.ok(worst < 1500, `slowest daily took ${worst} ms`);
});

test('bonus levels 61-120 are solvable and stable', () => {
  for (let n = 61; n <= 120; n++) {
    const lv = getLevel(n);
    assert.ok(quickSolve(lv).solved, `bonus ${n}`);
    assert.equal(getLevel(n), lv);
  }
});

test('stars: limits get tighter but never below 3 spare moves', () => {
  const a = limitsFor(10, { slack: 1 });
  const b = limitsFor(10, { slack: 0.3 });
  assert.ok(a.limit > b.limit);
  assert.ok(b.limit >= 13);
  assert.ok(limitsFor(10, { slack: 0.3, hidden: true }).limit > b.limit, 'more room when items are wrapped');
});
