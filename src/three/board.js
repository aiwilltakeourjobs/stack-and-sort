// board.js: the 3D shelf unit for one puzzle, and its items.
//
// The shelf unit is built from boxes merged into three meshes (wood, dark wood, back panels).
// Items are drawn with instanced meshes: one for every clay slab (colour per instance), one
// per emblem kind, plus the wraps, so a full level is about a dozen draw calls.
// Everything is drawn from plain state: setState(stacks, hidden) places every item, so a
// resize or rotation just rebuilds the layout and nothing about the puzzle changes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { IW, IH, ID, KINDS, geometries, itemMaterial, kindColor, emblemGeometry } from './kit.js';
import { ease } from './world.js';
import { isCompleteStack, completedTypes, topRun } from '../logic/rules.js';

const CW = 1.32; // cell width
const LIFT = 1.15; // how far a picked-up run rises (item heights)
const HEAD = 1.45; // headroom above a full stack, so a lifted item stays inside its cell
const PLANK = 0.14;
const DEPTH = 0.92; // shelf depth
const MAX = 64;
const BELT_GAP = 0.6; // spacing of the queued items on the belt

export function createBoard(world) {
  const root = new THREE.Group();
  world.scene.add(root);
  const G = geometries();
  let theme = null;
  let level = null;
  let geo = null; // layout
  let shelf = null; // group of static meshes for the current layout
  let items = []; // items[i] = [{ kind, hidden, p: Vector3, s: Vector3, r }]
  let ribbons = new THREE.Group();
  let targets = new THREE.Group();
  const hintG = new THREE.Group();
  const goalG = new THREE.Group(); // level start: the labelled bays glow, so the goal shows before any move
  root.add(ribbons, targets, hintG, goalG);

  // ---------------------------------------------------------------- materials + instanced meshes
  const mats = {
    item: null,
    emblem: new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: 0.8 }),
    wrap: new THREE.MeshStandardMaterial({ color: 0xc9a26b, roughness: 0.95 }),
    string: new THREE.MeshStandardMaterial({ color: 0xf5ecd8, roughness: 0.9 }),
    ink: new THREE.MeshStandardMaterial({ color: 0x5a3f22, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ color: 0xe8d5b5, roughness: 0.85 }),
    woodDark: new THREE.MeshStandardMaterial({ color: 0xc9ad85, roughness: 0.85 }),
    back: new THREE.MeshStandardMaterial({ color: 0xd8c4a4, roughness: 1 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.55 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x9ea3ad, roughness: 0.35, metalness: 0.6 }),
    frost: new THREE.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 1, transparent: true, opacity: 0.32 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x4a4e5c, roughness: 0.9 }),
    roller: new THREE.MeshStandardMaterial({ color: 0x8a8f9e, roughness: 0.4, metalness: 0.4 }),
    ribbon: new THREE.MeshStandardMaterial({ color: 0xe0a93a, roughness: 0.38, metalness: 0.25, emissive: 0x6b4300, emissiveIntensity: 0.25 }),
    ribbonEdge: new THREE.MeshStandardMaterial({ color: 0xfff1c9, roughness: 0.5 }),
    target: new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffc93c, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }),
    label: new THREE.MeshStandardMaterial({ color: 0xfffbf3, roughness: 0.8 }),
    lip: new THREE.MeshStandardMaterial({ color: 0xe3b23c, roughness: 0.6 }),
  };
  let slabIM, wrapIM, stringIM, qIM;
  const emblemIMs = [];
  function makeIMs() {
    for (const im of [slabIM, wrapIM, stringIM, qIM, ...emblemIMs]) if (im) root.remove(im);
    emblemIMs.length = 0;
    mats.item?.dispose();
    mats.item = itemMaterial(theme, theme.finish === 'gloss' ? world.envMap() : null);
    slabIM = new THREE.InstancedMesh(G.slab, mats.item, MAX);
    slabIM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    wrapIM = new THREE.InstancedMesh(G.wrap, mats.wrap, MAX);
    stringIM = new THREE.InstancedMesh(G.string, mats.string, MAX * 2);
    qIM = new THREE.InstancedMesh(G.question, mats.ink, MAX);
    for (let k = 0; k < KINDS.length; k++) emblemIMs.push(new THREE.InstancedMesh(G.emblems[k], mats.emblem, MAX));
    for (const im of [slabIM, wrapIM, stringIM, qIM, ...emblemIMs]) {
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      root.add(im);
    }
    for (const im of [stringIM, qIM, ...emblemIMs]) im.castShadow = false;
  }

  const opts = { cb: false, contrast: false, still: false };
  /** Accessibility: colour-blind palette, high-contrast emblems, reduced motion. */
  function setOptions(o) {
    Object.assign(opts, o);
    if (theme) setTheme(theme);
  }
  const colorOf = (k) => kindColor(k, theme, opts.cb);

  function setTheme(t) {
    theme = t;
    mats.wood.color.setHex(t.wood);
    mats.woodDark.color.setHex(t.woodDark);
    mats.back.color.setHex(t.back);
    // glaze: the shelf itself is lacquered too, with a faint reflection
    const gloss = t.finish === 'gloss';
    for (const m of [mats.wood, mats.woodDark]) {
      m.roughness = gloss ? 0.32 : 0.85;
      m.envMap = gloss ? world.envMap() : null;
      m.envMapIntensity = 0.45;
      m.needsUpdate = true;
    }
    mats.emblem.color.setHex(opts.contrast ? 0xffffff : t.emblem);
    mats.emblem.emissive.setHex(opts.contrast ? 0xffffff : t.glow ? t.emblem : 0x000000);
    mats.emblem.emissiveIntensity = opts.contrast ? 0.55 : t.glow;
    if (opts.contrast) mats.back.color.setHex(t.id === 'kiln' ? 0x0e0d14 : 0x5b4a3a); // dark bays: pieces stand out
    makeIMs();
    if (level) {
      buildShelf();
      setState(stateStacks(), stateHidden());
    }
  }

  // ---------------------------------------------------------------- layout
  /** Pick the grid with the biggest items for a screen area of aspect `aspect` (w / h). */
  function computeLayout(lv, aspect) {
    const specs = lv.specs;
    const spots = specs.map((_, i) => i).filter((i) => specs[i].kind !== 'belt');
    const beltIdx = specs.findIndex((s) => s.kind === 'belt');
    const N = spots.length;
    const maxCap = Math.max(...spots.map((i) => specs[i].cap));
    const CH = maxCap * IH + HEAD * IH + PLANK + 0.06;
    const beltH = beltIdx >= 0 ? 0.95 : 0;
    // the belt shows its whole queue: front item full size, the rest smaller and closer
    const beltN = beltIdx >= 0 ? lv.stacks[beltIdx].length : 0;
    const beltMin = beltIdx >= 0 ? IW * 1.6 + Math.max(0, beltN - 1) * BELT_GAP : 0;
    let best = null;
    for (let rows = 1; rows <= N; rows++) {
      const c = Math.ceil(N / rows);
      if (rows > 1 && Math.ceil(N / (rows - 1)) === c) continue; // no narrower than with fewer rows
      // balanced rows (7 in three rows is 3 + 2 + 2, never 3 + 3 + 1)
      const counts = Array.from({ length: rows }, (_, r) => Math.floor(N / rows) + (r < N % rows ? 1 : 0));
      const gw = Math.max(c * CW, beltMin) + 0.3, gh = rows * CH + beltH + 0.2;
      let scale = Math.min(aspect / gw, 1 / gh); // relative px per unit
      if (rows > 1 && Math.min(...counts) === 1) scale *= 0.7; // a lone cell on a row looks broken
      if (rows === 1 && N > 5) scale *= 0.75; // a long one-row shelf reads as a skirting board
      if (!best || scale > best.scale * 1.001) best = { c, rows, counts, gw, gh, scale };
    }
    const { c, rows, counts } = best;
    const g = { CH, cols: c, rows, spots: [], belt: null };
    const gridH = rows * CH;
    // rows from the top down; y = 0 is the floor-level plank of the bottom row
    const yBase = beltH;
    let k = 0;
    counts.forEach((inRow, row) => {
      for (let col = 0; col < inRow; col++, k++) {
        const i = spots[k];
        const x = (col - (inRow - 1) / 2) * CW;
        const y0 = yBase + (rows - 1 - row) * CH; // bottom of the cell
        g.spots[i] = { i, row, x, y0, base: y0 + PLANK, cap: specs[i].cap, kind: specs[i].kind };
      }
    });
    g.rowsInfo = counts.map((inRow, r) => ({ y0: yBase + (rows - 1 - r) * CH, w: inRow * CW }));
    if (beltIdx >= 0) {
      const w = Math.max(c * CW, beltMin);
      g.belt = { i: beltIdx, x0: -w / 2, w, y: 0.42 };
      g.spots[beltIdx] = { i: beltIdx, belt: true };
    }
    g.box = new THREE.Box3(new THREE.Vector3(-Math.max(c * CW, g.belt ? g.belt.w : 0) / 2 - 0.12, 0, -0.5), new THREE.Vector3(Math.max(c * CW, g.belt ? g.belt.w : 0) / 2 + 0.12, yBase + gridH + 0.1, DEPTH / 2));
    return g;
  }

  // ---------------------------------------------------------------- static shelf meshes
  function buildShelf() {
    if (shelf) {
      root.remove(shelf);
      const keep = new Set(Object.values(mats));
      shelf.traverse((o) => {
        if (o.geometry && !o.userData.shared) o.geometry.dispose();
        if (o.material && !keep.has(o.material)) o.material.dispose();
      });
    }
    shelf = new THREE.Group();
    for (const sp of geo.spots) if (sp) sp.padlock = sp.pane = null;
    const wood = [], dark = [], back = [], lip = [];
    const box = (list, w, h, d, x, y, z) => {
      const b = new THREE.BoxGeometry(w, h, d);
      b.translate(x, y, z);
      list.push(b);
    };
    const T = 0.07; // wall thickness
    const done = completedTypes(level, stateStacks());
    for (const r of geo.rowsInfo) {
      const h = geo.CH;
      box(back, r.w, h, 0.05, 0, r.y0 + h / 2, -DEPTH / 2 + 0.03);
      box(wood, r.w + 2 * T, PLANK, DEPTH, 0, r.y0 + PLANK / 2, 0); // the plank the items stand on
      box(dark, r.w + 2 * T, PLANK * 0.7, DEPTH, 0, r.y0 + h - PLANK * 0.35, 0); // the top of the cell
      box(dark, T, h, DEPTH, -r.w / 2 - T / 2, r.y0 + h / 2, 0);
      box(dark, T, h, DEPTH, r.w / 2 + T / 2, r.y0 + h / 2, 0);
    }
    for (const s of geo.spots) {
      if (!s || s.belt) continue;
      const spec = level.specs[s.i];
      // dividers between cells (one on the right of each cell except the row's last)
      const rowCells = geo.spots.filter((q) => q && !q.belt && q.row === s.row);
      const last = Math.max(...rowCells.map((q) => q.x));
      if (s.x < last - 0.01) box(dark, T * 0.8, geo.CH - PLANK, DEPTH * 0.98, s.x + CW / 2, s.y0 + geo.CH / 2, 0);
      if (spec.kind === 'cubby') {
        // a small cubbyhole: solid wood above its 1-2 open slots, the opening trimmed in mustard
        const hole = spec.cap * IH + IH * 0.5;
        const top = s.base + hole;
        const fill = s.y0 + geo.CH - PLANK * 0.7 - top;
        box(wood, CW - 0.04, fill, DEPTH * 0.96, s.x, top + fill / 2, 0);
        const lz = DEPTH / 2 + 0.005, lw = 0.07;
        box(lip, CW - 0.06, lw, 0.05, s.x, top - lw / 2, lz);
        box(lip, lw, hole, 0.05, s.x - CW / 2 + 0.03 + lw / 2, s.base + hole / 2, lz);
        box(lip, lw, hole, 0.05, s.x + CW / 2 - 0.03 - lw / 2, s.base + hole / 2, lz);
      }
    }
    const add = (list, mat) => {
      if (!list.length) return;
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = true;
      m.receiveShadow = true;
      shelf.add(m);
      list.forEach((g) => g.dispose());
    };
    add(wood, mats.wood);
    add(dark, mats.woodDark);
    add(back, mats.back);
    add(lip, mats.lip);
    // capacity ghosts: a recessed slot on the back panel for every place in a bay, so you can
    // see at a glance how many more fit (labelled bays show their kind's emblem instead)
    const darkBack = new THREE.Color(mats.back.color).getHSL({}).l < 0.3;
    const ghost = new THREE.MeshStandardMaterial({ color: mats.back.color.clone().offsetHSL(0, 0, darkBack ? 0.09 : -0.09), roughness: 1 });
    const ghostGeo = [];
    for (const s of geo.spots) {
      if (!s || s.belt || level.specs[s.i].kind === 'tag') continue;
      for (let k = 0; k < s.cap; k++) box(ghostGeo, IW * 0.86, IH * 0.74, 0.012, s.x, s.base + (k + 0.5) * IH, -DEPTH / 2 + 0.062);
    }
    if (ghostGeo.length) {
      const gm = new THREE.Mesh(mergeGeometries(ghostGeo), ghost);
      shelf.add(gm);
      ghostGeo.forEach((g) => g.dispose());
    }
    // labels, padlocks
    for (const s of geo.spots) {
      if (!s || s.belt) continue;
      const spec = level.specs[s.i];
      if (spec.kind === 'tag') {
        // the label hangs INSIDE its own bay (on the back panel, under the bay's top plank, so it
        // can't be read as the next row's), the back is tinted in its kind, every slot shows a
        // ghost of the emblem that must finish there, and the plank's front edge is coloured too
        const col = colorOf(spec.tag);
        // a paper tag hanging at the front right corner of the bay, just under its own top plank
        const ly = s.y0 + geo.CH - PLANK * 0.7 - 0.13;
        const lx = s.x + CW * 0.24;
        const plate = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.22, 0.03, 2, 0.03), mats.label);
        plate.position.set(lx, ly, DEPTH / 2 - 0.03);
        plate.rotation.z = -0.06;
        const em = new THREE.Mesh(G.labelEmblems[spec.tag], new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }));
        em.position.set(lx, ly, DEPTH / 2 - 0.01);
        em.rotation.z = -0.06;
        em.scale.setScalar(0.9);
        em.userData.shared = true;
        const string = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.06, 0.01), mats.ink);
        string.position.set(lx, ly + 0.13, DEPTH / 2 - 0.03);
        const tint = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.08, geo.CH - PLANK * 1.4), new THREE.MeshStandardMaterial({ color: col, roughness: 1, transparent: true, opacity: 0.26 }));
        tint.position.set(s.x, s.y0 + geo.CH / 2, -DEPTH / 2 + 0.06);
        const gm = new THREE.MeshStandardMaterial({ color: col, roughness: 1, transparent: true, opacity: 0.42 });
        const gg = emblemGeometry(KINDS[spec.tag].name, 0.24, 0.01);
        for (let k = 0; k < spec.cap; k++) {
          const g1 = new THREE.Mesh(gg, gm);
          g1.position.set(s.x, s.base + (k + 0.5) * IH, -DEPTH / 2 + 0.07);
          g1.userData.shared = k > 0; // one geometry for all the slots: dispose it once
          shelf.add(g1);
        }
        const strip = new THREE.Mesh(new THREE.BoxGeometry(CW - 0.06, 0.06, 0.02), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }));
        strip.position.set(s.x, s.y0 + PLANK * 0.5, DEPTH / 2 + 0.01);
        shelf.add(plate, em, string, tint, strip);
      }
      if (spec.kind === 'lock' && !done.has(spec.key)) {
        const lock = padlock(spec.key);
        lock.position.set(s.x, s.base + Math.min(spec.cap * IH * 0.5, 0.7), DEPTH / 2 - 0.02);
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.1, geo.CH - PLANK * 1.7), mats.frost);
        pane.position.set(s.x, s.y0 + geo.CH / 2, DEPTH / 2 - 0.05);
        s.padlock = lock;
        s.pane = pane;
        shelf.add(pane, lock);
      }
    }
    if (geo.belt) buildBelt();
    root.add(shelf);
  }

  function padlock(kind) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.42, 0.16, 3, 0.06), mats.brass);
    const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 20, Math.PI), mats.steel);
    shackle.position.y = 0.2;
    const em = new THREE.Mesh(G.labelEmblems[kind], new THREE.MeshStandardMaterial({ color: colorOf(kind), roughness: 0.5 }));
    em.userData.shared = true;
    em.position.z = 0.085;
    em.scale.setScalar(1.1);
    body.castShadow = shackle.castShadow = true;
    g.add(body, shackle, em);
    return g;
  }

  function buildBelt() {
    const b = geo.belt;
    const belt = new THREE.Mesh(new RoundedBoxGeometry(b.w, 0.16, 0.86, 3, 0.07), mats.rubber);
    belt.position.set(0, b.y - IH / 2 - 0.08, 0);
    belt.receiveShadow = true;
    const n = Math.floor(b.w / 0.42);
    const rollers = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.9, 10), mats.roller, n);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    for (let k = 0; k < n; k++) rollers.setMatrixAt(k, m.compose(new THREE.Vector3(b.x0 + 0.21 + k * 0.42, b.y - IH / 2 - 0.2, 0), q, new THREE.Vector3(1, 1, 1)));
    // chevrons on the front edge, pointing at the front of the queue (left)
    const chev = new THREE.Shape();
    chev.moveTo(0.06, 0.07); chev.lineTo(-0.04, 0); chev.lineTo(0.06, -0.07); chev.lineTo(0.09, -0.05); chev.lineTo(0.02, 0); chev.lineTo(0.09, 0.05);
    const cg = new THREE.ShapeGeometry(chev);
    const cm = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: 0xffe27a }), 6);
    for (let k = 0; k < 6; k++) cm.setMatrixAt(k, m.makeTranslation(b.x0 + 0.5 + k * (b.w - 1) / 5, b.y - IH / 2 - 0.08, 0.44));
    shelf.add(belt, rollers, cm);
  }

  // ---------------------------------------------------------------- item placement
  const stateStacks = () => items.map((list) => list.map((it) => it.kind));
  const stateHidden = () => items.map((list) => list.map((it) => it.hidden));

  /** Where item k of spot i rests. */
  function restPos(i, k, n = items[i]?.length ?? 0) {
    const s = geo.spots[i];
    if (s.belt) {
      const b = geo.belt;
      const f = n - 1 - k; // 0 = the front of the queue (left)
      const gap = n > 2 ? Math.min(IW * 0.82, (b.w - IW * 1.85) / (n - 2)) : IW * 0.82;
      const x = f === 0 ? b.x0 + IW * 0.6 : b.x0 + IW * 1.45 + (f - 1) * gap;
      return { p: new THREE.Vector3(x, b.y - (f === 0 ? 0 : IH * 0.2), 0), s: f === 0 ? 1 : 0.6 };
    }
    return { p: new THREE.Vector3(s.x, s.base + (k + 0.5) * IH + 0.002, 0), s: 1 };
  }

  function setState(stacks, hidden) {
    items = stacks.map((list, i) =>
      list.map((kind, k) => {
        const r = restPos(i, k, list.length);
        return { kind, hidden: !!hidden?.[i]?.[k], p: r.p, s: new THREE.Vector3(r.s, r.s, r.s), r: 0 };
      }),
    );
    buildRibbons();
    write();
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const off = new THREE.Vector3();
  /** Write every item into the instanced meshes. */
  function write() {
    if (!slabIM) return;
    let ns = 0, nw = 0, nq = 0, nstr = 0;
    const ne = KINDS.map(() => 0);
    const col = new THREE.Color();
    for (const list of items) {
      for (const it of list) {
        q.setFromAxisAngle(zAxis, it.r);
        m4.compose(it.p, q, it.s);
        if (it.hidden) {
          wrapIM.setMatrixAt(nw++, m4);
          qIM.setMatrixAt(nq++, m4);
          for (const dx of [-0.24, 0.24]) {
            off.set(dx * it.s.x, 0, 0).applyQuaternion(q).add(it.p);
            stringIM.setMatrixAt(nstr++, m4.clone().setPosition(off));
          }
        } else {
          slabIM.setMatrixAt(ns, m4);
          slabIM.setColorAt(ns++, col.copy(colorOf(it.kind)));
          emblemIMs[it.kind].setMatrixAt(ne[it.kind]++, m4);
        }
      }
    }
    slabIM.count = ns;
    wrapIM.count = nw;
    qIM.count = nq;
    stringIM.count = nstr;
    emblemIMs.forEach((im, k) => (im.count = ne[k]));
    for (const im of [slabIM, wrapIM, qIM, stringIM, ...emblemIMs]) im.instanceMatrix.needsUpdate = true;
    if (slabIM.instanceColor) slabIM.instanceColor.needsUpdate = true;
    world.invalidate();
  }

  // ---------------------------------------------------------------- ribbons (finished stacks)
  const lockBodyGeo = new RoundedBoxGeometry(0.16, 0.13, 0.06, 2, 0.02);
  const lockShackleGeo = new THREE.TorusGeometry(0.045, 0.014, 6, 14, Math.PI);
  /** A gold ribbon round a finished stack: a band down the front and a bow on top. */
  function ribbonFor(i) {
    const s = geo.spots[i];
    const n = items[i].length;
    const g = new THREE.Group();
    const h = n * IH + 0.03;
    const band = new THREE.Group(); // grows upward during the tie
    const front = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.02), mats.ribbon);
    front.position.set(0, h / 2, ID / 2 + 0.012);
    const topB = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, ID + 0.02), mats.ribbon);
    topB.position.set(0, h + 0.005, 0);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.035, h, 0.022), mats.ribbonEdge);
    edge.position.set(0, h / 2, ID / 2 + 0.014);
    band.add(front, topB, edge);
    band.position.set(s.x - 0.3, s.base - 0.01, 0); // off to the side: the emblems stay readable
    const bow = new THREE.Group();
    const loopGeo = new THREE.TorusGeometry(0.11, 0.035, 8, 18);
    const L = new THREE.Mesh(loopGeo, mats.ribbon);
    const R = new THREE.Mesh(loopGeo, mats.ribbon);
    L.scale.set(1.25, 0.8, 1);
    R.scale.set(1.25, 0.8, 1);
    L.position.set(-0.13, 0.06, 0);
    R.position.set(0.13, 0.06, 0);
    L.rotation.z = -0.35;
    R.rotation.z = 0.35;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), mats.ribbon);
    knot.position.y = 0.04;
    const tailGeo = new THREE.BoxGeometry(0.06, 0.2, 0.02);
    const tL = new THREE.Mesh(tailGeo, mats.ribbon);
    const tR = new THREE.Mesh(tailGeo, mats.ribbon);
    tL.position.set(-0.06, -0.06, 0.02);
    tR.position.set(0.06, -0.06, 0.02);
    tL.rotation.z = 0.4;
    tR.rotation.z = -0.4;
    bow.add(L, R, knot, tL, tR);
    bow.position.set(s.x - 0.3, s.base + h + 0.06, ID / 2 + 0.03);
    // a little brass padlock on the band: a finished stack is locked in place
    const lock = new THREE.Group();
    const body = new THREE.Mesh(lockBodyGeo, mats.brass);
    const shackle = new THREE.Mesh(lockShackleGeo, mats.steel);
    shackle.position.y = 0.055;
    lock.add(body, shackle);
    lock.position.set(0, h * 0.55, ID / 2 + 0.04);
    lock.userData.shared = true;
    body.userData.shared = shackle.userData.shared = true;
    band.add(lock);
    for (const o of [front, topB, L, R, knot]) o.castShadow = true;
    g.add(band, bow);
    g.userData = { band, bow, i };
    return g;
  }
  function buildRibbons() {
    ribbons.traverse((o) => o.geometry && !o.userData.shared && o.geometry.dispose());
    ribbons.clear();
    items.forEach((list, i) => {
      if (isCompleteStack(level.specs[i], list.map((it) => it.kind), level.K, level)) ribbons.add(ribbonFor(i));
    });
  }

  // ---------------------------------------------------------------- animation
  // Each tween stamps the items it drives; a newer tween on an item takes over from an older one.
  let animSeq = 0;
  /** Lift (or lower) the top run of spot i. */
  function lift(i, up) {
    const list = items[i];
    const run = topRun(list.map((it) => it.kind));
    const movers = list.slice(list.length - run);
    const belt = geo.spots[i].belt;
    const from = movers.map((it) => it.p.y);
    const to = movers.map((it, k) => restPos(i, list.length - run + k).p.y + (up ? IH * (belt ? 0.9 : LIFT) : 0));
    const r0 = movers.map((it) => it.r);
    const tok = ++animSeq;
    movers.forEach((it) => (it.anim = tok));
    return world.tween(up ? 180 : 140, (t) => {
      movers.forEach((it, k) => {
        if (it.anim !== tok) return;
        it.p.y = from[k] + (to[k] - from[k]) * t;
        it.r = up ? r0[k] + (0.04 * (k % 2 ? -1 : 1) - r0[k]) * t : r0[k] * (1 - t);
      });
      write();
    }, up ? ease.back : ease.out);
  }

  /** Move the top n items of spot i to spot j (state already applied by the caller). */
  async function move(i, j, n) {
    const src = items[i];
    const movers = src.splice(src.length - n, n);
    const dst = items[j];
    const base = dst.length;
    dst.push(...movers);
    // the belt queue slides forward
    const beltSlide = geo.spots[i].belt ? src.map((it, k) => ({ it, a: it.p.clone(), b: restPos(i, k).p, sa: it.s.x, sb: restPos(i, k).s })) : [];
    const plan = movers.map((it, k) => {
      const r = restPos(j, base + k);
      return { it, a: it.p.clone(), b: r.p, sa: it.s.x, sb: r.s, r0: it.r };
    });
    const tok = ++animSeq;
    for (const pl of plan) pl.it.anim = tok;
    for (const bs of beltSlide) bs.it.anim = tok;
    const peak = Math.max(...plan.map((p) => Math.max(p.a.y, p.b.y))) + IH * 0.9;
    const dur = 300 + Math.min(200, plan[0].a.distanceTo(plan[0].b) * 40);
    await world.tween(dur, (t) => {
      plan.forEach((pl, k) => {
        if (pl.it.anim !== tok) return;
        const tt = Math.min(1, Math.max(0, (t * (1 + 0.12 * (plan.length - 1)) - 0.12 * (plan.length - 1 - k))));
        const e = ease.inOut(tt);
        pl.it.p.x = pl.a.x + (pl.b.x - pl.a.x) * e;
        pl.it.p.z = Math.sin(e * Math.PI) * 0.35; // swing a little towards the camera
        // up and over: a parabola through the peak
        const up = pl.a.y + (peak - pl.a.y) * Math.sin(Math.min(1, e * 2) * Math.PI / 2);
        const down = peak + (pl.b.y - peak) * Math.max(0, (e - 0.5) * 2) ** 2;
        pl.it.p.y = e < 0.5 ? up : down;
        pl.it.r = pl.r0 * (1 - e) + Math.sin(e * Math.PI) * 0.12 * (k % 2 ? 1 : -1);
        const sc = pl.sa + (pl.sb - pl.sa) * e;
        pl.it.s.set(sc, sc, sc);
      });
      beltSlide.forEach((bs) => {
        if (bs.it.anim !== tok) return;
        bs.it.p.lerpVectors(bs.a, bs.b, ease.out(t));
        const sc = bs.sa + (bs.sb - bs.sa) * t;
        bs.it.s.set(sc, sc, sc);
      });
      write();
    });
    // the settle: a soft squash as the clay lands
    await world.tween(220, (t) => {
      const k = Math.sin(t * Math.PI) * (1 - t);
      for (const pl of plan) {
        if (pl.it.anim !== tok) continue;
        pl.it.s.set(pl.sb * (1 + 0.1 * k), pl.sb * (1 - 0.16 * k), pl.sb * (1 + 0.1 * k));
        pl.it.r = 0;
        pl.it.p.z = 0;
      }
      write();
    });
  }

  /** A little shake: wrong target, locked, finished. */
  function nudge(i) {
    const list = items[i];
    const x0 = list.map((it) => it.p.x);
    const tok = ++animSeq;
    list.forEach((it) => (it.anim = tok));
    return world.tween(260, (t) => {
      const d = Math.sin(t * Math.PI * 4) * 0.06 * (1 - t);
      list.forEach((it, k) => it.anim === tok && (it.p.x = x0[k] + d));
      write();
    });
  }

  /** Tie the ribbon on a stack that was just finished: the stack squeezes, the band runs up,
   *  the bow pops on top, and a ring of gold sparks bursts from it. */
  async function tie(i) {
    const r = ribbonFor(i);
    const { band, bow } = r.userData;
    ribbons.add(r);
    band.scale.y = 0.01;
    bow.scale.setScalar(0.01);
    const list = items[i].slice();
    const tok = ++animSeq;
    list.forEach((it) => (it.anim = tok));
    const NS = 18; // sparkles: a ring from the bow plus a few up the stack
    const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.06), mats.ribbon, NS);
    sparks.visible = false;
    root.add(sparks);
    const y0 = list.map((it) => it.p.y);
    const hop = opts.still ? 0 : IH * 0.55;
    await world.tween(opts.still ? 160 : 380, (t) => {
      band.scale.y = Math.max(0.01, Math.min(1, t * 1.4));
      const k = Math.sin(t * Math.PI) * 0.08; // a little hug...
      const up = Math.sin(Math.min(1, t * 1.25) * Math.PI) * hop; // ...and the whole stack bounces
      list.forEach((it, n) => {
        if (it.anim !== tok) return;
        it.s.set(1 - k, 1 + k * 0.6, 1 - k * 0.5);
        it.p.y = y0[n] + up * (1 + n * 0.12);
      });
      r.position.y = up; // the ribbon rides along
      write();
    }, ease.out);
    list.forEach((it, n) => {
      if (it.anim !== tok) return;
      it.s.set(1, 1, 1);
      it.p.y = y0[n];
    });
    r.position.y = 0;
    if (opts.still) {
      bow.scale.setScalar(1);
      root.remove(sparks);
      write();
      return;
    }
    sparks.visible = true;
    const c = bow.position.clone();
    const m = new THREE.Matrix4();
    await world.tween(420, (t) => {
      bow.scale.setScalar(Math.max(0.01, ease.back(Math.min(1, t * 1.6))));
      bow.rotation.z = Math.sin(t * Math.PI * 3) * 0.15 * (1 - t);
      for (let k = 0; k < NS; k++) {
        const ring = k < 10;
        const a = ring ? (k / 10) * Math.PI * 2 : (k - 10) * 2.4;
        const d = ring ? 0.1 + t * 0.6 : 0.5 + 0.1 * Math.sin(k);
        const sc = Math.max(0.01, ring ? 1 - t : Math.sin(Math.min(1, t * 1.3) * Math.PI));
        const yy = ring ? c.y + Math.sin(a) * d * 0.8 + 0.1 : geo.spots[i].base + ((k - 10) / 8) * items[i].length * IH + t * 0.3;
        m.makeRotationZ(a + t * 4).setPosition(ring ? c.x + Math.cos(a) * d : geo.spots[i].x + Math.cos(a) * d, yy, c.z + 0.05);
        m.scale(new THREE.Vector3(sc, sc, sc));
        sparks.setMatrixAt(k, m);
      }
      sparks.instanceMatrix.needsUpdate = true;
      world.invalidate();
    });
    root.remove(sparks);
    sparks.geometry.dispose();
    bow.rotation.z = 0;
    world.invalidate();
  }

  /** The padlock of spot i drops away. */
  function unlock(i) {
    const s = geo.spots[i];
    if (!s.padlock) return Promise.resolve();
    const lock = s.padlock, pane = s.pane;
    const y0 = lock.position.y;
    pane.material = pane.material.clone();
    return world.tween(600, (t) => {
      lock.children[1].position.y = 0.2 + Math.min(1, t * 3) * 0.12; // the shackle pops
      lock.position.y = y0 - Math.max(0, t - 0.25) ** 2 * 3;
      lock.rotation.z = Math.max(0, t - 0.25) * 0.8;
      lock.position.z = DEPTH / 2 + t * 0.4;
      pane.material.opacity = 0.32 * (1 - t);
      world.invalidate();
    }).then(() => {
      lock.parent?.remove(lock);
      pane.parent?.remove(pane);
      if (s.padlock === lock) s.padlock = s.pane = null; // an undo may have rebuilt the shelf meanwhile
    });
  }

  /** Hidden flags changed (a wrap came to the top and opened): returns the spots revealed. */
  function syncHidden(hidden) {
    const out = [];
    items.forEach((list, i) =>
      list.forEach((it, k) => {
        const h = !!hidden?.[i]?.[k];
        if (it.hidden && !h) out.push(i);
        it.hidden = h;
      }),
    );
    write();
    return out;
  }

  /** The top item of spot i swells and settles (a wrap just opened). */
  function pop(i) {
    const it = items[i][items[i].length - 1];
    if (!it) return Promise.resolve();
    const s0 = it.s.x;
    const tok = ++animSeq;
    it.anim = tok;
    return world.tween(380, (t) => {
      if (it.anim !== tok) return;
      const k = 1 + Math.sin(t * Math.PI) * 0.18 * (1 - t * 0.5);
      it.s.set(s0 * k, s0 * k, s0 * k);
      it.r = Math.sin(t * Math.PI * 2) * 0.12 * (1 - t);
      write();
    });
  }

  /** Win: every item hops, in a wave from left to right. */
  function celebrate() {
    if (opts.still) return Promise.resolve();
    const all = [];
    items.forEach((list) => list.forEach((it, k) => all.push({ it, y: it.p.y, d: (it.p.x + 6) * 0.05 + k * 0.03 })));
    const tok = ++animSeq;
    all.forEach((a) => (a.it.anim = tok));
    const span = Math.max(0, ...all.map((a) => a.d));
    return world.tween(900 + span * 600, (t) => {
      const T = t * (1 + span);
      for (const a of all) {
        if (a.it.anim !== tok) continue;
        const u = Math.min(1, Math.max(0, (T - a.d) / 1));
        a.it.p.y = a.y + Math.sin(u * Math.PI) * IH * 0.7 * (1 - u * 0.4);
        a.it.r = Math.sin(u * Math.PI * 2) * 0.06;
      }
      write();
    });
  }

  /** Glowing markers on the planks of the spots a lifted run may go to. */
  function showTargets(list) {
    targets.traverse((o) => o.geometry && o.geometry.dispose());
    targets.clear();
    for (const j of list) {
      const s = geo.spots[j];
      if (s.belt) continue;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(CW * 0.78, 0.035, 0.1), mats.target);
      bar.position.set(s.x, s.y0 + PLANK + 0.01, DEPTH / 2 - 0.02);
      targets.add(bar);
    }
    world.invalidate();
  }

  // ---------------------------------------------------------------- hint: glowing bays + an arc
  const hintMats = {
    from: new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.95 }),
    to: new THREE.MeshBasicMaterial({ color: 0x7fd36e, transparent: true, opacity: 0.95 }),
    arc: new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.9 }),
  };
  let hintPulse = null;
  function clearHint() {
    hintG.traverse((o) => o.geometry && o.geometry.dispose());
    hintG.clear();
    if (hintPulse) world.onFrame.delete(hintPulse);
    hintPulse = null;
    world.invalidate();
  }
  /** Where a hint arc starts/ends on spot i: just above its top piece (front of the belt). */
  function hintPoint(i, put) {
    const s = geo.spots[i];
    const list = items[i] || [];
    if (s.belt) {
      const p = list.length ? list[list.length - 1].p : new THREE.Vector3(geo.belt.x0 + 0.6, geo.belt.y, 0);
      return new THREE.Vector3(p.x, p.y + IH * 0.7, ID / 2 + 0.05);
    }
    const n = list.length + (put ? 0.5 : 0);
    return new THREE.Vector3(s.x, s.base + Math.max(0.5, n) * IH + IH * 0.25, ID / 2 + 0.05);
  }
  function bayFrame(i, mat) {
    const s = geo.spots[i];
    const g = new THREE.Group();
    let x0, x1, y0, y1;
    if (s.belt) {
      const p = hintPoint(i).x;
      [x0, x1, y0, y1] = [p - IW * 0.6, p + IW * 0.6, geo.belt.y - IH * 0.8, geo.belt.y + IH * 0.8];
    } else [x0, x1, y0, y1] = [s.x - CW / 2 + 0.06, s.x + CW / 2 - 0.06, s.y0 + PLANK * 0.6, s.y0 + geo.CH - PLANK * 0.5];
    const t = 0.055, z = DEPTH / 2 + 0.04;
    const bar = (w, h, x, y) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), mat);
      m.position.set(x, y, z);
      g.add(m);
    };
    bar(x1 - x0, t, (x0 + x1) / 2, y0);
    bar(x1 - x0, t, (x0 + x1) / 2, y1);
    bar(t, y1 - y0, x0, (y0 + y1) / 2);
    bar(t, y1 - y0, x1, (y0 + y1) / 2);
    return g;
  }
  /** Show the move i -> j: the source bay glows gold, the target green, an arc joins them. */
  function showHint(i, j) {
    clearHint();
    hintG.add(bayFrame(i, hintMats.from), bayFrame(j, hintMats.to));
    const a = hintPoint(i), b = hintPoint(j, true);
    const mid = a.clone().lerp(b, 0.5);
    mid.y = Math.max(a.y, b.y) + 0.6 + Math.abs(a.x - b.x) * 0.12;
    mid.z += 0.35;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.035, 6, false), hintMats.arc);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 10), hintMats.arc);
    head.position.copy(b);
    const dir = b.clone().sub(curve.getPoint(0.92)).normalize();
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    hintG.add(tube, head);
    let t = 0;
    hintPulse = (dt) => {
      if (opts.still) return;
      t += dt;
      const k = 0.6 + 0.4 * Math.sin(t * 5);
      hintMats.from.opacity = hintMats.to.opacity = 0.55 + 0.4 * k;
      hintMats.arc.opacity = 0.5 + 0.45 * k;
      world.invalidate();
    };
    world.onFrame.add(hintPulse);
    world.invalidate();
  }

  // ---------------------------------------------------------------- level start: show the goals
  const goalMat = new THREE.MeshBasicMaterial({ color: 0x7fd36e, transparent: true, opacity: 0.95 });
  let goalPulse = null;
  function clearGoals() {
    goalG.traverse((o) => o.geometry && o.geometry.dispose());
    goalG.clear();
    if (goalPulse) world.onFrame.delete(goalPulse);
    goalPulse = null;
    world.invalidate();
  }
  /** Green frames pulse round these bays (the labelled shelves) a few times, then fade out. */
  function showGoals(list, secs = 3.6) {
    clearGoals();
    for (const i of list) if (geo.spots[i] && !geo.spots[i].belt) goalG.add(bayFrame(i, goalMat));
    if (!goalG.children.length) return;
    let t = 0;
    goalPulse = (dt) => {
      t += opts.still ? secs : dt; // reduced motion: no pulsing, just gone at the end
      if (t >= secs) return clearGoals();
      const fade = Math.min(1, (secs - t) / 0.6);
      goalMat.opacity = (0.45 + 0.5 * (0.5 + 0.5 * Math.cos(t * Math.PI * 2 * 1.1))) * fade;
      world.invalidate();
    };
    if (opts.still) goalMat.opacity = 0.9;
    world.onFrame.add(goalPulse);
    world.invalidate();
  }

  // ---------------------------------------------------------------- picking + screen positions
  /** Screen rectangle (CSS px) of spot i: its whole cell. */
  function spotRect(i) {
    const s = geo.spots[i];
    let x0, x1, y0, y1;
    if (s.belt) {
      const b = geo.belt;
      [x0, x1, y0, y1] = [b.x0, b.x0 + b.w, b.y - IH * 0.9, b.y + IH * 1.2];
    } else {
      [x0, x1, y0, y1] = [s.x - CW / 2, s.x + CW / 2, s.y0, s.y0 + geo.CH];
    }
    const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].flatMap(([x, y]) => [new THREE.Vector3(x, y, DEPTH / 2), new THREE.Vector3(x, y, -DEPTH / 2)]).map((v) => world.toScreen(v));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  function spotAt(x, y) {
    if (!geo) return -1;
    let best = -1, bestD = Infinity;
    for (const s of geo.spots) {
      if (!s) continue;
      const r = spotRect(s.i);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
        const d = Math.abs(x - (r.x + r.w / 2)); // overlapping rects (perspective): nearest centre wins
        if (d < bestD) {
          bestD = d;
          best = s.i;
        }
      }
    }
    return best;
  }

  /** Screen point just above the top item of spot i (for the hint hand). */
  function topScreen(i, lifted = false) {
    const list = items[i];
    const s = geo.spots[i];
    if (s.belt) {
      const p = list.length ? list[list.length - 1].p : new THREE.Vector3(geo.belt.x0 + 0.6, geo.belt.y, 0);
      return world.toScreen(new THREE.Vector3(p.x, p.y + (lifted ? IH : 0), ID / 2));
    }
    const y = s.base + Math.max(1, list.length) * IH - IH * 0.3 + (lifted ? IH * LIFT : 0);
    return world.toScreen(new THREE.Vector3(s.x + 0.1, y, ID / 2));
  }

  // ---------------------------------------------------------------- build / relayout
  function build(lv, stacks, hidden, area) {
    level = lv;
    geo = computeLayout(lv, area.w / Math.max(1, area.h));
    items = stacks.map((l) => l.map((kind) => ({ kind })));
    clearHint();
    clearGoals();
    buildShelf();
    setState(stacks, hidden);
    showTargets([]);
    world.frame(geo.box, area);
  }

  /** The screen area changed. Same aspect class and only a small change: just glide the camera. */
  function relayout(area, { glide = false } = {}) {
    if (!level) return;
    const next = computeLayout(level, area.w / Math.max(1, area.h));
    if (glide && next.cols === geo.cols) {
      world.frame(geo.box, area, 260);
      return;
    }
    const stacks = stateStacks(), hidden = stateHidden();
    world.killTweens();
    clearGoals();
    geo = next;
    buildShelf();
    setState(stacks, hidden);
    showTargets([]);
    world.frame(geo.box, area);
  }

  /** The shelf for a padlock that opened mid-level: rebuild without it (after the drop). */
  function refreshShelf() {
    buildShelf();
  }

  /** Screen rectangle (CSS px) of the whole shelf unit. */
  function boardRect() {
    if (!geo) return null;
    const b = geo.box;
    const pts = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(world.toScreen(new THREE.Vector3(x, y, z)));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  }

  return {
    build, relayout, showGoals, clearGoals, setTheme, setOptions, setState, syncHidden, showHint, clearHint, lift, move, nudge, tie, unlock, pop, celebrate, showTargets, spotAt, spotRect, topScreen, boardRect, refreshShelf,
    get geo() {
      return geo;
    },
    get level() {
      return level;
    },
  };
}
