// berkios_server — spécification d'un conteneur d'application (fonctions pures, testables sans Docker).
// Principe : 1 application = 1 conteneur + 1 réseau privé + 1 volume. Aucune commande n'est passée à un shell :
// les arguments forment un tableau (execFile) et chaque valeur dérivée de l'utilisateur est validée au préalable.

export const APP_ID_RE = /^[a-z][a-z0-9-]{2,39}$/;
export const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
export const DEFAULT_LIMITS = { memory: "256m", cpus: "0.5", pids: 128 };
export const API_PORT = 8787;

export function validateAppId(id) {
  const v = String(id ?? "");
  if (!APP_ID_RE.test(v) || v.endsWith("-") || v.includes("--")) throw new Error("Identifiant d'application invalide : 3 à 40 caractères, minuscules, chiffres et tirets, commençant par une lettre.");
  return v;
}
export const names = (id) => ({ container: `berkios-app-${id}`, network: `berkios-net-${id}`, volume: `berkios-data-${id}` });

/** Arguments de `docker run` : conteneur durci (lecture seule, aucune capacité, utilisateur non-root, limites de ressources). */
export function buildRunArgs({ id, image, appDir, limits = {}, corsOrigins = [] }) {
  validateAppId(id);
  if (!/^[a-z0-9][a-z0-9._/:@-]{1,200}$/i.test(image || "")) throw new Error("Nom d'image invalide.");
  if (!appDir || !/^(\/|[A-Za-z]:[\\/])/.test(appDir)) throw new Error("appDir doit être un chemin absolu.");
  const l = { ...DEFAULT_LIMITS, ...limits };
  if (!/^\d+[mg]$/.test(l.memory) || !/^\d+(\.\d+)?$/.test(String(l.cpus)) || !Number.isInteger(l.pids)) throw new Error("Limites de ressources invalides.");
  const n = names(id);
  const origins = corsOrigins.filter((o) => /^https?:\/\/[A-Za-z0-9.:-]+$/.test(o)).join(",");
  const dir = appDir.replace(/[\\/]+$/, "");
  return [
    "run", "-d", "--name", n.container, "--restart", "unless-stopped", "--init",
    "--network", n.network,
    "--read-only", "--tmpfs", "/tmp:rw,noexec,nosuid,size=16m",
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
    "--user", "10001:10001",
    "--memory", l.memory, "--memory-swap", l.memory, "--cpus", String(l.cpus), "--pids-limit", String(l.pids),
    "--label", "berkios.managed=true", "--label", `berkios.app=${id}`,
    "-v", `${n.volume}:/data`,
    "-v", `${dir}/manifest.json:/app/manifest.json:ro`,
    "-v", `${dir}/keys.json:/app/keys.json:ro`,
    "-e", "HOST=0.0.0.0", "-e", `PORT=${API_PORT}`, "-e", "BERKIOS_DB=/data/app.sqlite",
    ...(origins ? ["-e", `BERKIOS_CORS_ORIGINS=${origins}`] : []),
    "--health-cmd", `node -e "fetch('http://127.0.0.1:${API_PORT}/v1/_health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"`,
    "--health-interval", "30s",
    image,
  ];
}

/** Bloc Caddy d'une application : https://<id>.<domaine> → conteneur de l'application sur son réseau privé. */
export function renderCaddySnippet({ id, domain }) {
  validateAppId(id);
  if (!DOMAIN_RE.test(domain || "")) throw new Error("Nom de domaine invalide.");
  return `${id}.${domain} {\n\tencode zstd gzip\n\theader -Server\n\treverse_proxy ${names(id).container}:${API_PORT}\n}\n`;
}
