// Images désignées par un chemin (« assets/logo.png » ou chemin absolu) : intégrées à la compilation.
import { readFile, readdir, mkdir, copyFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXT = /\.(png|jpe?g|gif|webp|bmp)$/i;
const MAX = 5 * 1024 * 1024;
export const assetDirs = (custom) => [custom, process.env.BERKIOS_ASSETS_DIR, path.resolve("assets"), path.join(root, "studio", "public", "assets"), path.join(root, "assets")].filter(Boolean);

function mime(b) {
  if (b.subarray(0, 4).toString("hex") === "89504e47") return "png";
  if (b.subarray(0, 3).toString("hex") === "ffd8ff") return "jpeg";
  if (b.subarray(0, 4).toString() === "GIF8") return "gif";
  if (b.subarray(8, 12).toString() === "WEBP") return "webp";
  return b.subarray(0, 2).toString() === "BM" ? "bmp" : null;
}

export async function imageToDataUri(ref, custom) {
  const clean = String(ref).trim().replace(/^file:\/\/\//i, "");
  if (!EXT.test(clean)) throw new Error(`Image non reconnue : « ${ref} ».`);
  const relative = /^assets[\\/]/i.test(clean) ? clean.slice(7) : null;
  if (relative === null && !path.isAbsolute(clean)) throw new Error(`Chemin attendu : assets/nom.png ou chemin complet (« ${ref} »).`);
  if (relative?.split(/[\\/]/).includes("..")) throw new Error(`Chemin refusé : « ${ref} ».`);
  for (const file of relative === null ? [clean] : assetDirs(custom).map((d) => path.join(d, relative))) {
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) continue;
    if (info.size > MAX) throw new Error(`Image trop lourde (5 Mo maximum) : ${file}`);
    const data = await readFile(file);
    const type = mime(data);
    if (!type) throw new Error(`Le fichier n'est pas une image : ${file}`);
    return `data:image/${type};base64,${data.toString("base64")}`;
  }
  throw new Error(`Image introuvable : « ${ref} » (cherchée dans : ${relative === null ? clean : assetDirs(custom).join(" ; ")}).`);
}

// image-texte "X" source "C:\\…" écrit dans le code : l'image est intégrée à la place du chemin.
const IN_CODE = /(image-texte\s+(?:"[^"\n]*"|[^\s"]+)\s+source\s+)"((?:[a-z]:[\\/]|\/)[^"\n]+)"/gi;
async function embedScriptPaths(code, custom) {
  let out = code;
  for (const [all, head, file] of code.matchAll(IN_CODE)) { const data = await imageToDataUri(file, custom); out = out.replace(all, () => `${head}"${data}"`); }
  return out;
}

/** Copie du projet où chaque chemin d'image est remplacé par son contenu. */
export async function embedProjectImages(project) {
  const copy = structuredClone(project);
  const walk = async (node) => {
    if (!node || typeof node !== "object") return;
    if (typeof node.imageSrc === "string" && node.imageSrc && !/^(data:|https?:)/i.test(node.imageSrc)) node.imageSrc = await imageToDataUri(node.imageSrc, copy.assetsDir);
    const image = node.richText?.image;
    if (image?.src && !image.src.startsWith("data:")) image.src = await imageToDataUri(image.src, copy.assetsDir);
    if (typeof node.backgroundImage === "string" && node.backgroundImage && !node.backgroundImage.startsWith("data:")) node.backgroundImage = await imageToDataUri(node.backgroundImage, copy.assetsDir);
    for (const [key, value] of Object.entries(node)) {
      if (typeof value === "string") node[key] = await embedScriptPaths(value, copy.assetsDir);
      else await walk(value);
    }
  };
  await walk(copy);
  return copy;
}

/** Copie le dossier assets/ dans l'application et renvoie les entrées à déclarer dans pubspec.yaml. */
export async function copyProjectAssets(outputDir, custom) {
  const entries = new Set();
  const visit = async (dir, relative) => {
    for (const item of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
      const name = relative ? `${relative}/${item.name}` : item.name;
      if (item.isDirectory()) await visit(path.join(dir, item.name), name);
      else if (item.isFile() && !/^icon-\d+\.png$/.test(item.name) && EXT.test(item.name) && /^[\w\-./ ]+$/.test(name) && !entries.has(`assets/${name}`)) {
        const target = path.join(outputDir, "assets", name);
        await mkdir(path.dirname(target), { recursive: true });
        await copyFile(path.join(dir, item.name), target);
        entries.add(`assets/${name}`);
      }
    }
  };
  for (const dir of assetDirs(custom)) await visit(dir, "");
  return [...entries];
}
