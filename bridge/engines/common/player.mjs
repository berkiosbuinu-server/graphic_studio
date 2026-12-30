// Fonctions communes du lecteur BERKIOS, indépendantes des hôtes Desktop.
export function safeFileName(value, fallback = "BerkiosApp") {
  return String(value || fallback).normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || fallback;
}

/** Sérialise le projet pour une balise <script> : neutralise « </script » et les séparateurs U+2028/2029. */
export function projectToScript(project) {
  const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
  const json = JSON.stringify(project)
    .replace(/</g, "\\u003c").split(LS).join("\\u2028").split(PS).join("\\u2029");
  return `window.__BERKIOS_PLAYER__ = { project: ${json} };\n`;
}

/**
 * Prépare le fichier index.html du lecteur : retire le complément Office.js (inutile hors Excel,
 * et qui chargerait un script distant) et injecte le projet avant le script principal.
 */
export function preparePlayerHtml(html) {
  let out = String(html).replace(/<script[^>]*appsforoffice\.microsoft\.com[^>]*>\s*<\/script>\s*/gi, "");
  const tag = '<script src="./berkios-player.js"></script>';
  if (/<head[^>]*>/i.test(out)) out = out.replace(/<head[^>]*>/i, (m) => `${m}\n    ${tag}`);
  else out = `${tag}\n${out}`;
  return out;
}

