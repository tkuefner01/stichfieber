// Sounds synthesised with Web Audio (E-31): no files, no third parties.

import type { GameEvent } from "../net/protocol";
import type { Role } from "../net/session";
import { getSettings } from "../settings/settings";

export type SoundId = "dran" | "karte" | "stich_eigen" | "stich_fremd" | "stich" | "umdrehen" | "tick" | "sieg";

export interface SoundContext {
  role: Role;
  tableConnected: boolean;
}

/**
 * Which sound a game event makes on this device (null: none). E-35: with a table
 * connected, the table plays the shared sounds and phones keep only the personal ones.
 */
export function soundFor(
  event: GameEvent,
  meSeat: number | null,
  context: SoundContext = { role: "spieler", tableConnected: false },
): SoundId | null {
  const shared = context.role === "tisch" || !context.tableConnected;
  switch (event.art) {
    case "karte_gespielt":
      return shared ? "karte" : null;
    case "stich_gewonnen":
      if (context.role === "tisch") return "stich";
      if (event.daten.sitz === meSeat) return "stich_eigen";
      return shared ? "stich_fremd" : null;
    case "spiel_gewonnen":
      return shared ? "sieg" : null;
    default:
      return null;
  }
}

// ----------------------------------------------------------------- synth

const VOLUME = 0.18; // "leise" (E-29)
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);
  return ctx;
}

// Browsers allow audio only after a user gesture: unlock on the first touch.
if (typeof window !== "undefined") {
  const unlock = () => {
    const c = context();
    if (c && c.state === "suspended") void c.resume();
  };
  window.addEventListener("pointerdown", unlock, { capture: true });
}

function tone(c: AudioContext, freq: number, at: number, dur: number, type: OscillatorType = "sine", gain = 1) {
  const osc = c.createOscillator();
  const env = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(env).connect(master!);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

function noise(c: AudioContext, at: number, dur: number, from: number, to: number, gain = 0.6) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + dur);
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(filter).connect(env).connect(master!);
  src.start(at);
}

const RECIPES: Record<SoundId, (c: AudioContext, t: number) => void> = {
  // two-tone chime
  dran: (c, t) => {
    tone(c, 784, t, 0.35, "triangle", 0.9);
    tone(c, 1175, t + 0.14, 0.45, "triangle", 0.8);
  },
  // short card "klack"
  karte: (c, t) => {
    noise(c, t, 0.07, 2500, 900, 0.8);
    tone(c, 180, t, 0.08, "sine", 0.5);
  },
  // bright major triad
  stich_eigen: (c, t) => {
    [659, 831, 988].forEach((f, i) => tone(c, f, t + i * 0.07, 0.3, "triangle", 0.7));
  },
  // soft whoosh
  stich_fremd: (c, t) => noise(c, t, 0.32, 600, 2400, 0.35),
  // table: the trick is gathered – whoosh with a friendly two-note close
  stich: (c, t) => {
    noise(c, t, 0.3, 600, 2400, 0.3);
    tone(c, 659, t + 0.18, 0.25, "triangle", 0.55);
    tone(c, 880, t + 0.28, 0.35, "triangle", 0.55);
  },
  // muffled double flick
  umdrehen: (c, t) => {
    noise(c, t, 0.09, 1800, 700, 0.5);
    noise(c, t + 0.15, 0.09, 1800, 700, 0.5);
  },
  tick: (c, t) => tone(c, 1500, t, 0.05, "square", 0.25),
  // little fanfare
  sieg: (c, t) => {
    [523, 659, 784].forEach((f, i) => tone(c, f, t + i * 0.12, 0.22, "triangle", 0.8));
    tone(c, 1047, t + 0.38, 0.6, "triangle", 0.9);
    tone(c, 784, t + 0.38, 0.6, "sine", 0.4);
  },
};

/** Play a sound if sound is switched on (E-29). Never throws. */
export function playSound(id: SoundId): void {
  if (!getSettings().sound) return;
  try {
    const c = context();
    if (!c || !master) return;
    if (c.state === "suspended") void c.resume();
    RECIPES[id](c, c.currentTime + 0.01);
  } catch {
    // audio is a nicety; never break the game
  }
}
