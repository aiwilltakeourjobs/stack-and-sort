// The "Clay Atelier" kit: item kinds (colour + raised emblem), shelf themes (materials,
// wood, wall), and every geometry, all made in code. Nothing here is third-party.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Item kinds: each has its own colour AND its own emblem, so colour vision isn't needed. */
export const KINDS = [
  // ordered so the first kinds (used by the early levels) are the most different
  { name: 'heart', color: 0xd2553f },
  { name: 'leaf', color: 0x6fa36b },
  { name: 'star', color: 0xe3b23c },
  { name: 'moon', color: 0x5679b8 },
  { name: 'flower', color: 0xf2a2c0 }, // light pink: far from the heart's red in brightness too
  { name: 'diamond', color: 0x8b5ba6 },
  { name: 'drop', color: 0x3aa6a0 },
  { name: 'sun', color: 0xee8a3a },
];
export const KIND_CSS = KINDS.map((k) => '#' + k.color.toString(16).padStart(6, '0'));
/** Colour-blind palette (Okabe-Ito based), same kind order: heart, leaf, star, moon, flower, diamond, drop, sun. */
export const CB_COLORS = [0xd55e00, 0x009e73, 0xf0e442, 0x0072b2, 0xcc79a7, 0x56b4e9, 0x3b3b46, 0xe69f00];

/**
 * Shelf themes (unlocked by total stars). finish: how the items' material reads.
 * wall/floor/wood: the room and the shelf unit. All cosmetic.
 */
export const THEMES = [
  { id: 'clay', name: 'Clay', finish: 'clay', stars: 0, rough: 0.55, metal: 0, sat: 1.18, wall: 0x8eaab8, floor: 0xc7a47c, wood: 0xeedcbc, woodDark: 0xc9ad85, back: 0x8c7357, emblem: 0xfff6e6, glow: 0 },
  { id: 'glaze', name: 'Glaze', finish: 'gloss', stars: 10, rough: 0.16, metal: 0, sat: 1.3, wall: 0xe4ece9, floor: 0xb9cbc6, wood: 0xf1efe9, woodDark: 0xb9c2bf, back: 0xa9bdb8, emblem: 0xffffff, glow: 0 },
  { id: 'wood', name: 'Toy Wood', finish: 'grain', stars: 60, rough: 0.7, metal: 0, sat: 0.85, wall: 0xdce9d5, floor: 0xb08d63, wood: 0xc99c6a, woodDark: 0x9a7048, back: 0xb98f62, emblem: 0xf7ecd8, glow: 0 },
  { id: 'felt', name: 'Felt', finish: 'felt', stars: 100, rough: 1, metal: 0, sat: 0.8, wall: 0xf0dcdc, floor: 0xc9a7a3, wood: 0xeadad2, woodDark: 0xbfa59b, back: 0xd9c0b8, emblem: 0xfff3ee, glow: 0 },
  { id: 'stone', name: 'Stone', finish: 'speckle', stars: 140, rough: 0.55, metal: 0.05, sat: 0.6, wall: 0xd7d9de, floor: 0x9a9ea8, wood: 0xbfc3cb, woodDark: 0x8d929c, back: 0xa9adb6, emblem: 0xf4f4f6, glow: 0 },
  { id: 'kiln', name: 'Night Kiln', finish: 'clay', stars: 170, rough: 0.5, metal: 0, sat: 1.1, wall: 0x232741, floor: 0x1a1d33, wood: 0x4b4f6e, woodDark: 0x343752, back: 0x2c3050, emblem: 0xfff1c9, glow: 0.35 },
];
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

// World units: one item is IW wide, IH tall, ID deep.
export const IW = 1.0;
export const IH = 0.34;
export const ID = 0.72;

// ------------------------------------------------------------------ emblem shapes

function poly(pts) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}
function circle(cx, cy, r) {
  const s = new THREE.Shape();
  s.absarc(cx, cy, r, 0, Math.PI * 2, false);
  return s;
}

/** THREE.Shape(s) for an emblem about 1 unit across, centred on (0, 0). */
export function emblemShapes(name) {
  const r = 0.5;
  switch (name) {
    case 'heart': {
      const s = new THREE.Shape();
      s.moveTo(0, -0.45);
      s.bezierCurveTo(-0.15, -0.3, -0.5, -0.1, -0.5, 0.15);
      s.bezierCurveTo(-0.5, 0.4, -0.25, 0.5, -0.1, 0.42);
      s.bezierCurveTo(-0.04, 0.39, 0, 0.33, 0, 0.3);
      s.bezierCurveTo(0, 0.33, 0.04, 0.39, 0.1, 0.42);
      s.bezierCurveTo(0.25, 0.5, 0.5, 0.4, 0.5, 0.15);
      s.bezierCurveTo(0.5, -0.1, 0.15, -0.3, 0, -0.45);
      return [s];
    }
    case 'sun': {
      const out = [circle(0, 0, r * 0.48)];
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, c = Math.cos(a), sn = Math.sin(a), w = 0.07;
        out.push(poly([[c * 0.32 - sn * w, sn * 0.32 + c * w], [c * 0.5, sn * 0.5], [c * 0.32 + sn * w, sn * 0.32 - c * w]]));
      }
      return out;
    }
    case 'star': {
      const pts = [];
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 ? r * 0.42 : r, a = Math.PI / 2 + (i * Math.PI) / 5;
        pts.push([rr * Math.cos(a), rr * Math.sin(a) - 0.03]);
      }
      return [poly(pts)];
    }
    case 'leaf': {
      const s = new THREE.Shape();
      s.moveTo(-0.42, -0.42);
      s.quadraticCurveTo(-0.5, 0.35, 0.42, 0.42);
      s.quadraticCurveTo(0.5, -0.35, -0.42, -0.42);
      return [s];
    }
    case 'drop': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.5);
      s.quadraticCurveTo(0.08, 0.3, 0.3, 0.02);
      s.absarc(0, -0.15, 0.34, 0.5, Math.PI - 0.5, true);
      s.quadraticCurveTo(-0.08, 0.3, 0, 0.5);
      return [s];
    }
    case 'moon': {
      const s = new THREE.Shape();
      s.absarc(0, 0, 0.45, Math.PI * 0.32, Math.PI * 1.68, false);
      s.absarc(0.2, 0.0, 0.34, Math.PI * 1.42, Math.PI * 0.58, true);
      return [s];
    }
    case 'diamond':
      return [poly([[0, 0.5], [0.36, 0], [0, -0.5], [-0.36, 0]])];
    case 'flower': {
      const out = [];
      for (let i = 0; i < 5; i++) {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / 5;
        out.push(circle(Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.2));
      }
      return out;
    }
    case 'question': {
      // a chunky "?" for wrapped items
      const s = new THREE.Shape();
      s.absarc(0, 0.18, 0.26, Math.PI, 0, true);
      s.lineTo(0.26, 0.14);
      s.quadraticCurveTo(0.26, 0.0, 0.08, -0.08);
      s.lineTo(0.08, -0.2);
      s.lineTo(-0.08, -0.2);
      s.lineTo(-0.08, -0.02);
      s.quadraticCurveTo(0.12, 0.06, 0.12, 0.16);
      s.absarc(0, 0.18, 0.12, 0, Math.PI, false);
      s.closePath();
      return [s, circle(0, -0.38, 0.09)];
    }
  }
  return [circle(0, 0, 0.4)];
}

/** The same emblem as a flat SVG (for the HTML cards), in currentColor. */
export function emblemSVG(name, cls = 'emb') {
  const d = emblemShapes(name)
    .map((sh) => sh.getPoints(10).map((p, i) => `${i ? 'L' : 'M'}${(p.x * 20 + 12).toFixed(1)} ${(12 - p.y * 20).toFixed(1)}`).join('') + 'Z')
    .join('');
  return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="currentColor" fill-rule="nonzero"/></svg>`;
}

/** Raised emblem geometry, facing +Z, sitting on z = 0, `size` units across. */
export function emblemGeometry(name, size, depth = 0.05) {
  const g = new THREE.ExtrudeGeometry(emblemShapes(name), {
    depth: depth / size, bevelEnabled: true, bevelThickness: 0.02 / size, bevelSize: 0.018 / size, bevelSegments: 2, curveSegments: 10,
  });
  g.scale(size, size, size);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ shared geometries

let cache = null;
/** Geometries shared by every level (built once). */
export function geometries() {
  if (cache) return cache;
  const slab = new RoundedBoxGeometry(IW * 0.94, IH * 0.92, ID, 3, 0.07);
  const emblems = KINDS.map((k) => {
    const g = emblemGeometry(k.name, IH * 0.84); // big enough to read on a phone (1.4x)
    g.translate(0, 0, ID / 2 - 0.005);
    return g;
  });
  const question = emblemGeometry('question', IH * 0.66);
  question.translate(0, 0, ID / 2 - 0.005);
  // the wrap: a slightly puffier slab, with a band of string round it
  const wrap = new RoundedBoxGeometry(IW * 0.95, IH * 0.94, ID * 1.02, 3, 0.09);
  const string = new THREE.BoxGeometry(0.035, IH * 0.96, ID * 1.06);
  const labelEmblems = KINDS.map((k) => emblemGeometry(k.name, 0.2, 0.03));
  cache = { slab, emblems, question, wrap, string, labelEmblems };
  return cache;
}

// ------------------------------------------------------------------ piece finishes
// Small greyscale canvas textures made in code (no files): the instance colour multiplies them,
// so one texture serves every kind. 128 px, repeat-wrapped.
const texCache = new Map();
function finishTexture(finish) {
  if (finish === 'gloss') return null;
  if (texCache.has(finish)) return texCache.get(finish);
  const N = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const img = g.createImageData(N, N);
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      let v = 1;
      if (finish === 'clay') v = 0.94 + rnd() * 0.06;
      else if (finish === 'felt') v = 0.8 + rnd() * 0.2;
      else if (finish === 'grain') v = 0.86 + 0.1 * Math.sin((x + Math.sin(y * 0.09) * 9) * 0.45) + rnd() * 0.04;
      else if (finish === 'speckle') {
        const r = rnd();
        v = r > 0.985 ? 0.55 : r > 0.96 ? 0.78 : r < 0.02 ? 1 : 0.9 + rnd() * 0.05;
      }
      const c = Math.max(0, Math.min(255, Math.round(v * 255)));
      const o = (y * N + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = c;
      img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  texCache.set(finish, tex);
  return tex;
}

/** Piece material for a theme: its own finish (gloss, grain, felt, speckle). Colour per instance. */
export function itemMaterial(theme, env = null) {
  if (theme.finish === 'gloss') {
    // glazed ceramic: a clear coat over the colour, with a soft studio reflection
    return new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0, color: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.04, envMap: env, envMapIntensity: 0.4 });
  }
  const map = typeof document !== 'undefined' ? finishTexture(theme.finish) : null;
  return new THREE.MeshStandardMaterial({ roughness: theme.rough, metalness: theme.metal, color: 0xffffff, map, bumpMap: theme.finish === 'felt' ? map : null, bumpScale: 0.6 });
}

/** Kind colour adjusted for the theme (felt and stone are softer, kiln a little brighter). cb: colour-blind palette. */
export function kindColor(i, theme, cb = false) {
  const c = new THREE.Color(cb ? CB_COLORS[i] : KINDS[i].color);
  if (cb) return c;
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * theme.sat), hsl.l);
  return c;
}
