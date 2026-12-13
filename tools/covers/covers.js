// Cover art drawn in code from the game's own 3D kit (world, shelf, pieces): no image files.
//
//   tools/covers/index.html?c=A|B|C|F  served by `npm run dev`; the page sizes itself to the window
//   node tools/covers/render.mjs        renders every concept at 1920x1080, 800x1200 and 800x800
//
// The title is the only text. The top-left corner stays clear for CrazyGames' "New" badge.
import * as THREE from 'three';
import { createWorld } from '../../src/three/world.js';
import { createBoard } from '../../src/three/board.js';
import { themeById, geometries, itemMaterial, kindColor, IW, IH, ID } from '../../src/three/kit.js';

const P = new URLSearchParams(location.search);
const concept = (P.get('c') || 'A').toUpperCase();
const W = innerWidth, H = innerHeight;
const fmt = W > H * 1.2 ? 'land' : H > W * 1.2 ? 'port' : 'square';
const theme = themeById(P.get('theme') || 'clay');

// ---------------------------------------------------------------- title card
const title = document.getElementById('title');
const font = fmt === 'land' ? H * 0.15 : fmt === 'port' ? W * 0.15 : W * (concept === 'F' ? 0.11 : 0.125);
Object.assign(title.style, { fontSize: `${font}px` });
title.style.setProperty('--bw', `${Math.round(font * 0.06)}px`);
title.style.setProperty('--br', `${Math.round(font * 0.16)}px`);
title.style.setProperty('--sh', `${Math.round(font * 0.09)}px`);
title.style.setProperty('--pad', `${Math.round(font * 0.2)}px`);

await document.fonts.load(`700 ${font}px "Space Grotesk"`);
const tr = () => title.getBoundingClientRect();
if (fmt === 'land') {
  title.style.left = `${W * 0.79 - tr().width / 2}px`;
  title.style.top = `${H * 0.5 - tr().height / 2}px`;
} else {
  title.style.left = `${W / 2 - tr().width / 2}px`;
  title.style.top = `${H - tr().height - H * (fmt === 'port' ? 0.05 : 0.055)}px`;
}
const T = tr();

// ---------------------------------------------------------------- world + shelf
const stage = document.getElementById('stage');
const world = createWorld(stage, { lowEnd: false });
world.renderer.setPixelRatio(1);
world.resize();
const board = createBoard(world);
world.setTheme(theme);
board.setTheme(theme);

const G = geometries();
const env = theme.finish === 'gloss' ? world.envMap() : null;
const embMat = new THREE.MeshStandardMaterial({ color: theme.emblem, roughness: 0.8 });
/** One free-standing piece (for pieces held, hovering or toppling: the board only draws resting ones). */
function piece(kind) {
  const g = new THREE.Group();
  const m = itemMaterial(theme, env);
  m.color.copy(kindColor(kind, theme));
  const slab = new THREE.Mesh(G.slab, m);
  const emb = new THREE.Mesh(G.emblems[kind], embMat);
  slab.castShadow = slab.receiveShadow = emb.castShadow = true;
  g.add(slab, emb);
  world.scene.add(g);
  return g;
}

/** A chunky clay hand gripping a piece by its ends, its arm reaching in from above (dir: +1 from the right). */
function hand(dir = 1) {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.62 });
  const sleeveM = new THREE.MeshStandardMaterial({ color: 0x2f3b57, roughness: 0.85 });
  const cuffM = new THREE.MeshStandardMaterial({ color: 0xfffbf3, roughness: 0.9 });
  const top = IH / 2;
  // back of the hand, over the piece
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), skin);
  palm.scale.set(0.98, 0.42, 0.78);
  palm.position.set(0.04 * dir, top + 0.16, -0.02);
  // four fingers curling down over the far end, the thumb down the near end
  const fingerGeo = new THREE.CapsuleGeometry(0.085, 0.3, 6, 12);
  const fingers = [];
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Mesh(fingerGeo, skin);
    const z = 0.27 - k * 0.18;
    f.position.set(0.5 * dir, top - 0.02 - Math.abs(k - 1.5) * 0.02, z);
    f.rotation.z = -0.18 * dir;
    fingers.push(f);
  }
  const knuckles = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.5, 6, 12), skin);
  knuckles.rotation.x = Math.PI / 2;
  knuckles.position.set(0.44 * dir, top + 0.12, 0.0);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 6, 12), skin);
  thumb.position.set(-0.5 * dir, top - 0.0, 0.16);
  thumb.rotation.z = 0.25 * dir;
  const thumbBase = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), skin);
  thumbBase.position.set(-0.4 * dir, top + 0.14, 0.12);
  // wrist, cuff and sleeve, reaching up and out
  const arm = new THREE.Group();
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.4, 20), skin);
  wrist.position.y = 0.2;
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.07, 10, 24), cuffM);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.y = 0.42;
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 4, 24), sleeveM);
  sleeve.position.y = 2.45;
  arm.add(wrist, cuff, sleeve);
  arm.position.set(0.12 * dir, top + 0.22, -0.05);
  arm.rotation.z = -0.55 * dir;
  arm.rotation.x = -0.12;
  g.add(palm, ...fingers, knuckles, thumb, thumbBase, arm);
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  world.scene.add(g);
  return g;
}

/** Little four-point gold sparkles around a point. */
function sparkles(center, n, r, size = 0.09, seed = 7) {
  const shape = new THREE.Shape();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, rr = k % 2 ? 0.28 : 1;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
    k ? shape.lineTo(x, y) : shape.moveTo(x, y);
  }
  const geo = new THREE.ShapeGeometry(shape);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95 });
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < n; k++) {
    const m = new THREE.Mesh(geo, mat);
    const a = (k / n) * Math.PI * 2 + rnd() * 0.5;
    const d = r * (0.7 + rnd() * 0.5);
    m.position.set(center.x + Math.cos(a) * d * 1.3, center.y + Math.sin(a) * d, center.z + 0.5);
    m.scale.setScalar(size * (0.6 + rnd() * 0.8));
    m.rotation.z = rnd();
    world.scene.add(m);
  }
}

const shelfSpecs = (n, cap) => Array.from({ length: n }, () => ({ kind: 'shelf', cap }));
const level = (specs, stacks, K) => ({ specs, stacks, K, types: K, hidden: null });

// where the shelf may go: beside the title (landscape) or above it, with the top-left corner kept clear
function shelfArea() {
  if (fmt === 'land') return { x: W * 0.07, y: H * 0.1, w: T.left - W * 0.1, h: H * 0.84 };
  return { x: W * 0.05, y: H * 0.07, w: W * 0.9, h: T.top - H * 0.07 - H * 0.03 };
}

// ---------------------------------------------------------------- the concepts
const scenes = {
  // A: a messy shelf beside a finished, ribbon-tied one, a hand mid-move
  A() {
    const specs = shelfSpecs(2, 4);
    const stacks = [[1, 1, 1, 1], [3, 0, 4]];
    const lv = level(specs, stacks, 4);
    const area = shelfArea();
    board.build(lv, stacks, null, area);
    const s = board.geo.spots[1];
    const held = piece(2);
    // lifted out of its bay, in front of the top plank, on its way to a new home
    held.position.set(s.x - 0.1, board.geo.box.max.y + 0.02, 0.78);
    held.rotation.set(0.12, -0.12, 0.09);
    const h = hand(1);
    h.position.copy(held.position);
    h.rotation.copy(held.rotation);
    // room above for the held piece and the hand
    const box = board.geo.box.clone();
    box.max.y += 0.55;
    world.frame(box, area);
  },
  // B: a colourful bookcase almost sorted, the last piece hovering over its slot
  B() {
    const specs = shelfSpecs(6, 5);
    const kinds = [0, 1, 3, 5, 2, 4]; // heart, leaf, moon / diamond, star, flower
    const target = 4; // bottom middle
    const stacks = specs.map((_, i) => Array(i === target ? 4 : 5).fill(kinds[i]));
    const lv = level(specs, stacks, 5);
    const area = shelfArea();
    // three bays by two rows everywhere (a wide area makes the layout pick that)
    const a = fmt === 'land' ? area : { ...area, y: area.y + area.h * 0.08, h: area.h * 0.92 };
    board.build(lv, stacks, null, a);
    board.showTargets([target]);
    const s = board.geo.spots[target];
    const hover = piece(kinds[target]);
    // well clear of its stack and in front of the bay, so it reads as the one piece left to place
    hover.position.set(s.x + 0.08, s.base + 4 * IH + IH * 2.5, 0.7);
    hover.rotation.set(0.14, 0.16, -0.1);
    sparkles(hover.position, 9, 0.55, 0.085);
    const box = board.geo.box.clone();
    box.max.z += 0.4;
    world.frame(box, a);
  },
  // C: a wobbly tower of every kind in front of the tidy shelf: the mess you're asked to sort
  C() {
    const specs = shelfSpecs(4, 4);
    const stacks = [[3, 3, 3, 3], [0, 0, 0, 0], [1, 1, 1, 1], [5, 5, 5, 5]];
    const lv = level(specs, stacks, 4);
    const area = shelfArea();
    // a wide strip makes the shelf one row: the backdrop for the tower
    board.build(lv, stacks, null, { ...area, h: area.w / 3.2 });
    const order = [3, 2, 0, 4, 1, 6, 5, 7, 2];
    const lean = [0, 0.04, -0.03, 0.06, 0.02, 0.09, 0.05, 0.13, 0.2];
    const off = [0, 0.06, -0.02, 0.1, 0.06, 0.16, 0.14, 0.26, 0.42];
    const z = 2.4, x0 = -0.35;
    order.forEach((kind, k) => {
      const p = piece(kind);
      const top = k === order.length - 1;
      p.position.set(x0 + off[k], IH * 0.5 + k * IH * 1.0 + (top ? 0.12 : 0), z);
      p.rotation.set(0, (k % 2 ? 0.12 : -0.1) + (top ? 0.2 : 0), lean[k] + (top ? 0.25 : 0));
    });
    // frame the shelf and the tower's height; the tower stands nearer the camera, so it reads big
    const box = board.geo.box.clone();
    box.max.y = order.length * IH + 0.5;
    box.min.y = -0.9;
    world.frame(box, area);
  },
  // F (final, from C): cropped in on a tower caught mid-collapse, its top pieces flying off on
  // motion arcs, and a gap on the shelf behind where they belong
  F() {
    const specs = shelfSpecs(4, 4);
    const gap = 2; // the star bay: one star in, three to go
    const stacks = [[3, 3, 3, 3], [0, 0, 0, 0], [2], [1, 1, 1, 1]];
    const lv = level(specs, stacks, 4);
    const area = shelfArea();
    board.build(lv, stacks, null, { ...area, h: area.w / 3.2 });
    board.showTargets([gap]);
    const sp = board.geo.spots;
    const z = 2.2;
    const x0 = sp[1].x - 0.15;
    // the part still standing, leaning harder towards the top
    const base = [
      [4, 0, 0, -0.08], [1, 0.04, 0.02, 0.1], [6, 0.1, 0.05, -0.06], [0, 0.18, 0.09, 0.12],
      [7, 0.29, 0.14, -0.04], [5, 0.43, 0.2, 0.14], [3, 0.6, 0.27, -0.1],
    ];
    let y = IH / 2;
    for (const [kind, dx, rz, ry] of base) {
      const p = piece(kind);
      p.position.set(x0 + dx, y, z);
      p.rotation.set(0, ry, rz);
      y += IH * 0.98 + Math.abs(rz) * 0.3;
    }
    const topX = x0 + 0.7, topY = y;
    // the top breaking off: one piece tipping over, two more flying towards the gap on motion arcs
    const land = fmt === 'land', up = land ? 0 : -0.25; // portrait and square: a flatter arc, so the tower can be bigger
    const flyers = [
      { kind: 2, to: [topX + 0.15, topY + 0.22], rot: [0.1, 0.25, -0.45] },
      { kind: 0, to: [topX + 1.3, topY + 0.85 + up], rot: [-0.2, 0.3, -1.05], dir: [1, 0.1], bend: 0.12, len: 0.75 },
      { kind: 2, to: [topX + 2.35, topY - 0.45 + up * 0.4], rot: [0.25, 0.5, -1.75], dir: [0.75, -0.65], bend: -0.15, len: 0.55 },
    ];
    for (const f of flyers) {
      const p = piece(f.kind);
      p.position.set(f.to[0], f.to[1], z + 0.15);
      p.rotation.set(...f.rot);
      if (f.dir) motionArc(p.position, new THREE.Vector2(...f.dir).normalize(), f.bend, f.len);
    }
    // crop in tight: the tower fills most of the height, with room on its right for the flying pieces
    // (portrait and square are cropped harder at the sides and sit right on top of the title)
    const box = new THREE.Box3(new THREE.Vector3(x0 - (land ? 0.75 : 0.5), land ? -0.15 : -0.05, z - 0.5), new THREE.Vector3(topX + (land ? 2.85 : 2.55), topY + 1.3 + up, z + 0.5));
    world.frame(box, land ? area : { ...area, y: H * 0.05, h: T.top - H * 0.065 });
  },
};

/** Three short tapered white swooshes trailing a flying piece (moving along dir), drawn behind it. */
function motionArc(at, dir, bend, len = 0.75) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
  const back = (d) => new THREE.Vector3(at.x - dir.x * d, at.y - dir.y * d, at.z);
  const a = back(len + 0.48), b = back(0.48);
  const perp = new THREE.Vector3(-dir.y, dir.x, 0);
  const mid = new THREE.Vector3().lerpVectors(a, b, 0.5).addScaledVector(perp, bend);
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  for (const [off, w] of [[0.14, 0.032], [0, 0.048], [-0.14, 0.032]]) {
    const N = 40, t0 = Math.abs(off) > 0 ? 0.2 : 0, t1 = 1;
    const pos = [];
    for (let k = 0; k <= N; k++) {
      const t = t0 + ((t1 - t0) * k) / N;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const n = new THREE.Vector3(-tan.y, tan.x, 0).normalize();
      const half = w * Math.sin(Math.PI * (0.03 + 0.5 * (k / N))); // a thin tail, full width at the piece
      const c = p.clone().addScaledVector(n, off);
      pos.push(...c.clone().addScaledVector(n, half).toArray(), ...c.clone().addScaledVector(n, -half).toArray());
    }
    const idx = [];
    for (let k = 0; k < N; k++) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    world.scene.add(new THREE.Mesh(g, mat));
  }
}
(scenes[concept] || scenes.A)();

world.start();
// two frames, then tell the renderer script we're done
requestAnimationFrame(() => requestAnimationFrame(() => (document.body.dataset.ready = '1')));
