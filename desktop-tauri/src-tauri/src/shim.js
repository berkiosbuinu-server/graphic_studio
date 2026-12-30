// BERKIOS GRAPHIC Studio — pont Tauri → interface web.
// Injecté avant le chargement de la page (initialization_script). Recrée `window.berkiosDesktop`
// avec exactement la API Desktop commune : le Studio n'a pas à changer.
// Le premier objet ci-dessous est remplacé par le JSON de configuration (version, plateforme, URL et jeton du Bridge).
(function () {
  "use strict";
  if (window.berkiosDesktop) return;

  var cfg = __BERKIOS_CONFIG__;

  // Les routes d'émulation sont servies par le processus Node local, pas par le
  // protocole tauri://. Le jeton n'est ajouté qu'à ces routes précises.
  if (cfg.emulatorUrl && cfg.emulatorToken && typeof window.fetch === "function") {
    var nativeFetch = window.fetch.bind(window);
    window.fetch = function (input, init) {
      var source = typeof input === "string" ? input : (input instanceof URL ? input.href : (input instanceof Request ? input.url : ""));
      var target;
      try { target = new URL(source, window.location.href); } catch (_) { return nativeFetch(input, init); }
      var relativeEmulatorRoute = typeof source === "string" && source.startsWith("/__berkios/emulator/");
      if (!relativeEmulatorRoute && (target.origin !== window.location.origin || !target.pathname.startsWith("/__berkios/emulator/"))) {
        return nativeFetch(input, init);
      }
      var options = Object.assign({}, init || {});
      var headers = new Headers(input instanceof Request ? input.headers : undefined);
      new Headers(options.headers || {}).forEach(function (value, key) { headers.set(key, value); });
      headers.set("X-Berkios-Emulator-Token", cfg.emulatorToken);
      options.headers = headers;
      return nativeFetch(cfg.emulatorUrl + target.pathname + target.search, options);
    };
  }

  function internals() {
    var t = window.__TAURI_INTERNALS__;
    if (!t || typeof t.invoke !== "function") throw new Error("Le pont Tauri n'est pas disponible.");
    return t;
  }
  function call(cmd, args) {
    try { return Promise.resolve(internals().invoke(cmd, args || {})); }
    catch (e) { return Promise.reject(e); }
  }
  function message(e) { return e && e.message ? e.message : String(e); }
  /** Commandes qui répondent { ok, ... } : une erreur de transport devient { ok:false, error }. */
  function result(cmd, args) {
    return call(cmd, args).catch(function (e) { return { ok: false, error: message(e) }; });
  }
  /** Commandes qui répondent un fichier ou null. */
  function fileOrNull(cmd) {
    return call(cmd).catch(function () { return null; });
  }

  /** Un dossier de projet .zip arrive en base64 : on le remet au Studio comme s'il avait été choisi avec « Ouvrir .zip ». */
  function isZipFile(f) { return !!f && (typeof f.base64 === "string" || /\.zip$/i.test(String(f.name || ""))); }
  function openZip(f, tries) {
    var input = document.getElementById("file-import-folder");
    if (!input) {
      if ((tries || 0) < 100) setTimeout(function () { openZip(f, (tries || 0) + 1); }, 100); // Studio pas encore affiché
      return;
    }
    var bin = atob(f.base64 || ""), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    var dt = new DataTransfer();
    dt.items.add(new File([bytes], String(f.name || "projet.zip"), { type: "application/zip" }));
    input.files = dt.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  /** Remet un fichier au Studio : zip → import du dossier, le reste → callbacks habituels. */
  function deliver(f) { if (isZipFile(f)) openZip(f, 0); else fire(openCallbacks, f); }

  var openCallbacks = [];
  var dirtyCallbacks = [];
  var menuCallbacks = [];
  var editorDirtyCallbacks = [];

  function fire(list, arg) {
    list.slice().forEach(function (cb) {
      try { cb(arg); } catch (e) { if (window.console) console.error(e); }
    });
  }

  // Appelés par la coque (Rust) via webview.eval().
  window.__berkiosOpen = function (file) { deliver(file); };
  window.__berkiosMenu = function (action) { fire(menuCallbacks, action); };
  window.__berkiosQueryDirty = function () {
    var dirty = false;
    dirtyCallbacks.forEach(function (cb) { try { if (cb()) dirty = true; } catch (e) { /* ignoré */ } });
    call("dirty_reply", { dirty: dirty }).catch(function () { /* fenêtre déjà fermée */ });
  };

  // BERKIOS Editor : même mécanique de confirmation avant fermeture, avec sa propre commande Rust.
  window.__berkiosEditorQueryDirty = function () {
    var dirty = false;
    editorDirtyCallbacks.forEach(function (cb) { try { if (cb()) dirty = true; } catch (e) { /* ignoré */ } });
    call("editor_dirty_reply", { dirty: dirty }).catch(function () { /* fenêtre déjà fermée */ });
  };

  var api = {
    isDesktop: true,
    platform: cfg.platform,
    version: cfg.version,
    bridgeUrl: cfg.bridgeUrl,
    bridgeToken: cfg.bridgeToken,
    saveProject: function (suggestedName, content) {
      return result("save_project", { suggestedName: String(suggestedName), content: String(content) });
    },
    openProject: function () { return fileOrNull("open_project").then(function (f) { if (isZipFile(f)) { openZip(f, 0); return null; } return f; }); },
    takeLaunchProject: function () { return fileOrNull("take_launch_project").then(function (f) { if (isZipFile(f)) { openZip(f, 0); return null; } return f; }); },
    readDataFile: function () { return result("read_data_file"); },
    readImage: function (path, base) { return result("read_image_file", { path: path, base: base || null }); },
    pickAssetsFolder: function () { return result("pick_assets_folder"); },
    writeDataFile: function (suggestedName, content, format) {
      return result("write_data_file", { suggestedName: String(suggestedName || "donnees"), content: String(content), format: String(format || "txt") });
    },
    workspaceReadFile: function (path) { return result("workspace_read_file", { path: String(path) }); },
    workspaceWriteFile: function (path, content) { return result("workspace_write_file", { path: String(path), content: String(content) }); },
    workspaceListFolder: function (path) { return result("workspace_list_folder", { path: path == null ? null : String(path) }); },
    workspaceCreateFolder: function (path) { return result("workspace_create_folder", { path: String(path) }); },
    workspaceDeleteFolder: function (path) { return result("workspace_delete_folder", { path: String(path) }); },
    authorizeExternalFolder: function () { return result("authorize_external_folder"); },
    revokeExternalFolders: function () { return result("revoke_external_folders"); },
    saveFormSqlite: function (storageKey, payload) {
      return result("sqlite_save_form", { storageKey: String(storageKey), payload: payload === undefined ? null : payload });
    },
    loadFormSqlite: function (storageKey) { return result("sqlite_load_form", { storageKey: String(storageKey) }); },
    dataCreate: function (modelId, values) { return result("data_create", { modelId: String(modelId), values: values }); },
    dataList: function (modelId) { return result("data_list", { modelId: String(modelId) }); },
    dataUpdate: function (modelId, recordId, values) {
      return result("data_update", { modelId: String(modelId), recordId: String(recordId), values: values });
    },
    dataDelete: function (modelId, recordId) {
      return result("data_delete", { modelId: String(modelId), recordId: String(recordId) });
    },
    onOpenProject: function (cb) { if (typeof cb === "function") openCallbacks.push(cb); },
    onMenu: function (cb) { if (typeof cb === "function") menuCallbacks.push(cb); },
    onQueryDirty: function (cb) { if (typeof cb === "function") dirtyCallbacks.push(cb); },
    openEditor: function () { return result("open_editor"); },
    openApplicationWindow: function (url, title, width, height) {
      return result("open_application_window", {
        url: String(url), title: String(title || "Application BERKIOS"),
        width: Number(width) || 1024, height: Number(height) || 720
      });
    },
    onEditorQueryDirty: function (cb) { if (typeof cb === "function") editorDirtyCallbacks.push(cb); },
    setTitle: function (title) { call("set_title", { title: String(title || "") }).catch(function () { /* ignoré */ }); }
  };
  Object.freeze(api);
  Object.defineProperty(window, "berkiosDesktop", { value: api, writable: false, configurable: false, enumerable: true });

  // Ctrl+O / Cmd+O : boîte « Ouvrir » native (via le pont natif Tauri).
  window.addEventListener("keydown", function (e) {
    var mod = e.ctrlKey || e.metaKey;
    if (mod && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === "o") {
      e.preventDefault();
      e.stopImmediatePropagation();
      api.openProject().then(function (file) { if (file) fire(openCallbacks, file); }); // un .zip est déjà traité par openProject
    }
  }, true);

  // Liens externes : toujours dans le navigateur du système, jamais dans la fenêtre du Studio.
  function isExternal(url) { return /^https?:\/\//i.test(String(url || "")); }
  function openExternal(url) { call("open_external", { url: String(url) }).catch(function () { /* refusé */ }); }
  window.open = function (url) { if (isExternal(url)) openExternal(url); return null; };
  document.addEventListener("click", function (e) {
    var el = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!el) return;
    var href = el.getAttribute("href") || "";
    if (isExternal(href) && !el.hasAttribute("download")) {
      e.preventDefault();
      openExternal(el.href);
    }
  }, true);
})();
