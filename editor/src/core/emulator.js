// Environnement émulé : informations système, variables d'environnement et commandes système virtuelles (aucun accès à la machine réelle).
import { executeBrowserSystemCommand } from "./compiler.js";
import { EMULATOR_PROFILES } from "./project.js";

const A = (...names) => names; // alias multilingues de system-info-node.mjs
const INFO_KEYS = {
  nom: A("nom", "name", "nombre", "jina"), version: A("version", "versión", "versioni"),
  arch: A("architecture", "architecturecpu", "arquitectura", "usanifu"), user: A("utilisateur", "user", "usuario", "mtumiaji"),
  cpus: A("processeurs", "processors", "procesadores", "wasindikaji"), mem: A("memoire", "mémoire", "memory", "memoria", "kumbukumbu"),
  uptime: A("uptime", "dureefonctionnement", "tiempoactivo", "muda"), now: A("dateheure", "datetime", "fechahora", "tarehesaa"),
  tmp: A("temporaire", "temporary", "temporal", "yamuda"),
};

export const profileOf = (id) => EMULATOR_PROFILES[id] ?? EMULATOR_PROFILES.windows;

/** Fonction `systeme.<méthode>` du runtime Core pour un profil. */
export function createSystemInfo(profileId, { now = () => new Date() } = {}) {
  const p = profileOf(profileId), total = p.memoryGb * 1024 ** 3;
  const table = new Map();
  const put = (keys, read) => keys.forEach((k) => table.set(k, read));
  put(INFO_KEYS.nom, () => p.os); put(INFO_KEYS.version, () => p.release); put(INFO_KEYS.arch, () => p.arch); put(INFO_KEYS.user, () => p.user);
  put(INFO_KEYS.cpus, () => p.cpus); put(INFO_KEYS.mem, () => ({ total, libre: Math.round(total * 0.4), free: Math.round(total * 0.4) }));
  put(INFO_KEYS.uptime, () => 86400); put(INFO_KEYS.now, () => now().toISOString()); put(INFO_KEYS.tmp, () => p.tmpdir);
  return (method) => {
    const read = table.get(String(method).toLocaleLowerCase());
    if (!read) throw new Error(`Unknown system information method '${method}'`);
    return read();
  };
}

const memoryStorage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), clear: () => m.clear() }; };

/** Commandes système virtuelles : `systeme-*` selon le profil, sous-ensemble « navigateur » du compilateur, refus explicite pour le reste. */
export function createVirtualSystemCommand(profileId, { env = {}, cwd, now = () => new Date() } = {}) {
  const p = profileOf(profileId), storage = memoryStorage();
  const workdir = cwd ?? (p.pathSeparator === "\\" ? "C:\\Users\\utilisateur\\projet" : "/home/utilisateur/projet");
  const total = p.memoryGb * 1024 ** 3;
  const plat = { Windows_NT: "win32", Linux: "linux", Darwin: "darwin" }[p.os];
  const virtual = {
    "systeme-nom": () => p.os, "systeme-version": () => p.release, "systeme-architecture": () => p.arch, "systeme-utilisateur": () => p.user,
    "systeme-plateforme": () => plat, "systeme-temporaire": () => p.tmpdir, "systeme-separateur-chemin": () => p.pathSeparator,
    "systeme-processeurs": () => p.cpus, "systeme-memoire": () => ({ total, libre: Math.round(total * 0.4) }), "systeme-repertoire": () => workdir,
    "systeme-langue": () => "fr-FR", "systeme-fuseau-horaire": () => "UTC", "systeme-uptime": () => 86400, "systeme-date-heure": () => now().toISOString(),
    "systeme-pid": () => 4242, "systeme-charge": () => ({ un: 0.2, cinq: 0.15, quinze: 0.1 }), "systeme-memoire-utilisee": () => Math.round(total * 0.6),
    "systeme-demarrage": () => new Date(now().getTime() - 86400000).toISOString(), "systeme-modele-processeur": () => "Processeur émulé", "systeme-version-runtime": () => "BERKIOS émulé",
    "systeme-variable-lire": (args) => (Object.prototype.hasOwnProperty.call(env, String(args[0])) ? env[String(args[0])] : null),
  };
  return (command, args = []) => {
    if (virtual[command]) return virtual[command](args);
    try { return executeBrowserSystemCommand(command, args, storage); }
    catch (e) {
      if (e?.code === "command_unavailable") {
        const err = new Error(`Émulateur : la commande « ${command} » exige l'exécution réelle (Bridge). Utilisez ▶ Exécuter pour l'essayer sur votre machine.`);
        err.code = "emulator_unavailable"; throw err;
      }
      throw e;
    }
  };
}
