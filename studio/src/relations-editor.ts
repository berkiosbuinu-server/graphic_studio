/**
 * Fenêtre « Relations » de BERKIOS GRAPHIC, calquée sur celle de Microsoft Access :
 * tables déplaçables, lignes de relation avec symboles 1 / ∞, glisser-déposer d'un champ
 * vers un autre pour créer une relation, boîte « Modifier les relations ».
 */
import type { BerkiosProject, DataModel, DataRelation, RelationLayoutEntry } from "./model/project.ts";
import {
  detectRelations, emptyRelation, fieldsCompatible, inferRelationType, isKeyField, joinLabel,
  relationName, relationsOfModel, validateRelation,
} from "./model/relations.ts";

export interface RelationsContext {
  getProject(): BerkiosProject;
  commit(merge?: boolean): void;
  toast(message: string, kind?: "info" | "error" | "success"): void;
  newId(): string;
  /** Appelé après toute modification (rafraîchir l'inspecteur, la liste des sources…). */
  onChange?(): void;
}

const TABLE_W = 190, HEAD_H = 28, ROW_H = 22, GAP = 36;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const tableHeight = (m: DataModel) => HEAD_H + Math.max(1, m.fields.length) * ROW_H + 6;

type Rect = { x: number; y: number; w: number; h: number };
const overlaps = (a: Rect, b: Rect, pad = GAP / 2) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

/** Place un modèle sur la première case libre d'une grille, sans chevaucher les tables déjà affichées. */
export function autoPlace(model: DataModel, layout: RelationLayoutEntry[], models: DataModel[]): RelationLayoutEntry {
  const rects: Rect[] = layout.flatMap((e) => {
    const m = models.find((x) => x.id === e.modelId);
    return m ? [{ x: e.x, y: e.y, w: TABLE_W, h: tableHeight(m) }] : [];
  });
  const h = tableHeight(model);
  for (let row = 0; row < 60; row++) {
    for (let col = 0; col < 5; col++) {
      const candidate: Rect = { x: 30 + col * (TABLE_W + 110), y: 30 + row * 60, w: TABLE_W, h };
      if (!rects.some((r) => overlaps(candidate, r))) return { modelId: model.id, x: candidate.x, y: candidate.y };
    }
  }
  return { modelId: model.id, x: 30, y: 30 };
}

export function openRelationsWindow(ctx: RelationsContext): void {
  document.querySelector("#relations-window")?.remove();
  const modal = document.createElement("section");
  modal.id = "relations-window";
  modal.className = "bg-modal rel-modal";
  modal.tabIndex = -1;
  document.body.appendChild(modal);

  const P = () => ctx.getProject();
  const models = () => P().dataModels;
  const relations = () => (P().dataRelations ??= []);
  const layoutList = () => (P().relationLayout ??= []);

  let selectedRelation: string | null = null;
  let selectedTable: string | null = null;
  let dialogOpen = false;
  const live = new Map<string, { x: number; y: number }>(); // positions pendant un glisser

  const pos = (modelId: string) => live.get(modelId) ?? layoutList().find((e) => e.modelId === modelId);
  const visibleModels = () => models().filter((m) => layoutList().some((e) => e.modelId === m.id));
  const changed = (merge = false) => { ctx.commit(merge); ctx.onChange?.(); };

  /* Au premier affichage d'un projet qui a des modèles mais aucune disposition : tout afficher. */
  if (!layoutList().length && models().length) {
    const next: RelationLayoutEntry[] = [];
    for (const m of models()) next.push(autoPlace(m, next, models()));
    P().relationLayout = next;
  }

  function showModel(modelId: string): boolean {
    const m = models().find((x) => x.id === modelId);
    if (!m || layoutList().some((e) => e.modelId === modelId)) return false;
    layoutList().push(autoPlace(m, layoutList(), models()));
    return true;
  }

  /* ───────────── Rendu ───────────── */
  function fieldY(modelId: string, field: string): number {
    const m = models().find((x) => x.id === modelId)!;
    const p = pos(modelId)!;
    const idx = Math.max(0, m.fields.findIndex((f) => f.name === field));
    return p.y + HEAD_H + idx * ROW_H + ROW_H / 2;
  }

  function relationGeometry(r: DataRelation) {
    const pm = models().find((m) => m.id === r.parentModelId), cm = models().find((m) => m.id === r.childModelId);
    const pp = pos(r.parentModelId), cp = pos(r.childModelId);
    if (!pm || !cm || !pp || !cp) return null;
    const py = fieldY(pm.id, r.parentField), cy = fieldY(cm.id, r.childField);
    let x1: number, x2: number, d1: number, d2: number, xm: number;
    if (pm.id === cm.id) {
      x1 = pp.x + TABLE_W; x2 = x1; d1 = 1; d2 = 1; xm = x1 + 34;
    } else if (pp.x + TABLE_W + 24 <= cp.x) {
      x1 = pp.x + TABLE_W; x2 = cp.x; d1 = 1; d2 = -1; xm = (x1 + x2) / 2;
    } else if (cp.x + TABLE_W + 24 <= pp.x) {
      x1 = pp.x; x2 = cp.x + TABLE_W; d1 = -1; d2 = 1; xm = (x1 + x2) / 2;
    } else {
      x1 = pp.x + TABLE_W; x2 = cp.x + TABLE_W; d1 = 1; d2 = 1; xm = Math.max(x1, x2) + 34;
    }
    return { x1, x2, d1, d2, xm, py, cy, d: `M ${x1} ${py} H ${xm} V ${cy} H ${x2}` };
  }

  function linesSvg(): string {
    return relations().map((r) => {
      const g = relationGeometry(r);
      if (!g) return "";
      const sel = r.id === selectedRelation;
      const label = (x: number, y: number, dir: number, text: string) =>
        `<text class="rel-sym" x="${x + dir * 9}" y="${y - 5}" text-anchor="middle">${text}</text>`;
      const syms = r.enforceIntegrity ? label(g.x1, g.py, g.d1, "1") + label(g.x2, g.cy, g.d2, r.type === "one-to-one" ? "1" : "∞") : "";
      return `<g class="rel-line${sel ? " selected" : ""}" data-relation="${esc(r.id)}">
        <path class="rel-hit" d="${g.d}"/><path class="rel-path" d="${g.d}"/>${syms}</g>`;
    }).join("");
  }

  function worldSize() {
    let w = 900, h = 520;
    for (const m of visibleModels()) {
      const p = pos(m.id)!;
      w = Math.max(w, p.x + TABLE_W + 120); h = Math.max(h, p.y + tableHeight(m) + 80);
    }
    return { w, h };
  }

  function tableHtml(m: DataModel): string {
    const p = pos(m.id)!;
    const rows = m.fields.length
      ? m.fields.map((f) => `<div class="rel-field${isKeyField(f) ? " key" : ""}" data-model="${esc(m.id)}" data-field="${esc(f.name)}" title="${esc(f.name)} — ${esc(f.type)}">
          <span class="rel-key">${isKeyField(f) ? "🔑" : ""}</span><span class="rel-fname">${esc(f.name)}</span><span class="rel-ftype">${esc(f.type)}</span></div>`).join("")
      : `<div class="rel-field empty">(aucun champ)</div>`;
    return `<div class="rel-table${m.id === selectedTable ? " selected" : ""}" data-table="${esc(m.id)}" style="left:${p.x}px;top:${p.y}px;width:${TABLE_W}px">
      <div class="rel-thead" data-drag="${esc(m.id)}">${esc(m.name)}</div>${rows}</div>`;
  }

  function render() {
    const hidden = models().filter((m) => !layoutList().some((e) => e.modelId === m.id));
    const sel = relations().find((r) => r.id === selectedRelation);
    const { w, h } = worldSize();
    const empty = !models().length
      ? `<div class="rel-empty"><b>Aucun modèle de données.</b><br>Créez d’abord des modèles (Sources de données › Nouveau modèle), puis revenez définir leurs relations.</div>`
      : !visibleModels().length ? `<div class="rel-empty">Aucune table affichée. Utilisez <b>Afficher la table</b> ou <b>Toutes les relations</b>.</div>` : "";
    modal.innerHTML = `<div class="bg-modal-card rel-card" role="dialog" aria-label="Relations">
      <header class="rel-head"><div><small>SOURCES DE DONNÉES</small><h2>Relations</h2></div><button type="button" data-rel-close aria-label="Fermer">✕</button></header>
      <div class="rel-toolbar" role="toolbar" aria-label="Outils de relations">
        <button type="button" data-rel-act="edit" title="Modifier la relation sélectionnée, ou en créer une"><span>✎</span>Modifier les relations</button>
        <button type="button" data-rel-act="clear" title="Retirer toutes les tables de la fenêtre (les relations sont conservées)"><span>␡</span>Effacer la disposition</button>
        <i class="rel-sep"></i>
        <button type="button" data-rel-act="show" ${hidden.length ? "" : "disabled"} title="Ajouter des tables à la fenêtre"><span>▦</span>Afficher la table</button>
        <button type="button" data-rel-act="hide" ${selectedTable ? "" : "disabled"} title="Masquer la table sélectionnée"><span>▫</span>Masquer la table</button>
        <button type="button" data-rel-act="direct" ${selectedTable ? "" : "disabled"} title="Afficher les tables liées à la table sélectionnée"><span>⇄</span>Relations directes</button>
        <button type="button" data-rel-act="all" ${relations().length ? "" : "disabled"} title="Afficher toutes les tables ayant des relations"><span>⛓</span>Toutes les relations</button>
        <i class="rel-sep"></i>
        <button type="button" data-rel-act="detect" ${models().length > 1 ? "" : "disabled"} title="Créer les relations évidentes d’après les noms de champs (client_id → client.id)"><span>✦</span>Détecter les relations</button>
        <button type="button" data-rel-act="delete" ${sel ? "" : "disabled"} title="Supprimer la relation sélectionnée (Suppr)"><span>✕</span>Supprimer la relation</button>
      </div>
      <div class="rel-workspace" id="rel-workspace"><div class="rel-world" id="rel-world" style="width:${w}px;height:${h}px">
        <svg class="rel-lines" id="rel-lines" width="${w}" height="${h}" aria-hidden="true">${linesSvg()}</svg>
        ${visibleModels().map(tableHtml).join("")}${empty}
      </div></div>
      <footer class="rel-status">${relations().length} relation(s) · ${visibleModels().length}/${models().length} table(s) affichée(s)${sel ? ` · Sélection : ${esc(sel.name)}` : ""}
        <span class="rel-hint">Glissez un champ sur un autre champ pour créer une relation · Double-clic sur une ligne pour la modifier</span></footer>
    </div>`;
    modal.hidden = false;
  }

  function redrawLines() {
    const svg = modal.querySelector<SVGSVGElement>("#rel-lines");
    if (svg) svg.innerHTML = linesSvg();
  }

  /* ───────────── Fermeture / clavier ───────────── */
  function close() { closeMenu(); modal.remove(); }

  modal.addEventListener("keydown", (e) => {
    e.stopPropagation(); // aucun raccourci de l'éditeur (Suppr, Ctrl+Z…) ne doit agir derrière la fenêtre
    if (dialogOpen) return;
    if (e.key === "Escape") { e.preventDefault(); if (menuEl) closeMenu(); else close(); return; }
    const typing = (e.target as HTMLElement).closest("input, select, textarea");
    if (typing) return;
    if ((e.key === "Delete" || e.key === "Backspace") && selectedRelation) { e.preventDefault(); void deleteRelation(selectedRelation); }
  });

  /* ───────────── Menu contextuel ───────────── */
  let menuEl: HTMLElement | null = null;
  function closeMenu() { menuEl?.remove(); menuEl = null; }
  function openMenu(x: number, y: number, items: { label: string; run: () => void; danger?: boolean }[]) {
    closeMenu();
    const m = document.createElement("div");
    m.className = "rel-menu";
    m.setAttribute("role", "menu");
    m.innerHTML = items.map((it, i) => `<button type="button" role="menuitem" data-i="${i}"${it.danger ? ' class="danger"' : ""}>${esc(it.label)}</button>`).join("");
    const card = modal.querySelector<HTMLElement>(".rel-card")!;
    const box = card.getBoundingClientRect();
    m.style.left = `${Math.min(x - box.left, box.width - 230)}px`;
    m.style.top = `${Math.min(y - box.top, box.height - items.length * 34 - 12)}px`;
    m.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-i]");
      if (!b) return;
      const it = items[Number(b.dataset.i)];
      closeMenu(); it?.run();
    });
    card.appendChild(m);
    menuEl = m;
  }

  /* ───────────── Actions sur les relations ───────────── */
  async function deleteRelation(id: string) {
    const r = relations().find((x) => x.id === id);
    if (!r) return;
    const ok = await confirmBox("Supprimer la relation", `Voulez-vous supprimer définitivement la relation « ${r.name} » ?`, "Supprimer");
    if (!ok) return;
    P().dataRelations = relations().filter((x) => x.id !== id);
    if (selectedRelation === id) selectedRelation = null;
    changed(); render();
    ctx.toast("Relation supprimée.", "success");
  }

  function addDetected() {
    const found = detectRelations(models(), relations(), ctx.newId);
    if (!found.length) { ctx.toast("Aucune relation évidente détectée. Les champs de liaison doivent s’appeler par exemple « client_id » ou « idClient ».", "info", ); return; }
    relations().push(...found);
    for (const r of found) { showModel(r.parentModelId); showModel(r.childModelId); }
    changed(); render();
    ctx.toast(`${found.length} relation(s) créée(s). Ouvrez-les pour activer l’intégrité référentielle.`, "success");
  }

  /* ───────────── Boîtes de dialogue internes ───────────── */
  function layer(html: string, cls = ""): HTMLElement {
    dialogOpen = true;
    closeMenu();
    const back = document.createElement("div");
    back.className = "rel-dialog-back";
    back.innerHTML = `<div class="rel-dialog ${cls}" role="dialog" aria-modal="true">${html}</div>`;
    modal.querySelector(".rel-card")!.appendChild(back);
    return back;
  }
  function unlayer(back: HTMLElement) { back.remove(); dialogOpen = false; modal.focus(); }

  function confirmBox(title: string, message: string, okLabel: string): Promise<boolean> {
    return new Promise((resolve) => {
      const back = layer(`<h3>${esc(title)}</h3><p>${esc(message)}</p><div class="rel-actions"><button type="button" data-ok class="primary danger">${esc(okLabel)}</button><button type="button" data-cancel>Annuler</button></div>`, "small");
      const done = (v: boolean) => { unlayer(back); resolve(v); };
      back.querySelector("[data-ok]")!.addEventListener("click", () => done(true));
      back.querySelector("[data-cancel]")!.addEventListener("click", () => done(false));
      back.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") done(false); });
      back.querySelector<HTMLElement>("[data-cancel]")!.focus();
    });
  }

  /** Boîte « Afficher la table » : choix des tables à ajouter. */
  function showTablesDialog() {
    const hidden = models().filter((m) => !layoutList().some((e) => e.modelId === m.id));
    if (!hidden.length) { ctx.toast("Toutes les tables sont déjà affichées."); return; }
    const back = layer(`<h3>Afficher la table</h3>
      <div class="rel-picklist" role="listbox" aria-multiselectable="true">${hidden.map((m) => `<label><input type="checkbox" value="${esc(m.id)}"> ${esc(m.name)} <small>${m.fields.length} champ(s)</small></label>`).join("")}</div>
      <div class="rel-actions"><button type="button" data-add class="primary">Ajouter</button><button type="button" data-cancel>Fermer</button></div>`, "small");
    back.querySelector("[data-cancel]")!.addEventListener("click", () => unlayer(back));
    back.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") unlayer(back); });
    back.querySelector("[data-add]")!.addEventListener("click", () => {
      const ids = [...back.querySelectorAll<HTMLInputElement>("input:checked")].map((i) => i.value);
      if (!ids.length) { ctx.toast("Cochez au moins une table."); return; }
      let n = 0; for (const id of ids) if (showModel(id)) n++;
      unlayer(back);
      if (n) { changed(); render(); }
    });
  }

  /** Boîte « Modifier les relations », fidèle à Access. */
  function relationDialog(initial: DataRelation | null, preset?: { parentModelId: string; parentField: string; childModelId: string; childField: string }) {
    const list = models();
    if (list.length < 1) { ctx.toast("Créez d’abord des modèles de données.", "error"); return; }
    const editing = initial ? relations().find((r) => r.id === initial.id) ?? null : null;
    const firstField = (m: DataModel) => (m.fields.find(isKeyField) ?? m.fields[0])?.name ?? "";
    const seed: DataRelation = initial ? { ...initial } : (() => {
      const pm = list.find((m) => m.id === preset?.parentModelId) ?? list[0];
      const cm = list.find((m) => m.id === preset?.childModelId) ?? list[Math.min(1, list.length - 1)];
      const base = emptyRelation(ctx.newId(), pm, preset?.parentField || firstField(pm), cm, preset?.childField || cm.fields[0]?.name || "");
      return base;
    })();
    let draft: DataRelation = seed;
    let error = "";
    let view: "main" | "join" = "main";

    const back = layer("", "access");
    const fieldOptions = (m: DataModel | undefined, value: string) =>
      (m?.fields ?? []).map((f) => `<option value="${esc(f.name)}"${f.name === value ? " selected" : ""}>${isKeyField(f) ? "🔑 " : ""}${esc(f.name)}</option>`).join("");
    const modelOptions = (value: string) => list.map((m) => `<option value="${esc(m.id)}"${m.id === value ? " selected" : ""}>${esc(m.name)}</option>`).join("");

    const draw = () => {
      const pm = list.find((m) => m.id === draft.parentModelId), cm = list.find((m) => m.id === draft.childModelId);
      const cf = cm?.fields.find((f) => f.name === draft.childField);
      const type = cf ? inferRelationType(cf) : "one-to-many";
      const box = back.querySelector<HTMLElement>(".rel-dialog")!;
      if (view === "join") {
        box.innerHTML = `<h3>Propriétés de la jointure</h3>
          <div class="rel-join">${([1, 2, 3] as const).map((j) => `<label><input type="radio" name="join" value="${j}"${draft.joinType === j ? " checked" : ""}> <span><b>${j}.</b> ${esc(joinLabel(j, pm?.name ?? "", cm?.name ?? ""))}</span></label>`).join("")}</div>
          <div class="rel-actions"><button type="button" data-join-ok class="primary">OK</button><button type="button" data-join-cancel>Annuler</button></div>`;
        box.querySelector("[data-join-ok]")!.addEventListener("click", () => {
          draft.joinType = Number(box.querySelector<HTMLInputElement>("input[name=join]:checked")?.value ?? 1) as DataRelation["joinType"];
          view = "main"; draw();
        });
        box.querySelector("[data-join-cancel]")!.addEventListener("click", () => { view = "main"; draw(); });
        return;
      }
      box.innerHTML = `<h3>Modifier les relations</h3>
        <div class="rel-grid">
          <div class="rel-col"><span class="rel-cap">Table/Requête :</span>
            <select data-k="parentModelId" aria-label="Table parente">${modelOptions(draft.parentModelId)}</select>
            <span class="rel-cap">Champ :</span>
            <select data-k="parentField" aria-label="Champ de la table parente">${fieldOptions(pm, draft.parentField)}</select></div>
          <div class="rel-col"><span class="rel-cap">Table/Requête liée :</span>
            <select data-k="childModelId" aria-label="Table liée">${modelOptions(draft.childModelId)}</select>
            <span class="rel-cap">Champ :</span>
            <select data-k="childField" aria-label="Champ de la table liée">${fieldOptions(cm, draft.childField)}</select></div>
        </div>
        <div class="rel-checks">
          <label><input type="checkbox" data-k="enforceIntegrity"${draft.enforceIntegrity ? " checked" : ""}> Appliquer l’intégrité référentielle</label>
          <label class="sub"><input type="checkbox" data-k="cascadeUpdate"${draft.cascadeUpdate ? " checked" : ""}${draft.enforceIntegrity ? "" : " disabled"}> Mettre à jour en cascade les champs correspondants</label>
          <label class="sub"><input type="checkbox" data-k="cascadeDelete"${draft.cascadeDelete ? " checked" : ""}${draft.enforceIntegrity ? "" : " disabled"}> Effacer en cascade les enregistrements correspondants</label>
        </div>
        <div class="rel-type">Type de relation : <b>${type === "one-to-one" ? "Un-à-un" : "Un-à-plusieurs"}</b></div>
        ${error ? `<div class="rel-error" role="alert">${esc(error)}</div>` : ""}
        <div class="rel-actions">
          <button type="button" data-ok class="primary">${editing ? "OK" : "Créer"}</button>
          <button type="button" data-cancel>Annuler</button>
          <button type="button" data-join>Type de jointure…</button>
          <button type="button" data-new>Nouvelle relation…</button>
        </div>`;
      box.querySelectorAll<HTMLSelectElement | HTMLInputElement>("[data-k]").forEach((el) => el.addEventListener("change", () => {
        const k = el.dataset.k as keyof DataRelation;
        if (el instanceof HTMLInputElement) {
          (draft as unknown as Record<string, unknown>)[k] = el.checked;
          if (k === "enforceIntegrity" && !el.checked) { draft.cascadeUpdate = false; draft.cascadeDelete = false; }
        } else {
          (draft as unknown as Record<string, unknown>)[k] = el.value;
          if (k === "parentModelId") { const m = list.find((x) => x.id === el.value); draft.parentField = m ? firstField(m) : ""; }
          if (k === "childModelId") {
            const m = list.find((x) => x.id === el.value); const p = list.find((x) => x.id === draft.parentModelId)?.fields.find((f) => f.name === draft.parentField);
            draft.childField = (m?.fields.find((f) => p && fieldsCompatible(p, f) && f.name !== draft.parentField) ?? m?.fields[0])?.name ?? "";
          }
        }
        error = ""; draw();
      }));
      box.querySelector("[data-cancel]")!.addEventListener("click", () => unlayer(back));
      box.querySelector("[data-join]")!.addEventListener("click", () => { view = "join"; draw(); });
      box.querySelector("[data-new]")!.addEventListener("click", () => {
        const pm2 = list[0], cm2 = list[Math.min(1, list.length - 1)];
        draft = emptyRelation(ctx.newId(), pm2, firstField(pm2), cm2, cm2.fields[0]?.name ?? ""); error = ""; draw();
      });
      box.querySelector("[data-ok]")!.addEventListener("click", () => {
        const pm2 = list.find((m) => m.id === draft.parentModelId), cm2 = list.find((m) => m.id === draft.childModelId);
        const cf2 = cm2?.fields.find((f) => f.name === draft.childField);
        if (cf2) draft.type = inferRelationType(cf2);
        const err = validateRelation(list, relations(), draft);
        if (err) { error = err; draw(); return; }
        if (pm2 && cm2) {
          const base = editing && editing.parentModelId === pm2.id && editing.childModelId === cm2.id ? editing.name : relationName(pm2, cm2);
          let name = base, n = 1;
          while (relations().some((r) => r.id !== draft.id && r.name === name)) name = `${base}${n++}`;
          draft.name = name;
        }
        const idx = relations().findIndex((r) => r.id === draft.id);
        if (idx >= 0) relations()[idx] = { ...draft }; else relations().push({ ...draft });
        showModel(draft.parentModelId); showModel(draft.childModelId);
        selectedRelation = draft.id;
        unlayer(back); changed(); render();
        ctx.toast(editing ? "Relation modifiée." : "Relation créée.", "success");
      });
    };
    back.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") unlayer(back); });
    draw();
    back.querySelector<HTMLElement>("select")?.focus();
  }

  /* ───────────── Interactions souris ───────────── */
  const clientToWorld = (ev: PointerEvent | MouseEvent) => {
    const world = modal.querySelector<HTMLElement>("#rel-world")!.getBoundingClientRect();
    return { x: ev.clientX - world.left, y: ev.clientY - world.top };
  };

  modal.addEventListener("pointerdown", (ev) => {
    if (dialogOpen || ev.button !== 0) return;
    const target = ev.target as HTMLElement;
    if (!target.closest(".rel-menu")) closeMenu();

    // 1. Glisser une table par son en-tête
    const head = target.closest<HTMLElement>("[data-drag]");
    if (head) {
      const id = head.dataset.drag!;
      selectedTable = id; selectedRelation = null;
      const p = pos(id)!;
      const start = clientToWorld(ev);
      const origin = { x: p.x, y: p.y };
      const el = head.closest<HTMLElement>(".rel-table")!;
      modal.querySelectorAll(".rel-table.selected").forEach((t) => t.classList.remove("selected"));
      el.classList.add("selected");
      modal.querySelectorAll(".rel-line.selected").forEach((t) => t.classList.remove("selected"));
      head.setPointerCapture(ev.pointerId);
      let moved = false;
      const onMove = (e: PointerEvent) => {
        const cur = clientToWorld(e);
        const nx = Math.max(0, Math.round(origin.x + cur.x - start.x)), ny = Math.max(0, Math.round(origin.y + cur.y - start.y));
        if (nx !== origin.x || ny !== origin.y) moved = true;
        live.set(id, { x: nx, y: ny });
        el.style.left = `${nx}px`; el.style.top = `${ny}px`;
        redrawLines();
      };
      const onUp = () => {
        head.removeEventListener("pointermove", onMove); head.removeEventListener("pointerup", onUp); head.removeEventListener("pointercancel", onUp);
        const final = live.get(id); live.delete(id);
        if (moved && final) {
          const entry = layoutList().find((e) => e.modelId === id);
          if (entry) { entry.x = final.x; entry.y = final.y; }
          changed();
        }
        render();
      };
      head.addEventListener("pointermove", onMove); head.addEventListener("pointerup", onUp); head.addEventListener("pointercancel", onUp);
      ev.preventDefault();
      return;
    }

    // 2. Glisser un champ vers un autre champ pour créer une relation
    const field = target.closest<HTMLElement>(".rel-field[data-field]");
    if (field) {
      const from = { modelId: field.dataset.model!, field: field.dataset.field! };
      const svg = modal.querySelector<SVGSVGElement>("#rel-lines")!;
      const ghost = document.createElementNS("http://www.w3.org/2000/svg", "line");
      ghost.setAttribute("class", "rel-ghost");
      const a = fieldRowAnchor(field);
      ghost.setAttribute("x1", String(a.x)); ghost.setAttribute("y1", String(a.y));
      ghost.setAttribute("x2", String(a.x)); ghost.setAttribute("y2", String(a.y));
      svg.appendChild(ghost);
      let dragging = false;
      const startPt = { x: ev.clientX, y: ev.clientY };
      field.setPointerCapture(ev.pointerId);
      const onMove = (e: PointerEvent) => {
        if (!dragging && Math.hypot(e.clientX - startPt.x, e.clientY - startPt.y) > 5) dragging = true;
        if (!dragging) return;
        const w = clientToWorld(e);
        ghost.setAttribute("x2", String(w.x)); ghost.setAttribute("y2", String(w.y));
        modal.querySelectorAll(".rel-field.drop").forEach((n) => n.classList.remove("drop"));
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".rel-field[data-field]");
        if (over && over !== field) over.classList.add("drop");
      };
      const onUp = (e: PointerEvent) => {
        field.removeEventListener("pointermove", onMove); field.removeEventListener("pointerup", onUp); field.removeEventListener("pointercancel", onUp);
        ghost.remove();
        modal.querySelectorAll(".rel-field.drop").forEach((n) => n.classList.remove("drop"));
        if (!dragging) { return; }
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>(".rel-field[data-field]");
        if (!over) return;
        const to = { modelId: over.dataset.model!, field: over.dataset.field! };
        if (to.modelId === from.modelId && to.field === from.field) return;
        const fm = models().find((m) => m.id === from.modelId)?.fields.find((f) => f.name === from.field);
        const tm = models().find((m) => m.id === to.modelId)?.fields.find((f) => f.name === to.field);
        // Comme dans Access : le côté « 1 » est celui qui porte la clé ; on inverse si l'utilisateur a glissé à l'envers.
        const swap = fm && tm && !isKeyField(fm) && isKeyField(tm);
        const parent = swap ? to : from, child = swap ? from : to;
        relationDialog(null, { parentModelId: parent.modelId, parentField: parent.field, childModelId: child.modelId, childField: child.field });
      };
      field.addEventListener("pointermove", onMove); field.addEventListener("pointerup", onUp); field.addEventListener("pointercancel", onUp);
      ev.preventDefault();
    }
  });

  function fieldRowAnchor(row: HTMLElement) {
    const world = modal.querySelector<HTMLElement>("#rel-world")!.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    return { x: r.left - world.left + r.width / 2, y: r.top - world.top + r.height / 2 };
  }

  modal.addEventListener("click", async (ev) => {
    if (dialogOpen) return;
    const target = ev.target as HTMLElement;
    if (target === modal) { close(); return; }
    if (target.closest("[data-rel-close]")) { close(); return; }
    const act = target.closest<HTMLButtonElement>("[data-rel-act]");
    if (act && !act.disabled) {
      switch (act.dataset.relAct) {
        case "edit": {
          const r = relations().find((x) => x.id === selectedRelation);
          relationDialog(r ?? null); break;
        }
        case "delete": if (selectedRelation) await deleteRelation(selectedRelation); break;
        case "clear": {
          if (!layoutList().length) break;
          const ok = await confirmBox("Effacer la disposition", "Retirer toutes les tables de la fenêtre ? Les relations et les modèles sont conservés.", "Effacer");
          if (ok) { P().relationLayout = []; selectedTable = null; selectedRelation = null; changed(); render(); }
          break;
        }
        case "show": showTablesDialog(); break;
        case "hide": if (selectedTable) { P().relationLayout = layoutList().filter((e) => e.modelId !== selectedTable); selectedTable = null; changed(); render(); } break;
        case "direct": if (selectedTable) {
          let n = 0;
          for (const r of relationsOfModel(relations(), selectedTable)) { if (showModel(r.parentModelId)) n++; if (showModel(r.childModelId)) n++; }
          if (n) changed(); render();
        } break;
        case "all": {
          let n = 0;
          for (const r of relations()) { if (showModel(r.parentModelId)) n++; if (showModel(r.childModelId)) n++; }
          if (n) changed(); render(); break;
        }
        case "detect": addDetected(); break;
      }
      return;
    }
    const line = target.closest<SVGGElement>("[data-relation]");
    if (line) {
      // Ne pas reconstruire le DOM si la ligne est déjà sélectionnée : cela casserait le double-clic.
      if (selectedRelation !== line.dataset.relation) { selectedRelation = line.dataset.relation!; selectedTable = null; render(); }
      modal.focus(); return;
    }
    if (target.closest(".rel-workspace") && !target.closest(".rel-table")) {
      if (selectedRelation || selectedTable) { selectedRelation = null; selectedTable = null; render(); }
    }
  });

  modal.addEventListener("dblclick", (ev) => {
    if (dialogOpen) return;
    const line = (ev.target as HTMLElement).closest<SVGGElement>("[data-relation]");
    if (!line) return;
    const r = relations().find((x) => x.id === line.dataset.relation);
    if (r) relationDialog(r);
  });

  modal.addEventListener("contextmenu", (ev) => {
    if (dialogOpen) return;
    const target = ev.target as HTMLElement;
    const line = target.closest<SVGGElement>("[data-relation]");
    const head = target.closest<HTMLElement>("[data-drag]");
    if (line) {
      ev.preventDefault();
      const id = line.dataset.relation!;
      selectedRelation = id; selectedTable = null; render();
      openMenu(ev.clientX, ev.clientY, [
        { label: "Modifier la relation…", run: () => { const r = relations().find((x) => x.id === id); if (r) relationDialog(r); } },
        { label: "Supprimer", danger: true, run: () => void deleteRelation(id) },
      ]);
    } else if (head) {
      ev.preventDefault();
      const id = head.dataset.drag!;
      selectedTable = id; selectedRelation = null; render();
      openMenu(ev.clientX, ev.clientY, [
        { label: "Masquer la table", run: () => { P().relationLayout = layoutList().filter((e) => e.modelId !== id); selectedTable = null; changed(); render(); } },
        { label: "Afficher les relations directes", run: () => { for (const r of relationsOfModel(relations(), id)) { showModel(r.parentModelId); showModel(r.childModelId); } changed(); render(); } },
        { label: "Nouvelle relation depuis cette table…", run: () => relationDialog(null, { parentModelId: id, parentField: models().find((m) => m.id === id)?.fields.find(isKeyField)?.name ?? models().find((m) => m.id === id)?.fields[0]?.name ?? "", childModelId: models().find((m) => m.id !== id)?.id ?? id, childField: "" }) },
      ]);
    }
  });

  render();
  modal.focus();
}
