#!/usr/bin/env node
// Make the music loop (raw 44.1 kHz stereo float32 in and out):
//   ffmpeg -i calm_track-loop.ogg -f f32le -ar 44100 -ac 2 raw.f32
//   node tools/music/make-loop.mjs raw.f32 padded.f32 3 0.5      (3 s crossfade, 0.5 s pad)
//   ffmpeg -f f32le -ar 44100 -ac 2 -i padded.f32 -c:a libopus -b:a 64k -application audio calm-track.ogg
//   ffmpeg -f f32le -ar 44100 -ac 2 -i padded.f32 -c:a aac_at -b:a 80k calm-track.m4a
// loopFrames it prints is MUSIC_LOOP in src/audio.js; padSeconds is MUSIC_PAD.
// Crossfade the ending into the opening (equal power, F s), then pad P s of wrap-around audio
// at each side so the game can loop between fixed points whatever a decoder's priming delay.
import fs from 'node:fs';
const [src, dst, Fs = '3', Ps = '0.5'] = process.argv.slice(2);
const rate = 44100, F = Math.round(+Fs * rate), P = Math.round(+Ps * rate);
const b = fs.readFileSync(src); const x = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
const n = x.length / 2, len = n - F;
const loop = new Float32Array(len * 2);
for (let i = 0; i < len; i++) for (let c = 0; c < 2; c++) {
  let v = x[2 * i + c];
  if (i < F) { const t = (i + 0.5) / F; v = v * Math.sin(t * Math.PI / 2) + x[2 * (n - F + i) + c] * Math.cos(t * Math.PI / 2); }
  loop[2 * i + c] = v;
}
const out = new Float32Array((len + 2 * P) * 2);
for (let i = 0; i < len + 2 * P; i++) { const k = ((i - P) % len + len) % len; out[2 * i] = loop[2 * k]; out[2 * i + 1] = loop[2 * k + 1]; }
let peak = 0; for (const v of loop) peak = Math.max(peak, Math.abs(v));
const g = Math.min(1, 0.9 / peak); for (let i = 0; i < out.length; i++) out[i] *= g; for (let i = 0; i < loop.length; i++) loop[i] *= g; peak *= g;
fs.writeFileSync(dst, Buffer.from(out.buffer));
fs.writeFileSync(dst.replace(/\.f32$/, '.loop.f32'), Buffer.from(loop.buffer));
console.log(JSON.stringify({ loopFrames: len, loopSeconds: len / rate, padSeconds: P / rate, peak: +peak.toFixed(4) }));
