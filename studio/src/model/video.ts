// BERKIOS CODE v0.7.290 — lecteur vidéo : noyau pur (aucun DOM, aucun eval).
// Partagé par le Studio (aperçu), le moteur de protocole BRP, le moteur « Site web » et les tests.
// Il définit : les actions de la commande « video », l'analyse des valeurs (volume, position, vitesse, booléens),
// les propriétés lisibles {video.temps} … , le formatage du temps, la validation des sources et un petit
// réducteur d'état pour les moteurs qui n'ont pas de vrai lecteur sous la main.

/** Actions canoniques de la commande « video ». */
export type VideoAction =
  | "play" | "pause" | "toggle" | "stop" | "volume" | "seek" | "forward" | "back"
  | "source" | "loop" | "speed" | "mute" | "fullscreen";

export const VIDEO_ACTIONS: readonly VideoAction[] = [
  "play", "pause", "toggle", "stop", "volume", "seek", "forward", "back", "source", "loop", "speed", "mute", "fullscreen",
];

/** Alias sans accent, en minuscules : français, anglais, espagnol, swahili. */
const ACTION_ALIASES: Record<string, VideoAction> = {
  jouer: "play", play: "play", lecture: "play", lire: "play", reproducir: "play", cheza: "play",
  pause: "pause", pausar: "pause", simamisha: "pause",
  basculer: "toggle", toggle: "toggle", alternar: "toggle", badilisha: "toggle",
  arreter: "stop", stop: "stop", detener: "stop", acha: "stop",
  volume: "volume", volumen: "volume", sauti: "volume",
  position: "seek", seek: "seek", posicion: "seek", nafasi: "seek",
  avancer: "forward", forward: "forward", adelantar: "forward", "songa-mbele": "forward",
  reculer: "back", back: "back", rewind: "back", retroceder: "back", "rudi-nyuma": "back",
  source: "source", fuente: "source", chanzo: "source",
  boucle: "loop", loop: "loop", bucle: "loop", rudia: "loop",
  vitesse: "speed", speed: "speed", velocidad: "speed", kasi: "speed",
  muet: "mute", mute: "mute", silencio: "mute", silenciar: "mute", nyamazisha: "mute",
  "plein-ecran": "fullscreen", pleinecran: "fullscreen", fullscreen: "fullscreen", "pantalla-completa": "fullscreen", "skrini-nzima": "fullscreen",
};

const strip = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("fr").trim();

/** Action canonique pour un mot de script (« jouer », « plein-écran »…), ou undefined. */
export function resolveVideoAction(word: string): VideoAction | undefined {
  const key = strip(word).replace(/_/g, "-");
  return Object.hasOwn(ACTION_ALIASES, key) ? ACTION_ALIASES[key] : undefined;
}

export class VideoError extends Error {}

/** Propriétés lisibles : {video.temps}, {video.duree}, {video.progression}, {video.etat}, {video.volume}… */
export type VideoProp = "time" | "duration" | "progress" | "status" | "volume" | "speed" | "title" | "width" | "height" | "muted" | "loop" | "error" | "source";
const PROP_ALIASES: Record<string, VideoProp> = {
  temps: "time", time: "time", position: "time", tiempo: "time", muda: "time",
  duree: "duration", duration: "duration", duracion: "duration",
  progression: "progress", progress: "progress", progreso: "progress",
  etat: "status", status: "status", estado: "status", hali: "status",
  volume: "volume", volumen: "volume", sauti: "volume",
  vitesse: "speed", speed: "speed", velocidad: "speed", kasi: "speed",
  titre: "title", title: "title", titulo: "title",
  largeur: "width", width: "width", ancho: "width",
  hauteur: "height", height: "height", alto: "height",
  muet: "muted", muted: "muted", silenciado: "muted",
  boucle: "loop", loop: "loop", bucle: "loop",
  erreur: "error", error: "error",
  source: "source", src: "source", fuente: "source",
};

/** « video.temps » → "time" ; null si la référence n'est pas une propriété vidéo. */
export function videoPropOf(ref: string): VideoProp | null {
  const m = /^(?:video|vid[ée]o)\.([\p{L}]+)$/iu.exec(ref.trim());
  if (!m) return null;
  const key = strip(m[1]);
  return Object.hasOwn(PROP_ALIASES, key) ? PROP_ALIASES[key] : null;
}
export const isVideoRef = (ref: string): boolean => videoPropOf(ref) !== null;

/** Temps lisible : m:ss, ou h:mm:ss à partir d'une heure. */
export function formatVideoTime(seconds: number): string {
  const t = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export const VIDEO_SPEED_MIN = 0.25;
export const VIDEO_SPEED_MAX = 4;

const num = (v: string): number => Number(v.trim().replace(",", "."));

/** Volume demandé (0–100, ou relatif « +10 » / « -10 ») appliqué au volume courant (0–100). */
export function parseVideoVolume(value: string, current: number): number {
  const n = num(value);
  if (!value.trim() || !Number.isFinite(n)) throw new VideoError("Le volume doit être un nombre de 0 à 100 (ou +10 / -10).");
  const base = /^[+-]/.test(value.trim()) ? current + n : n;
  return Math.min(100, Math.max(0, Math.round(base * 10) / 10));
}

/** Vitesse demandée : 0,25 à 4 ; « +0.25 » / « -0.25 » relatif ; « normal » = 1. Retourne la vitesse bornée. */
export function parseVideoSpeed(value: string, current: number): number {
  const v = strip(value);
  if (v === "normal" || v === "normale") return 1;
  const n = num(value);
  if (!v || !Number.isFinite(n)) throw new VideoError("La vitesse doit être un nombre de 0,25 à 4 (ou +0.25 / -0.25, ou « normal »).");
  const base = /^[+-]/.test(v) ? current + n : n;
  return Math.min(VIDEO_SPEED_MAX, Math.max(VIDEO_SPEED_MIN, Math.round(base * 100) / 100));
}

/** Position : secondes (« 90 », « 90,5 »), « m:ss », « h:mm:ss » ou pourcentage de la durée (« 50% »). */
export function parseVideoPosition(value: string, duration: number): number {
  const raw = value.trim().replace(",", ".");
  if (!raw) throw new VideoError("Indiquez une position en secondes (ex. video position 30), en m:ss ou en pourcentage (50%).");
  let t: number;
  if (raw.endsWith("%")) {
    const p = Number(raw.slice(0, -1));
    if (!Number.isFinite(p) || !(duration > 0)) throw new VideoError("Position en pourcentage impossible : la durée est inconnue.");
    t = (Math.min(100, Math.max(0, p)) / 100) * duration;
  } else if (raw.includes(":")) {
    const parts = raw.split(":");
    if (parts.length > 3 || parts.some((p) => !/^\d+(?:\.\d+)?$/.test(p))) throw new VideoError(`Position invalide « ${value} » (ex. 1:30).`);
    t = parts.reduce((acc, p) => acc * 60 + Number(p), 0);
  } else {
    t = Number(raw);
    if (!Number.isFinite(t)) throw new VideoError(`Position invalide « ${value} » (secondes, m:ss ou 50%).`);
  }
  return Math.max(0, duration > 0 ? Math.min(duration, t) : t);
}

/** Secondes d'un saut (avancer / reculer) : 10 par défaut. */
export function parseVideoSkip(value: string): number {
  if (!value.trim()) return 10;
  const n = num(value);
  if (!Number.isFinite(n) || n < 0) throw new VideoError("Le saut doit être un nombre de secondes positif (ex. video avancer 10).");
  return n;
}

/** Booléen de script : oui/non, yes/no, true/false, 1/0, on/off, si/no, ndiyo/hapana. « basculer »/vide → null (inverser). */
export function parseVideoFlag(value: string): boolean | null {
  const v = strip(value);
  if (v === "" || v === "basculer" || v === "toggle" || v === "alternar" || v === "badilisha") return null;
  if (["oui", "yes", "true", "1", "on", "si", "ndiyo", "vrai"].includes(v)) return true;
  if (["non", "no", "false", "0", "off", "hapana", "faux"].includes(v)) return false;
  throw new VideoError(`Valeur « ${value} » inconnue : écrivez oui, non ou basculer.`);
}

// ───────────────────────── sources ─────────────────────────
export const VIDEO_EXTENSIONS = ["mp4", "m4v", "webm", "ogv", "ogg", "mov", "mkv"] as const;
/** Valeur de l'attribut « accept » d'un sélecteur de fichier vidéo. */
export const VIDEO_FILE_ACCEPT = "video/mp4,video/webm,video/ogg,video/quicktime,.mp4,.m4v,.webm,.ogv,.ogg,.mov,.mkv";
export const WIDGET_VIDEO_MAX_CHARS = 12_000_000;
export const VIDEO_URL_MAX_CHARS = 2048;

const DATA_VIDEO_RE = /^data:video\/(mp4|webm|ogg|quicktime);base64,[A-Za-z0-9+/]+={0,2}$/i;

/** Vidéo intégrée au projet (data URI mp4/webm/ogg). */
export const isEmbeddedVideo = (v: unknown): v is string => typeof v === "string" && v.length <= WIDGET_VIDEO_MAX_CHARS && DATA_VIDEO_RE.test(v);

/** Adresse http(s) publique (pas de identifiants dans l'URL, pas de schéma exotique). */
export function isVideoUrl(v: unknown): v is string {
  if (typeof v !== "string" || v.length > VIDEO_URL_MAX_CHARS || /[\s\u0000-\u001f]/.test(v)) return false;
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && Boolean(u.hostname) && !u.username && !u.password;
  } catch { return false; }
}

/** Source enregistrable dans un composant vidéo : data URI vidéo ou URL http(s). Jamais « javascript: », « file: » ou « blob: ». */
export const isWidgetVideoSource = (v: unknown): v is string => isEmbeddedVideo(v) || isVideoUrl(v);

/** Source acceptée à l'exécution par la commande « video source » : comme ci-dessus, plus « blob: » créé par le lecteur lui-même. */
export const isPlayableVideoSource = (v: unknown): v is string => isWidgetVideoSource(v) || (typeof v === "string" && /^blob:[^\s]{1,300}$/.test(v));

/** Titre affichable d'une source (nom de fichier sans extension). */
export function videoTitleOf(source: string, fallback = ""): string {
  if (!source || source.startsWith("data:")) return fallback;
  try {
    const name = decodeURIComponent(new URL(source).pathname.split("/").pop() || "");
    return name.replace(/\.[A-Za-z0-9]{2,4}$/, "") || fallback;
  } catch { return fallback; }
}

// ───────────────────────── état et réducteur ─────────────────────────
export type VideoStatus = "none" | "playing" | "paused" | "stopped" | "ended" | "error";
export interface VideoState {
  source: string; title: string; status: VideoStatus;
  time: number; duration: number; volume: number; speed: number;
  muted: boolean; loop: boolean; fullscreen: boolean; width: number; height: number; error: string;
}
export const newVideoState = (): VideoState => ({
  source: "", title: "", status: "none", time: 0, duration: 0, volume: 80, speed: 1,
  muted: false, loop: false, fullscreen: false, width: 0, height: 0, error: "",
});

export function videoStatusLabel(status: VideoStatus): string {
  switch (status) {
    case "playing": return "En lecture";
    case "paused": return "En pause";
    case "stopped": return "Arrêtée";
    case "ended": return "Terminée";
    case "error": return "Erreur";
    default: return "Aucune vidéo";
  }
}

/** Valeur texte d'une propriété {video.xxx}. */
export function readVideoProp(state: VideoState, prop: VideoProp): string {
  switch (prop) {
    case "time": return formatVideoTime(state.time);
    case "duration": return formatVideoTime(state.duration);
    case "progress": return state.duration > 0 ? String(Math.round((state.time / state.duration) * 1000) / 10) : "0";
    case "status": return videoStatusLabel(state.status);
    case "volume": return String(state.muted ? 0 : Math.round(state.volume));
    case "speed": return String(state.speed);
    case "title": return state.title;
    case "width": return String(state.width);
    case "height": return String(state.height);
    case "muted": return state.muted ? "oui" : "non";
    case "loop": return state.loop ? "oui" : "non";
    case "error": return state.error;
    case "source": return state.source.startsWith("data:") ? "(vidéo intégrée)" : state.source;
  }
}

/**
 * Applique une action à un état (moteurs sans lecteur réel : le moteur de protocole garde l'état, le client joue le média).
 * Retourne un NOUVEL état ; lève VideoError si la valeur est invalide ou si l'action exige une source.
 * `source` doit déjà avoir été résolue par l'hôte (URL, data URI, blob).
 */
export function reduceVideo(state: VideoState, action: VideoAction, value = ""): VideoState {
  const s: VideoState = { ...state };
  const needSource = () => { if (!s.source) throw new VideoError("Aucune vidéo : choisissez d'abord un fichier ou une adresse (video source …)."); };
  switch (action) {
    case "source": {
      if (!isPlayableVideoSource(value)) throw new VideoError("Source vidéo refusée : utilisez une adresse http(s), un fichier choisi ou une vidéo intégrée au projet.");
      return { ...newVideoState(), source: value, title: videoTitleOf(value), status: "stopped", volume: s.volume, speed: s.speed, muted: s.muted, loop: s.loop };
    }
    case "play": needSource(); if (s.status === "ended") s.time = 0; s.status = "playing"; return s;
    case "pause": needSource(); if (s.status === "playing") s.status = "paused"; return s;
    case "toggle": needSource(); if (s.status === "playing") s.status = "paused"; else { if (s.status === "ended") s.time = 0; s.status = "playing"; } return s;
    case "stop": needSource(); s.status = "stopped"; s.time = 0; return s;
    case "volume": s.volume = parseVideoVolume(value, s.muted ? 0 : s.volume); if (s.volume > 0) s.muted = false; return s;
    case "seek": needSource(); s.time = parseVideoPosition(value, s.duration); if (s.status === "ended" && s.time < s.duration) s.status = "paused"; return s;
    case "forward": needSource(); s.time = Math.max(0, s.duration > 0 ? Math.min(s.duration, s.time + parseVideoSkip(value)) : s.time + parseVideoSkip(value)); return s;
    case "back": needSource(); s.time = Math.max(0, s.time - parseVideoSkip(value)); return s;
    case "speed": s.speed = parseVideoSpeed(value, s.speed); return s;
    case "mute": { const f = parseVideoFlag(value); s.muted = f === null ? !s.muted : f; return s; }
    case "loop": { const f = parseVideoFlag(value); s.loop = f === null ? !s.loop : f; return s; }
    case "fullscreen": { const f = parseVideoFlag(value); s.fullscreen = f === null ? !s.fullscreen : f; return s; }
  }
}
