// BERKIOS GRAPHIC Studio v0.7.345 — « Bouton de bascule de thème (Clair / Sombre) ».
// Module pur (sans DOM) : configuration, règles de choix du thème, mots acceptés par la commande « theme » et rendu HTML.
// Le Studio (main.ts) applique le thème à l'interface ; ce fichier décide quel thème et ce qui s'affiche.

export const THEME_TOGGLE_COMPONENT_ID = "layout.clair.sombre";
export type ThemeName = "light" | "dark";
export type ThemeChoice = "light" | "dark" | "system";
export type ThemeToggleStyle = "button" | "switch" | "icon" | "segmented";
export type ThemeToggleLabelMode = "state" | "action" | "none";
export type ThemeToggleSize = "sm" | "md" | "lg";

export interface ThemeToggleConfig {
  /** Présentation : bouton, interrupteur, icône seule ou deux boutons « Clair | Sombre ». */
  style: ThemeToggleStyle;
  /** Thème au démarrage : clair, sombre ou celui du système. */
  initial: ThemeChoice;
  /** Mémorise le choix de l'utilisateur d'une session à l'autre. */
  remember: boolean;
  /** Avec « initial = système » : suit le système tant que l'utilisateur n'a rien choisi. */
  followSystem: boolean;
  /** Texte affiché : le thème actuel (« Clair »), l'action (« Passer au thème sombre ») ou aucun. */
  labelMode: ThemeToggleLabelMode;
  lightText: string; darkText: string;
  lightAction: string; darkAction: string;
  lightIcon: string; darkIcon: string;
  size: ThemeToggleSize;
  /** Transition douce lors du changement. */
  animation: boolean;
  /** Couleur de l'interrupteur / du segment actif. */
  accentColor: string;
}

export const THEME_TOGGLE_STYLES: readonly ThemeToggleStyle[] = ["button", "switch", "icon", "segmented"];
export const THEME_TOGGLE_CHOICES: readonly ThemeChoice[] = ["light", "dark", "system"];
export const THEME_TOGGLE_LABEL_MODES: readonly ThemeToggleLabelMode[] = ["state", "action", "none"];
export const THEME_TOGGLE_SIZES: readonly ThemeToggleSize[] = ["sm", "md", "lg"];

export const THEME_TOGGLE_LABELS = {
  style: { button: "Bouton", switch: "Interrupteur", icon: "Icône seule", segmented: "Deux choix (Clair | Sombre)" },
  initial: { light: "Clair", dark: "Sombre", system: "Celui du système" },
  labelMode: { state: "Thème actuel (Clair / Sombre)", action: "Action (Passer au thème …)", none: "Aucun texte" },
  size: { sm: "Petit", md: "Moyen", lg: "Grand" },
} as const;

export const DEFAULT_THEME_TOGGLE: ThemeToggleConfig = {
  style: "button", initial: "light", remember: true, followSystem: false, labelMode: "action",
  lightText: "Clair", darkText: "Sombre",
  lightAction: "Passer au thème clair", darkAction: "Passer au thème sombre",
  lightIcon: "☀️", darkIcon: "🌙",
  size: "md", animation: true, accentColor: "#2563eb",
};

const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);
const text = (v: unknown, fallback: string, max: number): string => (typeof v === "string" ? Array.from(v.replace(/[\r\n]+/g, " ").trim()).slice(0, max).join("") : fallback);
const color = (v: unknown, fallback: string): string => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : fallback);

export const defaultThemeToggleConfig = (): ThemeToggleConfig => ({ ...DEFAULT_THEME_TOGGLE });

/** Ramène une configuration quelconque (ancien projet, JSON modifié à la main) à une configuration valide. */
export function normalizeThemeToggleConfig(raw: unknown): ThemeToggleConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_THEME_TOGGLE;
  return {
    style: oneOf(r.style, THEME_TOGGLE_STYLES, d.style),
    initial: oneOf(r.initial, THEME_TOGGLE_CHOICES, d.initial),
    remember: bool(r.remember, d.remember),
    followSystem: bool(r.followSystem, d.followSystem),
    labelMode: oneOf(r.labelMode, THEME_TOGGLE_LABEL_MODES, d.labelMode),
    lightText: text(r.lightText, d.lightText, 30) || d.lightText,
    darkText: text(r.darkText, d.darkText, 30) || d.darkText,
    lightAction: text(r.lightAction, d.lightAction, 50) || d.lightAction,
    darkAction: text(r.darkAction, d.darkAction, 50) || d.darkAction,
    lightIcon: text(r.lightIcon, d.lightIcon, 8) || d.lightIcon,
    darkIcon: text(r.darkIcon, d.darkIcon, 8) || d.darkIcon,
    size: oneOf(r.size, THEME_TOGGLE_SIZES, d.size),
    animation: bool(r.animation, d.animation),
    accentColor: color(r.accentColor, d.accentColor),
  };
}

export function isThemeToggleComponent(w: { componentId?: string; catalogType?: string }): boolean {
  return w.componentId === THEME_TOGGLE_COMPONENT_ID || /bouton de bascule de thème/i.test(w.catalogType || "");
}
export const themeToggleConfigOf = (w: { themeToggle?: unknown }): ThemeToggleConfig => normalizeThemeToggleConfig(w.themeToggle);

// ───────────────────────── Règles du thème ─────────────────────────

export const otherTheme = (t: ThemeName): ThemeName => (t === "dark" ? "light" : "dark");

/** Thème de départ : le choix mémorisé (si « mémoriser »), sinon le thème initial (le système si « système »). */
export function resolveInitialTheme(cfg: ThemeToggleConfig, env: { systemDark: boolean; stored?: string | null }): ThemeName {
  if (cfg.remember && (env.stored === "light" || env.stored === "dark")) return env.stored;
  if (cfg.initial === "system") return env.systemDark ? "dark" : "light";
  return cfg.initial;
}

/** Le système change de thème : le bouton suit seulement si « suivre le système » et si rien n'est mémorisé. */
export function shouldFollowSystem(cfg: ThemeToggleConfig, stored?: string | null): boolean {
  return cfg.initial === "system" && cfg.followSystem && !(cfg.remember && (stored === "light" || stored === "dark"));
}

export type ThemeRequest = { kind: "set"; theme: ThemeName } | { kind: "system" } | { kind: "toggle" };
const WORDS: Record<string, ThemeRequest> = {
  clair: { kind: "set", theme: "light" }, light: { kind: "set", theme: "light" }, jour: { kind: "set", theme: "light" },
  sombre: { kind: "set", theme: "dark" }, dark: { kind: "set", theme: "dark" }, nuit: { kind: "set", theme: "dark" },
  auto: { kind: "system" }, automatique: { kind: "system" }, systeme: { kind: "system" }, système: { kind: "system" }, system: { kind: "system" },
  basculer: { kind: "toggle" }, bascule: { kind: "toggle" }, inverser: { kind: "toggle" }, toggle: { kind: "toggle" },
};
export const THEME_WORDS_HELP = "clair, sombre, auto, basculer";
/** Mot de la commande « theme » (français ou anglais, avec ou sans accent). */
export function parseThemeWord(word: string): ThemeRequest | undefined {
  return WORDS[word.trim().toLocaleLowerCase("fr")];
}
/** Nom français d'un thème, tel que « $theme » et « theme-actuel » le fournissent. */
export const themeWord = (t: ThemeName): string => (t === "dark" ? "sombre" : "clair");

// ───────────────────────── Configuration par code ─────────────────────────

type Setter = (cfg: ThemeToggleConfig, value: string) => Partial<ThemeToggleConfig> | string;
const parseBool = (v: string): boolean | undefined => { const t = v.trim().toLocaleLowerCase("fr"); return ["oui", "true", "vrai", "yes", "1"].includes(t) ? true : ["non", "false", "faux", "no", "0"].includes(t) ? false : undefined; };
const enumWord = <T extends string>(value: string, table: Record<string, T>): T | undefined => table[value.trim().toLocaleLowerCase("fr")];
const STYLE_WORDS: Record<string, ThemeToggleStyle> = { bouton: "button", button: "button", interrupteur: "switch", switch: "switch", icone: "icon", "icône": "icon", icon: "icon", segments: "segmented", segmente: "segmented", "segmenté": "segmented", segmented: "segmented", choix: "segmented" };
const CHOICE_WORDS: Record<string, ThemeChoice> = { clair: "light", light: "light", sombre: "dark", dark: "dark", systeme: "system", "système": "system", system: "system", auto: "system" };
const LABEL_WORDS: Record<string, ThemeToggleLabelMode> = { theme: "state", "thème": "state", etat: "state", "état": "state", state: "state", action: "action", aucun: "none", none: "none", non: "none" };
const SIZE_WORDS: Record<string, ThemeToggleSize> = { petit: "sm", sm: "sm", moyen: "md", md: "md", grand: "lg", lg: "lg" };
const flag = (key: "remember" | "followSystem" | "animation"): Setter => (_c, v) => { const b = parseBool(v); return b === undefined ? "oui ou non attendu" : { [key]: b }; };
const textProp = (key: "lightText" | "darkText" | "lightAction" | "darkAction" | "lightIcon" | "darkIcon"): Setter => (_c, v) => (v.trim() ? { [key]: v.trim() } : "texte vide");

/** Propriétés réglables par la commande « theme-bouton » : nom (français / anglais) → modification. */
export const THEME_TOGGLE_PROPS: Record<string, Setter> = {
  style: (_c, v) => { const s = enumWord(v, STYLE_WORDS); return s ? { style: s } : "bouton, interrupteur, icone ou segments attendu"; },
  presentation: (_c, v) => THEME_TOGGLE_PROPS.style(_c, v), "présentation": (_c, v) => THEME_TOGGLE_PROPS.style(_c, v),
  initial: (_c, v) => { const s = enumWord(v, CHOICE_WORDS); return s ? { initial: s } : "clair, sombre ou systeme attendu"; },
  depart: (_c, v) => THEME_TOGGLE_PROPS.initial(_c, v), "départ": (_c, v) => THEME_TOGGLE_PROPS.initial(_c, v),
  memoriser: flag("remember"), "mémoriser": flag("remember"), remember: flag("remember"),
  "suivre-systeme": flag("followSystem"), "suivre-système": flag("followSystem"), followsystem: flag("followSystem"),
  animation: flag("animation"),
  texte: (_c, v) => { const s = enumWord(v, LABEL_WORDS); return s ? { labelMode: s } : "theme, action ou aucun attendu"; },
  libelle: (_c, v) => THEME_TOGGLE_PROPS.texte(_c, v), "libellé": (_c, v) => THEME_TOGGLE_PROPS.texte(_c, v), label: (_c, v) => THEME_TOGGLE_PROPS.texte(_c, v),
  taille: (_c, v) => { const s = enumWord(v, SIZE_WORDS); return s ? { size: s } : "petit, moyen ou grand attendu"; },
  size: (_c, v) => THEME_TOGGLE_PROPS.taille(_c, v),
  couleur: (_c, v) => (/^#[0-9a-f]{6}$/i.test(v.trim()) ? { accentColor: v.trim().toLowerCase() } : "couleur #RRGGBB attendue"),
  color: (_c, v) => THEME_TOGGLE_PROPS.couleur(_c, v),
  "texte-clair": textProp("lightText"), "texte-sombre": textProp("darkText"),
  "action-clair": textProp("lightAction"), "action-sombre": textProp("darkAction"),
  "icone-clair": textProp("lightIcon"), "icône-clair": textProp("lightIcon"), "icone-sombre": textProp("darkIcon"), "icône-sombre": textProp("darkIcon"),
};
export const THEME_TOGGLE_PROP_LIST = "style, initial, memoriser, suivre-systeme, animation, texte, taille, couleur, texte-clair, texte-sombre, action-clair, action-sombre, icone-clair, icone-sombre";

/** Applique « propriété = valeur » à une configuration. Lève une Error (message prêt à afficher) si la propriété ou la valeur est invalide. */
export function applyThemeToggleProp(cfg: ThemeToggleConfig, prop: string, value: string): ThemeToggleConfig {
  const setter = THEME_TOGGLE_PROPS[prop.trim().toLocaleLowerCase("fr")];
  if (!setter) throw new Error(`Propriété inconnue « ${prop} » (${THEME_TOGGLE_PROP_LIST}).`);
  const result = setter(cfg, value);
  if (typeof result === "string") throw new Error(`Valeur invalide pour « ${prop} » : ${result}.`);
  return normalizeThemeToggleConfig({ ...cfg, ...result });
}

// ───────────────────────── Rendu ─────────────────────────

const escHtml = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Texte visible du bouton pour le thème courant (vide si « aucun texte » ou icône seule). */
export function themeToggleLabel(cfg: ThemeToggleConfig, theme: ThemeName): string {
  if (cfg.labelMode === "none" || cfg.style === "icon" || cfg.style === "segmented") return "";
  if (cfg.labelMode === "state") return theme === "dark" ? cfg.darkText : cfg.lightText;
  return theme === "dark" ? cfg.lightAction : cfg.darkAction; // « action » : ce que fera le clic
}
/** Nom accessible : toujours l'action, même quand aucun texte n'est affiché. */
export const themeToggleAria = (cfg: ThemeToggleConfig, theme: ThemeName): string => (theme === "dark" ? cfg.lightAction : cfg.darkAction);

export const themeToggleCssVars = (cfg: ThemeToggleConfig): string => `--tt-accent:${cfg.accentColor}`;

export function themeToggleClasses(cfg: ThemeToggleConfig, theme: ThemeName): string {
  return ["tt-root", `tt-${cfg.style}`, `tt-${cfg.size}`, `is-${theme}`, cfg.animation ? "tt-anim" : ""].filter(Boolean).join(" ");
}

/** Contenu du composant. `interactive` = aperçu / application : les éléments reçoivent le clavier. */
export function themeToggleMarkup(cfg: ThemeToggleConfig, theme: ThemeName, o: { interactive: boolean }): string {
  const tab = o.interactive ? "" : ` tabindex="-1"`;
  const icon = theme === "dark" ? cfg.darkIcon : cfg.lightIcon;
  const label = themeToggleLabel(cfg, theme);
  const aria = escHtml(themeToggleAria(cfg, theme));
  const root = (inner: string): string => `<div class="${themeToggleClasses(cfg, theme)}" data-theme-toggle-root data-theme="${theme}" style="${themeToggleCssVars(cfg)}">${inner}</div>`;
  if (cfg.style === "switch") {
    return root(`<button type="button" class="tt-switch" role="switch" aria-checked="${theme === "dark"}" aria-label="${aria}" data-theme-toggle${tab}>`
      + `<span class="tt-track"><span class="tt-ico tt-ico-light" aria-hidden="true">${escHtml(cfg.lightIcon)}</span><span class="tt-ico tt-ico-dark" aria-hidden="true">${escHtml(cfg.darkIcon)}</span><span class="tt-thumb" aria-hidden="true"></span></span>`
      + (label ? `<span class="tt-text">${escHtml(label)}</span>` : "") + `</button>`);
  }
  if (cfg.style === "segmented") {
    const seg = (t: ThemeName, ic: string, tx: string): string => `<button type="button" class="tt-seg${theme === t ? " is-active" : ""}" aria-pressed="${theme === t}" data-theme-set="${t}"${tab}><span class="tt-ico" aria-hidden="true">${escHtml(ic)}</span>${cfg.labelMode === "none" ? "" : `<span class="tt-text">${escHtml(tx)}</span>`}</button>`;
    return root(`<div class="tt-group" role="group" aria-label="Thème">${seg("light", cfg.lightIcon, cfg.lightText)}${seg("dark", cfg.darkIcon, cfg.darkText)}</div>`);
  }
  return root(`<button type="button" class="tt-btn" aria-pressed="${theme === "dark"}" aria-label="${aria}" title="${aria}" data-theme-toggle${tab}>`
    + `<span class="tt-ico" aria-hidden="true">${escHtml(icon)}</span>${label ? `<span class="tt-text">${escHtml(label)}</span>` : ""}</button>`);
}
