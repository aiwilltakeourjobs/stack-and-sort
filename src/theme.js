// Code-drawn art: item kinds (colour + emblem), the six shelf themes, and UI textures.
// Everything is baked into textures once at start-up (and again when the theme changes),
// so nothing here is third-party.
import { getSave } from './save.js';

/** Item kinds: each has a colour AND an emblem, so the game works without colour vision. */
export const KINDS = [
  { name: 'heart', color: 0xe5484d, dark: 0xb3262c },
  { name: 'sun', color: 0xf08c2e, dark: 0xc0661a },
  { name: 'star', color: 0xf2c230, dark: 0xc79a10 },
  { name: 'leaf', color: 0x3fa45b, dark: 0x267a3f },
  { name: 'drop', color: 0x1fb5b0, dark: 0x0f8783 },
  { name: 'moon', color: 0x3b7ddd, dark: 0x2257a8 },
  { name: 'diamond', color: 0x8e5bd6, dark: 0x6638a8 },
  { name: 'flower', color: 0xe86aa8, dark: 0xb83f7c },
];

/** Shelf themes, unlocked by total stars. item: how an item is drawn. */
export const THEMES = [
  { id: 'bookshop', name: 'Bookshop', stars: 0, item: 'book', wall: 0xf3e6cf, wall2: 0xead9bb, wood: 0x9b6a43, woodDark: 0x6f4527, back: 0x5a3a24, floor: 0x7c5236, ribbon: 0xd4a017, ink: '#4a3322' },
  { id: 'bakery', name: 'Bakery', stars: 25, item: 'macaron', wall: 0xfbe3e4, wall2: 0xf6d2d5, wood: 0xf4efe8, woodDark: 0xcfc3b4, back: 0xc98f96, floor: 0xb7898d, ribbon: 0x5fb3a8, ink: '#6b3a43' },
  { id: 'toybox', name: 'Toy Box', stars: 60, item: 'block', wall: 0xdcecf7, wall2: 0xcde2f1, wood: 0xe2b778, woodDark: 0xb98a4b, back: 0x5c7fa3, floor: 0x8f6c44, ribbon: 0xe5484d, ink: '#2f4a66' },
  { id: 'teahouse', name: 'Tea House', stars: 100, item: 'bowl', wall: 0xe3ead6, wall2: 0xd6dfc6, wood: 0x6e4b33, woodDark: 0x4b301f, back: 0x3e3a2c, floor: 0x5a4030, ribbon: 0xc9463d, ink: '#3c4a2c' },
  { id: 'laundry', name: 'Laundry', stars: 140, item: 'towel', wall: 0xe8e4f4, wall2: 0xdcd6ee, wood: 0xfafafa, woodDark: 0xc9c4d8, back: 0x9d94bd, floor: 0xa39cb8, ribbon: 0x3b7ddd, ink: '#45405e' },
  { id: 'gems', name: 'Gem Vault', stars: 170, item: 'gem', wall: 0x2b3150, wall2: 0x252a46, wood: 0x8b93a8, woodDark: 0x5c6378, back: 0x161a2e, floor: 0x1d2138, ribbon: 0xf2c230, ink: '#e7e9f5' },
];

export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];
export const currentTheme = () => themeById(getSave().theme);

/** Item texture size (game px). Items are drawn at this size and scaled by the layout. */
export const IW = 176;
export const IH = 62;

function bake(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

const poly = (g, pts) => g.fillPoints(pts.map(([x, y]) => ({ x, y })), true);
const lighten = (c, k) => {
  const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255;
  const f = (v) => Math.round(v + (255 - v) * k);
  return (f(r) << 16) | (f(gg) << 8) | f(b);
};
const darken = (c, k) => {
  const r = (c >> 16) & 255, gg = (c >> 8) & 255, b = c & 255;
  const f = (v) => Math.round(v * (1 - k));
  return (f(r) << 16) | (f(gg) << 8) | f(b);
};
export { lighten, darken };

/** Draw emblem `name` in colour `col`, centred at (cx, cy), about `s` px across. bg: badge colour (for the moon's cut). */
export function drawEmblem(g, name, cx, cy, s, col, bg = 0xffffff) {
  const r = s / 2;
  g.fillStyle(col, 1);
  switch (name) {
    case 'heart': {
      g.fillCircle(cx - r * 0.42, cy - r * 0.25, r * 0.5);
      g.fillCircle(cx + r * 0.42, cy - r * 0.25, r * 0.5);
      poly(g, [[cx - r * 0.9, cy - r * 0.08], [cx + r * 0.9, cy - r * 0.08], [cx, cy + r * 0.88]]);
      break;
    }
    case 'sun': {
      g.fillCircle(cx, cy, r * 0.5);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, c = Math.cos(a), sn = Math.sin(a);
        const w = r * 0.16;
        poly(g, [
          [cx + c * r * 0.66 - sn * w, cy + sn * r * 0.66 + c * w],
          [cx + c * r * 0.98, cy + sn * r * 0.98],
          [cx + c * r * 0.66 + sn * w, cy + sn * r * 0.66 - c * w],
        ]);
      }
      break;
    }
    case 'star': {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.42 : r, a = -Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([cx + rr * Math.cos(a), cy + 0.06 * r + rr * Math.sin(a)]);
      }
      poly(g, pts);
      break;
    }
    case 'leaf': {
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const t = (i / 16) * Math.PI;
        pts.push([Math.cos(t) * r, Math.sin(t) * r * 0.55]);
      }
      for (let i = 0; i <= 16; i++) {
        const t = (i / 16) * Math.PI;
        pts.push([-Math.cos(t) * r, -Math.sin(t) * r * 0.55]);
      }
      const a = -Math.PI / 4;
      poly(g, pts.map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]));
      g.lineStyle(Math.max(2, r * 0.1), bg, 0.9);
      g.lineBetween(cx - r * 0.55, cy + r * 0.55, cx + r * 0.5, cy - r * 0.5);
      break;
    }
    case 'drop': {
      g.fillCircle(cx, cy + r * 0.28, r * 0.6);
      poly(g, [[cx - r * 0.55, cy + r * 0.05], [cx, cy - r], [cx + r * 0.55, cy + r * 0.05]]);
      break;
    }
    case 'moon': {
      g.fillCircle(cx, cy, r * 0.82);
      g.fillStyle(bg, 1);
      g.fillCircle(cx + r * 0.42, cy - r * 0.3, r * 0.68);
      break;
    }
    case 'diamond': {
      poly(g, [[cx, cy - r], [cx + r * 0.72, cy], [cx, cy + r], [cx - r * 0.72, cy]]);
      break;
    }
    case 'flower': {
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        g.fillCircle(cx + Math.cos(a) * r * 0.5, cy + Math.sin(a) * r * 0.5, r * 0.36);
      }
      g.fillStyle(bg, 1);
      g.fillCircle(cx, cy, r * 0.24);
      break;
    }
  }
}

/** A white badge with the kind's emblem (item faces, labels, padlocks, legends). */
function badge(g, kind, cx, cy, d) {
  g.fillStyle(0x000000, 0.18);
  g.fillCircle(cx, cy + 2, d / 2);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(cx, cy, d / 2);
  drawEmblem(g, kind.name, cx, cy, d * 0.66, kind.color);
}

function drawItem(g, style, kind) {
  const c = kind.color, dk = kind.dark, lt = lighten(c, 0.35);
  const W = IW, H = IH;
  const bd = H * 0.62; // badge diameter
  switch (style) {
    case 'book': {
      g.fillStyle(darken(dk, 0.2), 1);
      g.fillRoundedRect(4, 6, W - 8, H - 8, 7);
      g.fillStyle(c, 1);
      g.fillRoundedRect(4, 3, W - 8, H - 9, 7);
      // pages peeking out at the right end
      g.fillStyle(0xfdf6e3, 1);
      g.fillRect(W - 14, 9, 8, H - 20);
      g.fillStyle(0xe6dcc3, 1);
      for (let y = 12; y < H - 12; y += 4) g.fillRect(W - 14, y, 8, 1);
      // gold bands on the spine
      g.fillStyle(0xf4d27a, 1);
      g.fillRect(22, 3, 6, H - 9);
      g.fillRect(W - 40, 3, 6, H - 9);
      g.fillStyle(lt, 0.55);
      g.fillRoundedRect(8, 6, W - 30, 7, 3);
      badge(g, kind, W / 2 - 4, H / 2 - 2, bd);
      break;
    }
    case 'macaron': {
      g.fillStyle(darken(c, 0.1), 1);
      g.fillRoundedRect(10, H * 0.55, W - 20, H * 0.4, { tl: 6, tr: 6, bl: 22, br: 22 });
      g.fillStyle(0xfff7e8, 1);
      g.fillRoundedRect(14, H * 0.42, W - 28, H * 0.2, 6);
      g.fillStyle(c, 1);
      g.fillRoundedRect(8, 4, W - 16, H * 0.44, { tl: 26, tr: 26, bl: 6, br: 6 });
      g.fillStyle(lt, 0.7);
      g.fillRoundedRect(26, 9, W - 70, 6, 3);
      // the frilly "feet"
      g.fillStyle(darken(c, 0.18), 1);
      for (let x = 14; x < W - 14; x += 10) g.fillCircle(x, H * 0.44, 3);
      badge(g, kind, W / 2, H / 2 - 1, bd);
      break;
    }
    case 'block': {
      g.fillStyle(dk, 1);
      g.fillRoundedRect(4, 4, W - 8, H - 6, 6);
      g.fillStyle(c, 1);
      g.fillRoundedRect(4, 2, W - 8, H - 10, 6);
      g.fillStyle(lt, 0.8);
      g.fillRect(8, 5, W - 16, 4);
      g.fillStyle(darken(c, 0.08), 1);
      for (const x of [28, 52, W - 54, W - 30]) g.fillRect(x, 10, 2, H - 22);
      badge(g, kind, W / 2, H / 2 - 3, bd);
      break;
    }
    case 'bowl': {
      g.fillStyle(dk, 1);
      poly(g, [[6, 10], [W - 6, 10], [W - 30, H - 6], [30, H - 6]]);
      g.fillStyle(c, 1);
      poly(g, [[6, 6], [W - 6, 6], [W - 32, H - 10], [32, H - 10]]);
      g.fillStyle(0xf8f1e2, 1);
      g.fillRoundedRect(4, 2, W - 8, 8, 4);
      g.fillStyle(darken(dk, 0.25), 1);
      g.fillRoundedRect(W / 2 - 30, H - 8, 60, 6, 3);
      g.fillStyle(lt, 0.45);
      poly(g, [[18, 12], [34, 12], [44, H - 14], [36, H - 14]]);
      badge(g, kind, W / 2, H / 2 - 1, bd);
      break;
    }
    case 'towel': {
      g.fillStyle(dk, 1);
      g.fillRoundedRect(6, 6, W - 12, H - 8, 14);
      g.fillStyle(c, 1);
      g.fillRoundedRect(6, 3, W - 12, H - 11, 14);
      g.fillStyle(0xffffff, 0.55);
      g.fillRect(20, 3, 5, H - 11);
      g.fillRect(30, 3, 3, H - 11);
      g.fillRect(W - 25, 3, 5, H - 11);
      g.fillRect(W - 33, 3, 3, H - 11);
      g.lineStyle(2, dk, 0.6);
      g.lineBetween(12, H * 0.5, W - 12, H * 0.5);
      badge(g, kind, W / 2, H / 2 - 2, bd);
      break;
    }
    case 'gem': {
      g.fillStyle(dk, 1);
      poly(g, [[16, 4], [W - 16, 4], [W - 3, H / 2], [W - 16, H - 4], [16, H - 4], [3, H / 2]]);
      g.fillStyle(c, 1);
      poly(g, [[22, 8], [W - 22, 8], [W - 10, H / 2], [W - 22, H - 8], [22, H - 8], [10, H / 2]]);
      g.fillStyle(lt, 0.85);
      poly(g, [[22, 8], [W - 22, 8], [W - 32, H / 2 - 6], [32, H / 2 - 6]]);
      g.fillStyle(0xffffff, 0.5);
      poly(g, [[30, 10], [52, 10], [44, 18], [26, 18]]);
      badge(g, kind, W / 2, H / 2 + 1, bd);
      break;
    }
  }
}

/** Item textures for one theme: it_<theme>_<kind>, plus the wrap and shelf pieces. */
export function buildThemeTextures(scene, t = currentTheme()) {
  KINDS.forEach((k, i) => bake(scene, `it_${t.id}_${i}`, IW, IH, (g) => drawItem(g, t.item, k)));
  // mystery wrap: kraft paper with twine (the "?" is a text on top)
  bake(scene, `wrap_${t.id}`, IW, IH, (g) => {
    g.fillStyle(0x9c7443, 1);
    g.fillRoundedRect(4, 6, IW - 8, IH - 8, 8);
    g.fillStyle(0xc9a26b, 1);
    g.fillRoundedRect(4, 3, IW - 8, IH - 9, 8);
    g.fillStyle(0xd8b882, 1);
    for (let x = 14; x < IW - 14; x += 22) g.fillRect(x, 6, 10, 2);
    g.fillStyle(0xf3ead6, 1);
    g.fillRect(IW * 0.27, 3, 5, IH - 9);
    g.fillRect(IW * 0.73 - 5, 3, 5, IH - 9);
    g.fillStyle(0xfff8ea, 1);
    g.fillCircle(IW / 2, IH / 2 - 2, IH * 0.3);
  });
}

/** Swatch for the theme picker: three items on a plank against the wall colour. */
export function buildSwatch(scene, t) {
  const key = `swatch_${t.id}`;
  buildThemeTextures(scene, t);
  const W = 240, H = 170;
  const rt = scene.make.renderTexture({ x: 0, y: 0, width: W, height: H }, false);
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(t.wall, 1);
  g.fillRoundedRect(0, 0, W, H, 16);
  g.fillStyle(t.back, 1);
  g.fillRect(20, 16, W - 40, H - 40);
  g.fillStyle(t.wood, 1);
  g.fillRect(12, H - 30, W - 24, 16);
  g.fillStyle(t.woodDark, 1);
  g.fillRect(12, H - 16, W - 24, 6);
  rt.draw(g);
  // stamp() records each draw (draw() of one reused object would replay only its last state)
  [[2, 0], [5, 1], [0, 2]].forEach(([kind, row]) => {
    rt.stamp(`it_${t.id}_${kind}`, null, W / 2, H - 30 - row * IH * 0.7, { originX: 0.5, originY: 1, scale: 0.78 });
  });
  rt.render(); // Phaser 4 buffers draw commands until render()
  if (scene.textures.exists(key)) scene.textures.remove(key);
  rt.saveTexture(key);
  rt.destroy(); // keeps the saved texture
  g.destroy();
  return key;
}

function roundLine(g, x1, y1, x2, y2, w, color, alpha = 1) {
  g.lineStyle(w, color, alpha);
  g.lineBetween(x1, y1, x2, y2);
  g.fillStyle(color, alpha);
  g.fillCircle(x1, y1, w / 2);
  g.fillCircle(x2, y2, w / 2);
}

/** Interface textures that don't depend on the theme. */
export function buildUiTextures(scene) {
  const I = 128;
  const speaker = (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(18, 46, 26, 36, 5);
    g.fillPoints([{ x: 40, y: 48 }, { x: 70, y: 22 }, { x: 70, y: 106 }, { x: 40, y: 80 }], true);
  };
  bake(scene, 'i_spkOn', I, I, (g) => {
    speaker(g);
    g.lineStyle(9, 0xffffff, 1);
    g.beginPath(); g.arc(70, 64, 22, -0.8, 0.8); g.strokePath();
    g.beginPath(); g.arc(70, 64, 40, -0.85, 0.85); g.strokePath();
  });
  bake(scene, 'i_spkOff', I, I, (g) => {
    speaker(g);
    roundLine(g, 84, 46, 112, 82, 10, 0xffffff);
    roundLine(g, 112, 46, 84, 82, 10, 0xffffff);
  });
  // restart: a circular arrow
  bake(scene, 'i_restart', I, I, (g) => {
    g.lineStyle(14, 0xffffff, 1);
    g.beginPath(); g.arc(64, 66, 36, -Math.PI * 0.35, Math.PI * 1.35); g.strokePath();
    g.fillStyle(0xffffff, 1);
    g.fillPoints([{ x: 72, y: 14 }, { x: 108, y: 34 }, { x: 74, y: 52 }], true);
  });
  // a theme/palette icon: three stacked slabs
  bake(scene, 'i_shelf', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(22, 76, 84, 20, 6);
    g.fillRoundedRect(30, 52, 68, 20, 6);
    g.fillRoundedRect(26, 28, 76, 20, 6);
    g.fillRect(12, 100, 104, 8);
  });
  bake(scene, 'i_calendar', I, I, (g) => {
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(16, 26, 96, 86, 12);
    g.fillRect(34, 12, 10, 24);
    g.fillRect(84, 12, 10, 24);
    g.fillStyle(0x000000, 1);
    g.fillRect(16, 44, 96, 6);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) g.fillRect(28 + x * 20, 58 + y * 16, 10, 9);
  });
  const star = (g, fill, stroke) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 24 : 54, a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push({ x: 64 + r * Math.cos(a), y: 68 + r * Math.sin(a) });
    }
    g.fillStyle(fill, 1); g.fillPoints(pts, true);
    if (stroke != null) { g.lineStyle(6, stroke, 1); g.strokePoints(pts, true); }
  };
  bake(scene, 'flatstar', I, I, (g) => star(g, 0xffc83d, 0xe0a000));
  bake(scene, 'flatstar_empty', I, I, (g) => star(g, 0xe6dfcf, 0xcfc5ae));
  bake(scene, 'flatstar_dim', I, I, (g) => star(g, 0x000000, null));
  // emblem badges (labels, padlocks, the legend): em_<kind>
  KINDS.forEach((k, i) => bake(scene, `em_${i}`, 64, 64, (g) => badge(g, k, 32, 31, 58)));
  // padlock (the key's emblem badge goes on its body at runtime)
  bake(scene, 'padlock', 120, 140, (g) => {
    g.lineStyle(16, 0x8b8f9c, 1);
    g.beginPath(); g.arc(60, 56, 30, Math.PI, 0); g.strokePath();
    g.lineBetween(30, 56, 30, 70); g.lineBetween(90, 56, 90, 70);
    g.fillStyle(0xb98a2e, 1); g.fillRoundedRect(10, 62, 100, 74, 16);
    g.fillStyle(0xe6b84a, 1); g.fillRoundedRect(10, 58, 100, 72, 16);
    g.fillStyle(0xf4d27a, 1); g.fillRoundedRect(18, 64, 84, 8, 4);
  });
  // the tutorial hand
  bake(scene, 'hand', 96, 112, (g) => {
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(30, 10, 22, 60, 11);
    g.fillStyle(0xffffff, 1);
    g.lineStyle(5, 0x3a3f55, 1);
    const pts = [
      { x: 30, y: 14 }, { x: 34, y: 6 }, { x: 44, y: 6 }, { x: 48, y: 14 }, { x: 48, y: 48 },
      { x: 76, y: 52 }, { x: 84, y: 62 }, { x: 80, y: 96 }, { x: 70, y: 106 }, { x: 34, y: 106 },
      { x: 18, y: 82 }, { x: 10, y: 62 }, { x: 16, y: 56 }, { x: 30, y: 66 },
    ];
    g.fillPoints(pts, true);
    g.strokePoints(pts, true);
  });
}
