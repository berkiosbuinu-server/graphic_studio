import { executeBrowserSystemCommand } from "../../compiler/web/system-commands.mjs";

const fail = (message) => { throw new Error(message); };
const asRows = (value) => { if (!Array.isArray(value)) fail("Les données attendues doivent être une liste."); return value; };

/**
 * Exécute une commande BERKIOS depuis un événement Studio.
 * Les opérations CRUD passent par les fonctions persistantes du Studio (SQLite desktop,
 * feuille Excel, ou stockage local selon le modèle), jamais par un tableau temporaire.
 */
export async function executeBerkiosStudioCommand(command, args = [], context = {}) {
  const { modelId, records, create, update, remove, navigate, notify, storage = globalThis.localStorage } = context;
  const list = async () => {
    if (!modelId || typeof records !== "function") fail("Cette commande exige un modèle de données associé.");
    return records(modelId);
  };
  switch (command) {
    case "donnees-ajouter": {
      if (typeof create !== "function") fail("Création de données indisponible dans cet hôte.");
      const values = args[0] && typeof args[0] === "object" ? args[0] : {};
      return create(modelId, values);
    }
    case "donnees-modifier": {
      if (typeof update !== "function") fail("Modification de données indisponible dans cet hôte.");
      const [recordId, values = {}] = args;
      if (!recordId) fail("L'identifiant de l'enregistrement est obligatoire.");
      await update(modelId, String(recordId), values);
      return { updated: true, id: String(recordId) };
    }
    case "donnees-supprimer": {
      if (typeof remove !== "function") fail("Suppression de données indisponible dans cet hôte.");
      const recordId = args[0];
      if (!recordId) fail("L'identifiant de l'enregistrement est obligatoire.");
      await remove(modelId, String(recordId));
      return { deleted: true, id: String(recordId) };
    }
    case "donnees-rechercher": {
      const rs = await list(), query = String(args[0] ?? "").toLocaleLowerCase();
      return rs.filter((r) => Object.values(r.values ?? {}).some((v) => String(v ?? "").toLocaleLowerCase().includes(query)));
    }
    case "donnees-filtrer": {
      const rs = await list(), [field, expected, operator = "egal"] = args;
      const ops = { egal: (a,b) => a === b, different: (a,b) => a !== b, contient: (a,b) => String(a ?? "").toLocaleLowerCase().includes(String(b ?? "").toLocaleLowerCase()), superieur: (a,b) => Number(a) > Number(b), inferieur: (a,b) => Number(a) < Number(b), superieur_ou_egal: (a,b) => Number(a) >= Number(b), inferieur_ou_egal: (a,b) => Number(a) <= Number(b) };
      if (!ops[operator]) fail(`Opérateur de filtre inconnu : ${operator}`);
      return rs.filter((r) => ops[operator](r.values?.[field], expected));
    }
    case "donnees-trier": {
      const rs = await list(), [field, direction = "asc"] = args, sign = String(direction).toLowerCase() === "desc" ? -1 : 1;
      return [...rs].sort((a,b) => { const x=a.values?.[field], y=b.values?.[field]; return (typeof x === "number" && typeof y === "number" ? x-y : String(x ?? "").localeCompare(String(y ?? ""), undefined, {numeric:true,sensitivity:"base"})) * sign; });
    }
    case "donnees-compter": return (await list()).length;
    case "donnees-est-vide": return (await list()).length === 0;
    case "interface-ouvrir": case "interface-naviguer": {
      const target = String(args[0] ?? ""); if (!target) fail("L'identifiant de l'interface cible est obligatoire.");
      if (typeof navigate !== "function") fail("Navigation d'interface indisponible dans cet hôte.");
      navigate(command === "interface-ouvrir" ? "open" : "navigate", target);
      return { navigated: true, target };
    }
    case "notification-afficher": {
      const message = String(args[0] ?? "");
      if (typeof notify === "function") notify(message, String(args[1] ?? "info"));
      return { notified: true, message };
    }
    default: return executeBrowserSystemCommand(command, args, storage);
  }
}
