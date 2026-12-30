// BERKIOS GRAPHIC — styles de la barre de progression (v0.7.308).
// Moteur pur (aucun accès au DOM) : transforme (style, pourcentage, options) en HTML/SVG. Le CSS d'animation est dans style.css
// (classes « pg-* »). Le même vocabulaire de styles est porté en Dart dans bridge/runtime/berkios_progress.dart.

export type ProgressStyle =
  | "linear" | "striped" | "playstore" | "segments" | "dots" | "steps" | "battery"
  | "circular" | "snake" | "clock" | "gauge" | "wave";

export interface ProgressStyleInfo {
  id: ProgressStyle;
  label: string;
  description: string;
  /** « bar » : étirée en largeur ; « round » : carrée, centrée dans le composant. */
  shape: "bar" | "round";
  /** Taille conseillée à l'insertion (px). */
  size: { width: number; height: number };
  /** Nombre d'éléments par défaut pour les styles à éléments (segments, points, étapes). */
  defaultCount?: number;
}

export const PROGRESS_STYLES: readonly ProgressStyleInfo[] = [
  { id: "linear", label: "Barre classique", description: "Barre horizontale arrondie (comportement historique).", shape: "bar", size: { width: 280, height: 30 } },
  { id: "striped", label: "Barre rayée animée", description: "Remplissage à rayures obliques qui défilent.", shape: "bar", size: { width: 280, height: 30 } },
  { id: "playstore", label: "Serpent Play Store (barre)", description: "Barre fine dont la tête s'étire et la queue rattrape, comme dans Google Play Store.", shape: "bar", size: { width: 280, height: 20 } },
  { id: "segments", label: "Segments", description: "Blocs qui s'allument un à un.", shape: "bar", size: { width: 280, height: 30 }, defaultCount: 10 },
  { id: "dots", label: "Points", description: "Rangée de points qui se remplissent.", shape: "bar", size: { width: 220, height: 30 }, defaultCount: 5 },
  { id: "steps", label: "Étapes", description: "Parcours numéroté : étapes validées, étape en cours, étapes à venir.", shape: "bar", size: { width: 340, height: 56 }, defaultCount: 4 },
  { id: "battery", label: "Batterie", description: "Pile qui se charge, rouge → orange → verte.", shape: "bar", size: { width: 150, height: 56 } },
  { id: "circular", label: "Anneau", description: "Cercle qui se remplit avec le pourcentage au centre.", shape: "round", size: { width: 110, height: 110 } },
  { id: "snake", label: "Serpent Play Store (anneau)", description: "Arc qui grandit et rétrécit en tournant, comme le chargeur de Google Play Store.", shape: "round", size: { width: 110, height: 110 } },
  { id: "clock", label: "Horloge", description: "Cadran à 12 graduations : le secteur grandit et l'aiguille tourne.", shape: "round", size: { width: 120, height: 120 } },
  { id: "gauge", label: "Jauge (compteur)", description: "Demi-cadran avec aiguille, comme un compteur de vitesse.", shape: "round", size: { width: 150, height: 100 } },
  { id: "wave", label: "Vague (liquide)", description: "Récipient rond qui se remplit d'un liquide ondulant.", shape: "round", size: { width: 110, height: 110 } },
] as const;

const BY_ID = new Map<string, ProgressStyleInfo>(PROGRESS_STYLES.map((s) => [s.id, s]));

/** Accepte l'identifiant, le libellé ou un synonyme français/anglais ; retourne « linear » si inconnu. */
export function normalizeProgressStyle(value: unknown): ProgressStyle {
  const raw = String(value ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (BY_ID.has(raw)) return raw as ProgressStyle;
  const alias: Record<string, ProgressStyle> = {
    classique: "linear", barre: "linear", ligne: "linear", lineaire: "linear",
    raye: "striped", rayee: "striped", rayures: "striped", stripes: "striped",
    "play-store": "playstore", "play store": "playstore", google: "playstore", barre_serpent: "playstore",
    segment: "segments", blocs: "segments", blocks: "segments",
    points: "dots", dot: "dots", etapes: "steps", etape: "steps", step: "steps", stepper: "steps",
    batterie: "battery", pile: "battery",
    anneau: "circular", cercle: "circular", rond: "circular", circle: "circular", ring: "circular",
    serpent: "snake", spinner: "snake",
    horloge: "clock", montre: "clock", cadran: "clock",
    jauge: "gauge", compteur: "gauge", speedometer: "gauge",
    vague: "wave", liquide: "wave", water: "wave",
  };
  return alias[raw] ?? "linear";
}

/** Style par défaut d'un composant du catalogue (les composants « circulaire » et « jauge » sont des barres de progression pré-stylées). */
export function defaultProgressStyleFor(componentId: string | undefined): ProgressStyle {
  return componentId === "layout.circularprogress" ? "circular" : componentId === "layout.gaugechart" ? "gauge" : "linear";
}

export const progressStyleInfo = (style: ProgressStyle): ProgressStyleInfo => BY_ID.get(style) ?? PROGRESS_STYLES[0];
export const isRoundProgressStyle = (style: ProgressStyle): boolean => progressStyleInfo(style).shape === "round";

/** Nombre d'éléments (segments, points, étapes), borné 2–50 ; défaut propre au style. */
export function progressCount(style: ProgressStyle, raw: unknown): number {
  const n = Math.round(Number(raw));
  const fallback = progressStyleInfo(style).defaultCount ?? 10;
  return Number.isFinite(n) && n >= 2 ? Math.min(50, n) : fallback;
}

export function clampPercent(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n * 10) / 10)) : 0;
}

export const formatPercent = (pct: number): string => `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)} %`;

/** Couleur de la batterie selon le niveau (utilisée quand aucune couleur n'est imposée). */
export function batteryColor(pct: number): string {
  return pct < 20 ? "#dc2626" : pct < 50 ? "#f59e0b" : "#16a34a";
}

/** Point sur un cercle de rayon r autour de (cx, cy) ; angle en degrés, 0° = midi, sens horaire. */
export function polar(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return { x: round2(cx + r * Math.cos(a)), y: round2(cy + r * Math.sin(a)) };
}
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Secteur plein (part de tarte) de 0° à angleDeg, centré en (50, 50). Un tour complet est un cercle. */
export function pieSectorPath(angleDeg: number, r = 40): string {
  if (angleDeg <= 0) return "";
  if (angleDeg >= 359.99) return `M50 ${50 - r} A${r} ${r} 0 1 1 49.99 ${50 - r} Z`;
  const end = polar(50, 50, r, angleDeg);
  return `M50 50 L50 ${50 - r} A${r} ${r} 0 ${angleDeg > 180 ? 1 : 0} 1 ${end.x} ${end.y} Z`;
}

export interface ProgressRenderOptions {
  style: ProgressStyle;
  /** Pourcentage 0–100 (déjà borné ou non : il est reborné ici). */
  percent: number;
  indeterminate?: boolean;
  /** Afficher le pourcentage. */
  showLabel?: boolean;
  /** Nombre de segments / points / étapes. */
  count?: number;
  /** Couleur imposée (#rrggbb) ; sinon dégradé bleu → vert (ou couleur du niveau pour la batterie). */
  color?: string;
  /** Texte accessible (titre). Brut : il est échappé ici. */
  title?: string;
  /** Identifiant unique du composant (évite les identifiants SVG en double). */
  uid?: string;
}

export interface ProgressRendering {
  /** HTML du visuel (le conteneur porte role="progressbar"). */
  html: string;
  /** Vrai si le pourcentage est dessiné dans le visuel : l'appelant n'ajoute pas d'étiquette à droite. */
  labelInside: boolean;
  round: boolean;
}

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as Record<string, string>)[c] || c));
const HEX = /^#[0-9a-f]{6}$/i;

export function renderProgress(o: ProgressRenderOptions): ProgressRendering {
  const style = normalizeProgressStyle(o.style);
  const pct = clampPercent(o.percent);
  const ind = o.indeterminate === true;
  const count = progressCount(style, o.count);
  const color = o.color && HEX.test(o.color) ? o.color : "";
  const c1 = color || (style === "battery" ? batteryColor(pct) : "#2563eb");
  const c2 = color || (style === "battery" ? batteryColor(pct) : "#22c55e");
  const vars = `--pg-c1:${c1};--pg-c2:${c2}`;
  const aria = `role="progressbar" aria-label="${esc(o.title || "Progression")}" aria-valuemin="0" aria-valuemax="100" ${ind ? "" : `aria-valuenow="${pct}"`}`;
  const cls = (extra = "") => `pg pg-${style}${ind ? " is-indeterminate" : ""}${extra}`;
  const text = o.showLabel !== false && !ind ? formatPercent(pct) : "";

  switch (style) {
    case "linear":
      // Balisage historique conservé (tests, scripts et CSS existants).
      return { round: false, labelInside: false, html: `<div class="w-progress${ind ? " is-indeterminate" : ""}" style="${vars}" ${aria}><div class="w-progress-fill" style="width:${ind ? 40 : pct}%"></div></div>` };

    case "striped":
      return { round: false, labelInside: false, html: `<div class="w-progress ${cls()}" style="${vars}" ${aria}><div class="w-progress-fill" style="width:${ind ? 40 : pct}%"></div></div>` };

    case "playstore":
      // Deux « serpents » : la tête (primaire) s'étire vers l'avant, la queue (secondaire) la rattrape. En mode déterminé : corps + tête brillante.
      return {
        round: false, labelInside: false,
        html: ind
          ? `<div class="${cls()} pg-track" style="${vars}" ${aria}><span class="pg-ps-a"></span><span class="pg-ps-b"></span></div>`
          : `<div class="${cls()} pg-track" style="${vars}" ${aria}><span class="pg-ps-body" style="width:${pct}%"><i class="pg-ps-head"></i></span></div>`,
      };

    case "segments": {
      const lit = (pct / 100) * count;
      const cells = Array.from({ length: count }, (_, i) => {
        const part = ind ? 0 : Math.min(1, Math.max(0, lit - i));
        return `<span class="pg-seg${part >= 1 ? " is-on" : ""}${part > 0 && part < 1 ? " is-part" : ""}" style="${ind ? `animation-delay:${round2((i / count) * 1.2)}s` : part > 0 && part < 1 ? `--pg-part:${round2(part)}` : ""}"></span>`;
      }).join("");
      return { round: false, labelInside: false, html: `<div class="${cls()}" style="${vars}" ${aria}>${cells}</div>` };
    }

    case "dots": {
      const lit = (pct / 100) * count;
      const cells = Array.from({ length: count }, (_, i) => {
        const part = ind ? 0 : Math.min(1, Math.max(0, lit - i));
        return `<span class="pg-dot${part >= 1 ? " is-on" : ""}${part > 0 && part < 1 ? " is-part" : ""}" style="${ind ? `animation-delay:${round2(i * 0.15)}s` : part > 0 && part < 1 ? `--pg-part:${round2(part)}` : ""}"></span>`;
      }).join("");
      return { round: false, labelInside: false, html: `<div class="${cls()}" style="${vars}" ${aria}>${cells}</div>` };
    }

    case "steps": {
      const done = ind ? 0 : Math.floor((pct / 100) * count + 1e-9);
      const items = Array.from({ length: count }, (_, i) => {
        const state = i < done ? "is-done" : i === done ? "is-current" : "is-todo";
        const link = i < count - 1 ? `<span class="pg-step-link${i < done ? " is-done" : ""}"></span>` : "";
        return `<span class="pg-step ${state}">${i < done ? "✓" : i + 1}</span>${link}`;
      }).join("");
      return { round: false, labelInside: false, html: `<div class="${cls()}" style="${vars}" ${aria}>${items}</div>` };
    }

    case "battery": {
      const w = ind ? 100 : pct; // largeur utile 0–100 → 0–92 px dans le viewBox
      const fillW = round2((w / 100) * 88);
      return {
        round: false, labelInside: true,
        html: `<div class="${cls()}" style="${vars}" ${aria}><svg viewBox="0 0 120 60" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><rect class="pg-bat-body" x="3" y="6" width="100" height="48" rx="9"/><rect class="pg-bat-tip" x="105" y="21" width="9" height="18" rx="3"/><rect class="pg-bat-fill" x="9" y="12" width="${fillW}" height="36" rx="5"/><text class="pg-bat-text" x="53" y="37" text-anchor="middle">${ind ? "⚡" : esc(text || (o.showLabel === false ? "" : formatPercent(pct)))}</text></svg></div>`,
      };
    }

    case "circular": {
      const arc = ind ? 28 : pct;
      return {
        round: true, labelInside: true,
        html: `<div class="${cls()}" style="${vars}" ${aria}><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="pg-ring-track" cx="50" cy="50" r="42" pathLength="100"/>${arc > 0 ? `<circle class="pg-ring-arc" cx="50" cy="50" r="42" pathLength="100" stroke-dasharray="${arc} ${100 - arc}" transform="rotate(-90 50 50)"/>` : ""}${text ? `<text class="pg-center" x="50" y="50">${esc(text)}</text>` : ""}</svg></div>`,
      };
    }

    case "snake": {
      // Mode indéterminé : l'arc grandit/rétrécit en tournant (animation CSS). Mode déterminé : anneau rempli, tête arrondie + lent tour.
      return {
        round: true, labelInside: true,
        html: `<div class="${cls()}" style="${vars}" ${aria}><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="pg-ring-track" cx="50" cy="50" r="42" pathLength="100"/><g class="pg-snake-spin">${ind || pct > 0 ? `<circle class="pg-snake-arc" cx="50" cy="50" r="42" pathLength="100" ${ind ? "" : `stroke-dasharray="${pct} ${100 - pct}" transform="rotate(-90 50 50)"`}/>` : ""}</g>${text ? `<text class="pg-center" x="50" y="50">${esc(text)}</text>` : ""}</svg></div>`,
      };
    }

    case "clock": {
      const angle = ind ? 0 : round2((pct / 100) * 360);
      const ticks = Array.from({ length: 12 }, (_, i) => {
        const a = polar(50, 50, 43, i * 30), b = polar(50, 50, i % 3 === 0 ? 36 : 39.5, i * 30);
        return `<line class="pg-tick${i % 3 === 0 ? " is-major" : ""}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
      }).join("");
      const sector = ind ? "" : `<path class="pg-clock-sector" d="${pieSectorPath(angle, 33)}"/>`;
      return {
        round: true, labelInside: true,
        html: `<div class="${cls()}" style="${vars}" ${aria}><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="pg-clock-face" cx="50" cy="50" r="47"/>${sector}${ticks}<g class="pg-hand" ${ind ? "" : `style="transform:rotate(${angle}deg)"`}><line x1="50" y1="50" x2="50" y2="14"/></g><circle class="pg-clock-pin" cx="50" cy="50" r="3.2"/>${text ? `<text class="pg-clock-text" x="50" y="76">${esc(text)}</text>` : ""}</svg></div>`,
      };
    }

    case "gauge": {
      const angle = ind ? 0 : round2(-90 + pct * 1.8);
      return {
        round: true, labelInside: true,
        html: `<div class="${cls()}" style="${vars}" ${aria}><svg viewBox="0 0 100 62" aria-hidden="true"><path class="pg-ring-track" d="M8 52 A42 42 0 0 1 92 52" pathLength="100"/>${!ind && pct > 0 ? `<path class="pg-gauge-arc" d="M8 52 A42 42 0 0 1 92 52" pathLength="100" stroke-dasharray="${pct} 100"/>` : ""}<g class="pg-needle" style="${ind ? "" : `transform:rotate(${angle}deg)`}"><line x1="50" y1="52" x2="50" y2="18"/></g><circle class="pg-clock-pin" cx="50" cy="52" r="4"/>${text ? `<text class="pg-gauge-text" x="50" y="60">${esc(text)}</text>` : ""}</svg></div>`,
      };
    }

    case "wave": {
      const level = ind ? 50 : round2(94 - pct * 0.88);
      const clipId = `pg-clip-${String(o.uid || "w").replace(/[^a-zA-Z0-9_-]/g, "")}`;
      const crest = `M0 ${level} q12.5 -6 25 0 t25 0 t25 0 t25 0 t25 0 t25 0 L150 100 L0 100 Z`;
      return {
        round: true, labelInside: true,
        html: `<div class="${cls()}" style="${vars}" ${aria}><svg viewBox="0 0 100 100" aria-hidden="true"><defs><clipPath id="${clipId}"><circle cx="50" cy="50" r="44"/></clipPath></defs><circle class="pg-wave-bowl" cx="50" cy="50" r="46"/><g clip-path="url(#${clipId})"><g class="pg-wave-back"><path d="${crest}"/></g><g class="pg-wave-front"><path d="${crest}"/></g></g>${text ? `<text class="pg-center" x="50" y="50">${esc(text)}</text>` : ""}</svg></div>`,
      };
    }
  }
  return renderProgress({ ...o, style: "linear" });
}
