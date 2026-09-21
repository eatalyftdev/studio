'use client';

/**
 * Dispatch urgent-alert sound engine (Phase 3, client).
 *
 * Browser autoplay policy: AudioContext starts suspended until a user gesture.
 * `unlock()` must be called from the one-time "Enable sound alerts" button;
 * the unlocked flag persists (localStorage) with a visible status indicator.
 * The urgent loop auto-stops at MAX_LOOP_MS and is stoppable via acknowledge.
 */

export type DispatchSoundName = 'siren' | 'chime' | 'pulse';

export interface DispatchSoundSettings {
  enabled: boolean;
  unlocked: boolean;
  volume: number; // 0..1
  sound: DispatchSoundName;
  loopMaxSec: number; // urgent loop cap (default 120)
}

const STORE_KEY = 'eatalyft_dispatch_sound';
const DEFAULTS: DispatchSoundSettings = {
  enabled: true,
  unlocked: false,
  volume: 0.8,
  sound: 'siren',
  loopMaxSec: 120,
};

export function loadDispatchSound(): DispatchSoundSettings {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<DispatchSoundSettings>) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveDispatchSound(patch: Partial<DispatchSoundSettings>): DispatchSoundSettings {
  const next = { ...loadDispatchSound(), ...patch };
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
  } catch { /* noop */ }
  return next;
}

let ctx: AudioContext | null = null;
let loopTimer: ReturnType<typeof setInterval> | null = null;
let loopStopTimer: ReturnType<typeof setTimeout> | null = null;

function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx.state === 'running' ? ctx : null;
  } catch {
    return null;
  }
}

/** Call from the "Enable sound alerts" gesture. Returns true when unlocked. */
export function unlockDispatchAudio(): boolean {
  const ac = audio();
  const ok = ac !== null;
  if (ok) saveDispatchSound({ unlocked: true });
  return ok;
}

function beep(ac: AudioContext, freq: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(vol, 0.001), at + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

function playOnce(sound: DispatchSoundName, volume: number): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime;
  if (sound === 'siren') {
    beep(ac, 880, t, 0.18, volume, 'square');
    beep(ac, 660, t + 0.22, 0.18, volume, 'square');
    beep(ac, 880, t + 0.44, 0.18, volume, 'square');
  } else if (sound === 'chime') {
    beep(ac, 1046, t, 0.3, volume);
    beep(ac, 1318, t + 0.25, 0.4, volume);
  } else {
    beep(ac, 520, t, 0.12, volume, 'triangle');
    beep(ac, 520, t + 0.3, 0.12, volume, 'triangle');
  }
}

/** Single (non-looping) alert blip — respects enabled + unlock. */
export function playAlertBlip(): void {
  const s = loadDispatchSound();
  if (!s.enabled || !s.unlocked) return;
  playOnce(s.sound, s.volume);
}

/**
 * Start the urgent loop. Stops automatically after loopMaxSec. Returns a
 * stopper — the alert host calls it on acknowledge. No-op when not unlocked.
 */
export function startUrgentLoop(): () => void {
  stopUrgentLoop();
  const s = loadDispatchSound();
  if (!s.enabled || !s.unlocked) return () => {};
  playOnce(s.sound, s.volume);
  loopTimer = setInterval(() => playOnce(loadDispatchSound().sound, loadDispatchSound().volume), 2500);
  loopStopTimer = setTimeout(stopUrgentLoop, s.loopMaxSec * 1000);
  return stopUrgentLoop;
}

export function stopUrgentLoop(): void {
  if (loopTimer) clearInterval(loopTimer);
  if (loopStopTimer) clearTimeout(loopStopTimer);
  loopTimer = null;
  loopStopTimer = null;
}

/** Title flash + tab badge while unacknowledged alerts exist. Returns cleanup. */
export function flashTitle(count: number): () => void {
  const base = document.title;
  let visible = false;
  const id = setInterval(() => {
    visible = !visible;
    document.title = visible ? `(${count}) 🚨 NEW ORDER — EataLyft Dispatch` : base;
  }, 1000);
  return () => {
    clearInterval(id);
    document.title = base;
  };
}
