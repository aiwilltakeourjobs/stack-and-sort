#!/usr/bin/env node
// Simulated players for the star thresholds: how often does each kind of player earn 3 stars?
//   node tools/star-sim.mjs [--runs 24] [--levels 1-60]      (npm run stars)
//
// A player knows the rules and mostly plays well: each move is the best one with probability q,
// otherwise a plausible one (finishing a stack > onto a match > into an empty spot). A move into
// a dead end is always taken back with Undo; a wasted move (no closer to the finish) is taken
// back with probability u. Undo is free up to the level's free undos, then the player plays on.
// "made" counts every move played, "kept" only those left on the board at the win.
import levels from '../src/logic/levels-data.js';
import { FREE_UNDOS } from '../src/config.js';
import { legalMoves, applyMove, cloneStacks, isSolved } from '../src/logic/rules.js';
import { solve, quickSolve, stateKey } from '../src/logic/solver.js';
import { rng } from '../src/logic/rng.js';
import { starsFor } from '../src/logic/generator.js';
import { pathToFileURL } from 'node:url';

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const RUNS = +arg('runs', 24);
const [lo, hi] = arg('levels', '1-60').split('-').map(Number);
export const PLAYERS = [
  { name: 'careful', q: 0.9, u: 0.7 },
  { name: 'average', q: 0.8, u: 0.5 },
  { name: 'casual', q: 0.65, u: 0.3 },
];

/** Play one level; returns { made, kept } or null if the player gave up. */
export function play(lv, { q, u }, seed, dist) {
  const r = rng(seed);
  const s = cloneStacks(lv.stacks);
  const hist = [];
  let made = 0, undos = FREE_UNDOS, last = null;
  for (let steps = 0; steps < lv.limit * 3; steps++) {
    if (isSolved(lv, s)) return { made, kept: hist.length };
    const d0 = dist(s);
    let move;
    if (r() < q) move = d0.next;
    else {
      const moves = legalMoves(lv, s, true).filter(([i, j]) => !(last && i === last[1] && j === last[0]));
      if (!moves.length) move = d0.next;
      else {
        const w = moves.map(([i, j]) => {
          const t = s[i][s[i].length - 1];
          const after = s[j].length + Math.min(s[i].length, lv.specs[j].cap - s[j].length);
          if (s[j].length && after >= lv.K && s[j].every((x) => x === t)) return 8;
          return s[j].length ? 4 : 1;
        });
        let x = r() * w.reduce((a, b) => a + b, 0), k = 0;
        while (x >= w[k]) x -= w[k++];
        move = moves[k];
      }
    }
    const before = cloneStacks(s);
    applyMove(lv, s, move[0], move[1]);
    made++;
    const d1 = dist(s);
    const dead = d1.n === Infinity, wasted = d1.n >= d0.n;
    if ((dead || (wasted && r() < u)) && undos > 0) {
      undos--;
      for (let k = 0; k < s.length; k++) s[k] = before[k];
      continue;
    }
    if (dead) return null; // out of free undos in a dead end: this player restarts (not counted)
    hist.push(move);
    last = move;
  }
  return null;
}

/** Fewest moves to the finish from a position (memoised per level). */
export function distFor(lv) {
  const memo = new Map();
  return (s) => {
    const key = stateKey(lv, s);
    if (!memo.has(key)) {
      let res = solve(lv, s, { maxNodes: 40000 });
      if (!res.solved && res.gaveUp) res = quickSolve(lv, s, 20000);
      memo.set(key, res.solved ? { n: res.moves.length, next: res.moves[0] } : { n: Infinity, next: null });
    }
    return memo.get(key);
  };
}

/** Star rules to compare: each returns the stars for a finished game. */
export const RULES = {
  // stars on the moves left on the board (undo refunds a move)
  kept: (lv, g, lim = lv) => starsFor(lim, g.kept),
  // stars on every move played (an undo doesn't refund it)
  made: (lv, g, lim = lv) => starsFor(lim, g.made),
};

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = [];
  for (const lv of levels.filter((l) => l.n >= lo && l.n <= hi)) {
    const dist = distFor(lv);
    const games = PLAYERS.map((pl, pi) => Array.from({ length: RUNS }, (_, k) => play(lv, pl, 1 + k * 7919 + pi * 104729, dist)).filter(Boolean));
    rows.push({ lv, games });
    const pct = (f) => games.map((gs) => Math.round((100 * gs.filter(f).length) / Math.max(1, gs.length))).join('/');
    console.log(`L${lv.n} opt ${lv.opt} par ${lv.par3}/${lv.par2}/${lv.limit} 3★ kept ${pct((g) => RULES.kept(lv, g) === 3)} made ${pct((g) => RULES.made(lv, g) === 3)}`);
  }
}
