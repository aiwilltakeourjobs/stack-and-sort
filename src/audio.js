// audio.js: sound effects and the music loop, on plain Web Audio.
//
// Mute = the CrazyGames muteAudio setting OR an ad playing (both from cg) OR the player's own
// sound toggle. Music has its own toggle under that.
// The files are fetched during loading as raw bytes. The AudioContext is created only on the
// first gesture while sound is on, so a muted player (or a muted QA run) never gets one at
// all. iOS can suspend the context later, so every gesture resumes it.
import cg from '@cg';
import { getSave, persist } from './save.js';

const SFX = ['place1', 'place2', 'place3', 'slide', 'click', 'error', 'star', 'aim', 'win', 'lose', 'twist', 'bosswin', 'tie'];
const MUSIC_VOL = 0.3;

let ctx = null;
let master = null;
let musicGain = null;
let musicSrc = null;
const raw = {};
const buffers = {};
let musicRaw = null;
let musicBuf = null;
const listeners = new Set();

export const isSiteMuted = () => !!cg.settings.muteAudio;
export const isMuted = () => cg.isMuted() || !getSave().settings.sfx;
export const musicOn = () => getSave().settings.music;

export async function loadAudio(onProgress) {
  const probe = document.createElement('audio');
  const ext = probe.canPlayType('audio/ogg; codecs="vorbis"') ? 'ogg' : 'm4a';
  let done = 0;
  const total = SFX.length + 1;
  const get = async (url) => {
    try {
      const r = await fetch(url);
      return r.ok ? await r.arrayBuffer() : null;
    } catch {
      return null;
    } finally {
      onProgress?.(++done / total);
    }
  };
  await Promise.all([
    ...SFX.map(async (k) => (raw[k] = await get(`assets/audio/${k}.${ext}`))),
    (async () => (musicRaw = await get('assets/music/calm-loop.mp3')))(),
  ]);
}

function unlock() {
  if (isMuted()) return;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = MUSIC_VOL;
    musicGain.connect(master);
    for (const [k, bytes] of Object.entries(raw)) {
      if (bytes) ctx.decodeAudioData(bytes.slice(0)).then((b) => (buffers[k] = b), () => {});
    }
    if (musicRaw) ctx.decodeAudioData(musicRaw.slice(0)).then((b) => ((musicBuf = b), syncMusic()), () => {});
    cg.suspendAudioWhenHidden(() => ctx);
    apply();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}

function apply() {
  if (master) master.gain.value = isMuted() ? 0 : 1;
  syncMusic();
  for (const f of listeners) f(isMuted());
}

export function initAudio() {
  for (const ev of ['touchend', 'click', 'keydown', 'pointerup']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  cg.onMuteChange(apply);
}

/** Called with the muted state whenever it changes (sound buttons). */
export function onSoundChange(fn) {
  listeners.add(fn);
  fn(isMuted());
}

export function sfx(name, volume = 0.6) {
  if (!ctx || isMuted() || !buffers[name] || ctx.state !== 'running') return;
  const src = ctx.createBufferSource();
  src.buffer = buffers[name];
  const g = ctx.createGain();
  g.gain.value = volume;
  src.connect(g).connect(master);
  src.start();
}

export function syncMusic() {
  if (!ctx || !musicBuf) return;
  const on = musicOn() && !isMuted();
  if (on && !musicSrc) {
    musicSrc = ctx.createBufferSource();
    musicSrc.buffer = musicBuf;
    musicSrc.loop = true;
    musicSrc.connect(musicGain);
    musicSrc.start();
  } else if (!on && musicSrc) {
    musicSrc.stop();
    musicSrc.disconnect();
    musicSrc = null;
  }
}

export function toggleSound() {
  const s = getSave();
  s.settings.sfx = !s.settings.sfx;
  persist();
  if (!isMuted()) unlock();
  apply();
}

export function toggleMusic() {
  const s = getSave();
  s.settings.music = !s.settings.music;
  persist();
  apply();
}
