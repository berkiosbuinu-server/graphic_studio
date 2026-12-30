/**
 * Analyseur XML minimal, sans dépendance, pour les parties OOXML (xlsx/xlsm).
 * Produit un arbre { name, prefix, attrs, children, text }. Les noms d'éléments sont locaux
 * (« xdr:sp » → « sp ») car les préfixes varient d'un producteur à l'autre ; les attributs gardent
 * leur nom qualifié (« r:id »). Aucune entité externe ni DOCTYPE n'est résolue (pas de XXE).
 */
const MAX_NODES = 2_000_000;
const MAX_DEPTH = 256;
const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[(?<cdata>[\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*(?:\[[\s\S]*?\])?>|<(?<close>\/)?(?<tag>[^\s\/>]+)(?<attrs>(?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(?<self>\/)?>|(?<text>[^<]+)/g;
const ATTR = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

export function decodeXmlText(text) {
  if (!text.includes('&')) return text;
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body] ?? whole;
  });
}

function parseAttrs(source) {
  const attrs = {};
  if (!source) return attrs;
  for (const m of source.matchAll(ATTR)) attrs[m[1]] = decodeXmlText(m[2] ?? m[3] ?? '');
  return attrs;
}

export function parseXml(xml) {
  const text = String(xml).replace(/^\uFEFF/, '');
  const root = { name: '#document', prefix: '', attrs: {}, children: [], text: '' };
  const stack = [root];
  let nodes = 0;
  TOKEN.lastIndex = 0;
  for (let m; (m = TOKEN.exec(text));) {
    const g = m.groups;
    if (g.cdata !== undefined) { stack[stack.length - 1].text += g.cdata; continue; }
    if (g.tag !== undefined) {
      const qualified = g.tag, colon = qualified.indexOf(':');
      const name = colon >= 0 ? qualified.slice(colon + 1) : qualified, prefix = colon >= 0 ? qualified.slice(0, colon) : '';
      if (g.close) { // balise fermante : on remonte jusqu'à l'ouvrante correspondante (tolérant)
        for (let i = stack.length - 1; i > 0; i--) if (stack[i].name === name) { stack.length = i; break; }
        continue;
      }
      if (++nodes > MAX_NODES) throw new Error('Document XML trop volumineux.');
      const node = { name, prefix, attrs: parseAttrs(g.attrs), children: [], text: '' };
      stack[stack.length - 1].children.push(node);
      if (!g.self) {
        if (stack.length > MAX_DEPTH) throw new Error('Document XML trop profondément imbriqué.');
        stack.push(node);
      }
      continue;
    }
    if (g.text !== undefined && stack.length > 1) stack[stack.length - 1].text += decodeXmlText(g.text);
  }
  return root.children[0] ?? null;
}

export const children = (node, name) => (node?.children ?? []).filter(child => !name || child.name === name);
export const child = (node, name) => (node?.children ?? []).find(c => c.name === name) ?? null;
export function descendants(node, name, out = []) {
  for (const c of node?.children ?? []) { if (!name || c.name === name) out.push(c); descendants(c, name, out); }
  return out;
}
export const attr = (node, name, fallback = null) => (node?.attrs && name in node.attrs ? node.attrs[name] : fallback);
export const numAttr = (node, name, fallback = null) => { const v = attr(node, name); const n = v === null ? NaN : Number(v); return Number.isFinite(n) ? n : fallback; };
export const boolAttr = (node, name, fallback = false) => { const v = attr(node, name); return v === null ? fallback : v === '1' || v === 'true'; };
