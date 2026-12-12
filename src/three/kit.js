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
  { name: 'flower', color: 0xe77fa6 },
  { name: 'diamond', color: 0x8b5ba6 },
  { name: 'drop', color: 0x3aa6a0 },
  { name: 'sun', color: 0xee8a3a },
];
export const KIND_CSS = KINDS.map((k) => '#' + k.color.toString(16).padStart(6, '0'));

/**
 * Shelf themes (unlocked by total stars). finish: how the items' material reads.
 * wall/floor/wood: the room and the shelf unit. All cosmetic.
 */
export const THEMES = [
  { id: 'clay', name: 'Clay', stars: 0, rough: 0.92, metal: 0, sat: 1, wall: 0xefe6d8, floor: 0xd9c9b0, wood: 0xe8d5b5, woodDark: 0xc9ad85, back: 0xd8c4a4, emblem: 0xfff6e6, glow: 0 },
  { id: 'glaze', name: 'Glaze', stars: 25, rough: 0.28, metal: 0, sat: 1.05, wall: 0xe4ece9, floor: 0xb9cbc6, wood: 0xf5f3ee, woodDark: 0xc9cfcc, back: 0xd5dfdc, emblem: 0xffffff, glow: 0 },
  { id: 'wood', name: 'Toy Wood', stars: 60, rough: 0.7, metal: 0, sat: 0.85, wall: 0xdce9d5, floor: 0xb08d63, wood: 0xc99c6a, woodDark: 0x9a7048, back: 0xb98f62, emblem: 0xf7ecd8, glow: 0 },
  { id: 'felt', name: 'Felt', stars: 100, rough: 1, metal: 0, sat: 0.8, wall: 0xf0dcdc, floor: 0xc9a7a3, wood: 0xeadad2, woodDark: 0xbfa59b, back: 0xd9c0b8, emblem: 0xfff3ee, glow: 0 },
  { id: 'stone', name: 'Stone', stars: 140, rough: 0.55, metal: 0.05, sat: 0.6, wall: 0xd7d9de, floor: 0x9a9ea8, wood: 0xbfc3cb, woodDark: 0x8d929c, back: 0xa9adb6, emblem: 0xf4f4f6, glow: 0 },
  { id: 'kiln', name: 'Night Kiln', stars: 170, rough: 0.5, metal: 0, sat: 1.1, wall: 0x232741, floor: 0x1a1d33, wood: 0x4b4f6e, woodDark: 0x343752, back: 0x2c3050, emblem: 0xfff1c9, glow: 0.35 },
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
    const g = emblemGeometry(k.name, IH * 0.62);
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

/** Item materials for a theme: one per kind (instanced colour comes from here). */
export function itemMaterial(theme) {
  return new THREE.MeshStandardMaterial({ roughness: theme.rough, metalness: theme.metal, color: 0xffffff });
}

/** Kind colour adjusted for the theme (felt and stone are softer, kiln a little brighter). */
export function kindColor(i, theme) {
  const c = new THREE.Color(KINDS[i].color);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.min(1, hsl.s * theme.sat), hsl.l);
  return c;
}
