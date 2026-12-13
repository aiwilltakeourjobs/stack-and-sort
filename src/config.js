// Per-game settings.
export const GAME_ID = 'stack-and-sort'; // namespaces the localStorage fallback
export const TITLE = 'Stack & Sort';
export const FONT = '"Space Grotesk", "Avenir Next", "Segoe UI", system-ui, sans-serif'; // bundled, see src/style.css

export const FREE_UNDOS = 5; // per level attempt
export const MAX_UNDOS = 9; // finished stacks give undos back, up to this
export const AD_UNDOS = 3; // a rewarded ad gives this many more
export const AD_MOVES = 5; // "+5 moves" rewarded ad, once per attempt
export const FREE_HINT_UNTIL = 5; // hints are free up to this level (and once on the daily)
export const HINT_MOVES = 3; // a hint you watch an ad for walks you through this many moves
export const FIRST_AD_LEVEL = 7; // no midgame ads before finishing this level
export const AD_EVERY_WINS = 4; // then at most one midgame ad every this many wins...
export const AD_MIN_GAP_MS = 3 * 60 * 1000; // ...and never within 3 minutes of the last ad (any kind)
export const DAILY_UNLOCK = 5; // the daily puzzle opens after this level
