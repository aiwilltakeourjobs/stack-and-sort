// The cosy room behind the shelves: striped wallpaper, a floor, and (when the screen has
// room beside the bookcase) a window and a potted plant, so big screens never look empty.
import { layout } from '../layout.js';
import { darken, lighten } from '../theme.js';

export function drawRoom(scene, t, geo = null, { floor = true } = {}) {
  const { W, H } = layout;
  const g = scene.add.graphics();
  g.fillStyle(t.wall, 1);
  g.fillRect(0, 0, W, H);
  const sw = Math.max(36, Math.round(W / 26));
  g.fillStyle(t.wall2, 1);
  for (let x = sw / 2; x < W; x += sw * 2) g.fillRect(x, 0, sw, H);
  if (!floor) return g; // scrolling screens: wallpaper only, nothing that would cut across the content
  // floor and skirting board
  const fy = H - Math.max(layout.bottom, H * 0.06);
  g.fillStyle(t.floor, 1);
  g.fillRect(0, fy, W, H - fy);
  g.fillStyle(darken(t.floor, 0.15), 1);
  for (let x = 0; x < W; x += 120) g.fillRect(x, fy, 2, H - fy);
  g.fillStyle(lighten(t.wood, 0.1), 1);
  g.fillRect(0, fy - 14, W, 14);
  if (!geo) return g;
  // free wall beside the bookcase (inside the board area, not under the right-hand column)
  const v = layout.view;
  const bw = Math.max(geo.gridW, geo.belt ? geo.belt.w : 0);
  const left = (v.w - bw) / 2, right = left;
  const side = Math.min(left, right);
  const u = Math.min(side * 0.7, H * 0.28);
  if (side < 150 || u < 90) return g;
  // a window on the left
  const wx = v.x + left / 2, wy = v.y + v.h * 0.38;
  const ww = u, wh = u * 1.25;
  g.fillStyle(darken(t.wood, 0.05), 1);
  g.fillRoundedRect(wx - ww / 2 - 10, wy - wh / 2 - 10, ww + 20, wh + 20, 10);
  const night = t.id === 'gems';
  g.fillStyle(night ? 0x1b2550 : 0xbfe3f5, 1);
  g.fillRect(wx - ww / 2, wy - wh / 2, ww, wh);
  if (night) {
    g.fillStyle(0xfff3c4, 1);
    g.fillCircle(wx + ww * 0.2, wy - wh * 0.22, ww * 0.12);
    g.fillStyle(0x1b2550, 1);
    g.fillCircle(wx + ww * 0.26, wy - wh * 0.26, ww * 0.1);
    g.fillStyle(0xffffff, 0.8);
    for (const [a, b] of [[-0.3, -0.3], [-0.1, 0.1], [0.3, 0.2], [-0.25, 0.3]]) g.fillCircle(wx + a * ww, wy + b * wh, 2);
  } else {
    g.fillStyle(0xffffff, 0.9);
    g.fillEllipse(wx - ww * 0.15, wy - wh * 0.2, ww * 0.42, ww * 0.16);
    g.fillEllipse(wx + ww * 0.2, wy + wh * 0.05, ww * 0.34, ww * 0.12);
  }
  g.fillStyle(darken(t.wood, 0.05), 1);
  g.fillRect(wx - 5, wy - wh / 2, 10, wh);
  g.fillRect(wx - ww / 2, wy - 5, ww, 10);
  // the sill
  g.fillStyle(lighten(t.wood, 0.15), 1);
  g.fillRect(wx - ww / 2 - 18, wy + wh / 2 + 8, ww + 36, 12);
  // a potted plant on the right, standing on the floor
  const px = v.x + v.w - right / 2, py = fy;
  const ph = u * 0.6;
  g.fillStyle(0x2f7d4a, 1);
  for (const [dx, dy, r] of [[0, -1.45, 0.3], [-0.32, -1.2, 0.26], [0.32, -1.18, 0.27], [-0.16, -1.65, 0.22], [0.2, -1.6, 0.22]]) g.fillCircle(px + dx * ph, py + dy * ph, r * ph);
  g.fillStyle(0x3fa45b, 1);
  for (const [dx, dy, r] of [[-0.1, -1.5, 0.16], [0.22, -1.3, 0.14], [-0.3, -1.25, 0.12]]) g.fillCircle(px + dx * ph, py + dy * ph, r * ph);
  g.fillStyle(0xc0663c, 1);
  g.fillPoints([{ x: px - ph * 0.4, y: py - ph * 0.85 }, { x: px + ph * 0.4, y: py - ph * 0.85 }, { x: px + ph * 0.3, y: py }, { x: px - ph * 0.3, y: py }], true);
  g.fillStyle(0xa04f2b, 1);
  g.fillRect(px - ph * 0.44, py - ph * 0.92, ph * 0.88, ph * 0.14);
  return g;
}
