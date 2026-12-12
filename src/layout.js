// Responsive layout.
//
// The canvas takes the shape of the viewport: its short side is always SHORT game px and
// the long side follows the aspect ratio (clamped), so there is no letterboxing on phones,
// tablets or desktop, in either orientation. A 16:9 landscape screen gets exactly the
// original 1280x720.
//
// Everything that has to stay touchable or readable is sized from `k`, the CSS px per game
// px. tap() and font() turn a CSS size into game px, so a button is >= 44 CSS px and body
// text >= ~14 CSS px whatever the screen. Scenes read `layout` in create() and re-run their
// layout on the game event 'relayout' (resize / rotation).
export const SHORT = 720;
const LONG_MIN = 960, LONG_MAX = 1560;

export const layout = {
  W: 1280, H: 720, portrait: false, k: 1,
  ui: 1, // HUD scale: 1 on desktop, more when the canvas is shown small
  top: 84, bottom: 100, // top bar / bottom bar with the labelled helper buttons
  view: { x: 0, y: 84, w: 1280, h: 536 }, // where the shelves show
  // a touch screen first (phones, tablets): "Tap a square"; mouse: "Click a square"
  touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
};

/** Game size for a CSS viewport of w x h. */
export function sizeFor(w, h) {
  if (!(w > 0 && h > 0)) return { w: 1280, h: 720 };
  const long = (a) => Math.round(Math.min(LONG_MAX, Math.max(LONG_MIN, SHORT * a)));
  return w >= h ? { w: long(w / h), h: SHORT } : { w: SHORT, h: long(h / w) };
}

/** CSS px per game px for the scene's current display size. */
export function kOf(scene) {
  const s = scene.scale;
  return s.displaySize.width / s.width || 1;
}

/** Game px for a touch target of at least `css` CSS px (default 46), never below `base`. */
export const tap = (base, css = 46) => Math.ceil(Math.max(base, css / layout.k));
/** Game px for a font of at least `css` CSS px, never below `base`. */
export const font = (base, css = 14) => Math.ceil(Math.max(base, css / layout.k));

/** Recompute the layout for the scene's current size (call in create() and on 'relayout'). */
export function updateLayout(scene) {
  const W = scene.scale.width, H = scene.scale.height;
  const k = kOf(scene);
  layout.W = W;
  layout.H = H;
  layout.k = k;
  layout.portrait = H > W;
  // HUD scale: 1 on desktop, more when the canvas is shown small (phones), so buttons stay >= 46 CSS px
  layout.ui = Math.min(1.9, Math.max(1, 46 / (56 * k)));
  if (layout.touch && Math.min(W, H) * k >= 700) layout.ui = Math.max(layout.ui, 1.2); // touch tablets
  const u = layout.ui;
  layout.top = Math.round(layout.portrait ? 84 * u + 74 * u : 84 * u); // top bar (portrait: a second row for the moves)
  layout.row1 = Math.round(84 * u);
  layout.bottom = Math.round(layout.portrait ? 168 * u : 100 * u); // labelled helper buttons
  // short landscape screens (phones on their side): the helpers and banners go in a column on
  // the right instead of a bottom bar, so the shelves keep their height
  layout.side = !layout.portrait && H * k < 520 ? Math.round(240 * u) : 0;
  if (layout.side) layout.bottom = 0;
  layout.view = { x: 0, y: layout.top, w: W - layout.side, h: H - layout.top - layout.bottom };
  return layout;
}
