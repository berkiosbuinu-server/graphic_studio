/** Gestion de plusieurs interfaces (formulaires) dans un même projet — v0.5.10. */
import {
  INTERFACE_NAME_MAX, defaultCanvasForKind, newId, newInterfaceId, syncActiveInterface, uniqueInterfaceName,
  type BerkiosInterface, type BerkiosProject, type BerkiosWidget, type InterfaceKind,
} from "./project.ts";

export function findInterface(p: BerkiosProject, id: string): BerkiosInterface | undefined {
  return p.interfaces.find((i) => i.id === id);
}

export function activeInterface(p: BerkiosProject): BerkiosInterface {
  return findInterface(p, p.activeInterfaceId) ?? p.interfaces[0];
}

/** Nombre de composants d'une interface (la copie de travail fait foi pour l'interface active). */
export function interfaceWidgetCount(p: BerkiosProject, id: string): number {
  if (id === p.activeInterfaceId) return p.widgets.length;
  return findInterface(p, id)?.widgets.length ?? 0;
}

/**
 * Ajoute une interface vide. Une page reprend la taille et le fond de l'interface active ;
 * une modale / un panneau ont leurs dimensions par défaut. Ne change pas d'interface.
 */
export function addInterface(p: BerkiosProject, name?: string, kind: InterfaceKind = "page"): BerkiosInterface {
  syncActiveInterface(p);
  const current = activeInterface(p);
  const iface: BerkiosInterface = {
    id: newInterfaceId(),
    name: uniqueInterfaceName(name?.trim() || `Interface ${p.interfaces.length + 1}`, p.interfaces),
    kind,
    canvas: defaultCanvasForKind(kind) ?? { ...current.canvas },
    widgets: [],
    layout: { ...p.layout },
  };
  p.interfaces.push(iface);
  return iface;
}

/** Rend une autre interface active. Retourne false si l'identifiant est inconnu. */
export function switchInterface(p: BerkiosProject, id: string): boolean {
  const target = findInterface(p, id);
  if (!target) return false;
  syncActiveInterface(p);
  p.activeInterfaceId = target.id;
  p.canvas = target.canvas;
  p.widgets = target.widgets;
  p.layout = target.layout ? { ...target.layout } : { mode: "absolute" };
  return true;
}

/** Renomme une interface ; retourne le nom retenu (rendu unique) ou null si le nom est vide / l'interface inconnue. */
export function renameInterface(p: BerkiosProject, id: string, name: string): string | null {
  const target = findInterface(p, id);
  const clean = name.trim().slice(0, INTERFACE_NAME_MAX);
  if (!target || !clean) return null;
  target.name = uniqueInterfaceName(clean, p.interfaces, id);
  return target.name;
}

/** Duplique une interface (nouveaux identifiants de composants, cibles d'actions recalculées). */
export function duplicateInterface(p: BerkiosProject, id: string): BerkiosInterface | null {
  syncActiveInterface(p);
  const source = findInterface(p, id);
  if (!source) return null;
  const idMap = new Map<string, string>();
  const widgets = source.widgets.map((w) => {
    const copy = JSON.parse(JSON.stringify(w)) as BerkiosWidget;
    copy.id = newId();
    idMap.set(w.id, copy.id);
    return copy;
  });
  for (const w of widgets) {
    const target = w.buttonAction?.targetWidgetId;
    if (w.buttonAction && target) {
      const mapped = idMap.get(target);
      if (mapped) w.buttonAction.targetWidgetId = mapped;
    }
  }
  const copy: BerkiosInterface = {
    id: newInterfaceId(),
    name: uniqueInterfaceName(`${source.name} (copie)`, p.interfaces),
    kind: source.kind,
    canvas: { ...source.canvas },
    widgets,
    ...(source.layout ? { layout: { ...source.layout } } : {}),
    ...(source.script ? { script: { ...source.script } } : {}),
  };
  p.interfaces.splice(p.interfaces.indexOf(source) + 1, 0, copy);
  return copy;
}

/** Supprime une interface (la dernière ne peut pas être supprimée). Si elle était active, la voisine devient active. */
export function deleteInterface(p: BerkiosProject, id: string): boolean {
  if (p.interfaces.length <= 1) return false;
  syncActiveInterface(p);
  const index = p.interfaces.findIndex((i) => i.id === id);
  if (index < 0) return false;
  const wasActive = id === p.activeInterfaceId;
  p.interfaces.splice(index, 1);
  if (wasActive) {
    const next = p.interfaces[Math.min(index, p.interfaces.length - 1)];
    p.activeInterfaceId = next.id;
    p.canvas = next.canvas;
    p.widgets = next.widgets;
    p.layout = next.layout ? { ...next.layout } : { mode: "absolute" };
  }
  return true;
}

/** Change le type d'une interface (page, modale, panneau). */
export function setInterfaceKind(p: BerkiosProject, id: string, kind: InterfaceKind): boolean {
  const target = findInterface(p, id);
  if (!target) return false;
  target.kind = kind;
  return true;
}
