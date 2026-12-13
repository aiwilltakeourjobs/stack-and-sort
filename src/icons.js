// Line icons, drawn for this game (24 x 24, 2.2 px ink strokes). Inline SVG: no files to load.
const P = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  restart: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
  hint: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  soundOn: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
  soundOff: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="m16 9 6 6M22 9l-6 6"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  next: '<path d="M5 12h13M13 6l6 6-6 6"/>',
  grid: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.1-1.6-1.1-2.7 0-1 .8-1.6 1.8-1.6H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="7.5" cy="11" r="1.2"/><circle cx="10.5" cy="7" r="1.2"/><circle cx="15" cy="7.5" r="1.2"/>',
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/>',
  lock: '<rect x="5" y="11" width="14" height="10"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  calendar: '<rect x="4" y="5" width="16" height="15"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  back: '<path d="M19 12H6M11 6l-6 6 6 6"/>',
  ad: '<rect x="3" y="6" width="18" height="12"/><path d="m10 9.5 5 2.5-5 2.5z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17" /><path d="M12 6a6 6 0 0 1 0 12z" fill="currentColor"/>',
  still: '<path d="M4 12h16"/><circle cx="12" cy="12" r="2.5"/>',
};

export const icon = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;

/** A star: filled or outline. */
export const star = (on) => `<svg class="star ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 14.8 8.6l6.5.8-4.8 4.5 1.3 6.5L12 17.2l-5.8 3.2 1.3-6.5L2.7 9.4l6.5-.8z"/></svg>`;
export const stars = (n, of = 3) => Array.from({ length: of }, (_, k) => star(k < n)).join('');

/** The tutorial / hint hand: a pointing finger (my own drawing). */
export const HAND = `<svg viewBox="0 0 60 72" aria-hidden="true"><path d="M22 6c0-3 2.4-5 5-5s5 2 5 5v22l3-.6c2.6-.5 5 1 5.6 3.4l.4-.1c2.6-.5 5 1.1 5.4 3.6l.2-.1c2.6-.3 4.8 1.5 5.1 4l2.3 15c1.3 8.5-4 16.6-12.2 18.7l-4.1 1C29.4 75.4 20 71 16.6 63L7.4 41.5c-1.1-2.6.1-5.6 2.7-6.6 2.2-.9 4.7-.1 6 1.9L22 46z" fill="#fffbf3" stroke="#2b2a33" stroke-width="3" stroke-linejoin="round"/><path d="M32 30v12M40 33v10M49 37v8" stroke="#2b2a33" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>`;
