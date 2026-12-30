import type { BerkiosProject, Edition, WidgetType } from "./project.ts";
import { WIDGET_TYPES } from "./project.ts";

// Limites locales d’édition ; les droits de build doivent aussi être contrôlés par le backend/Bridge.
export interface EditionLimits {
  label: string;
  maxWidgets: number;
  /** Si vrai, le plafond s'applique à chaque interface séparément (et non au projet entier). */
  perInterface?: boolean;
  widgetTypes: readonly WidgetType[];
}

export const EDITION_LIMITS: Record<Edition, EditionLimits> = {
  free: { label: "Free", maxWidgets: 50, perInterface: true, widgetTypes: ["label", "button", "input", "checkbox", "panel"] },
  starter: { label: "Starter", maxWidgets: 150, widgetTypes: WIDGET_TYPES },
  pro: { label: "Pro", maxWidgets: Infinity, widgetTypes: WIDGET_TYPES },
  premium: { label: "Premium", maxWidgets: Infinity, widgetTypes: WIDGET_TYPES },
};

export type EditionCheck = { ok: true } | { ok: false; reason: string };

type CountableProject = Pick<BerkiosProject, "edition" | "widgets"> & Partial<Pick<BerkiosProject, "interfaces" | "activeInterfaceId">>;

/** Nombre total de composants, toutes interfaces confondues (la copie de travail fait foi pour l'interface active). */
export function totalWidgetCount(project: CountableProject): number {
  const others = (project.interfaces ?? [])
    .filter((i) => i.id !== project.activeInterfaceId)
    .reduce((sum, i) => sum + i.widgets.length, 0);
  return project.widgets.length + others;
}

/** Nombre de composants à comparer au plafond : l'interface active pour Free, le projet entier pour les autres offres. */
export function limitedWidgetCount(project: CountableProject): number {
  return EDITION_LIMITS[project.edition].perInterface ? project.widgets.length : totalWidgetCount(project);
}

export function canAddWidget(project: CountableProject, type: WidgetType): EditionCheck {
  const limits = EDITION_LIMITS[project.edition];
  if (!limits.widgetTypes.includes(type)) return { ok: false, reason: `Ce composant n'est pas inclus dans l'édition ${limits.label}.` };
  return canAddWidgets(project, 1);
}

/** Vérifie que `count` composants supplémentaires respectent la limite de l'édition (par interface pour Free, sinon toutes interfaces confondues). */
export function canAddWidgets(project: CountableProject, count: number): EditionCheck {
  const limits = EDITION_LIMITS[project.edition];
  if (limitedWidgetCount(project) + count > limits.maxWidgets) {
    const scope = !limits.perInterface && (project.interfaces?.length ?? 1) > 1 ? ", toutes interfaces confondues" : "";
    return { ok: false, reason: `Limite de ${limits.maxWidgets} composants${limits.perInterface ? " par interface" : ""} atteinte (édition ${limits.label}${scope}). Passez à une offre supérieure pour en ajouter davantage.` };
  }
  return { ok: true };
}
