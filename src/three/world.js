// world.js: renderer, camera, lights, the room, a tiny tween engine and the render loop.
//
// Phone budget (4 GB Chromebook / mid-range phone):
//   * devicePixelRatio capped (1.25 low-end, 2 otherwise); MSAA only on capable devices
//   * one shadow-casting light with a small map fitted tightly to the shelf unit
//   * Standard materials, no textures; items drawn with InstancedMesh (board.js)
//   * renders only when something changed or moves (calm game: no wasted frames)
//   * frame-rate check: if animated frames average slower than 40 fps for ~2 s, drop to
//     DPR 1 and switch shadows off
import * as THREE from 'three';

export function createWorld(stage, { lowEnd }) {
  const maxDpr = lowEnd ? 1.25 : 2;
  const renderer = new THREE.WebGLRenderer({ antialias: !lowEnd, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap; // r18x: PCF is the soft one (PCFSoft was removed)
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 200);
  const TILT = THREE.MathUtils.degToRad(12); // a slight look down onto the shelves

  // Soft, warm light: sky/ground fill plus one key light from the upper left.
  const hemi = new THREE.HemisphereLight(0xfff4e6, 0xb9a58c, 1.6);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff0dc, 2.1);
  key.castShadow = true;
  key.shadow.mapSize.set(lowEnd ? 512 : 1024, lowEnd ? 512 : 1024);
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.5);
  rim.position.set(6, 3, 8);
  scene.add(rim);

  // The room: wall, floor and skirting. Colours come from the theme.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xefe6d8, roughness: 1 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0xd9c9b0, roughness: 0.95 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), wallMat);
  wall.position.set(0, 60, -1.2);
  wall.receiveShadow = true;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 200), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 60);
  floor.receiveShadow = true;
  scene.add(wall, floor);
  // wall panelling: thin vertical battens, one instanced mesh
  const BATTENS = 60;
  const batten = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 60, 0.06), new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 1 }), BATTENS);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < BATTENS; i++) batten.setMatrixAt(i, m4.makeTranslation((i - BATTENS / 2) * 1.6, 30, -1.17));
  batten.receiveShadow = true;
  scene.add(batten);

  function setTheme(t) {
    scene.background = new THREE.Color(t.wall);
    wallMat.color.setHex(t.wall);
    floorMat.color.setHex(t.floor);
    batten.material.color.setHex(t.wall).offsetHSL(0, 0, t.id === 'kiln' ? 0.04 : -0.035);
    const night = t.id === 'kiln';
    hemi.intensity = night ? 0.9 : 1.6;
    key.intensity = night ? 1.3 : 2.1;
    key.color.setHex(night ? 0xffd9a8 : 0xfff0dc);
    invalidate();
  }

  // ---------------------------------------------------------------- camera fit
  // The board lives in world space around `focus`; `area` is the part of the screen (CSS px)
  // left between the HUD bars. The camera backs off until the board fits the area, then a
  // view offset slides the picture so the board sits in the middle of that area.
  let size = { w: 1, h: 1 };
  let fit = { box: new THREE.Box3(new THREE.Vector3(-3, 0, -0.5), new THREE.Vector3(3, 3, 0.5)), area: null };

  let glide = null;
  /** Fit `box` into `area` (CSS px). With `dur`, the camera glides there from the old area. */
  function frame(box, area, dur = 0) {
    const from = fit.area;
    fit = { box: box.clone(), area };
    if (glide) glide.cancelled = true;
    if (!dur || !from) return applyCamera();
    const g = (glide = { cancelled: false });
    const to = { ...area };
    tween(dur, (t) => {
      if (g.cancelled) return;
      fit.area = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, w: from.w + (to.w - from.w) * t, h: from.h + (to.h - from.h) * t };
      applyCamera();
    }, ease.inOut);
  }

  function applyCamera() {
    const { w, h } = size;
    const area = fit.area || { x: 0, y: 0, w, h };
    const box = fit.box;
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    camera.aspect = w / h;
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const margin = 1.06;
    // apparent height grows a little with the tilt (we see the top of the shelf)
    const bh = (s.y * Math.cos(TILT) + s.z * Math.sin(TILT)) * margin;
    const bw = s.x * margin;
    const fh = area.h / h, fw = area.w / w;
    const dist = Math.max(bh / (2 * tanV * fh), bw / (2 * tanV * camera.aspect * fw)) + s.z / 2;
    camera.position.set(c.x, c.y + Math.sin(TILT) * dist, c.z + Math.cos(TILT) * dist);
    camera.lookAt(c);
    camera.near = Math.max(0.1, dist * 0.2);
    camera.far = dist * 6 + 50;
    // shift the picture so the board's centre lands in the middle of the area
    const ox = w / 2 - (area.x + area.w / 2);
    const oy = h / 2 - (area.y + area.h / 2);
    camera.setViewOffset(w, h, ox, oy, w, h);
    camera.updateProjectionMatrix();
    // the key light's shadow covers just the board
    key.position.set(c.x - 4, c.y + 9, c.z + 7);
    key.target.position.copy(c);
    const r = Math.max(s.x, s.y) * 0.75 + 1;
    Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 40 });
    key.shadow.camera.updateProjectionMatrix();
    invalidate();
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    size = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
    renderer.setSize(size.w, size.h);
    applyCamera();
  }

  /** CSS px on screen for a world point. */
  function toScreen(v) {
    const p = v.clone().project(camera);
    return { x: (p.x * 0.5 + 0.5) * size.w, y: (-p.y * 0.5 + 0.5) * size.h };
  }

  // ---------------------------------------------------------------- tweens + loop
  const tweens = new Set();
  let dirty = true;
  const invalidate = () => (dirty = true);

  /** Animate from 0 to 1 over `dur` ms. update(t) each frame (eased). Resolves when done. */
  function tween(dur, update, ease = (t) => t) {
    return new Promise((resolve) => {
      tweens.add({ start: performance.now(), dur, update, ease, resolve });
      dirty = true;
    });
  }
  const killTweens = () => {
    for (const t of tweens) t.resolve();
    tweens.clear();
  };

  const onFrame = new Set();
  let last = 0;
  let samples = 0, total = 0, degraded = false;
  function loop(now) {
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    for (const t of [...tweens]) {
      const k = Math.min(1, (now - t.start) / t.dur);
      t.update(t.ease(k));
      if (k >= 1) {
        tweens.delete(t);
        t.resolve();
      }
    }
    for (const f of onFrame) f(dt, now);
    const animating = tweens.size > 0;
    if (animating || dirty) {
      renderer.render(scene, camera);
      dirty = false;
      if (animating && dt > 0 && dt < 0.5) sampleFrame(dt);
    }
  }
  function sampleFrame(dt) {
    if (degraded) return;
    total += dt;
    if (++samples < 120) return;
    if (total / samples > 1 / 40) {
      degraded = true;
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = false;
      key.castShadow = false;
      scene.traverse((o) => o.material && (o.material.needsUpdate = true));
      resize();
      console.info('[world] slow device: dropped to DPR 1, shadows off');
    }
    samples = 0;
    total = 0;
  }
  const start = () => renderer.setAnimationLoop(loop); // rAF: pauses in background tabs
  const stop = () => renderer.setAnimationLoop(null);

  window.addEventListener('resize', resize);
  resize();

  return {
    renderer, scene, camera, frame, resize, toScreen, tween, killTweens, invalidate, setTheme, start, stop, onFrame,
    get size() {
      return size;
    },
    get degraded() {
      return degraded;
    },
    /** Dev/QA: run the loop by hand (a hidden browser pane throttles rAF). */
    step(now = performance.now()) {
      loop(now);
    },
  };
}

// Easings
export const ease = {
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
};
