/**
 * Aperçu interactif des composants de capture (lecteur QR, caméra, notes vocales).
 * Utilise les API du navigateur / de l’application desktop : getUserMedia, BarcodeDetector, MediaRecorder.
 * Le rendu HTML est reconstruit à chaque redessin du canevas ; les flux (caméra, micro) vivent dans
 * ces états et sont rattachés de nouveau aux éléments par restoreCaptureWidgets().
 */
import { describeScan, formatDuration, photoFileName, pushHistory, scanResultValue, voiceNoteKey, type ScanInfo } from "./model/capture.ts";
import type { BerkiosWidget } from "./model/project.ts";

export interface CaptureHost {
  getWidget(id: string | null): BerkiosWidget | undefined;
  rerender(): void;
  /** Écrit le résultat dans le composant cible, déclenche l’événement « change » et prévient l’utilisateur. */
  emit(widget: BerkiosWidget, value: string, summary: string): void;
  toast(message: string, kind?: "info" | "error" | "success" | "warning"): void;
  /** Ligne sélectionnée du tableau lié au modèle, avec un libellé lisible. */
  selectedRecord(modelId: string): { id: string; label: string } | null;
}

interface QrState { stream?: MediaStream; timer?: number; history: string[]; last?: ScanInfo; error?: string; lastValue: string; lastAt: number }
interface CamState { stream?: MediaStream; photo?: { url: string; name: string }; error?: string }
interface VoiceNote { id: string; url: string; name: string; durationMs: number; at: number }
interface AudioState { recording: boolean; stream?: MediaStream; recorder?: MediaRecorder; chunks: Blob[]; startedAt: number; key: string; tick?: number; notes: Map<string, VoiceNote[]>; error?: string }

const qrStates = new Map<string, QrState>();
const camStates = new Map<string, CamState>();
const audioStates = new Map<string, AudioState>();
let host: CaptureHost | null = null;

export const initCaptureRuntime = (value: CaptureHost): void => { host = value; };
const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const qr = (id: string): QrState => { let s = qrStates.get(id); if (!s) { s = { history: [], lastValue: "", lastAt: 0 }; qrStates.set(id, s); } return s; };
const cam = (id: string): CamState => { let s = camStates.get(id); if (!s) { s = {}; camStates.set(id, s); } return s; };
const audio = (id: string): AudioState => { let s = audioStates.get(id); if (!s) { s = { recording: false, chunks: [], startedAt: 0, key: "", notes: new Map() }; audioStates.set(id, s); } return s; };
const stopStream = (stream?: MediaStream) => stream?.getTracks().forEach((track) => track.stop());
const mediaAvailable = () => typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
const detectorCtor = (): (new (options?: unknown) => { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }) | null =>
  (window as unknown as { BarcodeDetector?: never }).BarcodeDetector ?? null;
const errMessage = (error: unknown) => {
  const name = (error as { name?: string })?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "Accès refusé : autorisez la caméra / le micro pour cette application.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "Aucun périphérique de capture détecté.";
  return error instanceof Error ? error.message : "Périphérique indisponible.";
};

/** Arrête tous les flux (sortie de l’aperçu, changement d’interface). */
export function resetCaptureRuntime(): void {
  for (const s of qrStates.values()) { stopStream(s.stream); if (s.timer) clearInterval(s.timer); }
  for (const s of camStates.values()) { stopStream(s.stream); if (s.photo?.url.startsWith("blob:")) URL.revokeObjectURL(s.photo.url); }
  for (const s of audioStates.values()) {
    if (s.recorder && s.recording) { s.recorder.onstop = null; try { s.recorder.stop(); } catch { /* déjà arrêté */ } }
    stopStream(s.stream); if (s.tick) clearInterval(s.tick);
    for (const notes of s.notes.values()) for (const note of notes) URL.revokeObjectURL(note.url);
  }
  qrStates.clear(); camStates.clear(); audioStates.clear();
}

const shell = (w: BerkiosWidget, body: string, text: string, iconHtml: string, inner: string, cls: string) =>
  `<div class="w-body w-capture ${cls}" style="${body}"><strong class="capture-title">${iconHtml}${text}</strong>${inner}</div>`;

/** Rendu HTML d’un composant de capture. En conception, simple maquette ; en aperçu, interface active. */
export function captureWidgetInner(w: BerkiosWidget, preview: boolean, body: string, text: string, iconHtml: string): string {
  if (w.type === "qrscanner") return preview ? qrHtml(w, body, text, iconHtml) : shell(w, body, text, iconHtml, `<div class="capture-view capture-placeholder" aria-hidden="true">▣</div><small class="muted">Aperçu : caméra, douchette USB, saisie ou image. Résultat transmis à « ${esc(w.captureTargetId || "aucun composant")} ».</small>`, "w-qr");
  if (w.type === "camera") return preview ? camHtml(w, body, text, iconHtml) : shell(w, body, text, iconHtml, `<div class="capture-view capture-placeholder" aria-hidden="true">📷</div><small class="muted">Aperçu : prise de photo (caméra ou fichier). Nom du fichier transmis à « ${esc(w.captureTargetId || "aucun composant")} ».</small>`, "w-camera");
  return preview ? audioHtml(w, body, text, iconHtml) : shell(w, body, text, iconHtml, `<div class="capture-view capture-placeholder" aria-hidden="true">🎙️</div><small class="muted">Notes vocales liées à la ligne sélectionnée du tableau (modèle « ${esc(w.captureModelId || "libre")} »).</small>`, "w-audio");
}

function qrHtml(w: BerkiosWidget, body: string, text: string, iconHtml: string): string {
  const s = qr(w.id);
  const on = Boolean(s.stream);
  const last = s.last;
  const detail = last ? `<div class="capture-result" role="status" aria-live="polite"><b>${esc(last.label)}</b>${last.checksumOk === false ? ' <span class="capture-warn">clé de contrôle invalide</span>' : ""}<code>${esc(last.value)}</code>${last.fields ? `<dl>${Object.entries(last.fields).slice(0, 8).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}</div>` : `<div class="capture-result muted" role="status" aria-live="polite">En attente d’un code…</div>`;
  const history = s.history.length ? `<ul class="capture-history" aria-label="Derniers codes">${s.history.slice(0, 5).map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : "";
  const inner = `<div class="capture-view">${on ? `<video data-capture-video playsinline muted aria-label="Flux de la caméra"></video><span class="capture-frame" aria-hidden="true"></span>` : '<div class="capture-placeholder" aria-hidden="true">▣</div>'}</div>
    ${s.error ? `<div class="capture-error" role="alert">${esc(s.error)}</div>` : ""}
    <div class="capture-actions"><button type="button" data-capture-act="qr-toggle" data-capture-widget="${esc(w.id)}">${on ? "Arrêter la caméra" : "Activer la caméra"}</button><label class="capture-file">Lire une image<input type="file" accept="image/*" data-capture-file="qr" data-capture-widget="${esc(w.id)}"></label></div>
    <form class="capture-manual" data-capture-manual="qr" data-capture-widget="${esc(w.id)}"><input name="code" autocomplete="off" aria-label="Code saisi ou envoyé par une douchette" placeholder="Saisir ou scanner (douchette USB)…"><button type="submit">Valider</button></form>
    ${detail}${history}`;
  return shell(w, body, text, iconHtml, inner, "w-qr");
}

function camHtml(w: BerkiosWidget, body: string, text: string, iconHtml: string): string {
  const s = cam(w.id);
  const view = s.photo ? `<img class="capture-photo" src="${esc(s.photo.url)}" alt="Photo capturée : ${esc(s.photo.name)}">` : s.stream ? `<video data-capture-video playsinline muted aria-label="Flux de la caméra"></video>` : '<div class="capture-placeholder" aria-hidden="true">📷</div>';
  const actions = s.photo
    ? `<button type="button" data-capture-act="cam-retake" data-capture-widget="${esc(w.id)}">Reprendre</button><a class="capture-download" href="${esc(s.photo.url)}" download="${esc(s.photo.name)}">Télécharger</a>`
    : s.stream
      ? `<button type="button" data-capture-act="cam-shot" data-capture-widget="${esc(w.id)}">Prendre la photo</button><button type="button" data-capture-act="cam-stop" data-capture-widget="${esc(w.id)}">Arrêter</button>`
      : `<button type="button" data-capture-act="cam-start" data-capture-widget="${esc(w.id)}">Activer la caméra</button><label class="capture-file">Choisir un fichier<input type="file" accept="image/*" capture="${w.captureFacing === "front" ? "user" : "environment"}" data-capture-file="cam" data-capture-widget="${esc(w.id)}"></label>`;
  return shell(w, body, text, iconHtml, `<div class="capture-view">${view}</div>${s.error ? `<div class="capture-error" role="alert">${esc(s.error)}</div>` : ""}<div class="capture-actions">${actions}</div>${s.photo ? `<div class="capture-result" role="status"><code>${esc(s.photo.name)}</code></div>` : ""}`, "w-camera");
}

function audioHtml(w: BerkiosWidget, body: string, text: string, iconHtml: string): string {
  const s = audio(w.id);
  const linked = Boolean(w.captureModelId);
  const row = linked ? host?.selectedRecord(w.captureModelId!) ?? null : null;
  const key = linked ? (row ? voiceNoteKey(w.captureModelId!, row.id) : "") : voiceNoteKey("libre", "libre");
  const notes = key ? s.notes.get(key) ?? [] : [];
  const status = linked ? (row ? `Ligne sélectionnée : <b>${esc(row.label)}</b>` : "Sélectionnez une ligne du tableau pour lui associer des notes.") : "Notes libres (aucun tableau lié).";
  const list = notes.length ? `<ul class="capture-notes">${notes.map((n) => `<li><audio controls preload="metadata" src="${esc(n.url)}" aria-label="${esc(n.name)}"></audio><span>${esc(new Date(n.at).toLocaleString("fr-FR"))} · ${formatDuration(n.durationMs)}</span><button type="button" data-capture-act="audio-delete" data-capture-widget="${esc(w.id)}" data-note-id="${esc(n.id)}" aria-label="Supprimer la note">🗑</button></li>`).join("")}</ul>` : `<p class="muted">${key ? "Aucune note pour cette ligne." : ""}</p>`;
  const rec = s.recording
    ? `<button type="button" class="capture-rec is-recording" data-capture-act="audio-stop" data-capture-widget="${esc(w.id)}">■ Arrêter <span data-capture-elapsed>00:00</span></button>`
    : `<button type="button" class="capture-rec" data-capture-act="audio-start" data-capture-widget="${esc(w.id)}" ${linked && !row ? "disabled" : ""}>● Enregistrer</button>`;
  return shell(w, body, text, iconHtml, `<div class="capture-status">${status}</div>${s.error ? `<div class="capture-error" role="alert">${esc(s.error)}</div>` : ""}<div class="capture-actions">${rec}</div>${list}<small class="muted">Aperçu : les notes sont gardées en mémoire ; l’application Flutter les enregistre sur l’appareil.</small>`, "w-audio");
}

/** Rattache les flux actifs aux éléments vidéo recréés, et libère ceux dont le composant a disparu. */
export function restoreCaptureWidgets(root: ParentNode): void {
  const present = (id: string) => root.querySelector(`[data-widget="${CSS.escape(id)}"]`);
  for (const [id, s] of qrStates) {
    const el = present(id);
    if (!el && s.stream) { stopQr(s); continue; }
    const video = el?.querySelector<HTMLVideoElement>("video[data-capture-video]");
    if (video && s.stream && video.srcObject !== s.stream) { video.srcObject = s.stream; void video.play().catch(() => undefined); }
  }
  for (const [id, s] of camStates) {
    const el = present(id);
    if (!el && s.stream) { stopStream(s.stream); s.stream = undefined; continue; }
    const video = el?.querySelector<HTMLVideoElement>("video[data-capture-video]");
    if (video && s.stream && video.srcObject !== s.stream) { video.srcObject = s.stream; void video.play().catch(() => undefined); }
  }
  for (const [id, s] of audioStates) if (s.recording && !present(id)) stopRecording(id, false);
}

function stopQr(s: QrState): void { stopStream(s.stream); s.stream = undefined; if (s.timer) { clearInterval(s.timer); s.timer = undefined; } }

function onScan(w: BerkiosWidget, raw: string): void {
  const s = qr(w.id);
  const value = raw.trim();
  if (!value) return;
  const now = Date.now();
  if (value === s.lastValue && now - s.lastAt < 2000) return; // même code encore dans le cadre
  s.lastValue = value; s.lastAt = now;
  const info = describeScan(value);
  s.last = info; s.error = undefined; s.history = pushHistory(s.history, info.value);
  if (!w.captureContinuous) stopQr(s);
  host?.emit(w, scanResultValue(info), `${info.label} : ${info.value.slice(0, 60)}`);
  host?.rerender();
}

async function startQr(w: BerkiosWidget): Promise<void> {
  const s = qr(w.id);
  if (s.stream) return;
  if (!mediaAvailable()) { s.error = "Caméra indisponible ici. Utilisez la saisie, une douchette USB ou une image."; host?.rerender(); return; }
  try {
    s.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: w.captureFacing === "front" ? "user" : "environment" }, audio: false });
    s.error = undefined;
  } catch (error) { s.error = errMessage(error); host?.rerender(); return; }
  const Detector = detectorCtor();
  if (!Detector) s.error = "Le décodage direct par caméra n’est pas pris en charge par ce navigateur : utilisez la saisie, une douchette USB ou « Lire une image ». Dans l’application Flutter (Android), la caméra décode automatiquement.";
  else {
    let detector: InstanceType<typeof Detector>;
    try { detector = new Detector({ formats: ["qr_code", "ean_13", "ean_8", "upc_a", "code_128"] }); } catch { detector = new Detector(); }
    let busy = false;
    s.timer = window.setInterval(async () => {
      if (busy) return;
      const video = document.querySelector<HTMLVideoElement>(`[data-widget="${CSS.escape(w.id)}"] video[data-capture-video]`);
      if (!video || video.readyState < 2) return;
      busy = true;
      try { const codes = await detector.detect(video); if (codes[0]?.rawValue) onScan(w, codes[0].rawValue); } catch { /* image non décodable */ } finally { busy = false; }
    }, 250);
  }
  host?.rerender();
}

async function decodeImageFile(w: BerkiosWidget, file: File): Promise<void> {
  const s = qr(w.id);
  const Detector = detectorCtor();
  if (!Detector) { s.error = "Lecture d’image non prise en charge par ce navigateur : saisissez le code manuellement."; host?.rerender(); return; }
  try {
    const bitmap = await createImageBitmap(file);
    const codes = await new Detector().detect(bitmap);
    if (codes[0]?.rawValue) { s.lastValue = ""; onScan(w, codes[0].rawValue); } else { s.error = "Aucun code détecté dans cette image."; host?.rerender(); }
  } catch { s.error = "Image illisible."; host?.rerender(); }
}

async function startCam(w: BerkiosWidget): Promise<void> {
  const s = cam(w.id);
  if (!mediaAvailable()) { s.error = "Caméra indisponible ici. Utilisez « Choisir un fichier »."; host?.rerender(); return; }
  try { s.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: w.captureFacing === "front" ? "user" : "environment" }, audio: false }); s.error = undefined; }
  catch (error) { s.error = errMessage(error); }
  host?.rerender();
}

function shoot(w: BerkiosWidget): void {
  const s = cam(w.id);
  const video = document.querySelector<HTMLVideoElement>(`[data-widget="${CSS.escape(w.id)}"] video[data-capture-video]`);
  if (!video || !video.videoWidth) { s.error = "La caméra n’est pas prête."; host?.rerender(); return; }
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth; canvas.height = video.videoHeight;
  canvas.getContext("2d")?.drawImage(video, 0, 0);
  const name = photoFileName();
  s.photo = { url: canvas.toDataURL("image/jpeg", 0.85), name };
  stopStream(s.stream); s.stream = undefined;
  host?.emit(w, name, `Photo enregistrée : ${name}`);
  host?.rerender();
}

function photoFromFile(w: BerkiosWidget, file: File): void {
  const s = cam(w.id);
  const reader = new FileReader();
  reader.onload = () => {
    const name = file.name || photoFileName();
    s.photo = { url: String(reader.result), name }; s.error = undefined;
    host?.emit(w, name, `Photo choisie : ${name}`);
    host?.rerender();
  };
  reader.onerror = () => { s.error = "Fichier illisible."; host?.rerender(); };
  reader.readAsDataURL(file);
}

async function startRecording(w: BerkiosWidget): Promise<void> {
  const s = audio(w.id);
  if (s.recording) return;
  const row = w.captureModelId ? host?.selectedRecord(w.captureModelId) ?? null : null;
  if (w.captureModelId && !row) { host?.toast("Sélectionnez d’abord une ligne du tableau.", "warning"); return; }
  if (!mediaAvailable() || typeof MediaRecorder === "undefined") { s.error = "Enregistrement audio indisponible ici."; host?.rerender(); return; }
  try { s.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (error) { s.error = errMessage(error); host?.rerender(); return; }
  s.error = undefined;
  s.key = w.captureModelId && row ? voiceNoteKey(w.captureModelId, row.id) : voiceNoteKey("libre", "libre");
  s.chunks = [];
  const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
  const recorder = new MediaRecorder(s.stream, mime ? { mimeType: mime } : undefined);
  recorder.ondataavailable = (event) => { if (event.data.size) s.chunks.push(event.data); };
  recorder.onstop = () => finishRecording(w);
  s.recorder = recorder; s.startedAt = Date.now(); s.recording = true;
  recorder.start();
  s.tick = window.setInterval(() => {
    const el = document.querySelector<HTMLElement>(`[data-widget="${CSS.escape(w.id)}"] [data-capture-elapsed]`);
    if (el) el.textContent = formatDuration(Date.now() - s.startedAt);
  }, 500);
  host?.rerender();
}

function finishRecording(w: BerkiosWidget): void {
  const s = audio(w.id);
  const durationMs = Date.now() - s.startedAt;
  const type = s.recorder?.mimeType || "audio/webm";
  const blob = new Blob(s.chunks, { type });
  const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : "webm";
  const at = Date.now();
  const note: VoiceNote = { id: `n${at.toString(36)}`, url: URL.createObjectURL(blob), name: `note-${at}.${ext}`, durationMs, at };
  s.notes.set(s.key, [note, ...(s.notes.get(s.key) ?? [])]);
  s.recording = false; s.recorder = undefined; s.chunks = [];
  stopStream(s.stream); s.stream = undefined;
  if (s.tick) { clearInterval(s.tick); s.tick = undefined; }
  host?.emit(w, note.name, `Note vocale enregistrée (${formatDuration(durationMs)})`);
  host?.rerender();
}

function stopRecording(id: string, save = true): void {
  const s = audio(id);
  if (!s.recorder || !s.recording) return;
  if (!save) s.recorder.onstop = null;
  try { s.recorder.stop(); } catch { /* déjà arrêté */ }
  if (!save) { s.recording = false; stopStream(s.stream); s.stream = undefined; if (s.tick) { clearInterval(s.tick); s.tick = undefined; } }
}

/** Gère les clics sur les boutons de capture ; renvoie vrai si le clic a été traité. */
export function handleCaptureClick(target: HTMLElement): boolean {
  const button = target.closest<HTMLElement>("[data-capture-act]");
  if (!button) return false;
  const w = host?.getWidget(button.dataset.captureWidget || null);
  if (!w) return true;
  switch (button.dataset.captureAct) {
    case "qr-toggle": { const s = qr(w.id); if (s.stream) { stopQr(s); host?.rerender(); } else void startQr(w); break; }
    case "cam-start": void startCam(w); break;
    case "cam-stop": { const s = cam(w.id); stopStream(s.stream); s.stream = undefined; host?.rerender(); break; }
    case "cam-shot": shoot(w); break;
    case "cam-retake": { cam(w.id).photo = undefined; void startCam(w); break; }
    case "audio-start": void startRecording(w); break;
    case "audio-stop": stopRecording(w.id); break;
    case "audio-delete": {
      const s = audio(w.id);
      for (const [key, notes] of s.notes) {
        const note = notes.find((n) => n.id === button.dataset.noteId);
        if (note) { URL.revokeObjectURL(note.url); s.notes.set(key, notes.filter((n) => n !== note)); }
      }
      host?.rerender();
      break;
    }
  }
  return true;
}

/** Saisie manuelle / douchette USB (se termine par Entrée) : décodage immédiat. */
export function handleCaptureSubmit(form: HTMLFormElement): boolean {
  if (form.dataset.captureManual !== "qr") return false;
  const w = host?.getWidget(form.dataset.captureWidget || null);
  const input = form.elements.namedItem("code") as HTMLInputElement | null;
  if (w && input) { qr(w.id).lastValue = ""; onScan(w, input.value); }
  return true;
}

export function handleCaptureFile(input: HTMLInputElement): boolean {
  const kind = input.dataset.captureFile;
  if (!kind) return false;
  const w = host?.getWidget(input.dataset.captureWidget || null);
  const file = input.files?.[0];
  if (w && file) { if (kind === "qr") void decodeImageFile(w, file); else photoFromFile(w, file); }
  return true;
}
