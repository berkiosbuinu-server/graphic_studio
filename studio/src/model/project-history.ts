// Découpage d'un projet pour l'historique annuler/rétablir (voir history.ts) :
//   morceau 0      en-tête : tout le projet sauf les interfaces et les composants du canevas actif
//   morceau 1      méta : [nombre de paquets de composants du canevas actif, indice de l'interface qui partage ce tableau (-1 si aucune)]
//   morceaux 2…    paquets de 64 composants du canevas actif (une interface très lourde ne se recopie pas en entier à chaque étape)
//   morceaux après une chaîne par interface
// L'interface active partage en mémoire le tableau `widgets` du canevas : on ne l'écrit qu'une fois (par paquets) et le partage est
// rétabli au décodage. Les clés « interfaces » et « widgets » restent à leur place : le JSON restitué est celui du projet.
import type { HistoryCodec } from "./history.ts";
import type { BerkiosProject } from "./project.ts";

export const HISTORY_WIDGET_CHUNK = 64;
const head = (p: BerkiosProject): string => JSON.stringify({ ...p, interfaces: [], widgets: [] });

export const projectHistoryCodec: HistoryCodec<BerkiosProject> = {
  encode: (p) => {
    const widgets = Array.isArray(p.widgets) ? p.widgets : [];
    const chunks: string[] = [];
    for (let i = 0; i < widgets.length; i += HISTORY_WIDGET_CHUNK) chunks.push(JSON.stringify(widgets.slice(i, i + HISTORY_WIDGET_CHUNK)));
    const alias = widgets.length ? p.interfaces.findIndex((i) => i.widgets === widgets) : -1;
    const pieces = p.interfaces.map((i, k) => JSON.stringify(k === alias ? { ...i, widgets: [] } : i));
    return [head(p), JSON.stringify([chunks.length, alias]), ...chunks, ...pieces];
  },
  encodeHead: head,
  decode: (pieces) => {
    const p = JSON.parse(pieces[0]) as BerkiosProject;
    const [n, alias] = JSON.parse(pieces[1]) as [number, number];
    p.widgets = pieces.slice(2, 2 + n).flatMap((s) => JSON.parse(s));
    p.interfaces = pieces.slice(2 + n).map((s) => JSON.parse(s));
    if (alias >= 0 && p.interfaces[alias]) p.interfaces[alias].widgets = p.widgets;
    return p;
  },
};
