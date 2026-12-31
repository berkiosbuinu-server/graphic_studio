// Réorganise en portrait un écran conçu en largeur : les colonnes passent les unes sous les autres,
// les rangées trop larges vont à la ligne. L'ordre de lecture du projet est conservé.
"use strict";

(function (scope) {
  const TEXT = new Set(["label", "button", "input", "kpi", "dropdown", "select", "slider", "checkbox", "switch", "datepicker"]);
  const PADDING = 6;

  const bounds = (nodes) => {
    const x = Math.min(...nodes.map((n) => n.x)), y = Math.min(...nodes.map((n) => n.y));
    return { x, y, w: Math.max(...nodes.map((n) => n.x + n.w)) - x, h: Math.max(...nodes.map((n) => n.y + n.h)) - y };
  };
  const contains = (a, b) => b.x >= a.x && b.y >= a.y && b.x + b.w <= a.x + a.w && b.y + b.h <= a.y + a.h;

  // Touches de même taille et voisines (alphabet, menu) : elles restent ensemble, dans l'ordre de lecture.
  function grids(nodes) {
    const alike = (a, b) => !a.children.length && !b.children.length && Math.abs(a.w - b.w) <= 2 && Math.abs(a.h - b.h) <= 2 &&
      Math.max(b.x - a.x - a.w, a.x - b.x - b.w) <= 24 && Math.max(b.y - a.y - a.h, a.y - b.y - b.h) <= 24;
    const left = new Set(nodes), result = [];
    for (const node of nodes) {
      if (!left.delete(node)) continue;
      const group = [node];
      for (const member of group) for (const other of left) if (alike(member, other)) { left.delete(other); group.push(other); }
      if (group.length < 4) result.push(...group);
      else result.push({ ...bounds(group), order: node.order, children: [], grid: group.sort((a, b) => (Math.abs(a.y - b.y) > a.h / 2 ? a.y - b.y : a.x - b.x)) });
    }
    return result;
  }

  function wrap(node, width) {
    const [first] = node.grid, gap = 8;
    const k = Math.min(1, width / first.w), w = first.w * k, h = first.h * k;
    const columns = Math.min(node.grid.length, Math.max(1, Math.floor((width + gap) / (w + gap))));
    const total = columns * (w + gap) - gap;
    const items = node.grid.map((n, i) => {
      const inRow = Math.min(columns, node.grid.length - i + (i % columns));
      const x = (total - (inRow * (w + gap) - gap)) / 2 + (i % columns) * (w + gap);
      return { id: n.id, x, y: Math.floor(i / columns) * (h + gap), w: first.w, h: first.h, k };
    });
    return { w: total, h: Math.ceil(node.grid.length / columns) * (h + gap) - gap, items };
  }

  // Un composant qui en recouvre d'autres (bandeau, cadre) forme avec eux un bloc.
  function tree(items) {
    const nodes = items.map((item, order) => ({ ...item, order, children: [] }));
    const bySize = [...nodes].sort((a, b) => a.w * a.h - b.w * b.h || b.order - a.order);
    return nodes.filter((node) => {
      const host = bySize.find((other) => other !== node && other.order < node.order && contains(other, node));
      if (host) host.children.push(node);
      return !host;
    });
  }

  // Groupes séparés par un vide sur l'axe donné.
  function cut(nodes, start, size) {
    const groups = [];
    let end = -Infinity;
    for (const node of [...nodes].sort((a, b) => a[start] - b[start])) {
      if (node[start] >= end) groups.push([]);
      groups[groups.length - 1].push(node);
      end = Math.max(end, node[start] + node[size]);
    }
    return groups;
  }

  const moved = (block, dx, dy) => block.items.map((i) => ({ ...i, x: i.x + dx, y: i.y + dy }));
  const scaled = (block, k) => ({ w: block.w * k, h: block.h * k, items: block.items.map((i) => ({ ...i, x: i.x * k, y: i.y * k, k: i.k * k })) });

  function single(node, width) {
    if (node.grid) {
      if (node.w > width) return wrap(node, width);
      return { w: node.w, h: node.h, items: node.grid.map((n) => ({ id: n.id, x: n.x - node.x, y: n.y - node.y, w: n.w, h: n.h, k: 1 })) };
    }
    if (node.children.length) {
      const inner = arrange(grids(node.children), Math.min(width, node.w) - 2 * PADDING);
      const fits = node.w <= width;
      const w = fits ? node.w : width;
      const h = fits ? node.h : inner.h + 2 * PADDING;
      const dx = fits ? bounds(node.children).x - node.x : (w - inner.w) / 2;
      const dy = fits ? bounds(node.children).y - node.y : PADDING;
      return { w, h, items: [{ id: node.id, x: 0, y: 0, w, h, k: 1 }, ...moved(inner, dx, dy)] };
    }
    if (node.w <= width || TEXT.has(node.type)) {
      const w = Math.min(node.w, width);
      return { w, h: node.h, items: [{ id: node.id, x: 0, y: 0, w, h: node.h, k: 1 }] };
    }
    const k = width / node.w;  // dessin, image, tableau… : réduit sans changer ses coordonnées
    return { w: width, h: node.h * k, items: [{ id: node.id, x: 0, y: 0, w: node.w, h: node.h, k }] };
  }

  function arrange(nodes, width) {
    if (!nodes.length) return { w: 0, h: 0, items: [] };
    if (nodes.length === 1) return single(nodes[0], width);
    const box = bounds(nodes);
    if (box.w <= width) {  // tient tel quel
      const items = nodes.flatMap((n) => moved(single(n, width), n.x - box.x, n.y - box.y));
      return { w: box.w, h: box.h, items };
    }
    const rows = cut(nodes, "y", "h");
    if (rows.length > 1) {
      const items = [];
      let y = 0, previous = null;
      for (const row of rows) {
        const area = bounds(row), block = arrange(row, width);
        if (previous) y += Math.max(4, Math.min(area.y - previous.y - previous.h, 20));
        items.push(...moved(block, (width - block.w) / 2, y));
        y += block.h;
        previous = area;
      }
      return { w: width, h: y, items };
    }
    const columns = cut(nodes, "x", "w");
    if (columns.length > 1) {
      const lines = [];
      let line = null, previous = null;
      for (const column of columns) {
        const area = bounds(column), block = arrange(column, width);
        const gap = previous ? Math.max(4, Math.min(area.x - previous.x - previous.w, 8)) : 0;
        if (line && line.w + gap + block.w <= width) { line.blocks.push([block, line.w + gap]); line.w += gap + block.w; line.h = Math.max(line.h, block.h); }
        else lines.push(line = { w: block.w, h: block.h, blocks: [[block, 0]] });
        previous = area;
      }
      const items = [];
      let y = 0;
      for (const l of lines) {
        for (const [block, x] of l.blocks) items.push(...moved(block, (width - l.w) / 2 + x, y + (l.h - block.h) / 2));
        y += l.h + 12;
      }
      return { w: width, h: y - 12, items };
    }
    // Composants qui se chevauchent : réduits ensemble.
    return scaled({ w: box.w, h: box.h, items: nodes.flatMap((n) => moved(single(n, box.w), n.x - box.x, n.y - box.y)) }, width / box.w);
  }

  const api = {
    portrait(items, width) {
      const block = arrange(grids(tree(items)), width);
      return { height: block.h, items: moved(block, (width - block.w) / 2, 0) };
    },
  };
  if (typeof module !== "undefined") module.exports = api;
  else scope.BerkiosLayout = api;
})(typeof window !== "undefined" ? window : globalThis);
