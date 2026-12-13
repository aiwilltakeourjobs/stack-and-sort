// The level plan: chapters, the new mechanic of each, and the parameters of every level.
// tools/gen-levels.mjs turns this into levels-data.js. The game imports CHAPTERS for names.
//
// Every level has a target `stuck` score (generator.js stuckScore: how many dead ends a careful
// player meets on the way, on average) and a range for the fewest moves `opt`. The generator
// deals many candidates and keeps the one nearest the target, so the curve climbs smoothly:
// each chapter starts gently with its new mechanic and ends a notch harder than the last one
// did, and the early chapters stay short (about 15 moves or fewer, a one-coffee game). The
// really brutal deals are left to the optional bonus levels after 60.
export const CHAPTERS = [
  { id: 1, from: 1, to: 6, name: 'Tidy Up', mechanic: null, intro: 'A piece goes onto the same kind or an empty spot. A full stack of one kind gets a ribbon.' },
  { id: 2, from: 7, to: 14, name: 'Labels', mechanic: 'tag', intro: 'A label is a goal: that kind must finish on its labelled shelf, and nothing else goes there.' },
  { id: 3, from: 15, to: 22, name: 'Mystery Wraps', mechanic: 'hidden', intro: 'Wrapped pieces show what they are when they reach the top.' },
  { id: 4, from: 23, to: 30, name: 'Padlocks', mechanic: 'lock', intro: 'A padlocked shelf opens when you finish a stack of the kind on its lock.' },
  { id: 5, from: 31, to: 38, name: 'Conveyor', mechanic: 'belt', intro: 'New pieces arrive on the belt. Take from the front (same kinds side by side come off together); nothing goes back on.' },
  { id: 6, from: 39, to: 46, name: 'Cubbies', mechanic: 'cubby', intro: 'Cubbies are the small slots trimmed in yellow. Park one or two matching pieces there; they never count as a stack.' },
  { id: 7, from: 47, to: 60, name: 'Workshop', mechanic: 'mix', intro: 'Everything you have learned, together. Plan a few moves ahead.' },
];
export const BONUS_CHAPTER = { id: 8, from: 61, to: Infinity, name: 'Bonus', mechanic: 'mix', intro: 'Every mechanic, mixed. A new shelf every time.' };

// empty: free plain shelves. tags: labelled EMPTY shelves (they replace free shelves, so a
// label never adds room). tagFilled: labels on shelves that start full of other pieces, which
// must be cleared first. locks / cubbies / belt add spots.
// stuck: target stuck score. opt: [fewest, most] for the fewest-moves count. Lock levels must
// need their padlocks (generator.js locksNeeded), except with cubbies, whose spare slot always
// gives the room back.
const L = (o) => ({ K: 4, empty: 2, tags: 0, tagFilled: 0, locks: 0, cubbies: [], belt: 0, hidden: 'none', ...o });

export const PLAN = [
  // 1 Tidy Up (1-6): L1 is hand-made (3 moves)
  null,
  L({ K: 3, types: 3, filled: 3, empty: 1, stuck: 0.2, opt: [5, 8] }),
  L({ K: 3, types: 4, filled: 4, stuck: 0.4, opt: [7, 10] }),
  L({ types: 4, filled: 4, stuck: 0.6, opt: [8, 11] }),
  L({ types: 5, filled: 5, stuck: 0.9, opt: [10, 13] }),
  L({ types: 5, filled: 5, stuck: 1.2, opt: [11, 14] }),
  // 2 Labels (7-14)
  L({ types: 4, filled: 4, tagFilled: 1, stuck: 0.5, opt: [9, 13] }),
  L({ types: 5, filled: 5, tags: 1, stuck: 0.7, opt: [10, 14] }),
  L({ types: 5, filled: 5, tagFilled: 1, stuck: 0.9, opt: [10, 14] }),
  L({ types: 5, filled: 5, tags: 1, tagFilled: 1, stuck: 1.1, opt: [11, 15] }),
  L({ types: 5, filled: 5, tagFilled: 2, stuck: 1.0, opt: [11, 15] }),
  L({ types: 6, filled: 6, tagFilled: 1, stuck: 1.4, opt: [13, 17] }),
  L({ types: 6, filled: 6, tags: 1, tagFilled: 1, stuck: 1.7, opt: [13, 17] }),
  L({ types: 6, filled: 6, tagFilled: 2, stuck: 2.0, opt: [14, 18] }),
  // 3 Mystery Wraps (15-22): what you can't see is part of the difficulty, so lower targets
  L({ types: 4, filled: 4, hidden: 'some', stuck: 0.6, opt: [10, 14] }),
  L({ types: 5, filled: 5, hidden: 'some', stuck: 0.9, opt: [12, 16] }),
  L({ types: 5, filled: 5, hidden: 'all', stuck: 1.1, opt: [12, 16] }),
  L({ types: 5, filled: 5, tagFilled: 1, hidden: 'some', stuck: 1.3, opt: [13, 17] }),
  L({ types: 6, filled: 6, hidden: 'some', stuck: 1.4, opt: [14, 18] }),
  L({ types: 6, filled: 6, hidden: 'all', stuck: 1.6, opt: [14, 18] }),
  L({ types: 6, filled: 6, tagFilled: 1, hidden: 'some', stuck: 1.8, opt: [15, 19] }),
  L({ types: 6, filled: 6, hidden: 'all', stuck: 2.0, opt: [15, 19] }),
  // 4 Padlocks (23-30): one free shelf, and the generator keeps only deals that need every lock
  L({ empty: 1, types: 5, filled: 5, locks: 1, stuck: 0.8, opt: [10, 14] }),
  L({ empty: 1, types: 5, filled: 5, locks: 1, stuck: 1.1, opt: [11, 15] }),
  L({ empty: 1, types: 5, filled: 5, locks: 2, stuck: 1.3, opt: [12, 16] }),
  L({ empty: 1, types: 5, filled: 5, locks: 1, hidden: 'some', stuck: 1.4, opt: [12, 16] }),
  L({ empty: 1, types: 6, filled: 6, locks: 1, tagFilled: 1, stuck: 1.6, opt: [13, 17] }),
  L({ empty: 1, types: 6, filled: 6, locks: 2, stuck: 1.8, opt: [14, 18] }),
  L({ empty: 1, types: 6, filled: 6, locks: 2, hidden: 'some', stuck: 1.9, opt: [14, 18] }),
  L({ empty: 1, types: 6, filled: 6, locks: 2, stuck: 2.2, opt: [15, 19] }),
  // 5 Conveyor (31-38)
  L({ types: 4, filled: 3, belt: 4, stuck: 0.8, opt: [9, 13] }),
  L({ types: 5, filled: 4, belt: 4, stuck: 1.1, opt: [11, 15] }),
  L({ types: 5, filled: 4, belt: 6, stuck: 1.3, opt: [12, 16] }),
  L({ types: 6, filled: 5, belt: 5, stuck: 1.5, opt: [13, 17] }),
  L({ types: 5, filled: 4, belt: 5, tagFilled: 1, stuck: 1.5, opt: [13, 17] }),
  L({ empty: 1, types: 6, filled: 5, belt: 6, locks: 1, stuck: 1.8, opt: [14, 18] }),
  L({ types: 6, filled: 5, belt: 7, hidden: 'some', stuck: 1.8, opt: [14, 19] }),
  L({ empty: 1, types: 7, filled: 6, belt: 8, locks: 1, stuck: 2.3, opt: [15, 20] }),
  // 6 Cubbies (39-46)
  L({ types: 5, filled: 5, empty: 1, cubbies: [1], stuck: 0.9, opt: [12, 16] }),
  L({ types: 5, filled: 5, empty: 1, cubbies: [1, 1], stuck: 1.1, opt: [12, 16] }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [2], stuck: 1.3, opt: [13, 17] }),
  L({ types: 6, filled: 6, cubbies: [1], tagFilled: 1, stuck: 1.5, opt: [14, 18] }),
  L({ empty: 1, types: 6, filled: 6, cubbies: [1], locks: 1, stuck: 1.7, opt: [14, 19] }),
  L({ types: 6, filled: 5, cubbies: [1], belt: 5, stuck: 1.8, opt: [14, 19] }),
  L({ types: 7, filled: 7, empty: 1, cubbies: [1, 2], hidden: 'some', stuck: 1.9, opt: [15, 20] }),
  L({ empty: 1, types: 6, filled: 6, cubbies: [1], locks: 1, tagFilled: 1, stuck: 2.3, opt: [15, 21] }),
  // 7 Workshop (47-60): everything mixed, a gentle sawtooth with breathers
  L({ types: 6, filled: 6, tagFilled: 1, hidden: 'some', stuck: 1.5, opt: [14, 19] }),
  L({ empty: 1, types: 6, filled: 6, locks: 1, cubbies: [1], stuck: 1.7, opt: [14, 20] }),
  L({ types: 6, filled: 5, belt: 6, tagFilled: 1, stuck: 1.9, opt: [15, 20] }),
  L({ empty: 1, types: 7, filled: 7, locks: 1, hidden: 'all', stuck: 1.9, opt: [16, 22] }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [1, 1], hidden: 'some', stuck: 1.6, opt: [15, 20] }),
  L({ types: 7, filled: 6, belt: 7, cubbies: [1], stuck: 2.1, opt: [16, 22] }),
  L({ empty: 1, types: 7, filled: 7, locks: 1, tagFilled: 1, stuck: 2.3, opt: [17, 23] }),
  L({ types: 7, filled: 7, tagFilled: 1, hidden: 'all', stuck: 2.0, opt: [16, 22] }),
  L({ empty: 1, types: 7, filled: 6, belt: 6, locks: 1, hidden: 'some', stuck: 2.4, opt: [17, 23] }),
  L({ empty: 1, types: 7, filled: 7, cubbies: [2], locks: 1, tagFilled: 1, stuck: 2.5, opt: [17, 23] }),
  L({ types: 8, filled: 8, hidden: 'all', stuck: 2.3, opt: [18, 24] }),
  L({ empty: 1, types: 7, filled: 6, belt: 6, locks: 1, stuck: 2.6, opt: [17, 24] }),
  L({ empty: 1, types: 7, filled: 7, locks: 1, tagFilled: 1, hidden: 'some', stuck: 2.7, opt: [18, 25] }),
  L({ empty: 1, types: 8, filled: 8, cubbies: [1], locks: 2, tagFilled: 1, hidden: 'all', stuck: 2.9, opt: [19, 26] }),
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
