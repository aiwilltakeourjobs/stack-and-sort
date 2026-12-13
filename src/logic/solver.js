// A* solver for Can You Sort It? puzzles. It proves a level can be solved, finds the fewest
// moves (which sets the move limit and the stars) and gives hints from any position.
//
// Heuristic (admissible, so plain A* returns an optimal solution):
//   for every shelf/tag/lock spot: runs - 1  (every run above the bottom one must leave once)
//   for every cubby or belt:        runs     (everything on it must leave)
//   for every type: (number of spots whose bottom run is that type) - 1
// One move changes this by at most 1, so it never overestimates.
import { applyMove, cloneStacks, isSolved, legalMoves, runs, sameGroup } from './rules.js';

const CH = '0123456789abcdefghij';

/** Canonical key: interchangeable spots are sorted, so mirrored positions count once. */
export function stateKey(p, stacks) {
  const groups = p._groups || (p._groups = groupSpots(p));
  const parts = [];
  for (const g of groups) {
    const enc = g.map((i) => {
      let s = '';
      for (const t of stacks[i]) s += CH[t];
      return s;
    });
    if (g.length > 1) enc.sort();
    parts.push(enc.join(','));
  }
  return parts.join('|');
}

function groupSpots(p) {
  const groups = [];
  p.specs.forEach((spec, i) => {
    const g = spec.kind === 'belt' ? null : groups.find((gr) => sameGroup(p.specs[gr[0]], spec));
    if (g) g.push(i);
    else groups.push([i]);
  });
  return groups;
}

export function heuristic(p, stacks) {
  let h = 0;
  const bottoms = new Map();
  for (let i = 0; i < stacks.length; i++) {
    const items = stacks[i];
    if (!items.length) continue;
    const kind = p.specs[i].kind;
    const r = runs(items);
    if (kind === 'cubby' || kind === 'belt') h += r;
    else {
      h += r - 1;
      bottoms.set(items[0], (bottoms.get(items[0]) || 0) + 1);
    }
  }
  for (const n of bottoms.values()) h += n - 1;
  return h;
}

// Binary min-heap on f, ties broken by larger g (deeper first), which finds goals sooner.
class Heap {
  constructor() {
    this.a = [];
  }
  get size() {
    return this.a.length;
  }
  less(x, y) {
    return x.f < y.f || (x.f === y.f && x.g > y.g);
  }
  push(n) {
    const a = this.a;
    a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (!this.less(a[i], a[q])) break;
      [a[i], a[q]] = [a[q], a[i]];
      i = q;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Solve from `stacks` (default: the puzzle's start).
 * opts.weight: 1 = optimal A*; > 1 = weighted A*, faster but maybe longer.
 * opts.maxNodes: give up after expanding this many states.
 * Returns { solved, moves: [[i, j], ...], optimal, expanded } (moves empty when not solved).
 */
export function solve(p, stacks = p.stacks, { weight = 1, maxNodes = 400000 } = {}) {
  const start = cloneStacks(stacks);
  if (isSolved(p, start)) return { solved: true, moves: [], optimal: true, expanded: 0 };
  const heap = new Heap();
  const best = new Map();
  const startKey = stateKey(p, start);
  best.set(startKey, 0);
  heap.push({ s: start, g: 0, f: weight * heuristic(p, start), parent: null, move: null, key: startKey });
  let expanded = 0;
  while (heap.size) {
    const node = heap.pop();
    if (best.get(node.key) < node.g) continue; // a shorter way here was found later
    if (isSolved(p, node.s)) {
      const moves = [];
      for (let n = node; n.parent; n = n.parent) moves.push(n.move);
      moves.reverse();
      return { solved: true, moves, optimal: weight === 1, expanded };
    }
    if (++expanded > maxNodes) return { solved: false, moves: [], optimal: false, expanded, gaveUp: true };
    for (const [i, j] of legalMoves(p, node.s, true)) {
      const s = cloneStacks(node.s);
      applyMove(p, s, i, j);
      const key = stateKey(p, s);
      const g = node.g + 1;
      const old = best.get(key);
      if (old !== undefined && old <= g) continue;
      best.set(key, g);
      heap.push({ s, g, f: g + weight * heuristic(p, s), parent: node, move: [i, j], key });
    }
  }
  return { solved: false, moves: [], optimal: true, expanded }; // proven unsolvable
}

/**
 * Best effort solve for the game (hints, runtime levels): optimal A* first, then weighted
 * A* if that runs out of budget. Never takes more than about maxNodes * 3 expansions.
 */
export function quickSolve(p, stacks = p.stacks, maxNodes = 60000) {
  let r = solve(p, stacks, { weight: 1, maxNodes });
  if (r.solved || !r.gaveUp) return r;
  r = solve(p, stacks, { weight: 2, maxNodes });
  if (r.solved || !r.gaveUp) return r;
  return solve(p, stacks, { weight: 4, maxNodes });
}
