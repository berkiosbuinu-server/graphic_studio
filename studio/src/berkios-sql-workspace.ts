import { compile, type BerkiosSqlCommand } from "../../berkios_sql/src/parser.mjs";
import { generateModels } from "../../berkios_sql/src/generator.mjs";

const STORAGE_KEY = "berkios.graphic.sqlWorkspace.v1";
const DEFAULT_SOURCE = `-- BERKIOS SQL : exemple de projet scolaire
CREER "ecole_db" COMME BASEDEDONNEES;

CREER eleves COMME TABLE DANS ecole_db (
  id AUTOENTIER PRIMAIRE CLE,
  nom TEXTE NON NUL,
  postnom TEXTE,
  age ENTIER,
  moyenne DECIMAL,
  date_naissance DATE,
  actif BOOLEEN DEFAUT VRAI
);

MODIFIER TABLE eleves DANS ecole_db
AJOUTER colonne email TEXTE UNIQUE;

`;

function byId<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}
function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;",
  })[char] || char);
}
function commandLabel(command: BerkiosSqlCommand): string {
  if (command.object === "database") return `${command.action === "create" ? "Créer" : "Supprimer"} la base ${command.name}`;
  if (command.action === "create") return `Créer la table ${command.name}`;
  if (command.action === "drop_table") return `Supprimer la table ${command.name}`;
  if (command.action === "add_column") return `Ajouter ${command.name ? "une colonne" : ""} ${command.name || ""}`.trim();
  if (command.action === "alter_column_type") return `Modifier le type de ${command.name || "colonne"}`;
  if (command.action === "drop_column") return `Supprimer une colonne de ${command.name}`;
  const labels: Record<string, string> = { insert: "Insérer des données", select: "Lire des données", update: "Modifier des données", delete: "Supprimer des données", create_index: "Créer un index", transaction: "Gérer une transaction", add_column: "Ajouter une colonne", alter_column_type: "Modifier un type", drop_column: "Supprimer une colonne" };
  return labels[command.action] || "Commande BERKIOS SQL";
}


type SqlDesignerColumn = { name: string; type: string; primary?: boolean; required?: boolean; unique?: boolean; defaultValue?: string; };
type SqlDesignerTable = { id: string; name: string; x: number; y: number; columns: SqlDesignerColumn[]; };
type SqlDesignerRelation = { id: string; fromTable: string; fromColumn: string; toTable: string; toColumn: string; onDelete: "CASCADE" | "RESTRICT"; };
type SqlDesignerProject = { id: string; name: string; user: string; role: string; engine: "postgresql" | "sqlite" | "autobackend"; connectionName: string; target: string; tables: SqlDesignerTable[]; relations: SqlDesignerRelation[]; updatedAt: string; };
const SQL_PROJECTS_KEY = "berkios.graph.sqlDesigner.projects.v1";
const SQL_ACTIVE_PROJECT_KEY = "berkios.graph.sqlDesigner.active.v1";
const SQL_TYPES = ["TEXTE", "ENTIER", "DECIMAL", "BOOLEEN", "DATE", "HORODATAGE"];
function sqlSlug(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_+|_+$/g, "") || "table";
}
type SqlBridgePost = (route: string, body: unknown) => Promise<{ ok: boolean; status: number; data: Record<string, any> }>;
function initSqlDesigner(editor: HTMLTextAreaElement, compileSource: () => boolean, bridgePost?: SqlBridgePost) {
  const canvas = byId<HTMLElement>("sql-diagram-canvas");
  const list = byId<HTMLElement>("sql-table-list");
  const designer = byId<HTMLElement>("berkios-sql-designer");
  const codeWorkspace = byId<HTMLElement>("sql-code-workspace");
  const toggle = byId<HTMLButtonElement>("berkios-sql-designer-toggle");
  const output = byId<HTMLElement>("sql-designer-output");
  const crudPreview = byId<HTMLElement>("sql-crud-preview");
  const projectSelect = byId<HTMLSelectElement>("sql-project-select");
  if (!canvas || !list || !designer || !codeWorkspace || !toggle || !output || !projectSelect) return;

  const readProjects = (): SqlDesignerProject[] => {
    try { const value = JSON.parse(localStorage.getItem(SQL_PROJECTS_KEY) || "[]"); return Array.isArray(value) ? value : []; }
    catch { return []; }
  };
  let projects = readProjects();
  const createProject = (name: string): SqlDesignerProject => ({
    id: `projet-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name, user: "Administrateur", role: "Administrateur",
    engine: "postgresql", connectionName: "Connexion principale", target: "", tables: [], relations: [], updatedAt: new Date().toISOString(),
  });
  if (!projects.length) projects = [createProject("Mon application")];
  let activeId = localStorage.getItem(SQL_ACTIVE_PROJECT_KEY) || projects[0].id;
  if (!projects.some(p => p.id === activeId)) activeId = projects[0].id;
  let project = projects.find(p => p.id === activeId)!;

  const persist = () => {
    project.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(SQL_PROJECTS_KEY, JSON.stringify(projects));
      localStorage.setItem(SQL_ACTIVE_PROJECT_KEY, project.id);
    } catch { output.textContent = "Enregistrement impossible : espace de stockage local indisponible."; }
  };
  const refreshProjectPicker = () => {
    projectSelect.innerHTML = projects.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join("");
    projectSelect.value = project.id;
    const user = byId<HTMLInputElement>("sql-project-user");
    const role = byId<HTMLSelectElement>("sql-project-role");
    const engine = byId<HTMLSelectElement>("sql-connector-kind");
    const name = byId<HTMLInputElement>("sql-connector-name");
    const target = byId<HTMLInputElement>("sql-connector-target");
    if (user) user.value = project.user;
    if (role) role.value = project.role;
    if (engine) engine.value = project.engine;
    if (name) name.value = project.connectionName;
    if (target) target.value = project.target;
  };
  const render = () => {
    canvas.innerHTML = "";
    list.innerHTML = "";
    if (!project.tables.length) canvas.innerHTML = '<div class="sql-designer-empty">Aucune table. Cliquez sur « Ajouter une table » pour commencer.</div>';
    project.tables.forEach((table, index) => {
      const card = document.createElement("article");
      card.className = "sql-table-card";
      card.dataset.tableId = table.id;
      card.style.left = `${table.x}px`;
      card.style.top = `${table.y}px`;
      card.innerHTML = `<header class="sql-table-card-head"><span class="sql-table-symbol">▦</span><strong>${escapeHtml(table.name)}</strong><button type="button" data-action="edit" title="Modifier la table">✎</button><button type="button" data-action="remove" title="Supprimer la table">×</button></header>
        <div class="sql-table-columns">${table.columns.map(col => `<div class="sql-table-column"><span>${col.primary ? "🔑 " : ""}${escapeHtml(col.name)}</span><small>${escapeHtml(col.type)}${col.required ? " · obligatoire" : ""}${col.unique ? " · unique" : ""}</small></div>`).join("")}</div>
        <footer><span>${table.columns.length} colonne(s)</span><button type="button" class="sql-relation-port" draggable="true" data-relation-source="${escapeHtml(table.id)}" title="Glisser vers une autre table pour créer une relation">↗ Relier</button></footer>`;
      card.addEventListener("dragover", event => { event.preventDefault(); card.classList.add("sql-drop-target"); });
      card.addEventListener("dragleave", () => card.classList.remove("sql-drop-target"));
      card.addEventListener("drop", event => {
        event.preventDefault(); card.classList.remove("sql-drop-target");
        const fromId = event.dataTransfer?.getData("text/berkios-sql-table");
        if (fromId && fromId !== table.id) addRelation(fromId, table.id);
      });
      card.querySelector<HTMLButtonElement>('[data-action="edit"]')?.addEventListener("click", () => editTable(table));
      card.querySelector<HTMLButtonElement>('[data-action="remove"]')?.addEventListener("click", () => removeTable(table));
      card.querySelector<HTMLButtonElement>("[data-relation-source]")?.addEventListener("dragstart", event => {
        event.dataTransfer?.setData("text/berkios-sql-table", table.id);
        if (event.dataTransfer) event.dataTransfer.effectAllowed = "link";
      });
      canvas.append(card);
      const item = document.createElement("button");
      item.type = "button"; item.className = "sql-table-list-item"; item.textContent = `${index + 1}. ${table.name} (${table.columns.length})`;
      item.addEventListener("click", () => { card.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" }); card.classList.add("sql-table-focus"); setTimeout(() => card.classList.remove("sql-table-focus"), 900); });
      list.append(item);
    });
    project.relations.forEach(rel => {
      const source = project.tables.find(t => t.id === rel.fromTable);
      const target = project.tables.find(t => t.id === rel.toTable);
      if (!source || !target) return;
      const item = document.createElement("div");
      item.className = "sql-relation-item";
      item.innerHTML = `<span>↳ ${escapeHtml(source.name)}.${escapeHtml(rel.fromColumn)} → ${escapeHtml(target.name)}.${escapeHtml(rel.toColumn)}</span><button type="button" aria-label="Supprimer la relation">×</button>`;
      item.querySelector("button")?.addEventListener("click", () => {
        project.relations = project.relations.filter(r => r.id !== rel.id); persist(); render();
      });
      list.append(item);
    });
    persist();
  };
  const addTable = () => {
    const raw = window.prompt("Nom de la nouvelle table :", "clients");
    if (!raw) return;
    const name = sqlSlug(raw);
    if (project.tables.some(t => t.name === name)) { window.alert("Une table porte déjà ce nom."); return; }
    const table: SqlDesignerTable = { id: `table-${Date.now()}-${Math.random().toString(36).slice(2,6)}`, name, x: 24 + (project.tables.length % 3) * 330, y: 24 + Math.floor(project.tables.length / 3) * 290, columns: [{ name: "id", type: "AUTOENTIER", primary: true }] };
    project.tables.push(table);
    const add = window.confirm("Ajouter une colonne maintenant ? (Vous pourrez en ajouter d'autres ensuite.)");
    if (add) addColumn(table);
    render();
    output.textContent = `Table « ${name} » créée dans le diagramme.`;
  };
  const addColumn = (table: SqlDesignerTable) => {
    const raw = window.prompt("Nom de la colonne :", "nom");
    if (!raw) return;
    const name = sqlSlug(raw);
    if (table.columns.some(c => c.name === name)) { window.alert("Cette colonne existe déjà."); return; }
    const type = (window.prompt(`Type (${SQL_TYPES.join(", ")}) :`, "TEXTE") || "TEXTE").toUpperCase();
    if (!SQL_TYPES.includes(type)) { window.alert("Type non reconnu."); return; }
    table.columns.push({ name, type, required: window.confirm("Cette colonne est-elle obligatoire ?"), unique: window.confirm("Cette colonne doit-elle être unique ?") });
    render();
  };
  const editTable = (table: SqlDesignerTable) => {
    const choice = window.prompt(`Table ${table.name}\n1 = Ajouter une colonne\n2 = Renommer la table\n3 = Modifier une colonne\n4 = Supprimer une colonne`, "1");
    if (choice === "1") addColumn(table);
    else if (choice === "2") {
      const next = window.prompt("Nouveau nom :", table.name);
      if (next) { const name = sqlSlug(next); if (project.tables.some(t => t !== table && t.name === name)) return window.alert("Nom déjà utilisé."); table.name = name; render(); }
    } else if (choice === "3" || choice === "4") {
      const names = table.columns.map(c => c.name);
      const selected = window.prompt(`Colonne à ${choice === "3" ? "modifier" : "supprimer"} :\n${names.join(", ")}`, names[0]);
      const column = table.columns.find(c => c.name === selected);
      if (!column) return;
      if (choice === "4") {
        if (column.primary) return window.alert("La clé primaire ne peut pas être supprimée ici.");
        table.columns = table.columns.filter(c => c !== column);
        project.relations = project.relations.filter(r => !(r.fromTable === table.id && r.fromColumn === column.name));
      } else {
        const type = (window.prompt(`Nouveau type (${SQL_TYPES.join(", ")}) :`, column.type) || column.type).toUpperCase();
        if (SQL_TYPES.includes(type)) column.type = type;
        column.required = window.confirm("Colonne obligatoire ?");
        column.unique = window.confirm("Valeur unique ?");
      }
      render();
    }
  };
  const removeTable = (table: SqlDesignerTable) => {
    if (!window.confirm(`Supprimer la table « ${table.name} » et ses relations ?`)) return;
    project.tables = project.tables.filter(t => t.id !== table.id);
    project.relations = project.relations.filter(r => r.fromTable !== table.id && r.toTable !== table.id);
    render();
  };
  const addRelation = (fromId: string, toId: string) => {
    const from = project.tables.find(t => t.id === fromId);
    const to = project.tables.find(t => t.id === toId);
    if (!from || !to) return;
    const primary = to.columns.find(c => c.primary) || to.columns[0];
    if (!primary) return window.alert("La table cible ne possède aucune colonne.");
    const suggested = `${to.name}_id`;
    const raw = window.prompt(`Nom de la colonne de référence dans ${from.name} :`, suggested);
    if (!raw) return;
    const fromColumn = sqlSlug(raw);
    if (!from.columns.some(c => c.name === fromColumn)) from.columns.push({ name: fromColumn, type: primary.type === "AUTOENTIER" ? "ENTIER" : primary.type });
    if (project.relations.some(r => r.fromTable === fromId && r.fromColumn === fromColumn)) return window.alert("Cette relation existe déjà.");
    project.relations.push({ id: `relation-${Date.now()}`, fromTable: fromId, fromColumn, toTable: toId, toColumn: primary.name, onDelete: "RESTRICT" });
    render();
    output.textContent = `Relation créée : ${from.name}.${fromColumn} référence ${to.name}.${primary.name}.`;
  };
  const makeSchema = () => {
    if (!project.tables.length) throw new Error("Ajoutez au moins une table dans le concepteur.");
    const statements: string[] = [];
    for (const table of project.tables) {
      const columns = table.columns.map(col => {
        const bits = [col.name, col.type];
        if (col.primary) bits.push("PRIMAIRE CLE");
        if (col.required && !col.primary) bits.push("NON NUL");
        if (col.unique && !col.primary) bits.push("UNIQUE");
        if (col.defaultValue) bits.push(`DEFAUT ${col.defaultValue}`);
        return `  ${bits.join(" ")}`;
      });
      const rels = project.relations.filter(r => r.fromTable === table.id).map(r => `  CLE ETRANGERE (${r.fromColumn}) REFERENCE ${project.tables.find(t => t.id === r.toTable)?.name} (${r.toColumn}) SUR SUPPRESSION ${r.onDelete}`);
      statements.push(`CREER ${table.name} COMME TABLE DANS ${sqlSlug(project.name)} (\n${[...columns, ...rels].join(",\n")}\n);`);
    }
    return statements.join("\n\n");
  };
  const synchronizeDatabase = async () => {
    if (!bridgePost) { output.textContent = "Le service de données du Bridge n'est pas disponible."; return; }
    if (!project.tables.length) { output.textContent = "Ajoutez au moins une table avant de synchroniser."; return; }
    output.textContent = "Synchronisation du schéma en cours…";
    const tables = project.tables.map(table => ({
      name: table.name,
      columns: table.columns.map(column => ({ ...column })),
    }));
    const relations = project.relations.map(relation => ({
      fromTable: project.tables.find(t => t.id === relation.fromTable)?.name,
      fromColumn: relation.fromColumn,
      toTable: project.tables.find(t => t.id === relation.toTable)?.name,
      toColumn: relation.toColumn,
      onDelete: relation.onDelete,
    }));
    const result = await bridgePost("/api/donnees/schema", {
      projectId: project.id, engine: project.engine, target: project.target, tables, relations,
    });
    if (!result.ok) {
      output.textContent = `Échec de synchronisation (${result.status}) : ${result.data.message || result.data.error || "Erreur inconnue"}`;
      return;
    }
    output.textContent = `${result.data.tables?.length || 0} table(s) synchronisée(s) sur ${project.engine === "sqlite" ? "SQLite local" : project.engine === "autobackend" ? "AutoBackend (serveur BERKIOS)" : "PostgreSQL"}. Les tables existantes ne sont pas supprimées ni modifiées automatiquement.`;
  };
  const generateCrud = () => {
    const blocks: string[] = [];
    const crudDefinitions = project.tables.map(table => ({
      model: table.name,
      actions: ["creer", "lire", "modifier", "supprimer"],
      primaryKey: table.columns.find(c => c.primary)?.name || "id",
      fields: table.columns.filter(c => !c.primary).map(col => ({
        name: col.name, type: col.type, required: Boolean(col.required), unique: Boolean(col.unique),
        component: col.type === "BOOLEEN" ? "case-a-cocher" : col.type === "DATE" ? "selecteur-date" : ["ENTIER", "DECIMAL", "AUTOENTIER"].includes(col.type) ? "champ-numerique" : "champ-texte",
      })),
    }));
    if (crudPreview) {
      crudPreview.hidden = false;
      crudPreview.innerHTML = `<div class="sql-crud-preview-head"><strong>Formulaires générés</strong><span>${crudDefinitions.length} modèle(s) · aperçu des champs</span></div>` +
        crudDefinitions.map(def => `<article class="sql-crud-form-card"><header><strong>${escapeHtml(def.model)}</strong><span>Ajouter · Lire · Modifier · Supprimer</span></header><form data-crud-form="${escapeHtml(def.model)}">${def.fields.map(field => `<label>${escapeHtml(field.name)}${field.required ? " *" : ""}<input name="${escapeHtml(field.name)}" type="${field.component === "case-a-cocher" ? "checkbox" : field.component === "selecteur-date" ? "date" : field.component === "champ-numerique" ? "number" : "text"}" ${field.required ? "required" : ""}></label>`).join("") || '<p class="sql-crud-no-fields">Aucun champ métier. Ajoutez des colonnes pour construire ce formulaire.</p>'}<button type="submit" ${def.fields.length ? "" : "disabled"}>Enregistrer dans la base</button><button type="button" data-action="read">Charger les enregistrements</button></form><div class="sql-crud-records" data-records="${escapeHtml(def.model)}"></div><footer>Clé primaire : ${escapeHtml(def.primaryKey)} · Données exécutées par le Bridge.</footer></article>`).join("");
      crudPreview.querySelectorAll<HTMLFormElement>("form[data-crud-form]").forEach(form => {
        const model = crudDefinitions.find(item => item.model === form.dataset.crudForm);
        if (!model) return;
        const table = model.model;
        const records = crudPreview.querySelector<HTMLElement>(`[data-records="${CSS.escape(table)}"]`);
        const call = async (route: string, payload: Record<string, unknown>) => {
          if (!bridgePost) throw new Error("Service de données indisponible.");
          const response = await bridgePost(route, { projectId: project.id, engine: project.engine, table, ...payload });
          if (!response.ok) throw new Error(response.data.message || response.data.error || `Erreur ${response.status}`);
          return response.data;
        };
        const showRecords = (rows: Record<string, unknown>[]) => {
          if (!records) return;
          records.innerHTML = "";
          if (!rows.length) { records.textContent = "Aucun enregistrement."; return; }
          rows.forEach(row => {
            const item = document.createElement("div"); item.className = "sql-crud-record";
            const content = document.createElement("code"); content.textContent = JSON.stringify(row);
            const edit = document.createElement("button"); edit.type = "button"; edit.textContent = "Modifier";
            const remove = document.createElement("button"); remove.type = "button"; remove.textContent = "Supprimer";
            edit.addEventListener("click", async () => {
              const keyValue = row[model.primaryKey];
              if (keyValue === undefined) return;
              const changes: Record<string, unknown> = {};
              for (const field of model.fields) {
                const current = row[field.name];
                const value = window.prompt(`Nouvelle valeur pour ${field.name} :`, current == null ? "" : String(current));
                if (value === null) return;
                changes[field.name] = field.type === "BOOLEEN" ? value.toLowerCase() === "true" || value === "1" : ["ENTIER","DECIMAL"].includes(field.type) ? Number(value) : value;
              }
              try { await call("/api/donnees/modifier", { data: changes, conditions: { [model.primaryKey]: keyValue } }); output.textContent = `Enregistrement de ${table} modifié.`; await loadRecords(); }
              catch (error) { output.textContent = error instanceof Error ? error.message : String(error); }
            });
            remove.addEventListener("click", async () => {
              const keyValue = row[model.primaryKey];
              if (keyValue === undefined || !window.confirm(`Supprimer cet enregistrement de ${table} ?`)) return;
              try { await call("/api/donnees/supprimer", { conditions: { [model.primaryKey]: keyValue } }); output.textContent = `Enregistrement de ${table} supprimé.`; await loadRecords(); }
              catch (error) { output.textContent = error instanceof Error ? error.message : String(error); }
            });
            item.append(content, edit, remove); records.append(item);
          });
        };
        const loadRecords = async () => {
          try { const data = await call("/api/donnees/lire", { conditions: {}, limit: 100 }); showRecords(data.rows || []); output.textContent = `${data.count || 0} enregistrement(s) chargé(s) depuis ${table}.`; }
          catch (error) { if (records) records.textContent = error instanceof Error ? error.message : String(error); }
        };
        form.addEventListener("submit", async event => {
          event.preventDefault();
          const data: Record<string, unknown> = {};
          for (const field of model.fields) {
            const input = form.elements.namedItem(field.name) as HTMLInputElement | null;
            if (!input) continue;
            data[field.name] = field.type === "BOOLEEN" ? input.checked : ["ENTIER","DECIMAL"].includes(field.type) ? (input.value === "" ? null : Number(input.value)) : input.value;
          }
          try { await call("/api/donnees/creer", { data }); output.textContent = `Enregistrement ajouté dans ${table}.`; form.reset(); await loadRecords(); }
          catch (error) { output.textContent = error instanceof Error ? error.message : String(error); }
        });
        form.querySelector<HTMLButtonElement>('[data-action="read"]')?.addEventListener("click", loadRecords);
      });
    }
    downloadText(`${sqlSlug(project.name)}-formulaires-crud.json`, JSON.stringify({ format: "berkios-crud-forms/v1", project: project.name, engine: project.engine, models: crudDefinitions }, null, 2));
    for (const table of project.tables) {
      const editable = table.columns.filter(c => !c.primary);
      const names = table.columns.map(c => c.name).join(", ");
      const createForm = editable.length ? `INSERER DANS ${table.name} DANS ${sqlSlug(project.name)} (${editable.map(c => c.name).join(", ")}) VALEURS (${editable.map(() => "NUL").join(", ")});` : "-- Aucun champ modifiable : renseignez une colonne métier pour activer la création.";
      blocks.push(`-- Formulaire : ${table.name} (création)\n${createForm}\n\n-- Formulaire : ${table.name} (lecture)\nLIRE ${names} DE ${table.name} DANS ${sqlSlug(project.name)} LIMITE 100;\n\n-- Formulaire : ${table.name} (modification)\nMODIFIER ${table.name} DANS ${sqlSlug(project.name)} DEFINIR ${editable.map(c => `${c.name} = NUL`).join(", ")} SI id = 1;\n\n-- Formulaire : ${table.name} (suppression sécurisée)\nSUPPRIMER DE ${table.name} DANS ${sqlSlug(project.name)} SI id = 1;`);
    }
    editor.value = `${makeSchema()}\n\n${blocks.join("\n\n")}\n`;
    editor.dispatchEvent(new Event("input", { bubbles: true }));
    codeWorkspace.hidden = false; designer.hidden = true; toggle.textContent = "Concepteur graphique";
    compileSource();
    output.textContent = "Formulaires de saisie prévisualisables et définition JSON générés. Le code BERKIOS SQL a aussi été synchronisé ; l'enregistrement réel nécessite le service de données.";
  };
  byId<HTMLButtonElement>("sql-add-table")?.addEventListener("click", addTable);
  byId<HTMLButtonElement>("sql-add-relation")?.addEventListener("click", () => {
    const from = window.prompt(`Table source :\n${project.tables.map(t => t.name).join(", ")}`, project.tables[0]?.name || "");
    const to = window.prompt(`Table cible :\n${project.tables.map(t => t.name).join(", ")}`, project.tables[1]?.name || "");
    const a = project.tables.find(t => t.name === from), b = project.tables.find(t => t.name === to);
    if (a && b && a !== b) addRelation(a.id, b.id);
  });
  byId<HTMLButtonElement>("sql-db-sync")?.addEventListener("click", synchronizeDatabase);
  byId<HTMLButtonElement>("sql-generate-crud")?.addEventListener("click", generateCrud);
  byId<HTMLButtonElement>("sql-sync-code")?.addEventListener("click", () => {
    try { editor.value = makeSchema() + "\n"; editor.dispatchEvent(new Event("input", { bubbles: true })); compileSource(); output.textContent = "Schéma synchronisé vers l'éditeur BERKIOS SQL."; }
    catch (error) { output.textContent = error instanceof Error ? error.message : String(error); }
  });
  byId<HTMLButtonElement>("sql-export-bindings")?.addEventListener("click", () => {
    const bindings = {
      format: "berkios-visual-bindings/v1", projectId: project.id, project: project.name,
      models: project.tables.map(table => ({ model: table.name, fields: table.columns.map(col => ({ column: col.name, type: col.type, visualComponent: col.type === "BOOLEEN" ? "case-a-cocher" : col.type === "DATE" ? "selecteur-date" : col.type === "ENTIER" || col.type === "DECIMAL" || col.type === "AUTOENTIER" ? "champ-numerique" : "champ-texte", binding: `${table.name}.${col.name}` })) })),
      relations: project.relations, generatedAt: new Date().toISOString(),
    };
    downloadText(`${sqlSlug(project.name)}-liaisons-visuelles.json`, JSON.stringify(bindings, null, 2));
    output.textContent = "Contrat de liaison exporté. Il décrit les correspondances modèle/colonne/composant ; le branchement automatique des composants existants reste à connecter au moteur de données du Studio.";
  });
  projectSelect.addEventListener("change", () => {
    project = projects.find(p => p.id === projectSelect.value) || projects[0];
    localStorage.setItem(SQL_ACTIVE_PROJECT_KEY, project.id); refreshProjectPicker(); render();
  });
  byId<HTMLButtonElement>("sql-project-new")?.addEventListener("click", () => {
    const name = window.prompt("Nom du nouveau projet :", "Nouvelle application");
    if (!name?.trim()) return;
    project = createProject(name.trim()); projects.push(project); refreshProjectPicker(); render();
  });
  byId<HTMLInputElement>("sql-project-user")?.addEventListener("change", e => { project.user = (e.currentTarget as HTMLInputElement).value; persist(); });
  byId<HTMLSelectElement>("sql-project-role")?.addEventListener("change", e => { project.role = (e.currentTarget as HTMLSelectElement).value; persist(); });
  byId<HTMLSelectElement>("sql-connector-kind")?.addEventListener("change", e => { project.engine = (e.currentTarget as HTMLSelectElement).value as SqlDesignerProject["engine"]; persist(); });
  byId<HTMLInputElement>("sql-connector-name")?.addEventListener("change", e => { project.connectionName = (e.currentTarget as HTMLInputElement).value; persist(); });
  byId<HTMLInputElement>("sql-connector-target")?.addEventListener("change", e => { project.target = (e.currentTarget as HTMLInputElement).value; persist(); });
  toggle.addEventListener("click", () => {
    const show = designer.hidden;
    designer.hidden = !show; codeWorkspace.hidden = show;
    toggle.textContent = show ? "Éditeur BERKIOS SQL" : "Concepteur graphique";
    if (show) render();
  });
  refreshProjectPicker(); render();
}

export function initBerkiosSqlWorkspace(bridgePost?: SqlBridgePost) {
  const editor = byId<HTMLTextAreaElement>("berkios-sql-editor");
  const workspace = byId<HTMLElement>("berkios-sql-workspace");
  const output = byId<HTMLElement>("berkios-sql-output");
  const status = byId<HTMLElement>("berkios-sql-status");
  const summary = byId<HTMLElement>("berkios-sql-summary");
  const dirty = byId<HTMLElement>("berkios-sql-dirty");
  const counts = byId<HTMLElement>("berkios-sql-counts");
  if (!editor || !workspace || !output || !status || !summary || !dirty || !counts) return;

  let savedValue = "";
  try { savedValue = localStorage.getItem(STORAGE_KEY) || DEFAULT_SOURCE; }
  catch { savedValue = DEFAULT_SOURCE; }
  editor.value = savedValue;
  let lastCompiled: BerkiosSqlCommand[] = [];

  const setDirty = () => { dirty.hidden = editor.value === savedValue; };
  const updateCursor = () => {
    const before = editor.value.slice(0, editor.selectionStart);
    const line = before.split("\n");
    const cursor = byId<HTMLElement>("berkios-sql-cursor");
    if (cursor) cursor.textContent = `Ln ${line.length}, Col ${line[line.length - 1].length + 1}`;
  };
  const compileSource = () => {
    try {
      const commands = compile(editor.value);
      lastCompiled = commands;
      output.textContent = commands.map((command, index) => `-- ${index + 1}. ${commandLabel(command)}\n${command.sql};`).join("\n\n");
      summary.innerHTML = `<strong>${commands.length} commande${commands.length > 1 ? "s" : ""} valide${commands.length > 1 ? "s" : ""}</strong><ul>${commands.map((command) => `<li>${escapeHtml(commandLabel(command))}</li>`).join("")}</ul>`;
      status.textContent = "Compilation réussie";
      status.dataset.state = "ok";
      counts.textContent = `${commands.length} commande${commands.length > 1 ? "s" : ""} compilée${commands.length > 1 ? "s" : ""}`;
      return true;
    } catch (error) {
      lastCompiled = [];
      output.textContent = "";
      const message = error instanceof Error ? error.message : String(error);
      summary.textContent = message;
      status.textContent = "Erreur de syntaxe";
      status.dataset.state = "error";
      counts.textContent = "Compilation impossible";
      return false;
    }
  };
  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, editor.value);
      savedValue = editor.value;
      setDirty();
      status.textContent = "Script enregistré localement";
      status.dataset.state = "ok";
      return true;
    } catch {
      status.textContent = "Stockage local indisponible";
      status.dataset.state = "error";
      return false;
    }
  };
  const exportScript = () => {
    const source = editor.value;
    downloadText("projet.berkios.bsql", source);
    status.textContent = "Export .bsql préparé";
    status.dataset.state = "ok";
  };
  const exportModels = () => {
    try {
      const models = generateModels(editor.value);
      if (!models.models.length) throw new Error("Aucune définition CREER TABLE trouvée dans le script.");
      downloadText("berkios-models.json", JSON.stringify(models, null, 2));
      downloadText("berkios-models.ts", models.typescript + "\\n");
      status.textContent = `${models.models.length} modèle(s) généré(s)`;
      status.dataset.state = "ok";
      counts.textContent = `${models.models.length} modèle(s) de données`;
      summary.innerHTML = `<strong>${models.models.length} modèle(s) généré(s)</strong><ul>${models.models.map(model => `<li>${escapeHtml(model.name)} · ${model.columns.length} colonne(s)</li>`).join("")}</ul>`;
    } catch (error) {
      status.textContent = "Génération impossible";
      status.dataset.state = "error";
      summary.textContent = error instanceof Error ? error.message : String(error);
    }
  };
  const open = () => {
    workspace.hidden = false;
    document.body.classList.add("sql-workspace-open");
    editor.focus();
    if (!lastCompiled.length) compileSource();
  };
  const close = () => {
    if (editor.value !== savedValue && !window.confirm("Le script BERKIOS SQL a été modifié. Fermer sans enregistrer ?")) return;
    workspace.hidden = true;
    document.body.classList.remove("sql-workspace-open");
  };
  const newScript = () => {
    if (editor.value !== savedValue && !window.confirm("Abandonner les modifications du script actuel ?")) return;
    editor.value = "";
    savedValue = "";
    lastCompiled = [];
    output.textContent = "";
    summary.textContent = "Nouveau script BERKIOS SQL.";
    status.textContent = "Nouveau script";
    counts.textContent = "Aucune commande compilée";
    setDirty();
    editor.focus();
  };
  const insertSnippet = (kind: string) => {
    const snippets: Record<string, string> = {
      database: 'CREER "ma_base" COMME BASEDEDONNEES;',
      table: `CREER clients COMME TABLE DANS ma_base (
  id AUTOENTIER PRIMAIRE CLE,
  nom TEXTE NON NUL,
  email CHAINE(180) UNIQUE,
  actif BOOLEEN DEFAUT VRAI
);`,
      add: "MODIFIER TABLE clients DANS ma_base AJOUTER colonne telephone TEXTE;",
      alter: "MODIFIER TABLE clients DANS ma_base MODIFIER telephone TYPE CHAINE(30);",
      "drop-column": "MODIFIER TABLE clients DANS ma_base SUPPRIMER COLONNE telephone;",
      "drop-table": "SUPPRIMER TABLE clients DANS ma_base;",
      index: "CREER INDEX idx_clients_nom SUR clients DANS ma_base (nom);",
      insert: "INSERER DANS clients DANS ma_base (nom, email) VALEURS ('Ada', 'ada@example.com');",
      select: "LIRE * DE clients DANS ma_base SI id = 1 LIMITE 50;",
      update: "MODIFIER clients DANS ma_base DEFINIR nom = 'Ada Lovelace' SI id = 1;",
      delete: "SUPPRIMER DE clients DANS ma_base SI id = 1;",
      "foreign-key": "CREER commandes COMME TABLE DANS ma_base (id AUTOENTIER PRIMAIRE CLE, client_id ENTIER, CLE ETRANGERE (client_id) REFERENCE clients (id) SUR SUPPRESSION CASCADE);",
      transaction: "DEBUT TRANSACTION;\\n-- Vos commandes ciblant la même base\\nVALIDER TRANSACTION;",
    };
    const snippet = snippets[kind];
    if (!snippet) return;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    const prefix = start > 0 && editor.value[start - 1] !== "\n" ? "\n" : "";
    const insertion = `${prefix}${snippet}\n`;
    editor.setRangeText(insertion, start, end, "end");
    editor.focus();
    setDirty();
    updateCursor();
  };

  byId<HTMLButtonElement>("rb-sql-open")?.addEventListener("click", open);
  byId<HTMLButtonElement>("rb-sql-new")?.addEventListener("click", () => { newScript(); open(); });
  byId<HTMLButtonElement>("rb-sql-check")?.addEventListener("click", () => { open(); compileSource(); });
  byId<HTMLButtonElement>("rb-sql-save")?.addEventListener("click", () => { save(); });
  byId<HTMLButtonElement>("rb-sql-export")?.addEventListener("click", exportScript);
  byId<HTMLButtonElement>("berkios-sql-check")?.addEventListener("click", compileSource);
  byId<HTMLButtonElement>("berkios-sql-models")?.addEventListener("click", exportModels);
  byId<HTMLButtonElement>("berkios-sql-save")?.addEventListener("click", save);
  byId<HTMLButtonElement>("berkios-sql-export")?.addEventListener("click", exportScript);
  byId<HTMLButtonElement>("berkios-sql-close")?.addEventListener("click", close);
  byId<HTMLInputElement>("rb-sql-import-file")?.addEventListener("change", async (event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (editor.value !== savedValue && !window.confirm("Remplacer le script actuel par le fichier importé ?")) { input.value = ""; return; }
    editor.value = await file.text();
    setDirty();
    open();
    compileSource();
    input.value = "";
  });
  byId<HTMLButtonElement>("rb-sql-import")?.addEventListener("click", () => byId<HTMLInputElement>("rb-sql-import-file")?.click());
  editor.addEventListener("input", () => { setDirty(); updateCursor(); });
  editor.addEventListener("click", updateCursor);
  editor.addEventListener("keyup", updateCursor);
  editor.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault(); save();
    } else if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault(); compileSource();
    } else if (event.key === "Tab") {
      event.preventDefault();
      editor.setRangeText("  ", editor.selectionStart, editor.selectionEnd, "end");
      setDirty(); updateCursor();
    }
  });
  document.querySelectorAll<HTMLButtonElement>("[data-sql-snippet]").forEach((button) => {
    button.addEventListener("click", () => insertSnippet(button.dataset.sqlSnippet || ""));
  });
  initSqlDesigner(editor, compileSource, bridgePost);
  updateCursor();
}
