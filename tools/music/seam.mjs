#!/usr/bin/env node
// Check a loop's seam without listening: the sample step and slope across the wrap, and the
// level just before and after it (raw 44.1 kHz stereo float32, e.g. make-loop's *.loop.f32).
//   node tools/music/seam.mjs padded.loop.f32
import fs from 'node:fs';
const f = process.argv[2], rate = 44100;
const buf = fs.readFileSync(f); const x = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
const n = x.length / 2;
const L = (i) => x[2 * ((i % n + n) % n)], R = (i) => x[2 * ((i % n + n) % n) + 1];
const rms = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += L(i) ** 2 + R(i) ** 2; return Math.sqrt(s / (2 * (b - a))); };
console.log('frames', n, 'secs', (n / rate).toFixed(3));
// leading / trailing near-silence
let lead = 0; while (lead < n && Math.abs(L(lead)) < 1e-4 && Math.abs(R(lead)) < 1e-4) lead++;
let tail = 0; while (tail < n && Math.abs(L(n - 1 - tail)) < 1e-4 && Math.abs(R(n - 1 - tail)) < 1e-4) tail++;
console.log('silent frames at start', lead, 'at end', tail);
// sample step across the loop point vs typical steps
const steps = []; for (let i = 1; i < n; i += 37) steps.push(Math.abs(L(i) - L(i - 1)));
steps.sort((a, b) => a - b);
const p99 = steps[Math.floor(steps.length * 0.99)], p999 = steps[Math.floor(steps.length * 0.999)];
console.log('seam step L', Math.abs(L(0) - L(n - 1)).toFixed(5), 'R', Math.abs(R(0) - R(n - 1)).toFixed(5), '| typical p99', p99.toFixed(5), 'p99.9', p999.toFixed(5));
// local level just before vs just after the seam
for (const ms of [20, 100, 500, 2000]) { const k = Math.round(rate * ms / 1000); console.log(`rms last ${ms}ms`, rms(n - k, n).toFixed(4), `first ${ms}ms`, rms(0, k).toFixed(4)); }
console.log('rms whole', rms(0, n).toFixed(4));
// waveform continuity: predict sample 0 from the slope at the end
const slopeEnd = L(n - 1) - L(n - 2), slopeStart = L(1) - L(0);
console.log('slope end', slopeEnd.toFixed(5), 'slope start', slopeStart.toFixed(5));
// short-window rms profile around the seam (10 ms windows, -100ms..+100ms)
const w = 441, prof = []; for (let k = -10; k < 10; k++) prof.push(rms(k * w, (k + 1) * w).toFixed(3)); console.log('10ms rms around seam', prof.join(' '));
