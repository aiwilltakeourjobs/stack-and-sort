// Per-game settings.
export const GAME_ID = 'stack-and-sort'; // namespaces the localStorage fallback
export const TITLE = 'Stack & Sort';
export const FONT = '"Space Grotesk", "Avenir Next", "Segoe UI", system-ui, sans-serif'; // bundled, see src/style.css

export const FREE_UNDOS = 3; // per level attempt
export const AD_UNDOS = 3; // a rewarded ad gives this many more
export const AD_MOVES = 5; // "+5 moves" rewarded ad, once per attempt
export const FREE_HINT_UNTIL = 5; // hints are free up to this level (and once on the daily)
export const FIRST_AD_LEVEL = 4; // no midgame ads before finishing this level
export const DAILY_UNLOCK = 5; // the daily puzzle opens after this level
