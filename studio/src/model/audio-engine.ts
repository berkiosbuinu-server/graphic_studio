// BERKIOS CODE v0.7.298 — moteur « Audio » (module pur : sans DOM, sans Web Audio ; le son lui-même est joué par l'hôte du Studio).
// Ce module traduit les notes de musique (« La4 », « do#3 », « Sib5 », « 440 ») en fréquences et lit les mélodies « do4:200, silence:100, mi4:400 ».
export class AudioDomainError extends Error {}
const fail = (message: string): never => { throw new AudioDomainError(message); };

export const MIN_FREQUENCY = 20, MAX_FREQUENCY = 20000;
export const MIN_NOTE_MS = 10, MAX_NOTE_MS = 10000;
export const MAX_MELODY_NOTES = 256, MAX_MELODY_MS = 60000;
export const DEFAULT_NOTE_MS = 250;

export type Waveform = "sine" | "square" | "triangle" | "sawtooth";
const WAVES: Record<string, Waveform> = {
  sinus: "sine", sine: "sine", sinusoide: "sine", "sinusoïde": "sine",
  carre: "square", "carré": "square", square: "square",
  triangle: "triangle", triangulaire: "triangle",
  "dent-de-scie": "sawtooth", dentdescie: "sawtooth", sawtooth: "sawtooth", saw: "sawtooth",
};
export function parseWaveform(text: string | undefined): Waveform {
  if (text === undefined || text.trim() === "") return "sine";
  const w = WAVES[text.trim().toLowerCase()];
  return w ?? fail(`Forme d'onde inconnue : « ${text.trim()} ». Valeurs : sinus, carre, triangle, dent-de-scie.`);
}

const SEMITONES: Record<string, number> = { do: 0, ut: 0, c: 0, re: 2, "ré": 2, d: 2, mi: 4, e: 4, fa: 5, f: 5, sol: 7, g: 7, la: 9, a: 9, si: 11, b: 11 };
const NOTE_RE = /^(sol|do|ut|re|ré|mi|fa|la|si|[a-g])([#♯b♭]{0,2})(-?\d{1,2})?$/i;

/** Fréquence en hertz d'une note (« La4 », « do#3 », « Sib5 », « C », octave 4 par défaut) ou d'un nombre de hertz (20 à 20 000). La4 = A4 = 440 Hz. */
export function noteFrequency(text: string): number {
  const t = text.trim();
  if (t === "") return fail("Note vide : donnez un nom de note (La4, do#3, Sib5) ou une fréquence en hertz.");
  let hz: number;
  if (/^\d+([.,]\d+)?$/.test(t)) hz = Number(t.replace(",", "."));
  else {
    const m = NOTE_RE.exec(t);
    if (!m) return fail(`Note inconnue : « ${t} ». Exemples : La4, do#3, Sib5, C, 440.`);
    let semi = SEMITONES[m[1].toLowerCase()];
    for (const a of m[2]) semi += a === "#" || a === "♯" ? 1 : -1;
    const octave = m[3] === undefined ? 4 : Number(m[3]);
    hz = 440 * 2 ** ((12 * (octave + 1) + semi - 69) / 12);
  }
  if (!(hz >= MIN_FREQUENCY && hz <= MAX_FREQUENCY)) fail(`Fréquence hors limites : ${MIN_FREQUENCY} à ${MAX_FREQUENCY} Hz.`);
  return hz;
}

export const formatFrequency = (hz: number): string => String(Number(hz.toPrecision(7)));

export function parseDuration(text: string | undefined, fallback = DEFAULT_NOTE_MS): number {
  if (text === undefined || text.trim() === "") return fallback;
  const ms = Number(text.trim().replace(",", "."));
  if (!Number.isFinite(ms) || ms < MIN_NOTE_MS || ms > MAX_NOTE_MS) return fail(`La durée doit être comprise entre ${MIN_NOTE_MS} et ${MAX_NOTE_MS} ms.`);
  return ms;
}

export interface MelodyStep { /** Fréquence en Hz ; null pour un silence. */ frequency: number | null; ms: number }
const REST_RE = /^(silence|pause|rest|soupir|-)$/i;

/** « do4:200, re4:200, silence:100, mi4 » → étapes ; durée de 250 ms par défaut ; 256 notes et 60 s au plus. */
export function parseMelody(text: string): MelodyStep[] {
  const items = text.split(/[,;\n]/).map((s) => s.trim()).filter((s) => s !== "");
  if (!items.length) return fail("La mélodie est vide : écrivez par exemple « do4:200, re4:200, mi4:400 ».");
  if (items.length > MAX_MELODY_NOTES) fail(`Mélodie trop longue : ${MAX_MELODY_NOTES} notes au plus.`);
  let total = 0;
  const steps = items.map((item): MelodyStep => {
    const [name, duration, ...extra] = item.split(":").map((s) => s.trim());
    if (extra.length) fail(`Note mal écrite : « ${item} » (format attendu : note:durée).`);
    const ms = parseDuration(duration);
    total += ms;
    return { frequency: REST_RE.test(name) ? null : noteFrequency(name), ms };
  });
  if (total > MAX_MELODY_MS) fail(`Mélodie trop longue : ${MAX_MELODY_MS / 1000} secondes au plus.`);
  return steps;
}

/** Volume de 0 à 100 → gain de 0 à 1. */
export function parseVolume(text: string): number {
  const v = Number(text.trim().replace(",", ".").replace(/%$/, ""));
  if (!Number.isFinite(v) || v < 0 || v > 100) return fail("Le volume doit être compris entre 0 et 100.");
  return v / 100;
}
