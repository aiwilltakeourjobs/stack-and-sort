// The rules of Can You Sort It?, with no Phaser and no SDK, so the solver, the generator, the
// tests and the game all share one copy.
//
// A puzzle is a row of spots. Each spot holds a stack of items (bottom -> top). Kinds:
//   shelf  a normal spot, holds `cap` (= K) items
//   tag    a labelled shelf: only items of type `tag` may go on it
//   lock   a padlocked shelf: unusable until a stack of type `key` is complete
//   cubby  a small spot for 1-2 items: a parking place, never a finished stack
//   belt   a conveyor: items only come off it (its last array element is the front)
// A move takes the top run (all equal items on top) of one spot and puts as many as fit on
// another spot whose top item is the same type, or which is empty. A stack of K equal items
// on a shelf/tag/lock spot is complete: it gets a ribbon and never moves again. A labelled kind
// only completes on its own label (a full run of it elsewhere stays movable), so every label
// is a goal: the puzzle is solved when every item is in a complete stack.

export const KINDS = ['shelf', 'tag', 'lock', 'cubby', 'belt'];

/** Deep-copy the mutable part of a puzzle (the stacks). */
export const cloneStacks = (stacks) => stacks.map((s) => s.slice());

export const topOf = (items) => (items.length ? items[items.length - 1] : -1);

/** Number of equal items on top. */
export function topRun(items) {
  const n = items.length;
  if (!n) return 0;
  const t = items[n - 1];
  let k = 1;
  while (k < n && items[n - 1 - k] === t) k++;
  return k;
}

/** Number of runs (blocks of equal items) in a stack. */
export function runs(items) {
  let r = 0;
  for (let i = 0; i < items.length; i++) if (i === 0 || items[i] !== items[i - 1]) r++;
  return r;
}

/** Kinds that have a labelled shelf in puzzle p (cached on p). */
export const taggedKinds = (p) => p._tagged || (p._tagged = new Set(p.specs.filter((s) => s.kind === 'tag').map((s) => s.tag)));

/** A finished stack: K equal items on a full-size spot. p: the puzzle (labelled kinds finish only on their label). */
export function isCompleteStack(spec, items, K, p = null) {
  if (spec.kind === 'cubby' || spec.kind === 'belt') return false;
  if (items.length !== K || spec.cap !== K) return false;
  for (let i = 1; i < K; i++) if (items[i] !== items[0]) return false;
  if (p && spec.kind !== 'tag' && taggedKinds(p).has(items[0])) return false; // its ribbon waits for its label
  return true;
}

/** Set of types that already have a complete stack. */
export function completedTypes(p, stacks) {
  const done = new Set();
  stacks.forEach((items, i) => {
    if (isCompleteStack(p.specs[i], items, p.K, p)) done.add(items[0]);
  });
  return done;
}

export const isOpen = (spec, done) => spec.kind !== 'lock' || done.has(spec.key);

/** Can the top run of spot i be picked up? */
export function canTake(p, stacks, i, done = completedTypes(p, stacks)) {
  const spec = p.specs[i];
  const items = stacks[i];
  return items.length > 0 && isOpen(spec, done) && !isCompleteStack(spec, items, p.K, p);
}

/** Can an item of type t go on spot j (ignoring how many fit)? */
export function canPut(p, stacks, j, t, done = completedTypes(p, stacks)) {
  const spec = p.specs[j];
  const items = stacks[j];
  if (spec.kind === 'belt' || !isOpen(spec, done)) return false;
  if (items.length >= spec.cap) return false;
  if (spec.kind === 'tag' && spec.tag !== t) return false;
  return items.length === 0 || items[items.length - 1] === t;
}

/** How many items a move i -> j carries (0 when it is not legal). */
export function moveCount(p, stacks, i, j, done = completedTypes(p, stacks)) {
  if (i === j || !canTake(p, stacks, i, done)) return 0;
  const t = topOf(stacks[i]);
  if (!canPut(p, stacks, j, t, done)) return 0;
  return Math.min(topRun(stacks[i]), p.specs[j].cap - stacks[j].length);
}

/** Apply a move in place. Returns the number of items moved (0 = illegal, nothing changed). */
export function applyMove(p, stacks, i, j) {
  const n = moveCount(p, stacks, i, j);
  for (let k = 0; k < n; k++) stacks[j].push(stacks[i].pop());
  return n;
}

/** All legal moves [i, j]. pruned: skip moves that can never help (used by the solver). */
export function legalMoves(p, stacks, pruned = false) {
  const done = completedTypes(p, stacks);
  const out = [];
  for (let i = 0; i < stacks.length; i++) {
    if (!canTake(p, stacks, i, done)) continue;
    const src = stacks[i];
    const whole = topRun(src) === src.length; // the spot holds one run only
    for (let j = 0; j < stacks.length; j++) {
      if (!moveCount(p, stacks, i, j, done)) continue;
      if (pruned && whole && stacks[j].length === 0 && sameGroup(p.specs[i], p.specs[j])) continue; // a plain swap of places
      out.push([i, j]);
    }
  }
  return out;
}

/** Two spots are interchangeable for the solver (same kind, size and label). */
export function sameGroup(a, b) {
  return a.kind === b.kind && a.cap === b.cap && a.tag === b.tag && a.key === b.key;
}

export function isSolved(p, stacks) {
  for (let i = 0; i < stacks.length; i++) {
    if (stacks[i].length && !isCompleteStack(p.specs[i], stacks[i], p.K, p)) return false;
  }
  return true;
}

/** Stuck: not solved and no legal move left. */
export const isStuck = (p, stacks) => !isSolved(p, stacks) && legalMoves(p, stacks).length === 0;

/**
 * Hidden ("mystery") items: hidden[i][k] says item k of spot i shows as "?". An item is
 * revealed for good once it is on top. Returns a new hidden array after a move.
 */
export function revealTops(stacks, hidden) {
  if (!hidden) return hidden;
  return stacks.map((items, i) => {
    const h = (hidden[i] || []).slice(0, items.length);
    while (h.length < items.length) h.push(false); // items placed on a spot are always visible
    if (items.length) h[items.length - 1] = false;
    return h;
  });
}
