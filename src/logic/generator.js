// Level generator: deals a puzzle from a seed, proves it solvable with the A* solver and
// measures how hard it is. tools/gen-levels.mjs uses it offline for the 60 main levels
// (stored in levels-data.js, so they never change by accident); the game uses it at runtime
// for the daily puzzle and the bonus levels after 60, with the same checks.
import { rng, randInt, shuffle } from './rng.js';
import { applyMove, cloneStacks, isCompleteStack, isSolved, legalMoves } from './rules.js';
import { solve, quickSolve } from './solver.js';

/**
 * params: { types, K, filled, empty, tags, locks, cubbies: [caps], belt, hidden: 'none'|'some'|'all' }
 * Returns a puzzle { K, types, specs, stacks, hidden } (not yet checked), or null if the deal
 * starts with a finished stack (we redeal those).
 */
export function deal(params, seed) {
  const { types, K, filled, empty = 0, tags = 0, tagFilled = 0, locks = 0, cubbies = [], belt = 0, hidden = 'none' } = params;
  const r = rng(seed);
  const pool = [];
  for (let t = 0; t < types; t++) for (let k = 0; k < K; k++) pool.push(t);
  shuffle(r, pool);
  const specs = [];
  const stacks = [];
  const beltItems = pool.splice(0, belt);
  // the rest goes on `filled` shelves as evenly as possible
  const m = pool.length;
  if (m > filled * K) throw new Error('too many items for the shelves');
  for (let s = 0; s < filled; s++) {
    const n = Math.floor(m / filled) + (s < m % filled ? 1 : 0);
    specs.push({ kind: 'shelf', cap: K });
    stacks.push(pool.splice(0, n));
  }
  const typeOrder = shuffle(r, [...Array(types).keys()]);
  let next = 0; // each label / lock gets its own kind
  // labels on full shelves: the label's kind is not the shelf's bottom piece, so it must be cleared
  for (let i = 0; i < tagFilled && i < filled; i++) {
    const s = specs.length - 1 - i;
    let t = typeOrder[next];
    if (stacks[s][0] === t) {
      [typeOrder[next], typeOrder[types - 1]] = [typeOrder[types - 1], typeOrder[next]];
      t = typeOrder[next];
    }
    specs[s] = { kind: 'tag', cap: K, tag: t };
    next++;
  }
  // labelled empty shelves replace free shelves: a label never adds room
  for (let e = 0; e < empty; e++) {
    if (e < tags) specs.push({ kind: 'tag', cap: K, tag: typeOrder[next++] });
    else specs.push({ kind: 'shelf', cap: K });
    stacks.push([]);
  }
  for (let i = 0; i < locks; i++) {
    specs.push({ kind: 'lock', cap: K, key: typeOrder[next++] });
    stacks.push([]);
  }
  for (const c of cubbies) {
    specs.push({ kind: 'cubby', cap: c });
    stacks.push([]);
  }
  if (belt) {
    specs.push({ kind: 'belt', cap: belt });
    stacks.push(beltItems);
  }
  const p = { K, types, specs, stacks, hidden: null };
  if (stacks.some((s, i) => isCompleteStack(specs[i], s, K))) return null;
  if (hidden !== 'none') p.hidden = hideItems(p, hidden);
  return p;
}

/**
 * Mystery items: 'some' hides the lower half of each shelf, 'all' everything but the top.
 * An item is never hidden under an item of its own type, so the top run you can pick up is
 * always exactly what you see (and the solver's moves are the player's moves).
 */
export function hideItems(p, mode) {
  return p.stacks.map((items, i) => {
    const kind = p.specs[i].kind;
    return items.map((t, k) => {
      if (kind === 'belt' || k === items.length - 1) return false;
      const lowEnough = mode === 'all' || k < Math.floor(items.length / 2);
      return lowEnough && items[k + 1] !== t;
    });
  });
}

/** Move limit and star thresholds from the optimal move count (whole numbers). */
export function limitsFor(opt, { slack = 0.5, hidden = false } = {}) {
  const s = slack + (hidden ? 0.15 : 0); // a little more room when you can't see everything
  const limit = opt + Math.max(3, Math.ceil(opt * s));
  const par3 = opt + (hidden ? Math.ceil(opt * 0.2) : Math.floor(opt * 0.08));
  const par2 = Math.min(limit - 1, Math.max(par3 + 1, opt + Math.ceil((limit - opt) / 2)));
  return { limit, par3, par2 };
}

/** Stars for finishing in `moves` (0 when over the limit). */
export function starsFor(level, moves) {
  if (moves <= level.par3) return 3;
  if (moves <= level.par2) return 2;
  if (moves <= level.limit) return 1;
  return 0;
}

/**
 * How often a casual player gets stuck or runs out of moves: random playouts that prefer
 * stacking onto a matching item, never undo their last move, and give up at the limit.
 * Returns the fraction that failed (0 = nobody fails, 1 = everybody does).
 */
export function trapRate(p, limit, playouts = 60, seed = 1) {
  const r = rng(seed);
  let fails = 0;
  for (let k = 0; k < playouts; k++) {
    const s = cloneStacks(p.stacks);
    let last = null;
    let ok = false;
    for (let m = 0; m < limit; m++) {
      let moves = legalMoves(p, s, true).filter(([i, j]) => !(last && i === last[1] && j === last[0]));
      if (!moves.length) break;
      const w = moves.map(([, j]) => (s[j].length ? 4 : 1));
      let x = r() * w.reduce((a, b) => a + b, 0);
      let pick = 0;
      while (x >= w[pick]) x -= w[pick++];
      const [i, j] = moves[pick];
      applyMove(p, s, i, j);
      last = [i, j];
      if (isSolved(p, s)) {
        ok = true;
        break;
      }
    }
    if (!ok) fails++;
  }
  return fails / playouts;
}

/**
 * Deal, solve and measure one candidate. Returns null if unsolvable (or too easy: opt < minOpt).
 * exact: offline, prove optimality with a big budget; else quickSolve (runtime).
 */
export function candidate(params, seed, { exact = true, minOpt = 1, slack = 0.5 } = {}) {
  const p = deal(params, seed);
  if (!p) return null;
  const res = exact ? solve(p, p.stacks, { maxNodes: 2e6 }) : quickSolve(p);
  if (!res.solved || res.moves.length < minOpt) return null;
  const opt = res.moves.length;
  const lim = limitsFor(opt, { slack, hidden: !!p.hidden });
  const trap = trapRate(p, lim.limit, 60, seed);
  return { ...p, seed, opt, optimal: res.optimal, ...lim, trap, solution: res.moves };
}

/**
 * Pick a level for a difficulty percentile `pct` (0 = easiest of the candidates, 1 = hardest).
 * Hardness = trap rate first, then the optimal move count.
 */
export function pickLevel(params, { baseSeed, tries = 40, pct = 0.5, exact = true, minOpt = 1, slack = 0.5 }) {
  const found = [];
  for (let k = 0; k < tries; k++) {
    const c = candidate(params, (baseSeed + k * 7919) >>> 0, { exact, minOpt, slack });
    if (c) found.push(c);
  }
  if (!found.length) return null;
  found.sort((a, b) => a.trap - b.trap || a.opt - b.opt || a.seed - b.seed);
  return found[Math.min(found.length - 1, Math.round(pct * (found.length - 1)))];
}

export { randInt };
