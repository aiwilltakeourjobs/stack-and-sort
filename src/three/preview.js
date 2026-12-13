// preview.js: small rendered pictures of each shelf theme (a cell with three pieces), made with
// the game's own renderer into a corner of its canvas and copied out as an image.
import * as THREE from 'three';
import { IH, ID, geometries, itemMaterial, kindColor } from './kit.js';

const cache = new Map();

export function themePreview(world, theme, w = 220, h = 120) {
  if (cache.has(theme.id)) return cache.get(theme.id);
  const r = world.renderer;
  const G = geometries();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(theme.wall);
  scene.add(new THREE.HemisphereLight(0xfff4e6, 0xb9a58c, theme.id === 'kiln' ? 1.1 : 1.7));
  const key = new THREE.DirectionalLight(0xfff0dc, theme.id === 'kiln' ? 1.4 : 2.2);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const mat = (c, rough = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
  const disposable = [];
  const add = (geo, m, x, y, z) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    disposable.push(geo, m);
    return mesh;
  };
  // two cells of the shelf unit
  add(new THREE.BoxGeometry(2.9, 0.14, 0.92), mat(theme.wood), 0, 0.07, 0);
  add(new THREE.BoxGeometry(2.9, 1.7, 0.05), mat(theme.back, 1), 0, 0.85, -0.43);
  add(new THREE.BoxGeometry(0.07, 1.7, 0.92), mat(theme.woodDark), 0, 0.85, 0);
  add(new THREE.BoxGeometry(0.07, 1.7, 0.92), mat(theme.woodDark), -1.45, 0.85, 0);
  add(new THREE.BoxGeometry(0.07, 1.7, 0.92), mat(theme.woodDark), 1.45, 0.85, 0);
  const item = itemMaterial(theme, theme.finish === 'gloss' ? world.envMap() : null);
  const em = new THREE.MeshStandardMaterial({ color: theme.emblem, roughness: 0.8, emissive: theme.glow ? theme.emblem : 0x000000, emissiveIntensity: theme.glow || 0 });
  disposable.push(item, em);
  const stacks = [[0, 4, 4], [2, 3, 1]];
  stacks.forEach((list, c) => {
    list.forEach((k, j) => {
      const m = item.clone();
      m.color.copy(kindColor(k, theme));
      disposable.push(m);
      const y = 0.14 + (j + 0.5) * IH;
      const x = c ? 0.72 : -0.72;
      for (const mesh of [new THREE.Mesh(G.slab, m), new THREE.Mesh(G.emblems[k], em)]) {
        mesh.position.set(x, y, 0);
        scene.add(mesh);
      }
    });
  });
  const cam = new THREE.PerspectiveCamera(30, w / h, 0.5, 50);
  cam.position.set(0, 1.25, 3.3);
  cam.lookAt(0, 0.6, 0);

  const dpr = r.getPixelRatio();
  const vp = new THREE.Vector4();
  r.getViewport(vp);
  const shadows = r.shadowMap.enabled;
  r.shadowMap.enabled = false;
  r.setScissorTest(true);
  r.setViewport(0, 0, w, h);
  r.setScissor(0, 0, w, h);
  r.render(scene, cam);
  const out = document.createElement('canvas');
  out.width = Math.round(w * dpr);
  out.height = Math.round(h * dpr);
  const cv = r.domElement;
  out.getContext('2d').drawImage(cv, 0, cv.height - out.height, out.width, out.height, 0, 0, out.width, out.height);
  r.setScissorTest(false);
  r.setViewport(vp);
  r.shadowMap.enabled = shadows;
  r.render(world.scene, world.camera); // put the real picture straight back
  for (const d of disposable) d.dispose?.();
  const url = out.toDataURL('image/png');
  cache.set(theme.id, url);
  return url;
}
