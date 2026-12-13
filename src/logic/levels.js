// Every playable puzzle: the 60 main levels (levels-data.js, made offline by tools/gen-levels.mjs),
// the endless bonus levels after 60 and the daily puzzle (both dealt at runtime from a seed,
// with the same solver checks, so they are the same for every player).
import LEVELS from './levels-data.js';
import { pickLevel } from './generator.js';
import { hashSeed, rng, randInt } from './rng.js';
import { chapterOf } from './plan.js';

export const MAIN_LEVELS = LEVELS.length; // 60

const cache = new Map();

/** A level by number (1-based). 61+ are bonus levels. */
export function getLevel(n) {
  if (n <= MAIN_LEVELS) return LEVELS[n - 1];
  if (!cache.has(n)) cache.set(n, { ...mixed(hashSeed(`bonus-${n}`), 0.55 + 0.4 * rng(n)()), n, ch: chapterOf(n).id });
  return cache.get(n);
}

/** Today's key: the player's own calendar date (everyone gets the same puzzle on the same date). */
export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A random order of the kinds 0..n-1 (for a wrapped level's new attempt). */
export function randomPerm(n, rand = Math.random) {
  const p = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  return p;
}

/** The same level with its kinds renamed by perm (kind t becomes perm[t]); null = unchanged.
 *  Layout, wraps, labels/locks (renamed too) and the fewest moves are all the same. */
export function permuteKinds(lv, perm) {
  if (!perm) return lv;
  const { _groups, _tagged, ...rest } = lv;
  return {
    ...rest,
    stacks: lv.stacks.map((s) => s.map((t) => perm[t])),
    specs: lv.specs.map((sp) => ({ ...sp, ...(sp.tag !== undefined ? { tag: perm[sp.tag] } : {}), ...(sp.key !== undefined ? { key: perm[sp.key] } : {}) })),
  };
}

/** The mechanics a puzzle uses: 'tag', 'hidden', 'lock', 'belt', 'cubby'. */
export function mechanicsOf(lv) {
  const out = new Set();
  for (const s of lv.specs) if (s.kind !== 'shelf') out.add(s.kind);
  if (lv.hidden && lv.hidden.some((h) => h.some(Boolean))) out.add('hidden');
  return out;
}

/** The daily puzzle for a date key (YYYY-MM-DD). */
export function getDaily(key) {
  const id = `daily-${key}`;
  if (!cache.has(id)) cache.set(id, { ...mixed(hashSeed(id), 0.6), n: 0, ch: 0, daily: key });
  return cache.get(id);
}

/**
 * A mixed level: 5-7 kinds and one or two mechanics, picked from a seed. Retries with new
 * seeds until the solver proves one (it nearly always succeeds at once).
 */
export function mixed(seed, pct) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const r = rng(seed + attempt * 104729);
    const types = 5 + randInt(r, 3);
    const p = { K: 4, types, filled: types, empty: 1 + randInt(r, 2), tags: 0, tagFilled: 0, locks: 0, cubbies: [], belt: 0, hidden: 'none' };
    const mechs = ['tag', 'hidden', 'lock', 'belt', 'cubby'];
    const picks = new Set([mechs[randInt(r, 5)], mechs[randInt(r, 5)]]);
    if (picks.has('tag')) p.tagFilled = 1;
    if (picks.has('hidden')) p.hidden = r() < 0.5 ? 'some' : 'all';
    if (picks.has('lock')) p.locks = 1;
    if (picks.has('belt')) {
      p.belt = 4 + randInt(r, 4);
      p.filled = types - 1;
    }
    if (picks.has('cubby')) p.cubbies = r() < 0.5 ? [2] : [1, 1];
    const lv = pickLevel(p, { baseSeed: seed + attempt, tries: 6, pct, exact: false, minOpt: 10, slack: 0.5 });
    if (lv) {
      const { solution, _groups, ...clean } = lv;
      return clean;
    }
  }
  throw new Error('no solvable mixed level'); // never seen in tests (test/levels.test.mjs)
}
