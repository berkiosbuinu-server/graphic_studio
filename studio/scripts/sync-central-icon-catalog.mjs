import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://raw.githubusercontent.com/berkiosbuinu-server/berkios_icons/main/";
const SOURCES = {
  icons: "manifest/icons.json",
  material: "fonts/material/MaterialSymbolsOutlined.codepoints",
  cupertino: "fonts/cupertino/CupertinoIcons.codepoints",
  libraries: "manifest/libraries.json",
};
async function read(path) {
  const response = await fetch(BASE + path, { headers: { accept: "application/json, text/plain" } });
  if (!response.ok) throw new Error(`Berkios Icons inaccessible (${response.status}) : ${path}`);
  return response.text();
}
const [iconsText, materialText, cupertinoText, librariesText] = await Promise.all(Object.values(SOURCES).map(read));
const manifest = JSON.parse(iconsText);
const libraries = JSON.parse(librariesText);
if (!Array.isArray(manifest.icons) || manifest.schemaVersion !== "1.0.0") throw new Error("manifest/icons.json invalide.");
const fonts = new Map(libraries.libraries.filter(x => x.fontFamily).map(x => [x.family, x.fontFamily]));
function parseMap(text) {
  const result = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(/^([a-z0-9_]+)\s+([0-9a-f]{1,6})$/i);
    if (match) result.set(match[1], Number.parseInt(match[2], 16));
  }
  return result;
}
const material = parseMap(materialText);
const cupertino = parseMap(cupertinoText);
const humanize = (s) => s.replaceAll("_", " ").replace(/\b[a-z]/g, c => c.toUpperCase());
const records = manifest.icons.map(x => ({
  id:x.id,name:x.name,label:x.label,category:x.category,libraryId:x.libraryId,family:"berkios",
  renderMode:"glyph",glyph:x.glyph,license:x.license,mappingStatus:"verified-central"
}));
for (const [family, map] of [["material", material], ["cupertino", cupertino]]) {
  const libraryId = family === "material" ? "org.berkios.icons.material" : "org.berkios.icons.cupertino";
  const fontFamily = fonts.get(family);
  for (const [name, cp] of map) records.push({
    id:`${family}:${name}`,name:`${family}:${name}`,label:humanize(name),
    category:family === "material" ? "material-symbols" : "cupertino-ios",
    libraryId,family,renderMode:"font",glyphName:name,unicodeCodepoint:cp,fontFamily,
    license:family === "material" ? "Apache-2.0" : "MIT",mappingStatus:"verified-font-map"
  });
}
const output = resolve(ROOT, "src/model/berkios-icon-catalog.ts");
const serializedRecords = JSON.stringify(records);
const source = `/** Généré depuis berkios_icons (${Object.values(SOURCES).join(", ")}). Ne pas modifier manuellement. */\n`+
`export interface BerkiosIconRecord { id:string; name:string; label:string; category:string; libraryId:string; family:"berkios"|"material"|"cupertino"; renderMode:"glyph"|"font"; glyph?:string; glyphName?:string; unicodeCodepoint?:number; fontFamily?:string; license:string; mappingStatus:"verified-central"|"verified-font-map"; }\n`+
`export const BERKIOS_ICON_CATALOG: readonly BerkiosIconRecord[] = JSON.parse(${JSON.stringify(serializedRecords)}) as readonly BerkiosIconRecord[];\n`;
await mkdir(dirname(output), {recursive:true});
await writeFile(output, source, "utf8");
console.log(`Berkios Icons synchronisé : ${manifest.icons.length} icônes Berkios, ${material.size} Material, ${cupertino.size} Cupertino.`);
console.log(`Total : ${records.length} entrées, toutes issues des manifestes et mappings versionnés de berkios_icons.`);
