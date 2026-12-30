/**
 * Éditeur de modèle de données en « vue Création de table », calqué sur Microsoft Access / WinDev :
 * grille Nom du champ · Type de données · Description, ligne vide « * » pour ajouter un champ,
 * sélecteur de ligne (▶ champ courant, 🔑 clé primaire), barre d'outils (Clé primaire, Insérer,
 * Supprimer, Monter, Descendre), volet « Propriétés du champ » à onglets et zone d'aide contextuelle.
 */
import type { BerkiosProject, DataModel, DataModelField } from "./model/project.ts";
import { NO_CHECK_TYPES, NUMERIC_TYPES, validateFieldCheck } from "./model/field-check.ts";

/* ───────────── Données et règles pures (testables sans DOM) ───────────── */

/** Les 18 types métier, puis les 4 anciens types conservés pour compatibilité : [code, libellé, exemple]. */
export const FIELD_TYPES: ReadonlyArray<readonly [DataModelField["type"], string, string]> = [
  ["TEXT","Texte / Text","Nom, adresse, description"], ["INTEGER","Entier / Integer","Quantité, âge"],
  ["DECIMAL","Décimal / Decimal","Prix, mesure"], ["CURRENCY","Devise / Currency","FC, USD, EUR"],
  ["DATE","Date / Date","Date de vente"], ["TIME","Heure / Time","Heure d’opération"],
  ["DATETIME","Date et heure / Date-time","Horodatage"], ["BOOLEAN","Oui / Non / Boolean","Vrai ou faux"],
  ["PERCENTAGE","Pourcentage / Percentage","Taux de remise"], ["FORMULA","Formule / Formula","Calcul défini"],
  ["HYPERLINK","Lien web / Hyperlink","Adresse web"], ["EMAIL","E-mail / Email","Adresse électronique"],
  ["PHONE","Téléphone / Phone","Numéro de téléphone"], ["IMAGE","Image / Image","Photo ou logo"],
  ["FILE","Fichier / File","Document joint"], ["DROPDOWN","Liste de choix / Dropdown","Options prédéfinies"],
  ["AUTONUMBER","Numéro auto / Auto number","Identifiant automatique"], ["JSON","JSON structuré / JSON","Données structurées"],
  ["string","Texte (ancien format)","Compatibilité"], ["number","Nombre (ancien format)","Compatibilité"],
  ["boolean","Booléen (ancien format)","Compatibilité"], ["date","Date (ancien format)","Compatibilité"],
];

const NUMERIC = new Set(["INTEGER", "DECIMAL", "CURRENCY", "PERCENTAGE", "number"]);
const NO_DEFAULT = new Set(["AUTONUMBER", "FORMULA", "FILE", "IMAGE"]);
export const FIELD_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

export function uniqueFieldName(fields: DataModelField[], base = "nouveau_champ"): string {
  let name = base, i = 2;
  while (fields.some((f) => f.name.toLowerCase() === name.toLowerCase())) name = `${base}_${i++}`;
  return name;
}

/** Nettoie les propriétés devenues sans objet quand le type d'un champ change. */
export function applyFieldType(field: DataModelField, type: DataModelField["type"]): void {
  field.type = type;
  delete field.displayFormat; delete field.customFormat;
  if (type !== "CURRENCY") delete field.currency;
  if (type !== "FORMULA") delete field.formula;
  if (NO_CHECK_TYPES.has(type)) { delete field.options; delete field.check; }
  if (!NUMERIC_TYPES.has(type)) { delete field.minValue; delete field.maxValue; }
  if (NO_DEFAULT.has(type)) delete field.defaultValue;
  if (type === "AUTONUMBER") field.required = true;
}

/** Une seule clé primaire à la fois (comme Access dans son usage courant) ; elle rend le champ obligatoire. */
export function togglePrimaryKey(fields: DataModelField[], index: number): boolean {
  const target = fields[index];
  if (!target) return false;
  const enable = target.primaryKey !== true;
  for (const f of fields) delete f.primaryKey;
  if (enable) { target.primaryKey = true; target.required = true; }
  return enable;
}

export function moveField(fields: DataModelField[], index: number, delta: -1 | 1): number {
  const to = index + delta;
  if (index < 0 || to < 0 || to >= fields.length) return index;
  [fields[index], fields[to]] = [fields[to], fields[index]];
  return to;
}

/** Texte saisi → valeur par défaut typée ; `undefined` si vide. */
export function parseDefaultValue(type: string, text: string): string | number | boolean | undefined | { error: string } {
  const t = text.trim();
  if (!t) return undefined;
  if (type === "BOOLEAN" || type === "boolean") return t === "true";
  if (NUMERIC.has(type)) { const n = Number(t.replace(",", ".")); return Number.isFinite(n) ? n : { error: "nombre" }; }
  return t.slice(0, 500);
}

/** Valide la liste de champs. Retourne le premier problème rencontré, ou `null`. */
export function validateDesignerFields(fields: DataModelField[]): { index: number; message: string } | null {
  const seen = new Set<string>();
  for (const [index, f] of fields.entries()) {
    const key = f.name.toLowerCase();
    if (!FIELD_NAME_RE.test(f.name) || seen.has(key)) return { index, message: `Nom de champ invalide ou en doublon : ${f.name || "(vide)"}. Utilisez lettres, chiffres et _ (sans espace), 64 caractères maximum.` };
    seen.add(key);
    if (f.type === "DROPDOWN" && !(f.options?.length)) return { index, message: `Le champ « ${f.name} » est une liste de choix : renseignez au moins une option dans l’onglet « Contraintes ».` };
    const checkProblem = validateFieldCheck(f, fields);
    if (checkProblem) return { index, message: `${checkProblem} (onglet « Contraintes »)` };
    if (f.type === "FORMULA" && !f.formula?.trim()) return { index, message: `Le champ « ${f.name} » est de type Formule : saisissez la formule dans ses propriétés.` };
  }
  return null;
}

/* ───────────── Vue Création de table (DOM) ───────────── */

export interface DesignerContext {
  /** Modèle à modifier ; absent pour une création. */
  existing?: DataModel;
  getProject(): BerkiosProject;
  newId(): string;
  toast(message: string, kind?: "info" | "error" | "success"): void;
  displayFormatOptions(type: string, selected?: string): string;
  currencyOptions(selected?: string): string;
  /** Appelé avec le modèle validé ; `renames` associe ancien nom → nouveau nom des champs renommés. */
  onSave(draft: DataModel, renames: Record<string, string>): void;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const HINTS: Record<string, string> = {
  name: "Un nom de champ comporte jusqu’à 64 caractères : lettres, chiffres et soulignés (_), sans espace. Il sert d’identifiant dans les formulaires, les tableaux et les relations.",
  type: "Le type de données détermine les valeurs acceptées et leur affichage. Changer le type réinitialise le format du champ.",
  description: "Facultatif. Décrit le rôle du champ ; la description est enregistrée avec le modèle.",
  format: "Définit l’affichage des valeurs dans les tableaux, sans modifier les données stockées.",
  custom: "Code de format de type tableur, par exemple 00000 ou 0,00 \"kg\".",
  currency: "Devise utilisée pour afficher les montants de ce champ.",
  formula: "Expression calculée à partir des autres champs, par exemple quantite * prix_unitaire.",
  default: "Valeur utilisée quand le champ est laissé vide à la création d’un enregistrement.",
  required: "Oui : une valeur est exigée à chaque enregistrement. Un champ clé primaire est toujours obligatoire.",
  unique: "Oui : la même valeur ne peut pas être saisie deux fois (casse et espaces ignorés). Auto : appliqué aux clés primaires et, pour un modèle de comptes ou de personnes, aux champs login, e-mail et matricule.",
  options: "Une valeur par ligne. Seules ces valeurs seront acceptées dans le champ (contrainte CHECK … IN en base, y compris dans l’application exportée).",
  min: "Valeur minimale acceptée (CHECK champ >= minimum). Laissez vide pour ne rien imposer.",
  max: "Valeur maximale acceptée (CHECK champ <= maximum). Laissez vide pour ne rien imposer.",
  check: "Condition que chaque enregistrement doit respecter, par exemple length(code) = 4 ou prix >= 0 AND remise <= prix. Champs du modèle, nombres, textes 'entre apostrophes', AND/OR/NOT, IN, LIKE, BETWEEN, IS NULL et length, lower, upper, abs, trim. Une valeur vide (NULL) est toujours acceptée.",
  pk: "La clé primaire identifie chaque enregistrement de façon unique : valeur obligatoire et sans doublon. Elle sert de côté « 1 » dans les relations.",
  grid: "Saisissez un nom dans la dernière ligne (*) pour ajouter un champ. Flèches ↑ ↓ pour changer de ligne, Entrée pour passer au type.",
};

export function openModelDesigner(ctx: DesignerContext): void {
  document.querySelector("#data-model-editor-modal")?.remove();
  const root = document.createElement("section");
  root.id = "data-model-editor-modal";
  root.className = "bg-modal mde-modal";
  document.body.appendChild(root);

  const existing = ctx.existing;
  const draft: DataModel = existing
    ? structuredClone(existing)
    : { id: ctx.newId(), name: "", fields: [], persistence: "sqlite" };
  const original = new Map<DataModelField, string>(); // champ → nom d'origine (suivi des renommages)
  for (const f of draft.fields) original.set(f, f.name);

  let selected = draft.fields.length ? 0 : -1;
  let tab: "general" | "lookup" = "general";
  let dirty = false;
  let dialogOpen = false;

  const fields = () => draft.fields;
  const usedByRelations = (f: DataModelField): number => {
    const origName = original.get(f);
    if (!existing || !origName) return 0;
    return (ctx.getProject().dataRelations ?? []).filter((r) =>
      (r.parentModelId === existing.id && r.parentField === origName) || (r.childModelId === existing.id && r.childField === origName)).length;
  };
  const typeInfo = (type: string) => FIELD_TYPES.find((t) => t[0] === type);

  /* ── Rendu ── */
  const frame = () => {
    root.innerHTML = `<div class="bg-modal-card mde-card" role="dialog" aria-label="Création de table">
      <header class="mde-title"><span class="mde-title-ico">▦</span><div><b>Table : <span data-mde-title></span></b><small>Mode Création</small></div>
        <button type="button" data-mde-close aria-label="Fermer">✕</button></header>
      <div class="mde-toolbar" role="toolbar" aria-label="Outils de création de table">
        <button type="button" data-mde-act="pk" title="Définir ou retirer la clé primaire du champ sélectionné"><span>🔑</span>Clé primaire</button>
        <i class="mde-sep"></i>
        <button type="button" data-mde-act="insert" title="Insérer un champ au-dessus du champ sélectionné"><span>⤒</span>Insérer des lignes</button>
        <button type="button" data-mde-act="delete" title="Supprimer le champ sélectionné"><span>✕</span>Supprimer des lignes</button>
        <i class="mde-sep"></i>
        <button type="button" data-mde-act="up" title="Monter le champ"><span>▲</span>Monter</button>
        <button type="button" data-mde-act="down" title="Descendre le champ"><span>▼</span>Descendre</button>
        <i class="mde-sep"></i>
        <button type="button" id="data-model-editor-add-field" data-mde-act="add" title="Ajouter un champ à la fin"><span>＋</span>Ajouter un champ</button>
        <button type="button" id="data-model-editor-example" data-mde-act="example" title="Ajouter id, nom et email"><span>✦</span>Ajouter les champs d’exemple</button>
      </div>
      <form id="data-model-editor-form" class="mde-form" novalidate>
        <div class="mde-meta">
          <label>Nom de la table<input name="modelName" value="${esc(draft.name)}" maxlength="80" placeholder="Ex. Client" autocomplete="off"></label>
          <label>Persistance<select name="persistence"><option value="memory"${draft.persistence === "memory" ? " selected" : ""}>Mémoire (temporaire)</option><option value="sqlite"${draft.persistence !== "memory" ? " selected" : ""}>Stockage persistant (SQLite sur ordinateur, navigateur sur le Web)</option></select></label>
        </div>
        <div class="mde-error" id="mde-error" role="alert" hidden></div>
        <div class="mde-grid-wrap"><table class="mde-grid">
          <thead><tr><th class="mde-sel-h" scope="col" aria-label="Sélecteur de ligne"></th><th scope="col">Nom du champ</th><th scope="col">Type de données</th><th scope="col">Description (facultative)</th></tr></thead>
          <tbody id="mde-rows"></tbody></table></div>
        <div class="mde-lower">
          <section class="mde-props" aria-label="Propriétés du champ">
            <div class="mde-tabs" role="tablist"><button type="button" role="tab" data-mde-tab="general">Général</button><button type="button" role="tab" data-mde-tab="lookup">Contraintes</button></div>
            <div id="mde-props-body" class="mde-props-body"></div>
          </section>
          <aside class="mde-hint" id="mde-hint" aria-live="polite"></aside>
        </div>
        <footer class="mde-footer"><span class="mde-count" id="mde-count"></span><button type="button" data-editor-close>Annuler</button><button type="submit" class="primary">Enregistrer le modèle</button></footer>
      </form></div>`;
    root.hidden = false;
    refreshTitle(); renderRows(); renderProps(); setHint("grid");
  };

  const refreshTitle = () => {
    const name = (root.querySelector<HTMLInputElement>('[name="modelName"]')?.value ?? draft.name).trim();
    const t = root.querySelector("[data-mde-title]"); if (t) t.textContent = name || "(nouvelle table)";
    const c = root.querySelector("#mde-count"); if (c) c.textContent = `${fields().length} champ(s)`;
  };

  const selectorMark = (f: DataModelField, i: number) =>
    `${i === selected ? "▶" : ""}${f.primaryKey ? "🔑" : ""}${usedByRelations(f) ? '<span title="Champ utilisé par une relation">⛓</span>' : ""}`;

  const rowsHtml = () => fields().map((f, i) => `<tr class="mde-row${i === selected ? " selected" : ""}" data-row="${i}">
      <th class="mde-sel" scope="row" tabindex="0" data-select="${i}" aria-label="Sélectionner le champ ${esc(f.name)}">${selectorMark(f, i)}</th>
      <td><input data-editor-field-name="${i}" data-hint="name" value="${esc(f.name)}" maxlength="64" spellcheck="false" autocomplete="off" aria-label="Nom du champ"></td>
      <td><select data-editor-field-type="${i}" data-hint="type" aria-label="Type de données">${FIELD_TYPES.map(([v, label]) => `<option value="${v}"${f.type === v ? " selected" : ""}>${esc(label)}</option>`).join("")}</select></td>
      <td><input data-editor-field-description="${i}" data-hint="description" value="${esc(f.description ?? "")}" maxlength="200" autocomplete="off" aria-label="Description du champ"></td>
    </tr>`).join("") + `<tr class="mde-row new" data-row="${fields().length}"><th class="mde-sel">*</th>
      <td><input data-editor-new-field data-hint="grid" aria-label="Nouveau champ : saisissez un nom" autocomplete="off" spellcheck="false" maxlength="64"></td><td></td><td></td></tr>`;

  const renderRows = () => {
    const body = root.querySelector("#mde-rows"); if (body) body.innerHTML = rowsHtml();
    markInvalidNames();
  };

  const markInvalidNames = () => {
    const seen = new Map<string, number>();
    fields().forEach((f) => seen.set(f.name.toLowerCase(), (seen.get(f.name.toLowerCase()) ?? 0) + 1));
    root.querySelectorAll<HTMLInputElement>("[data-editor-field-name]").forEach((input) => {
      const f = fields()[Number(input.dataset.editorFieldName)];
      const bad = !f || !FIELD_NAME_RE.test(f.name) || (seen.get(f.name.toLowerCase()) ?? 0) > 1;
      input.classList.toggle("invalid", bad); input.setAttribute("aria-invalid", String(bad));
    });
  };

  const refreshSelection = () => {
    root.querySelectorAll<HTMLElement>("tr.mde-row[data-row]").forEach((tr) => {
      const i = Number(tr.dataset.row); tr.classList.toggle("selected", i === selected);
      const th = tr.querySelector<HTMLElement>("th.mde-sel[data-select]"); const f = fields()[i];
      if (th && f) th.innerHTML = selectorMark(f, i);
    });
    renderProps();
  };

  const row = (label: string, control: string, hint = "") =>
    `<div class="mde-prop"><span class="mde-prop-label">${label}</span><div class="mde-prop-value"${hint ? ` data-hint-area="${hint}"` : ""}>${control}</div></div>`;

  const renderProps = () => {
    const body = root.querySelector<HTMLElement>("#mde-props-body"); if (!body) return;
    root.querySelectorAll<HTMLElement>("[data-mde-tab]").forEach((b) => { const on = b.dataset.mdeTab === tab; b.classList.toggle("active", on); b.setAttribute("aria-selected", String(on)); });
    const f = fields()[selected];
    if (!f) { body.innerHTML = `<p class="mde-empty">Aucun champ sélectionné. Saisissez un nom dans la ligne « * » pour créer un champ.</p>`; return; }
    const i = selected;
    if (tab === "lookup") {
      if (NO_CHECK_TYPES.has(f.type)) { body.innerHTML = `<p class="mde-empty">Les contraintes (liste de valeurs, CHECK) ne s’appliquent pas au type « ${esc(f.type)} ». Modifiez le type du champ « ${esc(f.name)} » pour en définir.</p>`; return; }
      body.innerHTML = [
        row(f.type === "DROPDOWN" ? "Options" : "Liste de valeurs", `<textarea data-editor-field-options="${i}" data-hint="options" rows="5" placeholder="Brouillon&#10;Validé&#10;Annulé">${esc((f.options ?? []).join("\n"))}</textarea>`),
        NUMERIC_TYPES.has(f.type) ? row("Minimum", `<input data-editor-field-min="${i}" data-hint="min" inputmode="decimal" value="${f.minValue === undefined ? "" : esc(String(f.minValue))}" placeholder="aucun">`) : "",
        NUMERIC_TYPES.has(f.type) ? row("Maximum", `<input data-editor-field-max="${i}" data-hint="max" inputmode="decimal" value="${f.maxValue === undefined ? "" : esc(String(f.maxValue))}" placeholder="aucun">`) : "",
        row("CHECK (expression)", `<input data-editor-field-check="${i}" data-hint="check" value="${esc(f.check ?? "")}" maxlength="300" placeholder="ex. length(code) = 4" spellcheck="false" autocomplete="off">`),
      ].join("");
      return;
    }
    const fmt = f.displayFormat || (f.type === "CURRENCY" ? "currency" : f.type === "PERCENTAGE" ? "percent2" : f.type === "DATE" ? "date-short" : "standard");
    const defaultInput = NO_DEFAULT.has(f.type)
      ? `<input disabled value="${f.type === "AUTONUMBER" ? "Numéro attribué automatiquement" : "—"}">`
      : f.type === "BOOLEAN" || f.type === "boolean"
        ? `<select data-editor-field-default="${i}" data-hint="default"><option value=""${f.defaultValue === undefined ? " selected" : ""}>(aucune)</option><option value="true"${f.defaultValue === true ? " selected" : ""}>Oui</option><option value="false"${f.defaultValue === false ? " selected" : ""}>Non</option></select>`
        : `<input data-editor-field-default="${i}" data-hint="default" value="${f.defaultValue === undefined || f.defaultValue === null ? "" : esc(String(f.defaultValue))}" maxlength="500">`;
    body.innerHTML = [
      row("Format", `<select data-editor-field-format="${i}" data-hint="format">${ctx.displayFormatOptions(f.type, fmt)}</select>`),
      f.displayFormat === "custom" ? row("Code de format", `<input data-editor-field-custom-format="${i}" data-hint="custom" value="${esc(f.customFormat ?? "")}" maxlength="120" placeholder="ex. 00000 ou 0,00 &quot;kg&quot;">`) : "",
      f.type === "CURRENCY" ? row("Devise", `<select data-editor-field-currency="${i}" data-hint="currency" aria-label="Devise du champ">${ctx.currencyOptions(f.currency || "CDF")}</select>`) : "",
      f.type === "FORMULA" ? row("Formule", `<input data-editor-field-formula="${i}" data-hint="formula" value="${esc(f.formula ?? "")}" maxlength="500" placeholder="ex. quantite * prix_unitaire">`) : "",
      row("Valeur par défaut", defaultInput),
      row("Null interdit", `<select data-editor-field-required="${i}" data-hint="required"${f.primaryKey ? " disabled" : ""}><option value="true"${f.required ? " selected" : ""}>Oui</option><option value="false"${f.required ? "" : " selected"}>Non</option></select>`),
      row("Clé primaire", `<span class="mde-static" data-hint="pk" tabindex="0">${f.primaryKey ? "Oui" : "Non"}</span>`),
      f.primaryKey || f.type === "AUTONUMBER" ? "" : row("Valeur unique (sans doublon)", `<select data-editor-field-unique="${i}" data-hint="unique"><option value=""${f.unique === undefined ? " selected" : ""}>Auto</option><option value="true"${f.unique === true ? " selected" : ""}>Oui</option><option value="false"${f.unique === false ? " selected" : ""}>Non</option></select>`),
    ].join("");
  };

  const setHint = (key: string) => {
    const el = root.querySelector<HTMLElement>("#mde-hint"); if (!el) return;
    const f = fields()[selected];
    let text = HINTS[key] ?? HINTS.grid;
    if (key === "type" && f) { const t = typeInfo(f.type); if (t) text = `${t[1]} — ${t[2]}. ${HINTS.type}`; }
    const rel = key === "name" && f ? usedByRelations(f) : 0;
    el.innerHTML = `<b>${key === "grid" ? "Aide" : "Aide du champ"}</b><p>${esc(text)}</p>${rel ? `<p class="mde-warn">⛓ Ce champ est utilisé par ${rel} relation(s) : elle(s) suivront un renommage mais seront supprimées si le champ est supprimé.</p>` : ""}`;
  };

  /* ── Actions ── */
  const markDirty = () => { dirty = true; };
  const focusName = (i: number, select = false) => {
    const input = root.querySelector<HTMLInputElement>(`[data-editor-field-name="${i}"]`);
    input?.focus(); if (select) input?.select();
  };
  const select = (i: number) => { if (i === selected) return; selected = i; refreshSelection(); };

  const act = (name: string) => {
    const f = fields()[selected];
    switch (name) {
      case "pk":
        if (!f) { ctx.toast("Sélectionnez d’abord un champ.", "info"); return; }
        markDirty(); togglePrimaryKey(fields(), selected); refreshSelection(); break;
      case "insert": {
        const at = selected < 0 ? fields().length : selected;
        fields().splice(at, 0, { name: uniqueFieldName(fields()), type: "TEXT", required: false });
        selected = at; markDirty(); renderRows(); refreshSelection(); focusName(at, true); refreshTitle(); break;
      }
      case "add": {
        fields().push({ name: uniqueFieldName(fields()), type: "TEXT", required: false });
        selected = fields().length - 1; markDirty(); renderRows(); refreshSelection(); focusName(selected, true); refreshTitle(); break;
      }
      case "delete": {
        if (!f) { ctx.toast("Sélectionnez d’abord un champ.", "info"); return; }
        const n = usedByRelations(f);
        fields().splice(selected, 1);
        selected = Math.min(selected, fields().length - 1);
        markDirty(); renderRows(); refreshSelection(); refreshTitle();
        if (n) ctx.toast(`${n} relation(s) liée(s) à « ${f.name} » seront supprimées à l’enregistrement.`, "info");
        break;
      }
      case "up": case "down": {
        if (!f) return;
        const to = moveField(fields(), selected, name === "up" ? -1 : 1);
        if (to !== selected) { selected = to; markDirty(); renderRows(); refreshSelection(); }
        break;
      }
      case "example": {
        const examples: DataModelField[] = [{ name: "id", type: "AUTONUMBER", required: true }, { name: "nom", type: "TEXT", required: true }, { name: "email", type: "EMAIL", required: false }];
        for (const e of examples) if (!fields().some((x) => x.name.toLowerCase() === e.name)) fields().push(e);
        if (!fields().some((x) => x.primaryKey)) { const idx = fields().findIndex((x) => x.name === "id" && x.type === "AUTONUMBER"); if (idx >= 0) fields()[idx].primaryKey = true; }
        if (selected < 0) selected = 0;
        markDirty(); renderRows(); refreshSelection(); refreshTitle(); break;
      }
    }
  };

  /* ── Sauvegarde ── */
  const showError = (message: string, index?: number) => {
    const box = root.querySelector<HTMLElement>("#mde-error");
    if (box) { box.textContent = message; box.hidden = false; }
    ctx.toast(message, "error");
    if (index !== undefined && index >= 0) { select(index); focusName(index); }
  };

  const save = () => {
    const form = root.querySelector<HTMLFormElement>("#data-model-editor-form")!;
    const data = new FormData(form);
    const name = String(data.get("modelName") || "").trim().slice(0, 80);
    if (!name) { showError("Le nom du modèle est obligatoire."); form.querySelector<HTMLInputElement>('[name="modelName"]')?.focus(); return; }
    if (ctx.getProject().dataModels.some((m) => m.id !== draft.id && m.name.toLocaleLowerCase() === name.toLocaleLowerCase())) { showError("Ce nom de modèle est déjà utilisé."); return; }
    for (const f of fields()) {
      f.name = f.name.trim();
      if (f.description !== undefined) { f.description = f.description.trim(); if (!f.description) delete f.description; }
      if (f.type === "CURRENCY") f.currency = (f.currency || "CDF").toUpperCase(); else delete f.currency;
      if (f.type === "FORMULA") f.formula = (f.formula ?? "").trim().slice(0, 500); else delete f.formula;
      if (NO_CHECK_TYPES.has(f.type)) { delete f.options; delete f.check; }
      else {
        const options = [...new Set((f.options ?? []).map((v) => v.trim()).filter(Boolean))].slice(0, 100);
        if (options.length) f.options = options; else delete f.options;
        if (f.check !== undefined) { f.check = f.check.trim().slice(0, 300); if (!f.check) delete f.check; }
      }
      if (!NUMERIC_TYPES.has(f.type)) { delete f.minValue; delete f.maxValue; }
      if (f.customFormat !== undefined) f.customFormat = f.customFormat.trim().slice(0, 120);
      if (f.displayFormat !== "custom") delete f.customFormat;
      if (!f.primaryKey) delete f.primaryKey;
    }
    const problem = validateDesignerFields(fields());
    if (problem) { if (/liste de choix|Contraintes/.test(problem.message)) tab = "lookup"; showError(problem.message, problem.index); return; }
    const renames: Record<string, string> = {};
    for (const f of fields()) {
      const before = original.get(f);
      if (before && before !== f.name) {
        renames[before] = f.name;
        // Mémorise l'ancien nom : la base renomme la colonne en gardant les données au lieu de créer une colonne orpheline.
        f.renamedFrom = [...new Set([...(f.renamedFrom ?? []), before])].slice(-5);
      }
    }
    if (draft.seed) {
      const names = new Set(fields().map((f) => f.name));
      draft.seed = draft.seed.map((rowValues) => Object.fromEntries(Object.entries(rowValues).map(([k, v]) => [renames[k] ?? k, v]).filter(([k]) => names.has(k as string)))).filter((r) => Object.keys(r).length);
      if (!draft.seed.length) delete draft.seed;
    }
    draft.name = name;
    draft.persistence = String(data.get("persistence")) === "memory" ? "memory" : "sqlite";
    ctx.onSave(draft, renames);
    root.remove();
  };

  /* ── Fermeture avec confirmation (comme Access) ── */
  const close = () => root.remove();
  const askBeforeClose = () => {
    const card = root.querySelector(".mde-card")!;
    dialogOpen = true;
    const back = document.createElement("div");
    back.className = "mde-dialog-back";
    back.innerHTML = `<div class="mde-dialog" role="alertdialog" aria-modal="true"><p>Voulez-vous enregistrer les modifications apportées à la structure de la table « ${esc(draft.name || "(nouvelle table)")} » ?</p>
      <div class="mde-dialog-actions"><button type="button" data-d="save" class="primary">Enregistrer</button><button type="button" data-d="discard">Ne pas enregistrer</button><button type="button" data-d="cancel">Annuler</button></div></div>`;
    card.appendChild(back);
    const end = () => { back.remove(); dialogOpen = false; };
    back.addEventListener("click", (e) => {
      const d = (e.target as HTMLElement).closest<HTMLElement>("[data-d]")?.dataset.d;
      if (d === "save") { end(); save(); } else if (d === "discard") { end(); close(); } else if (d === "cancel") end();
    });
    back.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") end(); });
    back.querySelector<HTMLElement>("[data-d=save]")?.focus();
  };
  const tryClose = () => { if (dirty) askBeforeClose(); else close(); };

  /* ── Événements (délégation) ── */
  root.addEventListener("click", (e) => {
    if (dialogOpen) return;
    const t = e.target as HTMLElement;
    if (t.closest("[data-mde-close], [data-editor-close]")) { tryClose(); return; }
    const a = t.closest<HTMLElement>("[data-mde-act]"); if (a) { act(a.dataset.mdeAct!); return; }
    const tabBtn = t.closest<HTMLElement>("[data-mde-tab]"); if (tabBtn) { tab = tabBtn.dataset.mdeTab as typeof tab; renderProps(); return; }
    const sel = t.closest<HTMLElement>("[data-select]"); if (sel) select(Number(sel.dataset.select));
  });

  root.addEventListener("focusin", (e) => {
    const t = e.target as HTMLElement;
    const rowEl = t.closest<HTMLElement>("tr.mde-row[data-row]");
    if (rowEl) { const i = Number(rowEl.dataset.row); if (i < fields().length) select(i); }
    const key = t.closest<HTMLElement>("[data-hint]")?.dataset.hint; if (key) setHint(key);
  });

  root.addEventListener("input", (e) => {
    const t = e.target as HTMLInputElement | HTMLTextAreaElement;
    if (t.matches('[name="modelName"]')) { markDirty(); refreshTitle(); return; }
    if (t.matches("[data-editor-new-field]")) {
      const value = t.value; if (!value) return;
      fields().push({ name: value, type: "TEXT", required: false });
      selected = fields().length - 1; markDirty(); renderRows(); refreshSelection(); refreshTitle();
      const input = root.querySelector<HTMLInputElement>(`[data-editor-field-name="${selected}"]`);
      input?.focus(); input?.setSelectionRange(value.length, value.length);
      return;
    }
    const idx = (attr: string) => { const v = t.getAttribute(attr); return v === null ? -1 : Number(v); };
    let i: number;
    if ((i = idx("data-editor-field-name")) >= 0 && fields()[i]) { fields()[i].name = t.value; markDirty(); markInvalidNames(); }
    else if ((i = idx("data-editor-field-description")) >= 0 && fields()[i]) { fields()[i].description = t.value; markDirty(); }
    else if ((i = idx("data-editor-field-custom-format")) >= 0 && fields()[i]) { fields()[i].customFormat = t.value; markDirty(); }
    else if ((i = idx("data-editor-field-formula")) >= 0 && fields()[i]) { fields()[i].formula = t.value; markDirty(); }
    else if ((i = idx("data-editor-field-options")) >= 0 && fields()[i]) { fields()[i].options = t.value.split(/\r?\n/).map((v) => v.trim()).filter(Boolean); markDirty(); }
    else if ((i = idx("data-editor-field-check")) >= 0 && fields()[i]) { fields()[i].check = t.value; markDirty(); }
    else if (((i = idx("data-editor-field-min")) >= 0 || (i = idx("data-editor-field-max")) >= 0) && fields()[i] && t instanceof HTMLInputElement) {
      const key = t.hasAttribute("data-editor-field-min") ? "minValue" : "maxValue";
      const text = t.value.trim().replace(",", ".");
      if (!text) { delete fields()[i][key]; t.setCustomValidity(""); }
      else if (!Number.isFinite(Number(text))) { t.setCustomValidity("Nombre attendu."); return; }
      else { fields()[i][key] = Number(text); t.setCustomValidity(""); }
      markDirty();
    }
    else if ((i = idx("data-editor-field-default")) >= 0 && fields()[i] && t instanceof HTMLInputElement) {
      const parsed = parseDefaultValue(fields()[i].type, t.value);
      if (parsed === undefined) delete fields()[i].defaultValue;
      else if (typeof parsed === "object") { t.setCustomValidity("Valeur numérique attendue."); return; }
      else fields()[i].defaultValue = parsed;
      t.setCustomValidity(""); markDirty();
    }
  });

  root.addEventListener("change", (e) => {
    const t = e.target as HTMLSelectElement;
    const idx = (attr: string) => { const v = t.getAttribute(attr); return v === null ? -1 : Number(v); };
    let i: number;
    if ((i = idx("data-editor-field-type")) >= 0 && fields()[i]) {
      applyFieldType(fields()[i], t.value as DataModelField["type"]);
      if (i === selected) { markDirty(); refreshSelection(); setHint("type"); }
      else { selected = i; markDirty(); refreshSelection(); }
    } else if ((i = idx("data-editor-field-format")) >= 0 && fields()[i]) {
      fields()[i].displayFormat = t.value; markDirty(); renderProps();
    } else if ((i = idx("data-editor-field-currency")) >= 0 && fields()[i]) { fields()[i].currency = t.value; markDirty(); }
    else if ((i = idx("data-editor-field-required")) >= 0 && fields()[i]) { fields()[i].required = t.value === "true"; markDirty(); }
    else if ((i = idx("data-editor-field-unique")) >= 0 && fields()[i]) { if (t.value === "") delete fields()[i].unique; else fields()[i].unique = t.value === "true"; markDirty(); }
    else if ((i = idx("data-editor-field-default")) >= 0 && fields()[i] && t.tagName === "SELECT") {
      const f = fields()[i]; if (t.value === "") delete f.defaultValue; else f.defaultValue = t.value === "true"; markDirty();
    } else if (t.matches('[name="persistence"]')) markDirty();
  });

  root.addEventListener("keydown", (e) => {
    e.stopPropagation(); // aucun raccourci de l'éditeur ne doit agir derrière cette fenêtre
    if (dialogOpen) return;
    const t = e.target as HTMLElement;
    if (e.key === "Escape") { e.preventDefault(); tryClose(); return; }
    const selector = t.closest<HTMLElement>("th.mde-sel[data-select]");
    if (selector) {
      if (e.key === "Delete") { e.preventDefault(); select(Number(selector.dataset.select)); act("delete"); }
      else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(Number(selector.dataset.select)); focusName(selected); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const to = Math.max(0, Math.min(fields().length - 1, Number(selector.dataset.select) + (e.key === "ArrowDown" ? 1 : -1))); select(to); root.querySelector<HTMLElement>(`[data-select="${to}"]`)?.focus(); }
      return;
    }
    const nameOrDesc = t.closest<HTMLInputElement>("[data-editor-field-name], [data-editor-field-description], [data-editor-new-field]");
    if (!nameOrDesc) return;
    const column = nameOrDesc.hasAttribute("data-editor-field-description") ? "description" : "name";
    const current = Number(nameOrDesc.closest<HTMLElement>("tr")?.dataset.row);
    if (e.key === "Enter") {
      e.preventDefault();
      const next = column === "name" ? root.querySelector<HTMLElement>(`[data-editor-field-type="${current}"]`) : root.querySelector<HTMLElement>(`[data-editor-field-name="${current + 1}"], [data-editor-new-field]`);
      next?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const to = current + (e.key === "ArrowDown" ? 1 : -1);
      if (to < 0 || to > fields().length) return;
      const sel = column === "description" ? `[data-editor-field-description="${to}"]` : `[data-editor-field-name="${to}"], [data-editor-new-field]`;
      root.querySelector<HTMLElement>(sel)?.focus();
    }
  });

  root.addEventListener("submit", (e) => { e.preventDefault(); if (!dialogOpen) save(); });

  frame();
  const first = root.querySelector<HTMLInputElement>(existing || fields().length ? "[data-editor-field-name]" : '[name="modelName"]');
  (existing ? first : root.querySelector<HTMLInputElement>('[name="modelName"]'))?.focus();
}
