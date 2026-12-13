// Per-game settings.
export const GAME_ID = 'stack-and-sort'; // namespaces the localStorage fallback (kept from the working title: saves stay)
export const TITLE = 'Can You Sort It?';
export const FONT = '"Space Grotesk", "Avenir Next", "Segoe UI", system-ui, sans-serif'; // bundled, see src/style.css

export const FREE_UNDOS = 5; // per level attempt (restart gives them back; no other refunds, so the count never surprises)
export const AD_UNDOS = 3; // a rewarded ad gives this many more
export const AD_MOVES = 5; // "+5 moves" rewarded ad, once per attempt
export const FREE_HINT_UNTIL = 5; // hints are free up to this level (and once on the daily)
export const HINT_MOVES = 3; // a hint you watch an ad for walks you through this many moves
export const FIRST_AD_LEVEL = 7; // no midgame ads before finishing this level
export const AD_EVERY_WINS = 5; // then one midgame ad every 5-6 wins...
export const AD_MAX_GAP_MS = 8 * 60 * 1000; // ...or after 3+ wins once 8 minutes have passed
export const AD_QUICK_MS = 60 * 1000; // never right after a level that took under a minute
export const AD_MIN_GAP_MS = 4 * 60 * 1000; // ...and never within 4 minutes of the last ad (any kind)
export const DAILY_UNLOCK = 5; // the daily puzzle opens after this level
