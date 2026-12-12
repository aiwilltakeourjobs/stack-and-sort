// The level plan: chapters, the new mechanic of each, and the parameters of every level.
// tools/gen-levels.mjs turns this into levels.json. The game imports CHAPTERS for names.
//
// pct: difficulty percentile among the generated candidates (0 easiest .. 1 hardest).
// Within a chapter it is a sawtooth: an easy level to meet the new mechanic, a hard one at
// the 5th and the hardest at the 10th, so the challenge comes early but never in a wall.
export const CHAPTERS = [
  { id: 1, name: 'Tidy Up', mechanic: null, intro: 'Stack matching items. A full stack of one kind gets a ribbon.' },
  { id: 2, name: 'Labels', mechanic: 'tag', intro: 'A labelled shelf only takes the item on its label.' },
  { id: 3, name: 'Mystery Wraps', mechanic: 'hidden', intro: 'Wrapped items show what they are when they reach the top.' },
  { id: 4, name: 'Padlocks', mechanic: 'lock', intro: 'A padlocked shelf opens when you finish a stack of the item on its lock.' },
  { id: 5, name: 'Conveyor', mechanic: 'belt', intro: 'New items arrive on the belt. Take the front one off; nothing goes back on.' },
  { id: 6, name: 'Cubbies', mechanic: 'cubby', intro: 'A cubby parks one or two items. It never counts as a stack.' },
];
export const BONUS_CHAPTER = { id: 7, name: 'Bonus', mechanic: 'mix', intro: 'Every mechanic, mixed. A new shelf every time.' };

const L = (o) => ({ K: 4, empty: 0, tags: 0, locks: 0, cubbies: [], belt: 0, hidden: 'none', ...o });

export const PLAN = [
  // 1 Tidy Up: L1 is hand-made (3 moves), the rest generated
  null,
  L({ K: 3, types: 3, filled: 3, empty: 1, pct: 0.15 }),
  L({ types: 3, filled: 3, empty: 2, pct: 0.4 }),
  L({ types: 4, filled: 4, empty: 2, pct: 0.6 }),
  L({ types: 5, filled: 5, empty: 2, pct: 0.85 }),
  L({ types: 5, filled: 5, empty: 2, pct: 0.3 }),
  L({ types: 5, filled: 5, empty: 2, pct: 0.7 }),
  L({ types: 6, filled: 6, empty: 2, pct: 0.55 }),
  L({ types: 4, filled: 4, empty: 1, pct: 0.4 }),
  L({ types: 6, filled: 6, empty: 2, pct: 0.95 }),
  // 2 Labels
  L({ types: 4, filled: 4, empty: 1, tags: 1, pct: 0.1 }),
  L({ types: 5, filled: 5, empty: 1, tags: 1, pct: 0.4 }),
  L({ types: 5, filled: 5, empty: 1, tags: 2, pct: 0.5 }),
  L({ types: 6, filled: 6, empty: 1, tags: 1, pct: 0.5 }),
  L({ types: 5, filled: 5, empty: 1, tags: 2, pct: 0.9 }),
  L({ types: 6, filled: 6, empty: 2, tags: 1, pct: 0.4 }),
  L({ types: 6, filled: 6, empty: 1, tags: 2, pct: 0.6 }),
  L({ types: 7, filled: 7, empty: 2, tags: 1, pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, tags: 1, pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 1, tags: 2, pct: 0.95 }),
  // 3 Mystery Wraps
  L({ types: 4, filled: 4, empty: 2, hidden: 'some', pct: 0.1 }),
  L({ types: 5, filled: 5, empty: 2, hidden: 'some', pct: 0.4 }),
  L({ types: 5, filled: 5, empty: 2, hidden: 'all', pct: 0.4 }),
  L({ types: 6, filled: 6, empty: 2, hidden: 'some', pct: 0.6 }),
  L({ types: 5, filled: 5, empty: 1, tags: 1, hidden: 'some', pct: 0.8 }),
  L({ types: 6, filled: 6, empty: 2, hidden: 'all', pct: 0.4 }),
  L({ types: 6, filled: 6, empty: 1, tags: 1, hidden: 'all', pct: 0.6 }),
  L({ types: 7, filled: 7, empty: 2, hidden: 'some', pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, tags: 1, hidden: 'all', pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 2, hidden: 'all', pct: 0.95 }),
  // 4 Padlocks
  L({ types: 4, filled: 4, empty: 2, locks: 1, pct: 0.1 }),
  L({ types: 5, filled: 5, empty: 2, locks: 1, pct: 0.4 }),
  L({ types: 5, filled: 5, empty: 1, locks: 2, pct: 0.5 }),
  L({ types: 6, filled: 6, empty: 1, locks: 1, pct: 0.5 }),
  L({ types: 5, filled: 5, empty: 1, tags: 1, locks: 1, pct: 0.85 }),
  L({ types: 6, filled: 6, empty: 1, locks: 2, pct: 0.4 }),
  L({ types: 6, filled: 6, empty: 1, locks: 1, hidden: 'some', pct: 0.6 }),
  L({ types: 7, filled: 7, empty: 1, locks: 2, pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, tags: 1, locks: 1, pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 1, locks: 2, hidden: 'some', pct: 0.95 }),
  // 5 Conveyor
  L({ types: 4, filled: 3, empty: 2, belt: 4, pct: 0.1 }),
  L({ types: 5, filled: 4, empty: 2, belt: 4, pct: 0.4 }),
  L({ types: 5, filled: 4, empty: 2, belt: 6, pct: 0.5 }),
  L({ types: 6, filled: 5, empty: 2, belt: 6, pct: 0.5 }),
  L({ types: 5, filled: 4, empty: 1, belt: 5, tags: 1, pct: 0.85 }),
  L({ types: 6, filled: 5, empty: 2, belt: 8, pct: 0.4 }),
  L({ types: 6, filled: 5, empty: 1, belt: 6, locks: 1, pct: 0.6 }),
  L({ types: 7, filled: 6, empty: 2, belt: 8, pct: 0.6 }),
  L({ types: 6, filled: 5, empty: 1, belt: 7, hidden: 'some', pct: 0.8 }),
  L({ types: 7, filled: 6, empty: 2, belt: 9, locks: 1, pct: 0.95 }),
  // 6 Cubbies
  L({ types: 4, filled: 4, empty: 1, cubbies: [2], pct: 0.1 }),
  L({ types: 5, filled: 5, empty: 1, cubbies: [1, 1], pct: 0.4 }),
  L({ types: 5, filled: 5, empty: 1, cubbies: [2], pct: 0.5 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [1, 2], pct: 0.5 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [1, 1], tags: 1, pct: 0.85 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [2, 2], pct: 0.4 }),
  L({ types: 6, filled: 5, empty: 1, cubbies: [1, 1], belt: 4, pct: 0.6 }),
  L({ types: 7, filled: 7, empty: 1, cubbies: [1, 2], locks: 1, pct: 0.6 }),
  L({ types: 6, filled: 6, empty: 1, cubbies: [1, 1], hidden: 'all', pct: 0.8 }),
  L({ types: 7, filled: 7, empty: 1, cubbies: [2, 1], tags: 1, locks: 1, pct: 0.95 }),
];

/** Slack on the move limit: generous at a chapter's start, tighter towards its end. */
export function slackFor(level) {
  if (level <= 3) return 1.0;
  const idx = (level - 1) % 10;
  return 0.65 - 0.03 * idx;
}

export const chapterOf = (level) => (level <= 60 ? CHAPTERS[Math.floor((level - 1) / 10)] : BONUS_CHAPTER);
