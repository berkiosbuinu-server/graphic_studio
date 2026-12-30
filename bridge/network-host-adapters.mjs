/** Adaptateurs hôte du Bridge : récepteurs webhook bornés et client gRPC optionnel. */
import http from 'node:http';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { fail, intArg, textArg, within } from './system-command-support.mjs';

const WEBHOOKS = new Map();
const MAX_WEBHOOK_BODY = 256 * 1024;
const MAX_EVENTS = 100;
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

async function receiveWebhook(args, { root }) {
  const name = textArg(args[0], 'nom du webhook');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) throw fail('invalid_argument', 'Le nom doit contenir 1 à 64 caractères alphanumériques, tiret ou souligné.');
  const config = args[1] && typeof args[1] === 'object' && !Array.isArray(args[1]) ? args[1] : {};
  if (WEBHOOKS.has(name)) throw fail('webhook_exists', `Le webhook ${name} existe déjà.`, 409);
  const host = config.host === undefined ? '127.0.0.1' : textArg(config.host, 'hôte');
  if (!['127.0.0.1', '::1', 'localhost', '0.0.0.0', '::'].includes(host)) throw fail('invalid_host', 'Hôte autorisé : localhost, 127.0.0.1, ::1 ou wildcard explicite.');
  if (['0.0.0.0', '::'].includes(host) && (typeof config.secret !== 'string' || config.secret.length < 24)) throw fail('webhook_secret_required', 'Un secret d’au moins 24 caractères est requis pour écouter sur toutes les interfaces.', 403);
  const port = config.port === undefined ? 0 : intArg(config.port, 'port', 0, 65535);
  const token = typeof config.secret === 'string' ? config.secret : '';
  const id = randomUUID(); const events = [];
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST') { res.writeHead(405, { allow: 'POST' }); return res.end('Method Not Allowed'); }
    if (token && !safeEqual(req.headers['x-berkios-webhook-token'] || '', token)) { res.writeHead(401); return res.end('Unauthorized'); }
    const chunks = []; let bytes = 0; let tooLarge = false;
    for await (const chunk of req) { bytes += chunk.length; if (bytes > MAX_WEBHOOK_BODY) { tooLarge = true; break; } chunks.push(chunk); }
    if (tooLarge) { res.writeHead(413); return res.end('Payload Too Large'); }
    const raw = Buffer.concat(chunks).toString('utf8'); let payload = raw;
    try { payload = raw ? JSON.parse(raw) : null; } catch {}
    if (events.length >= MAX_EVENTS) events.shift();
    events.push({ id: randomUUID(), receivedAt: new Date().toISOString(), path: String(req.url || '/').slice(0, 512), headers: { 'content-type': String(req.headers['content-type'] || '').slice(0, 128) }, payload });
    res.writeHead(202, { 'content-type': 'application/json' }); res.end('{"received":true}');
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.off('error', reject); resolve(); }); });
  const address = server.address();
  const publicHost = ['0.0.0.0', '::'].includes(host) ? '127.0.0.1' : (host === '::1' ? '[::1]' : host);
  WEBHOOKS.set(name, { id, server, events, host, port: address.port, secret: token });
  return { name, id, listening: true, host, port: address.port, endpoint: `http://${publicHost}:${address.port}/`, maxBodyBytes: MAX_WEBHOOK_BODY, maxQueuedEvents: MAX_EVENTS };
}

async function grpcCall(args, { root, options = {} }) {
  const config = args[0] && typeof args[0] === 'object' && !Array.isArray(args[0]) ? args[0] : null;
  if (!config) throw fail('invalid_argument', 'grpc-appeler attend un objet options en premier argument : {address, protoPath, packageName, serviceName}.');
  const address = textArg(config.address, 'adresse gRPC');
  if (!/^(localhost|127\.0\.0\.1|\[::1\]|[a-zA-Z0-9.-]+):\d{1,5}$/.test(address)) throw fail('invalid_grpc_address', 'Adresse gRPC invalide; utilisez hôte:port sans schéma URL.');
  const localAddress = /^(localhost|127\.0\.0\.1|\[::1\]):/.test(address);
  if (!localAddress && config.tls !== true) throw fail('grpc_tls_required', 'Les appels gRPC hors boucle locale doivent activer TLS avec options.tls=true.', 403);
  const protoPath = within(root, textArg(config.protoPath, 'chemin proto'));
  const packageName = textArg(config.packageName, 'packageName');
  const serviceName = textArg(config.serviceName, 'serviceName');
  const methodName = textArg(args[1], 'méthode gRPC');
  if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(packageName) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(serviceName) || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(methodName)) throw fail('invalid_argument', 'Nom package/service/méthode gRPC invalide.');
  let grpc, protoLoader;
  try { [grpc, protoLoader] = await Promise.all([import('@grpc/grpc-js'), import('@grpc/proto-loader')]); }
  catch { throw fail('grpc_dependencies_missing', 'Pour activer gRPC, installez @grpc/grpc-js et @grpc/proto-loader dans le Bridge.', 501); }
  const definition = await protoLoader.load(protoPath, { keepCase: false, longs: String, enums: String, defaults: true, oneofs: true });
  const loaded = grpc.loadPackageDefinition(definition);
  let target = loaded;
  for (const part of packageName.split('.')) target = target?.[part];
  const Service = target?.[serviceName];
  if (typeof Service !== 'function') throw fail('grpc_service_not_found', `Service gRPC introuvable : ${packageName}.${serviceName}.`, 404);
  const client = new Service(address, config.tls === true ? grpc.credentials.createSsl() : grpc.credentials.createInsecure());
  try {
    const rpc = client[methodName];
    if (typeof rpc !== 'function' || !rpc.requestStream && !rpc.responseStream) {
      if (typeof rpc !== 'function') throw fail('grpc_method_not_found', `Méthode gRPC introuvable : ${methodName}.`, 404);
      const payload = args[2] && typeof args[2] === 'object' ? args[2] : {};
      return await new Promise((resolve, reject) => rpc.call(client, payload, { deadline: new Date(Date.now() + Math.min(60000, Number(config.timeoutMs) || 10000)) }, (err, response) => err ? reject(fail('grpc_call_failed', `Appel gRPC échoué : ${err.code ?? 'UNKNOWN'} ${String(err.details || '').slice(0, 200)}`, 502)) : resolve({ address, service: `${packageName}.${serviceName}`, method: methodName, response })));
    }
    throw fail('grpc_stream_unsupported', 'Cette commande gRPC prend en charge les appels unary uniquement; les flux nécessitent un adaptateur hôte.', 501);
  } finally { client.close(); }
}

export async function executeNativeHostNetworkAdapter(command, args, context) {
  if (command === 'webhook-recevoir') return receiveWebhook(args, context);
  if (command === 'webhook-lire') {
    const name = textArg(args[0], 'nom du webhook'); const hook = WEBHOOKS.get(name);
    if (!hook) throw fail('webhook_not_found', `Webhook inconnu : ${name}.`, 404);
    const limit = args[1] === undefined ? 20 : intArg(args[1], 'limite', 1, MAX_EVENTS);
    return { name, events: hook.events.splice(0, limit), queued: hook.events.length };
  }
  if (command === 'webhook-fermer') {
    const name = textArg(args[0], 'nom du webhook'); const hook = WEBHOOKS.get(name);
    if (!hook) return { closed: false, name };
    WEBHOOKS.delete(name); await new Promise(resolve => hook.server.close(resolve));
    return { closed: true, name };
  }
  if (command === 'grpc-appeler') return grpcCall(args, context);
  return null;
}

export async function closeNativeNetworkAdapters() {
  await Promise.all([...WEBHOOKS.values()].map(hook => new Promise(resolve => hook.server.close(resolve))));
  WEBHOOKS.clear();
}
