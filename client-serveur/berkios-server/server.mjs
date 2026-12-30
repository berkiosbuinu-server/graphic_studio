// Point d'entrée de berkios_server. Variables : BERKIOS_SERVER_ADMIN_TOKEN (obligatoire), BERKIOS_SERVER_DOMAIN (obligatoire),
// BERKIOS_SERVER_DATA (défaut /var/lib/berkios-server), BERKIOS_SERVER_HOST_DATA, BERKIOS_RUNTIME_IMAGE, BERKIOS_PROXY_CONTAINER, BERKIOS_EXCELCLOUD_DATABASE_URL, BERKIOS_EXCELCLOUD_MAX_UPLOAD_MB, BERKIOS_EXCELCLOUD=off, BERKIOS_SERVER_CORS_ORIGINS (origines du Studio web, séparées par des virgules), PORT, HOST.
import { Orchestrator } from "./orchestrator.mjs";
import { createControlServer, parseCorsOrigins } from "./control-api.mjs";
import { DOMAIN_RE } from "./docker-spec.mjs";
import { ExcelCloudService, pgPoolFactory, DEFAULT_MAX_UPLOAD } from "./excel-cloud.mjs";

const env = process.env;
if (!DOMAIN_RE.test(env.BERKIOS_SERVER_DOMAIN || "")) { console.error("BERKIOS_SERVER_DOMAIN manquant ou invalide (ex. apps.berkios.com)."); process.exit(1); }
const orchestrator = new Orchestrator({
  dataRoot: env.BERKIOS_SERVER_DATA || "/var/lib/berkios-server", hostDataRoot: env.BERKIOS_SERVER_HOST_DATA, domain: env.BERKIOS_SERVER_DOMAIN,
  image: env.BERKIOS_RUNTIME_IMAGE || "berkios/api-runtime:latest", proxyContainer: env.BERKIOS_PROXY_CONTAINER || "berkios-proxy",
});
// Excel Cloud : actif par défaut (analyse et simulation sans base) ; l'importation exige BERKIOS_EXCELCLOUD_DATABASE_URL (+ paquet « pg »).
const excelCloud = env.BERKIOS_EXCELCLOUD === "off" ? null : new ExcelCloudService({
  dataRoot: env.BERKIOS_SERVER_DATA || "/var/lib/berkios-server", createPool: pgPoolFactory(env.BERKIOS_EXCELCLOUD_DATABASE_URL),
  maxUploadBytes: Math.min(500, Math.max(1, Number(env.BERKIOS_EXCELCLOUD_MAX_UPLOAD_MB) || DEFAULT_MAX_UPLOAD / 1048576)) * 1048576, log: (l) => console.error(new Date().toISOString(), l),
});
const server = createControlServer({ orchestrator, excelCloud, adminToken: env.BERKIOS_SERVER_ADMIN_TOKEN, corsOrigins: parseCorsOrigins(env.BERKIOS_SERVER_CORS_ORIGINS), log: (l) => console.error(new Date().toISOString(), l) });
const host = env.HOST || "127.0.0.1", port = Number(env.PORT || 9100); // l'API d'administration n'écoute JAMAIS publiquement par défaut
server.listen(port, host, () => console.log(`berkios_server (administration) sur ${host}:${port} — domaine des applications : *.${env.BERKIOS_SERVER_DOMAIN}`));
