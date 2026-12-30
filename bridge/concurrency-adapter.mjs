import { randomUUID, createHash } from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { fail, intArg, textArg } from './system-command-support.mjs';

const tasks = new Map();
const locks = new Map();
const semaphores = new Map();
const atomics = new Map();
const queues = new Map();
const events = new Map();
const debouncers = new Map();
const throttles = new Map();
const MAX_TASKS = 500, MAX_QUEUE = 1000, MAX_EVENTS = 100;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const id = () => randomUUID();
const nameArg = (args, i = 0) => textArg(args[i], 'nom');

function runOperation(operation, args = [], signal = undefined) {
  switch (operation) {
    case 'attendre': {
      const ms = intArg(args[0], 'délai', 0, 120000);
      if (signal?.aborted) return Promise.reject(fail('task_cancelled', 'La tâche a été annulée.', 499));
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(args[1] ?? null); }, ms);
        const abort = () => { clearTimeout(timer); reject(fail('task_cancelled', 'La tâche a été annulée.', 499)); };
        signal?.addEventListener('abort', abort, { once: true });
      });
    }
    case 'somme': {
      const values = args[0]; if (!Array.isArray(values) || values.length > 10000 || values.some(v => !Number.isFinite(Number(v)))) throw fail('invalid_argument', 'somme attend un tableau de nombres finis.');
      return Promise.resolve(values.reduce((s, v) => s + Number(v), 0));
    }
    case 'concatener': {
      const values = args[0]; if (!Array.isArray(values) || values.length > 10000) throw fail('invalid_argument', 'concatener attend un tableau de valeurs.');
      return Promise.resolve(values.map(v => String(v ?? '')).join(''));
    }
    case 'hachage-sha256': return Promise.resolve(createHash('sha256').update(String(args[0] ?? '')).digest('hex'));
    default: throw fail('operation_not_allowed', `Opération asynchrone non autorisée : ${String(operation).slice(0, 80)}`, 403);
  }
}
function createTask(operation, args, threaded = false) {
  if (tasks.size >= MAX_TASKS) {
    for (const [key, old] of tasks) { if (old.status !== 'running') tasks.delete(key); if (tasks.size < MAX_TASKS) break; }
  }
  if (tasks.size >= MAX_TASKS) throw fail('task_limit', 'Trop de tâches actives; réessayez après leur terminaison.', 429);
  const taskId = id();
  let promise; let worker = null; let cancelReject; const controller = new AbortController();
  const cancellation = new Promise((_, reject) => { cancelReject = reject; });
  if (threaded) {
    const source = `const { parentPort, workerData } = require('node:worker_threads'); const { createHash } = require('node:crypto'); try { let value; switch(workerData.operation) { case 'somme': if(!Array.isArray(workerData.args[0]) || workerData.args[0].length>10000 || workerData.args[0].some(v=>!Number.isFinite(Number(v)))) throw Error('invalid_argument'); value=workerData.args[0].reduce((s,v)=>s+Number(v),0); break; case 'concatener': if(!Array.isArray(workerData.args[0]) || workerData.args[0].length>10000) throw Error('invalid_argument'); value=workerData.args[0].map(v=>String(v??'')).join(''); break; case 'hachage-sha256': value=createHash('sha256').update(String(workerData.args[0]??'')).digest('hex'); break; default: throw Error('operation_not_allowed'); } parentPort.postMessage({ok:true,value}); } catch(e) { parentPort.postMessage({ok:false,error:e.message}); }`;
    promise = new Promise((resolve, reject) => {
      worker = new Worker(source, { eval: true, workerData: { operation, args } });
      worker.once('message', message => message.ok ? resolve(message.value) : reject(fail(message.error, `Échec de la tâche isolée : ${message.error}`)));
      worker.once('error', reject);
      worker.once('exit', code => { if (code !== 0) reject(fail('worker_failed', `Le worker s’est arrêté avec le code ${code}.`)); });
    });
  } else {
    promise = Promise.race([Promise.resolve().then(() => runOperation(operation, args, controller.signal)), cancellation]);
  }
  if (threaded) promise = Promise.race([promise, cancellation]);
  const entry = { id: taskId, status: 'running', createdAt: Date.now(), result: undefined, error: undefined };
  entry.cancel = () => { if (entry.status !== 'running') return false; controller.abort(); if (worker) void worker.terminate(); cancelReject(fail('task_cancelled', 'La tâche a été annulée.', 499)); return true; };
  entry.promise = promise.then(value => { entry.status = 'fulfilled'; entry.result = value; return value; }, error => { entry.status = error.code === 'task_cancelled' ? 'cancelled' : 'rejected'; entry.error = { code: error.code || 'task_failed', message: String(error.message || error).slice(0, 300) }; throw error; });
  // Keep settled tasks queryable, but bound the registry.
  entry.promise.catch(() => {}); // Prevent unhandled-rejection warnings while the caller later awaits the task ID.
  tasks.set(taskId, entry);
  return { taskId, status: 'running', execution: threaded ? 'worker-thread' : 'async' };
}
function getTask(taskId) { const task = tasks.get(String(taskId)); if (!task) throw fail('task_not_found', 'Identifiant de tâche inconnu.', 404); return task; }
function getLock(name) { if (!locks.has(name)) locks.set(name, { held: false, token: null, waiters: [] }); return locks.get(name); }
function deliverEvent(name, payload) {
  const channel = events.get(name) || { history: [], waiters: [] };
  const waiter = channel.waiters.shift();
  if (waiter) { clearTimeout(waiter.timer); waiter.resolve({ event: name, value: payload }); }
  else { channel.history.push({ event: name, value: payload, at: Date.now() }); if (channel.history.length > MAX_EVENTS) channel.history.shift(); }
  events.set(name, channel);
}

export async function executeConcurrencyCommand(command, args) {
  switch (command) {
    case 'async-executer': case 'promesse-creer': return createTask(nameArg(args, 0), args[1] ?? [], false);
    case 'tache-lancer': return createTask(nameArg(args, 0), args[1] ?? [], true);
    case 'await-resultat': case 'promesse-attendre': {
      const task = getTask(nameArg(args));
      const timeout = args[1] === undefined ? 30000 : intArg(args[1], 'délai maximum', 1, 120000);
      let timer;
      try {
        const result = await Promise.race([task.promise, new Promise((_, reject) => { timer = setTimeout(() => reject(fail('task_timeout', 'Délai d’attente de la tâche dépassé.', 408)), timeout); })]);
        return { taskId: task.id, status: task.status, value: result };
      } finally { clearTimeout(timer); }
    }
    case 'tache-annuler': {
      const task = getTask(nameArg(args));
      if (task.status !== 'running') return { taskId: task.id, cancelled: false, status: task.status, reason: 'already_settled' };
      const cancelled = task.cancel(); return { taskId: task.id, cancelled, status: cancelled ? 'cancellation_requested' : task.status };
    }
    case 'parallele-executer': {
      const jobs = args[0]; if (!Array.isArray(jobs) || jobs.length > 100) throw fail('invalid_argument', 'parallele-executer attend jusqu’à 100 tâches.');
      const results = await Promise.allSettled(jobs.map(job => {
        if (!job || typeof job.operation !== 'string') throw fail('invalid_argument', 'Chaque tâche doit contenir operation et args.');
        return runOperation(job.operation, job.args ?? []);
      }));
      return { results: results.map(r => r.status === 'fulfilled' ? { status: r.status, value: r.value } : { status: r.status, error: { code: r.reason?.code || 'task_failed', message: String(r.reason?.message || r.reason).slice(0, 300) } }) };
    }
    case 'verrou-acquerir': {
      const name = nameArg(args), timeout = args[1] === undefined ? 30000 : intArg(args[1], 'délai maximum', 1, 120000), lock = getLock(name);
      if (!lock.held) { lock.held = true; lock.token = id(); return { name, token: lock.token, acquired: true }; }
      return await new Promise((resolve, reject) => {
        const waiter = { resolve, reject, timer: setTimeout(() => { const i = lock.waiters.indexOf(waiter); if (i >= 0) lock.waiters.splice(i, 1); reject(fail('lock_timeout', 'Délai d’acquisition du verrou dépassé.', 408)); }, timeout) };
        lock.waiters.push(waiter);
      });
    }
    case 'verrou-liberer': {
      const name = nameArg(args), token = nameArg(args, 1), lock = locks.get(name);
      if (!lock || !lock.held || lock.token !== token) throw fail('invalid_lock_token', 'Verrou absent ou jeton invalide.', 409);
      const next = lock.waiters.shift();
      if (next) { clearTimeout(next.timer); lock.token = id(); next.resolve({ name, token: lock.token, acquired: true }); }
      else { lock.held = false; lock.token = null; }
      return { name, released: true };
    }
    case 'semaphore': {
      const name = nameArg(args), action = args[1] === undefined ? 'etat' : nameArg(args, 1), capacity = args[2] === undefined ? 1 : intArg(args[2], 'capacité', 1, 1000);
      let sem = semaphores.get(name); if (!sem) { sem = { capacity, active: 0, waiters: [] }; semaphores.set(name, sem); }
      if (sem.capacity !== capacity) throw fail('semaphore_capacity_mismatch', 'La capacité doit rester identique pour un sémaphore existant.', 409);
      if (action === 'etat') return { name, capacity: sem.capacity, active: sem.active, available: sem.capacity - sem.active };
      if (action === 'acquerir') { if (sem.active < sem.capacity) { sem.active++; return { name, acquired: true, active: sem.active }; } return { name, acquired: false, active: sem.active, available: 0 }; }
      if (action === 'liberer') { if (sem.active <= 0) throw fail('semaphore_not_acquired', 'Aucune unité du sémaphore à libérer.', 409); sem.active--; return { name, released: true, active: sem.active, available: sem.capacity - sem.active }; }
      throw fail('invalid_argument', 'Action du sémaphore : etat, acquerir ou liberer.');
    }
    case 'atomique-incrementer': {
      const name = nameArg(args), delta = args[1] === undefined ? 1 : Number(args[1]); if (!Number.isSafeInteger(delta)) throw fail('invalid_argument', 'L’incrément doit être un entier sûr.');
      const value = (atomics.get(name) || 0) + delta; if (!Number.isSafeInteger(value)) throw fail('integer_overflow', 'Dépassement de la plage des entiers sûrs.'); atomics.set(name, value); return { name, value };
    }
    case 'file-attente-creer': {
      const name = nameArg(args); if (queues.has(name)) throw fail('queue_exists', 'Cette file existe déjà.', 409); const initial = args[1] ?? [];
      if (!Array.isArray(initial) || initial.length > MAX_QUEUE) throw fail('invalid_argument', `La file accepte au plus ${MAX_QUEUE} éléments initiaux.`); queues.set(name, [...initial]); return { name, size: initial.length, created: true };
    }
    case 'file-attente-ajouter': {
      const name = nameArg(args), queue = queues.get(name); if (!queue) throw fail('queue_not_found', 'File inconnue.', 404); if (queue.length >= MAX_QUEUE) throw fail('queue_full', 'La file est pleine.', 429); queue.push(args[1] ?? null); return { name, size: queue.length };
    }
    case 'file-attente-traiter': {
      const name = nameArg(args), queue = queues.get(name); if (!queue) throw fail('queue_not_found', 'File inconnue.', 404); if (!queue.length) return { name, processed: false, size: 0, value: null }; const value = queue.shift(); return { name, processed: true, size: queue.length, value };
    }
    case 'evenement-emettre': {
      const name = nameArg(args); deliverEvent(name, args[1] ?? null); return { event: name, emitted: true };
    }
    case 'evenement-ecouter': {
      const name = nameArg(args), timeout = args[1] === undefined ? 30000 : intArg(args[1], 'délai maximum', 1, 120000), channel = events.get(name) || { history: [], waiters: [] };
      if (channel.history.length) { const item = channel.history.shift(); events.set(name, channel); return item; }
      return await new Promise((resolve, reject) => { const waiter = { resolve, timer: setTimeout(() => { const i = channel.waiters.indexOf(waiter); if (i >= 0) channel.waiters.splice(i, 1); reject(fail('event_timeout', 'Aucun événement reçu avant le délai.', 408)); }, timeout) }; channel.waiters.push(waiter); events.set(name, channel); });
    }
    case 'debounce': {
      const name = nameArg(args), delay = intArg(args[1], 'délai', 0, 120000), value = args[2] ?? null; const old = debouncers.get(name); if (old) { clearTimeout(old.timer); for (const resolve of old.resolvers) resolve({ key: name, executed: false, superseded: true }); }
      return await new Promise(resolve => { const state = { resolvers: [resolve], timer: setTimeout(() => { debouncers.delete(name); for (const done of state.resolvers) done({ key: name, executed: true, value }); }, delay) }; debouncers.set(name, state); });
    }
    case 'throttle': {
      const name = nameArg(args), interval = intArg(args[1], 'intervalle', 1, 120000), now = Date.now(), previous = throttles.get(name) || 0;
      if (now - previous < interval) return { key: name, executed: false, retryAfterMs: interval - (now - previous) };
      throttles.set(name, now); return { key: name, executed: true, value: args[2] ?? null };
    }
    default: return null;
  }
}
