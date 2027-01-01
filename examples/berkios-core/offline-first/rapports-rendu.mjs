// Moteur de rendu des rapports (côté plateforme, Node) : répond à l'événement « rapport:demande »
// émis par le module rapports.bk, écrit le fichier et publie « rapport:pret » ou « rapport:echec ».
//   pdf  -> pdfLab (../../../pdflab)         csv -> écrit directement
//   excel -> à brancher sur excel_engine (non installé dans cette démo : publie « rapport:echec »)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { buildDocument } from '../../../pdflab/src/index.mjs';

const colonnes = (lignes) => [...new Set(lignes.flatMap((l) => Object.keys(l)))];
const csvCell = (v) => { const t = String(v ?? ''); return /[",;\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };

export function brancherRendu(host, { dossier }) {
  const racine = resolve(dossier);
  host.runtime.on('rapport:demande', (demande) => {
    try {
      const cible = resolve(racine, demande.chemin);
      if (!cible.startsWith(racine + sep)) throw new Error('Chemin de rapport hors du dossier autorisé.');
      const cols = colonnes(demande.lignes ?? []);
      mkdirSync(dirname(cible), { recursive: true });
      if (demande.format === 'pdf') {
        const bytes = buildDocument({ title: demande.titre, content: [{ type: 'title', text: demande.titre }, { type: 'table', header: cols, rows: (demande.lignes ?? []).map((l) => cols.map((c) => l[c])) }] });
        writeFileSync(cible, bytes);
      } else if (demande.format === 'csv') {
        writeFileSync(cible, [cols.join(';'), ...(demande.lignes ?? []).map((l) => cols.map((c) => csvCell(l[c])).join(';'))].join('\n'));
      } else {
        throw new Error(`Format « ${demande.format} » non disponible dans cette démo (excel : brancher excel_engine).`);
      }
      host.emit('rapport:pret', { chemin: demande.chemin, format: demande.format });
    } catch (error) {
      host.emit('rapport:echec', { format: demande.format, message: error.message });
    }
  });
}
