import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const studioRoot = resolve(here, '..');
const sourceUrl = 'https://raw.githubusercontent.com/flutter/flutter/master/packages/flutter/lib/src/cupertino/icons.dart';
const outputPath = resolve(studioRoot, 'src/model/cupertino-codepoints.ts');

console.log(`Récupération du catalogue Cupertino officiel : ${sourceUrl}`);
const response = await fetch(sourceUrl, { headers: { 'user-agent': 'BERKIOS-GRAPHIC-icon-map-generator' } });
if (!response.ok) throw new Error(`Téléchargement impossible (${response.status} ${response.statusText}).`);
const source = await response.text();

// Flutter déclare les entrées sous la forme IconData(0xfxxx, ...). On associe
// le nom de constante au premier codepoint trouvé dans son constructeur.
const map = new Map();
const pattern = /static\s+const\s+IconData\s+(\w+)\s*=\s*IconData\(\s*(0x[\da-fA-F]+|\d+)/g;
for (const match of source.matchAll(pattern)) {
  const name = match[1].toLowerCase();
  const codepoint = Number(match[2]);
  if (Number.isInteger(codepoint) && codepoint > 0 && codepoint <= 0x10ffff) map.set(name, codepoint);
}
if (map.size < 500) throw new Error(`Seulement ${map.size} correspondances trouvées : la source a peut-être changé. Aucun fichier n'a été remplacé.`);

const entries = [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
const lines = entries.map(([name, codepoint]) => `  ${JSON.stringify(name)}: 0x${codepoint.toString(16)},`);
const output = `/**\n * Généré automatiquement depuis la source officielle Flutter :\n * ${sourceUrl}\n * Entrées : ${entries.length}. Ne pas modifier manuellement.\n */\nexport const CUPERTINO_CODEPOINTS: Readonly<Record<string, number>> = {\n${lines.join('\n')}\n};\n`;
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, output, 'utf8');
console.log(`${entries.length} correspondances écrites dans ${outputPath}`);
