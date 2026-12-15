// Level generator: deals a puzzle from a seed, proves it solvable with the A* solver and
// measures how hard it is. tools/gen-levels.mjs uses it offline for the 60 main levels
// (stored in levels-data.js, so they never change by accident); the game uses it at runtime
// for the daily puzzle and the bonus levels after 60, with the same checks.
import { rng, randInt, shuffle } from './rng.js';
import { applyMove, cloneStacks, isCompleteStack, isSolved, legalMoves } from './rules.js';
import { solve, quickSolve, stateKey } from './solver.js';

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
  if (stacks.some((s, i) => isCompleteStack(specs[i], s, K, p))) return null;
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

/**
 * Move limit and star thresholds from the optimal move count (whole numbers).
 * 3 stars: the fewest possible (+1 in the first chapter, while you learn). With wraps you can't
 * see everything, so a fair blind solve gets a move or two: +1 when some pieces are wrapped,
 * +2 when everything below the top is. Stars mean something: wasted moves cost the third.
 * 2 stars: about 40% of the way from there to the limit. The limit (1 star) stays generous.
 * The game counts every move played for stars, undone ones too (an undo gives back the move
 * for the limit, not for the stars), so 3 stars means a clean, near-fewest solve.
 */
export function limitsFor(opt, { slack = 0.5, hidden = false, lenient = false } = {}) {
  const s = slack + (hidden ? 0.15 : 0); // a little more room when you can't see everything
  const limit = opt + Math.max(3, Math.ceil(opt * s));
  const allow = hidden === 'all' ? 2 : hidden ? 1 : lenient ? 1 : 0;
  const par3 = Math.min(limit - 2, opt + allow);
  const par2 = Math.min(limit - 1, par3 + Math.max(1, Math.ceil((limit - par3) * 0.4)));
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
 * Can the puzzle still be finished from `stacks`? true / false, or null when the search ran out
 * of budget (dead positions have tiny reachable sets, so a proof is quick in practice).
 */
export function solvable(p, stacks, maxNodes = 60000) {
  const res = solve(p, stacks, { weight: 3, maxNodes });
  if (res.solved) return true;
  return res.gaveUp ? null : false;
}

/**
 * How often a careful player gets stuck: playouts of a sensible player (completes stacks first,
 * then stacks onto a match, an empty spot last; never undoes their last move) who, like the
 * game's stuck bar, learns at once when a move made the board unwinnable, takes it back and
 * tries something else. Returns the average number of dead ends per clear (+3 for a playout
 * that wanders off without finishing). 0 = nothing to get wrong.
 */
export function stuckScore(p, { playouts = 24, seed = 1, opt = 20 } = {}) {
  const r = rng(seed);
  const memo = new Map();
  const alive = (s) => {
    const key = stateKey(p, s);
    if (!memo.has(key)) memo.set(key, solvable(p, s, 20000) !== false);
    return memo.get(key);
  };
  let score = 0;
  for (let k = 0; k < playouts; k++) {
    const s = cloneStacks(p.stacks);
    const bad = new Set(); // "state>move" pairs found to dead-end
    let last = null, steps = 0, ok = false;
    while (steps < opt * 4) {
      if (isSolved(p, s)) {
        ok = true;
        break;
      }
      const here = stateKey(p, s);
      const moves = legalMoves(p, s, true).filter(([i, j]) => !(last && i === last[1] && j === last[0]) && !bad.has(`${here}>${i},${j}`));
      if (!moves.length) break;
      const w = moves.map(([i, j]) => {
        const t = s[i][s[i].length - 1];
        const after = s[j].length + Math.min(s[i].length, p.specs[j].cap - s[j].length);
        if (s[j].length && after >= p.K && s[j].every((x) => x === t)) return 8;
        return s[j].length ? 4 : 1;
      });
      let x = r() * w.reduce((a, b) => a + b, 0), pick = 0;
      while (x >= w[pick]) x -= w[pick++];
      const [i, j] = moves[pick];
      const before = cloneStacks(s);
      applyMove(p, s, i, j);
      steps++;
      if (!alive(s)) {
        score++;
        bad.add(`${here}>${i},${j}`);
        for (let q = 0; q < s.length; q++) s[q] = before[q];
        continue;
      }
      last = [i, j];
    }
    if (!ok) score += 3;
  }
  return score / playouts;
}

/**
 * Deal, solve and measure one candidate. Returns null if unsolvable (or too easy: opt < minOpt).
 * exact: offline, prove optimality with a big budget; else quickSolve (runtime).
 */
export function candidate(params, seed, { exact = true, minOpt = 1, maxOpt = Infinity, slack = 0.5, playouts = 0, lenient = false } = {}) {
  const p = deal(params, seed);
  if (!p) return null;
  const res = exact ? solve(p, p.stacks, { maxNodes: 2e6 }) : quickSolve(p);
  if (!res.solved || res.moves.length < minOpt || res.moves.length > maxOpt) return null;
  const opt = res.moves.length;
  const lim = limitsFor(opt, { slack, hidden: p.hidden ? params.hidden || 'some' : false, lenient });
  const stuck = playouts ? stuckScore(p, { playouts, seed, opt }) : trapRate(p, lim.limit, 60, seed);
  return { ...p, seed, opt, optimal: res.optimal, ...lim, stuck, solution: res.moves };
}

/**
 * Does every padlocked shelf matter? A lock is needed when the puzzle can't be finished without
 * ever using its shelf (proven by an exhaustive search; a search that runs out of budget doesn't
 * count as proof). Lock levels keep only deals where it is, so the order you finish kinds in
 * is the puzzle, not decoration that opens at the end.
 */
export function locksNeeded(p, { some = false, maxNodes = 400000 } = {}) {
  const locks = p.specs.map((s, i) => (s.kind === 'lock' ? i : -1)).filter((i) => i >= 0);
  return locks.length > 0 && locks[some ? 'some' : 'every']((li) => {
    const q = { K: p.K, types: p.types, specs: p.specs.filter((_, i) => i !== li), stacks: p.stacks.filter((_, i) => i !== li), hidden: null };
    const r = solve(q, q.stacks, { maxNodes });
    return !r.solved && !r.gaveUp;
  });
}

/**
 * Pick a level for a difficulty percentile `pct` (0 = easiest of the candidates, 1 = hardest).
 * Used at runtime (daily, bonus levels): hardness = trap rate first, then the move count.
 */
export function pickLevel(params, { baseSeed, tries = 40, pct = 0.5, exact = true, minOpt = 1, slack = 0.5 }) {
  const found = [];
  for (let k = 0; k < tries; k++) {
    const c = candidate(params, (baseSeed + k * 7919) >>> 0, { exact, minOpt, slack });
    if (c) found.push(c);
  }
  if (!found.length) return null;
  found.sort((a, b) => a.stuck - b.stuck || a.opt - b.opt || a.seed - b.seed);
  return found[Math.min(found.length - 1, Math.round(pct * (found.length - 1)))];
}

/**
 * Offline: the candidate whose stuck score is nearest `target`, with the fewest moves in
 * [lo, hi]. A quick score over many deals, then the best few are measured again more closely.
 */
export function pickByTarget(params, { baseSeed, target, opt: [lo, hi], tries = 120, slack = 0.5, lenient = false }) {
  let found = [];
  for (let k = 0; k < tries; k++) {
    const c = candidate(params, (baseSeed + k * 7919) >>> 0, { exact: true, minOpt: lo, maxOpt: hi, slack, playouts: 16, lenient });
    if (c) found.push(c);
  }
  if (params.locks && !(params.cubbies || []).length) {
    // padlocks must matter: keep only deals that can't be finished without every locked shelf
    // (with two padlocks, at least one must be needed when no deal needs both)
    const all = found.filter((c) => locksNeeded(c));
    const some = all.length ? all : found.filter((c) => locksNeeded(c, { some: true }));
    if (some.length) found = some;
    else console.warn('  no deal needs a lock: kept the closest anyway');
  }
  if (!found.length) return null;
  found.sort((a, b) => Math.abs(a.stuck - target) - Math.abs(b.stuck - target));
  const close = found.slice(0, 10).map((c) => ({ ...c, stuck: stuckScore(c, { playouts: 80, seed: c.seed + 1, opt: c.opt }) }));
  close.sort((a, b) => Math.abs(a.stuck - target) - Math.abs(b.stuck - target) || a.seed - b.seed);
  return { ...close[0], candidates: found.length };
}

export { randInt };
