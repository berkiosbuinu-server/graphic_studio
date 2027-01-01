import { KPartage } from '../../../libraries-repo/kpartage/src/index.mjs';
import { KConnect, VERSION } from '../../../libraries-repo/kconnect/src/index.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dossier = await mkdtemp(path.join(tmpdir(), 'kconnect-'));
const kc = new KConnect(new KPartage({ workspace: dossier, nom: 'Mon PC' }));
console.log('KConnect', VERSION, '— prêt (réseau non démarré).');
// Pour ouvrir le réseau local : await kc.demarrer({ visible: true }); puis await kc.rechercher();
await rm(dossier, { recursive: true, force: true });
