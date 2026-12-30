/**
 * Conteneurs à onglets, fenêtres modales et boîtes de confirmation.
 * Logique pure (sans DOM) partagée entre l’aperçu du Studio et les tests.
 * Les composants « hébergés » portent hostId (+ hostTab pour les onglets) : ils ne sont affichés
 * que lorsque leur onglet est actif ou que leur fenêtre est ouverte.
 */
export const TABS_COMPONENT_IDS = ["layout.tabscontainer", "layout.panneau.onglets.verticaux"] as const;
export const DIALOG_COMPONENT_IDS = ["layout.modaldialog", "layout.boite.dialogue.confirmation"] as const;
export const VERTICAL_TABS_ID = "layout.panneau.onglets.verticaux";
export const CONFIRM_DIALOG_ID = "layout.boite.dialogue.confirmation";

interface HostLike { id: string; componentId?: string; options?: string[]; activeTab?: number; dialogOpen?: boolean; visible?: boolean; hostId?: string; hostTab?: number; }

export const isTabsComponent = (w: { componentId?: string }) => (TABS_COMPONENT_IDS as readonly string[]).includes(w.componentId || "");
export const isDialogComponent = (w: { componentId?: string }) => (DIALOG_COMPONENT_IDS as readonly string[]).includes(w.componentId || "");
export const isContainerComponent = (w: { componentId?: string }) => isTabsComponent(w) || isDialogComponent(w);

export interface TabDef { title: string; content: string }

const DEFAULT_TABS = ["Général | Contenu de l’onglet Général.", "Détails | Contenu de l’onglet Détails.", "Historique | Contenu de l’onglet Historique."];

/** « Titre | Contenu » par ligne ; sans configuration, trois onglets d’exemple. */
export function parseTabs(options?: string[]): TabDef[] {
  const lines = (options ?? []).map((o) => o.trim()).filter(Boolean);
  return (lines.length ? lines : DEFAULT_TABS).slice(0, 12).map((line, index) => {
    const cut = line.indexOf("|");
    const title = (cut >= 0 ? line.slice(0, cut) : line).trim() || `Onglet ${index + 1}`;
    return { title, content: cut >= 0 ? line.slice(cut + 1).trim() : "" };
  });
}

export function clampTab(index: number | undefined, count: number): number {
  const n = Number.isFinite(index) ? Math.floor(index as number) : 0;
  return Math.max(0, Math.min(n, Math.max(0, count - 1)));
}

export interface DialogTexts { message: string; confirm: string; cancel: string }
/** options[0] = message, options[1] = libellé de confirmation (ou de fermeture), options[2] = libellé d’annulation. */
export function dialogTexts(w: { componentId?: string; options?: string[] }): DialogTexts {
  const o = w.options ?? [];
  if (w.componentId === CONFIRM_DIALOG_ID) return { message: o[0] || "Voulez-vous vraiment continuer ?", confirm: o[1] || "Confirmer", cancel: o[2] || "Annuler" };
  return { message: o[0] || "Contenu de la fenêtre.", confirm: o[1] || "Fermer", cancel: o[1] || "Fermer" };
}

export interface ContainerState { activeTab(id: string): number | undefined; dialogOpen(id: string): boolean | undefined }

export function isDialogOpen(w: HostLike, state?: ContainerState): boolean {
  return state?.dialogOpen(w.id) ?? w.dialogOpen === true;
}

export function currentTab(w: HostLike, state?: ContainerState): number {
  return clampTab(state?.activeTab(w.id) ?? w.activeTab ?? 0, parseTabs(w.options).length);
}

/** Vrai si le composant doit être masqué car son hôte est fermé ou affiche un autre onglet. */
export function hostedHidden(w: HostLike, all: HostLike[], state: ContainerState, depth = 0): boolean {
  if (!w.hostId || depth > 4) return false;
  const host = all.find((item) => item.id === w.hostId);
  if (!host || host.id === w.id) return false;
  if (host.visible === false) return true;
  if (isDialogComponent(host) && !isDialogOpen(host, state)) return true;
  if (isTabsComponent(host) && clampTab(w.hostTab ?? 0, parseTabs(host.options).length) !== currentTab(host, state)) return true;
  return hostedHidden(host, all, state, depth + 1);
}

/** 0 = normal, 1 = fenêtre, 2 = composant hébergé dans une fenêtre (dessiné au-dessus du voile). */
export function layerOf(w: HostLike, all: HostLike[]): 0 | 1 | 2 {
  if (isDialogComponent(w)) return 1;
  let host = w.hostId ? all.find((item) => item.id === w.hostId) : undefined;
  for (let depth = 0; host && depth < 4; depth++) {
    if (isDialogComponent(host)) return 2;
    host = host.hostId ? all.find((item) => item.id === host!.hostId) : undefined;
  }
  return 0;
}

export function orderByLayer<T extends HostLike>(items: T[], all: HostLike[]): T[] {
  return [0, 1, 2].flatMap((layer) => items.filter((w) => layerOf(w, all) === layer));
}
