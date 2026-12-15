// Save schema v1 (docs/DESIGN.md §8), with no SDK import so tests run it in Node.
// stars: one character per main level, '0'-'3'. Unlocks (themes, next level) are derived
// from it, never stored, so they can't get out of sync.
export const SAVE_VERSION = 1;
export const MAIN = 60;

export function fresh() {
  return {
    v: SAVE_VERSION,
    stars: '', // main levels 1-60
    bonus: 0, // highest bonus level finished (61+)
    daily: { last: '', streak: 0, best: 0, stars: {} }, // stars: { 'YYYY-MM-DD': n }, last 30 days kept
    theme: 'clay',
    settings: { sfx: true, music: true },
    seenIntro: 0, // highest chapter whose intro card was shown
    seenDaily: [], // chapters whose mechanic was introduced by a daily puzzle
    taught: 0, // times the "only part of the run fit" tip was shown
    lessons: [], // one-line lessons already given ('lock', 'label')
    a11y: { cb: false, contrast: false, still: false }, // colour-blind labels, high contrast, reduced motion
    run: null, // the level in progress: { id, moves: [[i, j], ...], undos, undone, extra, hints }
  };
}

const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

/** Take anything (old version, corrupt data, null) and return a valid save. */
export function sanitize(raw) {
  const s = fresh();
  if (!isObj(raw)) return s;
  if (typeof raw.stars === 'string') s.stars = raw.stars.replace(/[^0-3]/g, '0').slice(0, MAIN);
  if (Number.isInteger(raw.bonus) && raw.bonus >= 0) s.bonus = raw.bonus;
  if (isObj(raw.daily)) {
    const d = raw.daily;
    if (typeof d.last === 'string') s.daily.last = d.last;
    if (Number.isInteger(d.streak) && d.streak >= 0) s.daily.streak = d.streak;
    if (Number.isInteger(d.best) && d.best >= 0) s.daily.best = d.best;
    if (isObj(d.stars)) {
      const keys = Object.keys(d.stars).filter((k) => /^\d{4}-\d\d-\d\d$/.test(k)).sort().slice(-30);
      for (const k of keys) if ([1, 2, 3].includes(d.stars[k])) s.daily.stars[k] = d.stars[k];
    }
  }
  if (typeof raw.theme === 'string') s.theme = raw.theme;
  if (isObj(raw.settings)) {
    if (typeof raw.settings.sfx === 'boolean') s.settings.sfx = raw.settings.sfx;
    if (typeof raw.settings.music === 'boolean') s.settings.music = raw.settings.music;
  }
  if (Number.isInteger(raw.seenIntro)) s.seenIntro = raw.seenIntro;
  if (Array.isArray(raw.seenDaily)) s.seenDaily = raw.seenDaily.filter(Number.isInteger).slice(0, 10);
  if (Number.isInteger(raw.taught)) s.taught = raw.taught;
  if (Array.isArray(raw.lessons)) s.lessons = raw.lessons.filter((x) => typeof x === 'string' && x.length < 20).slice(0, 20);
  if (isObj(raw.a11y)) for (const k of ['cb', 'contrast', 'still']) if (typeof raw.a11y[k] === 'boolean') s.a11y[k] = raw.a11y[k];
  if (isObj(raw.run) && typeof raw.run.id === 'string' && Array.isArray(raw.run.moves)) {
    const moves = raw.run.moves.filter((m) => Array.isArray(m) && m.length === 2 && m.every(Number.isInteger));
    s.run = {
      id: raw.run.id,
      moves,
      undos: Number.isInteger(raw.run.undos) ? raw.run.undos : 3,
      undone: Number.isInteger(raw.run.undone) && raw.run.undone >= 0 ? raw.run.undone : 0, // taken-back moves: they count for stars
      extra: Number.isInteger(raw.run.extra) ? raw.run.extra : 0,
      hints: Number.isInteger(raw.run.hints) ? raw.run.hints : 0,
      ad: raw.run.ad === true, // extra moves already bought this attempt
      credit: Number.isInteger(raw.run.credit) && raw.run.credit >= 0 ? Math.min(raw.run.credit, 3) : 0, // paid hints with nothing to show, kept
      helped: raw.run.helped === true, // a hint was shown: 2 stars at most
      peeked: raw.run.peeked === true, // a wrap-opening move was undone: 2 stars at most
      // a wrapped level's kind order for this attempt
      perm: Array.isArray(raw.run.perm) && raw.run.perm.every(Number.isInteger) && new Set(raw.run.perm).size === raw.run.perm.length ? raw.run.perm : null,
      // wraps opened so far (an undo never closes them again): 0/1 per item, per spot
      hid: Array.isArray(raw.run.hid) && raw.run.hid.every((h) => Array.isArray(h) && h.every((x) => x === 0 || x === 1)) ? raw.run.hid : null,
    };
  }
  return s;
}

export const migrate = (raw) => sanitize(raw);

// ---- derived values ----------------------------------------------------------------
export const starsOf = (s, level) => +(s.stars[level - 1] || 0);
export const totalStars = (s) => [...s.stars].reduce((a, c) => a + +c, 0);
export const levelsDone = (s) => [...s.stars].filter((c) => c !== '0').length;

/** The next main level to play: the first without stars (or 61+ once all are done). */
export function nextLevel(s) {
  for (let n = 1; n <= MAIN; n++) if (starsOf(s, n) === 0) return n;
  return MAIN + 1 + s.bonus;
}
/** A level can be opened once the one before it has a star (bonus: in order). */
export function isOpen(s, level) {
  if (level <= 1) return true;
  if (level <= MAIN) return starsOf(s, level - 1) > 0;
  return levelsDone(s) >= MAIN && level <= MAIN + 1 + s.bonus;
}

export function setStars(s, level, n) {
  if (level > MAIN) {
    s.bonus = Math.max(s.bonus, level - MAIN);
    return;
  }
  const arr = s.stars.padEnd(level, '0').split('');
  arr[level - 1] = String(Math.max(+arr[level - 1], n));
  s.stars = arr.join('');
}

/** Record a finished daily puzzle; the streak counts consecutive UTC days. */
export function recordDaily(s, key, stars) {
  const d = s.daily;
  const prev = d.stars[key] || 0;
  if (stars > prev) d.stars[key] = stars;
  if (d.last !== key) {
    const yesterday = new Date(Date.parse(key + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
    d.streak = d.last === yesterday ? d.streak + 1 : 1;
    d.last = key;
    d.best = Math.max(d.best, d.streak);
  }
  const keys = Object.keys(d.stars).sort();
  while (keys.length > 30) delete d.stars[keys.shift()];
}

/** Streak as shown today: it is broken if the last daily was before yesterday. */
export function liveStreak(s, today) {
  const d = s.daily;
  if (!d.last) return 0;
  const yesterday = new Date(Date.parse(today + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  return d.last === today || d.last === yesterday ? d.streak : 0;
}
