import { KPartage } from '../../../libraries-repo/kpartage/src/index.mjs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dossier = await mkdtemp(path.join(tmpdir(), 'kpartage-'));
const partage = new KPartage({ workspace: dossier, nom: 'Mon PC' });
console.log('KPartage prêt pour « Mon PC » :', typeof partage);
await rm(dossier, { recursive: true, force: true });
