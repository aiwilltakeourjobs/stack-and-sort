// Mute = CrazyGames muteAudio setting OR an ad playing (both from cg) OR the player's own
// sound toggle. The site setting always wins. Music has its own toggle under that.
import cg from '@cg';
import { getSave, persist } from './save.js';

let game = null;
let music = null;
const MUSIC_VOL = 0.35;

function apply() {
  if (game) game.sound.mute = isMuted();
}

export function initSound(g) {
  game = g;
  cg.onMuteChange(apply);
  apply();
  // Phaser unlocks WebAudio on the first gesture. iOS can suspend the context again later
  // (calls, app switch), so resume it on every gesture, unless we are muted.
  const resume = () => {
    const ctx = game.sound.context;
    if (ctx && ctx.state !== 'running' && !cg.isMuted()) ctx.resume().catch(() => {});
  };
  for (const ev of ['touchend', 'click', 'keydown']) window.addEventListener(ev, resume, { passive: true });
  cg.suspendAudioWhenHidden(() => game.sound.context);
}

export const isMuted = () => cg.isMuted() || !getSave().settings.sfx;
export const isSiteMuted = () => !!cg.settings.muteAudio;
export const musicOn = () => getSave().settings.music;

export function toggleSound() {
  const s = getSave();
  s.settings.sfx = !s.settings.sfx;
  persist();
  apply();
  syncMusic();
}

export function toggleMusic() {
  const s = getSave();
  s.settings.music = !s.settings.music;
  persist();
  syncMusic();
}

/** Start/stop the music loop to match the settings. Safe to call often. */
export function syncMusic() {
  if (!game || !game.cache.audio.exists('music')) return;
  if (!music) music = game.sound.add('music', { loop: true, volume: MUSIC_VOL });
  const on = musicOn() && getSave().settings.sfx;
  if (on && !music.isPlaying) music.play();
  else if (!on && music.isPlaying) music.stop();
}

export function sfx(scene, key, opts = {}) {
  if (isMuted() || !scene.cache.audio.exists(key)) return;
  scene.sound.play(key, { volume: 0.7, ...opts });
}
