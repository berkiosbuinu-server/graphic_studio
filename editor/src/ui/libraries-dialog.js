// Gestionnaire de bibliothèques : installées / catalogue, installation et suppression (Bridge), ajout au projet (manifeste).
import { h } from "./dom.js";
import { modal, button, toast, confirmDialog } from "./dialogs.js";

/**
 * `client` : BridgeClient (ou null). `project` : { libraries: [{id, version}] }. `onProjectChange(libraries)` enregistre le manifeste.
 * Retourne une promesse résolue à la fermeture.
 */
export function openLibrariesDialog({ client, getProjectLibraries, onProjectChange }) {
  return modal({ title: "Bibliothèques", wide: true, build: (api) => {
    const state = { installed: null, catalog: null, tab: "installed", busy: new Set(), error: "" };
    const list = h("div", { style: { display: "flex", flexDirection: "column", gap: "8px" } });
    const tabs = h("div", { class: "ptabs", role: "tablist" });
    const note = h("p", { class: "hint", text: "Les commandes d'une bibliothèque .bkl sont des macros BERKIOS CODE utilisables dans les scripts de composants du Studio. Dans ce projet, la bibliothèque est enregistrée comme dépendance (berkios.project.json) ; installer ou supprimer agit sur votre poste." });
    const call = async (route, body) => { try { return await client.call(route, body); } catch (e) { state.error = route.endsWith("/catalog") ? `Catalogue indisponible (connexion Internet requise) : ${e.message}` : e.message; throw e; } };
    const load = async () => {
      state.error = "";
      try { state.installed = (await call("/api/libraries/installed", {})).libraries ?? []; } catch { state.installed = []; }
      if (state.tab === "catalog" && !state.catalog) { try { state.catalog = (await call("/api/libraries/catalog", {})).libraries ?? []; } catch { state.catalog = []; } }
      render();
    };
    const act = async (id, fn, okMsg) => {
      state.busy.add(id); render();
      try { await fn(); toast(okMsg, "success"); state.error = ""; } catch (e) { state.error = e.message; toast(e.message, "error"); }
      state.busy.delete(id); await load();
    };
    const used = () => new Set(getProjectLibraries().map((l) => l.id));
    const row = (lib, installedLib) => {
      const inst = state.installed?.find((x) => x.id === lib.id);
      const inProject = used().has(lib.id);
      const busy = state.busy.has(lib.id);
      const cmds = (lib.commands ?? []).slice(0, 6).map((c) => h("code", { title: c.summary ?? "", text: c.names?.[0] ?? c.id }));
      return h("div", { class: "lib-row" }, h("div", { class: "grow" },
        h("div", {}, h("strong", { text: lib.title ?? lib.id }), ` · ${lib.id} ${lib.version}`, inst && !installedLib ? h("span", { class: "badge", text: `installée ${inst.version}` }) : null, inProject ? h("span", { class: "badge", text: "dans le projet" }) : null),
        lib.description ? h("div", { class: "hint", text: lib.description }) : null,
        (lib.permissions ?? []).length ? h("div", { class: "hint", text: `Permissions : ${lib.permissions.join(", ")}` }) : null,
        cmds.length ? h("div", { class: "hint" }, "Commandes : ", ...cmds.flatMap((c) => [c, " "])) : null),
        h("div", { style: { display: "flex", flexDirection: "column", gap: "4px" } },
          !inst ? button(busy ? "Installation…" : "Installer", { class: "primary", disabled: busy || !client, onClick: () => act(lib.id, () => call("/api/libraries/install", { id: lib.id }), `${lib.title ?? lib.id} installée.`) }) : null,
          inst && !inProject ? button("Ajouter au projet", { onClick: () => { onProjectChange([...getProjectLibraries(), { id: inst.id, version: inst.version }]); render(); } }) : null,
          inProject ? button("Retirer du projet", { onClick: () => { onProjectChange(getProjectLibraries().filter((l) => l.id !== lib.id)); render(); } }) : null,
          inst ? button("Supprimer du poste", { class: "danger", disabled: busy, onClick: async () => { if (await confirmDialog({ title: "Supprimer la bibliothèque", message: `Supprimer « ${lib.id} » de ce poste ? Les projets qui l'utilisent devront la réinstaller.`, confirmLabel: "Supprimer", danger: true })) act(lib.id, () => call("/api/libraries/remove", { id: lib.id }), `${lib.id} supprimée.`); } }) : null));
    };
    const render = () => {
      tabs.replaceChildren(...[["installed", "Installées"], ["catalog", "Catalogue"]].map(([id, label]) => h("button", { class: "ptab" + (state.tab === id ? " active" : ""), role: "tab", "aria-selected": String(state.tab === id), onClick: () => { state.tab = id; load(); } }, label)));
      list.replaceChildren();
      if (!client) { list.append(h("div", { class: "warn-box", text: "Le Bridge est nécessaire pour installer des bibliothèques. Lancez le Bridge (start.bat) ou utilisez l'application de bureau." })); return; }
      if (state.error) list.append(h("div", { class: "problem-box", role: "alert", text: state.error }));
      const items = state.tab === "installed" ? state.installed : state.catalog;
      if (items === null) list.append(h("div", { class: "muted", text: "Chargement…" }));
      else if (!items.length) list.append(h("div", { class: "muted", text: state.tab === "installed" ? "Aucune bibliothèque installée." : "Catalogue vide ou indisponible (connexion Internet requise)." }));
      else for (const lib of items) list.append(row(lib, state.tab === "installed"));
    };
    render(); if (client) load();
    return { body: [note, tabs, list], actions: [button("Fermer", { class: "primary", onClick: () => api.close(true) })] };
  } });
}
