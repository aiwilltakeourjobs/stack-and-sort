// The level plan: chapters, the new mechanic of each, and the parameters of every level.
// tools/gen-levels.mjs turns this into levels.json. The game imports CHAPTERS for names.
//
// pct: difficulty percentile among the generated candidates (0 easiest .. 1 hardest).
// Within a chapter it is a sawtooth: an easy level to meet the new mechanic, a hard one at
// the 5th and the hardest at the 10th, so the challenge comes early but never in a wall.
export const CHAPTERS = [
  { id: 1, from: 1, to: 6, name: 'Tidy Up', mechanic: null, intro: 'A piece goes onto the same kind or an empty spot. A full stack of one kind gets a ribbon.' },
  { id: 2, from: 7, to: 14, name: 'Labels', mechanic: 'tag', intro: 'A labelled shelf only takes its own kind. If other pieces sit on it, clear them off first.' },
  { id: 3, from: 15, to: 22, name: 'Mystery Wraps', mechanic: 'hidden', intro: 'Wrapped pieces show what they are when they reach the top.' },
  { id: 4, from: 23, to: 30, name: 'Padlocks', mechanic: 'lock', intro: 'A padlocked shelf opens when you finish a stack of the kind on its lock.' },
  { id: 5, from: 31, to: 38, name: 'Conveyor', mechanic: 'belt', intro: 'New pieces arrive on the belt. Take the front one off; nothing goes back on.' },
  { id: 6, from: 39, to: 46, name: 'Cubbies', mechanic: 'cubby', intro: 'Cubbies are the small slots trimmed in yellow. Park one or two pieces there; they never count as a stack.' },
  { id: 7, from: 47, to: 60, name: 'Workshop', mechanic: 'mix', intro: 'Everything you have learned, together. Plan a few moves ahead.' },
];
export const BONUS_CHAPTER = { id: 8, from: 61, to: Infinity, name: 'Bonus', mechanic: 'mix', intro: 'Every mechanic, mixed. A new shelf every time.' };

// empty: free plain shelves. tags: labelled EMPTY shelves (they replace free shelves, so a
// label never adds room). tagFilled: labels on shelves that start full of other pieces, which
// must be cleared first. locks / cubbies / belt add spots.
const L = (o) => ({ K: 4, empty: 0, tags: 0, tagFilled: 0, locks: 0, cubbies: [], belt: 0, hidden: 'none', ...o });

export const PLAN = [
  // 1 Tidy Up (1-6): L1 is hand-made (3 moves); the climb starts at once
  null,
  L({ K: 3, types: 3, filled: 3, empty: 1, pct: 0.3 }),
  L({ K: 3, types: 4, filled: 4, empty: 2, pct: 0.5 }),
  L({ types: 4, filled: 4, empty: 1, pct: 0.4 }),
  L({ types: 5, filled: 5, empty: 2, pct: 0.75 }),
  L({ types: 5, filled: 5, empty: 1, pct: 0.9 }),
  // 2 Labels (7-14): the first twist at level 7
  L({ types: 4, filled: 4, empty: 1, tagFilled: 1, pct: 0.3 }),
  L({ types: 5, filled: 5, empty: 2, tagFilled: 1, pct: 0.45 }),
  L({ types: 5, filled: 5, empty: 2, tags: 1, pct: 0.55 }),
  L({ types: 5, filled: 5, empty: 1, tagFilled: 1, pct: 0.65 }),
  L({ types: 6, filled: 6, empty: 2, tagFilled: 2, pct: 0.55 }),
  L({ types: 6, filled: 6, empty: 2, tags: 1, tagFilled: 1, pct: 0.7 }),
  L({ types: 6, filled: 6, empty: 1, tagFilled: 1, pct: 0.75 }),
  L({ types: 6, filled: 6, empty: 2, tagFilled: 2, pct: 0.95 }),
  // 3 Mystery Wraps (15-22)
  L({ types: 4, filled: 4, empty: 1, hidden: 'some', pct: 0.3 }),
  L({ types: 5, filled: 5, empty: 1, hidden: 'some', pct: 0.45 }),
  L({ types: 5, filled: 5, empty: 2, hidden: 'all', pct: 0.55 }),
  L({ types: 5, filled: 5, empty: 2, tagFilled: 1, hidden: 'some', pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 2, hidden: 'all', pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, hidden: 'some', pct: 0.75 }),
  L({ types: 6, filled: 6, empty: 2, tagFilled: 1, hidden: 'all', pct: 0.75 }),
  L({ types: 7, filled: 7, empty: 2, hidden: 'all', pct: 0.95 }),
  // 4 Padlocks (23-30)
  L({ types: 4, filled: 4, empty: 1, locks: 1, pct: 0.3 }),
  L({ types: 5, filled: 5, empty: 1, locks: 1, pct: 0.45 }),
  L({ types: 5, filled: 5, empty: 1, locks: 2, pct: 0.55 }),
  L({ types: 6, filled: 6, empty: 1, locks: 1, hidden: 'some', pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, locks: 1, tagFilled: 1, pct: 0.65 }),
  L({ types: 6, filled: 6, empty: 1, locks: 2, pct: 0.75 }),
  L({ types: 7, filled: 7, empty: 1, locks: 2, pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 1, locks: 2, hidden: 'some', pct: 0.95 }),
  // 5 Conveyor (31-38)
  L({ types: 4, filled: 3, empty: 2, belt: 4, pct: 0.3 }),
  L({ types: 5, filled: 4, empty: 1, belt: 4, pct: 0.45 }),
  L({ types: 5, filled: 4, empty: 2, belt: 6, pct: 0.55 }),
  L({ types: 6, filled: 5, empty: 1, belt: 5, pct: 0.6 }),
  L({ types: 5, filled: 4, empty: 1, belt: 5, tagFilled: 1, pct: 0.65 }),
  L({ types: 6, filled: 5, empty: 1, belt: 6, locks: 1, pct: 0.75 }),
  L({ types: 6, filled: 5, empty: 1, belt: 7, hidden: 'some', pct: 0.8 }),
  L({ types: 7, filled: 6, empty: 1, belt: 8, locks: 1, pct: 0.95 }),
  // 6 Cubbies (39-46)
  L({ types: 5, filled: 5, empty: 1, cubbies: [1], pct: 0.3 }),
  L({ types: 5, filled: 5, empty: 1, cubbies: [1, 1], pct: 0.45 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [2], pct: 0.55 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [1], tagFilled: 1, pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [1, 1], locks: 1, pct: 0.65 }),
  L({ types: 6, filled: 5, empty: 1, cubbies: [1], belt: 5, pct: 0.75 }),
  L({ types: 7, filled: 7, empty: 1, cubbies: [1, 2], hidden: 'some', pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 1, cubbies: [2], locks: 1, tagFilled: 1, pct: 0.95 }),
  // 7 Workshop (47-60): everything mixed, a sawtooth with breathers
  L({ types: 6, filled: 6, empty: 1, tagFilled: 1, hidden: 'some', pct: 0.5 }),
  L({ types: 6, filled: 6, empty: 1, locks: 1, cubbies: [1], pct: 0.6 }),
  L({ types: 6, filled: 5, empty: 1, belt: 6, tagFilled: 1, pct: 0.65 }),
  L({ types: 7, filled: 7, empty: 1, locks: 1, hidden: 'all', pct: 0.75 }),
  L({ types: 6, filled: 6, empty: 2, cubbies: [1, 1], hidden: 'some', pct: 0.55 }),
  L({ types: 7, filled: 6, empty: 1, belt: 7, cubbies: [1], pct: 0.75 }),
  L({ types: 7, filled: 7, empty: 2, locks: 1, tagFilled: 2, pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 2, tagFilled: 1, hidden: 'all', pct: 0.6 }),
  L({ types: 7, filled: 6, empty: 1, belt: 6, locks: 1, hidden: 'some', pct: 0.85 }),
  L({ types: 7, filled: 7, empty: 1, cubbies: [2], locks: 1, tagFilled: 1, pct: 0.85 }),
  L({ types: 8, filled: 8, empty: 2, hidden: 'all', pct: 0.8 }),
  L({ types: 8, filled: 7, empty: 1, belt: 6, locks: 1, pct: 0.9 }),
  L({ types: 8, filled: 8, empty: 1, locks: 1, tagFilled: 1, hidden: 'some', pct: 0.9 }),
  L({ types: 8, filled: 8, empty: 2, cubbies: [1], locks: 2, tagFilled: 1, hidden: 'all', pct: 0.95 }),
];

export const chapterOf = (level) => CHAPTERS.find((c) => level >= c.from && level <= c.to) || BONUS_CHAPTER;

/**
 * Slack on the move limit (extra moves over the fewest, as a fraction). Generous for the very
 * first levels, then tight from early on: about +40% at a chapter's start, down to about +18%
 * at its end (never under 3 spare moves; see limitsFor).
 */
export function slackFor(level) {
  if (level === 1) return 1.0;
  if (level === 2) return 0.7;
  if (level === 3) return 0.55;
  const ch = chapterOf(level);
  const t = (level - ch.from) / Math.max(1, ch.to - ch.from);
  return 0.4 - 0.22 * t;
}
