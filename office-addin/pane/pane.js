/* Volet Excel BERKIOS — JavaScript ES5 volontairement (Excel 2016 = Internet Explorer 11).
   Aucune syntaxe moderne : pas de let/const, de fonctions fléchées, de fetch ni de Promise native.
   Connexion : appairage automatique (code affiché ici, confirmé dans le Studio) ; saisie manuelle du jeton en secours. */
(function () {
  "use strict";
  var TOKEN_KEY = "berkios.pane.token";
  var token = "";
  var running = false;
  var started = false;
  var pairId = "";
  var done = 0;

  function el(id) { return document.getElementById(id); }
  function show(id, visible) { el(id).style.display = visible ? "block" : "none"; }
  function setStatus(text, kind) {
    var s = el("status");
    s.className = "status " + (kind || "warn");
    s.innerHTML = "";
    s.appendChild(document.createTextNode(text));
  }
  function setInfo(text) { var i = el("info"); i.innerHTML = ""; i.appendChild(document.createTextNode(text)); }
  function lsGet(k) { try { return window.localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* ignoré */ } }
  function errorText(err) {
    if (!err) { return "Erreur inconnue."; }
    if (err.message) { return String(err.message); }
    return String(err);
  }
  function queryParam(name) {
    var m = new RegExp("[?&]" + name + "=([^&#]*)").exec(window.location.search || "");
    if (!m) { return ""; }
    try { return decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (e) { return ""; }
  }
  function stripKeyFromUrl() {
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch (e) { /* ignoré */ }
  }
  function formatCode(code) { return String(code).slice(0, 3) + " " + String(code).slice(3); }

  function request(method, url, body, timeoutMs, withToken, cb) {
    var x = new XMLHttpRequest();
    x.open(method, url + (url.indexOf("?") < 0 ? "?" : "&") + "t=" + new Date().getTime(), true);
    x.setRequestHeader("X-Berkios-Pane", "1");
    if (withToken && token) { x.setRequestHeader("Authorization", "Bearer " + token); }
    if (body) { x.setRequestHeader("Content-Type", "application/json"); }
    x.timeout = timeoutMs;
    x.onload = function () {
      var data = null;
      try { data = JSON.parse(x.responseText); } catch (e) { data = null; }
      cb(null, x.status, data);
    };
    x.onerror = function () { cb("network", 0, null); };
    x.ontimeout = function () { cb("timeout", 0, null); };
    x.send(body ? JSON.stringify(body) : null);
  }

  function sendResult(job, ok, payload, next) {
    var msg = { id: job.id, ok: ok };
    if (ok) { msg.results = payload; } else { msg.error = payload; }
    request("POST", "/api/pane/result", msg, 15000, true, function () { next(); });
  }

  function execute(job, next) {
    var ops = job.ops || [];
    var results = [];
    if (typeof Excel === "undefined" || !Excel.run) {
      sendResult(job, false, "Office.js Excel est indisponible dans ce volet.", next);
      return;
    }
    try {
      Excel.run(function (ctx) {
        var reads = [];
        var i, op, sheet, range;
        for (i = 0; i < ops.length; i++) {
          op = ops[i];
          sheet = op.sheet ? ctx.workbook.worksheets.getItem(op.sheet) : ctx.workbook.worksheets.getActiveWorksheet();
          range = sheet.getRange(op.address);
          if (op.op === "write") {
            range.values = op.values;
            results[i] = { ok: true };
          } else {
            range.load("values,address");
            reads.push({ index: i, range: range });
          }
        }
        return ctx.sync().then(function () {
          var j;
          for (j = 0; j < reads.length; j++) {
            results[reads[j].index] = { address: reads[j].range.address, values: reads[j].range.values };
          }
        });
      }).then(function () {
        done++;
        setInfo(done + " opération(s) traitée(s) pour le Studio.");
        sendResult(job, true, results, next);
      }, function (err) {
        sendResult(job, false, errorText(err), next);
      });
    } catch (e) {
      sendResult(job, false, errorText(e), next);
    }
  }

  function poll() {
    if (!running) { return; }
    request("GET", "/api/pane/poll", null, 30000, true, function (err, status, data) {
      if (!running) { return; }
      if (err === "timeout") { poll(); return; }
      if (err) {
        setStatus("Bridge injoignable. Nouvel essai…", "err");
        window.setTimeout(poll, 2000);
        return;
      }
      if (status === 401) {
        running = false;
        lsSet(TOKEN_KEY, "");
        token = "";
        startPairing();
        return;
      }
      if (status !== 200) { window.setTimeout(poll, 2000); return; }
      setStatus("Connecté au Bridge. En attente du Studio…", "ok");
      if (data && data.job) { execute(data.job, poll); } else { poll(); }
    });
  }

  function startRun() {
    show("pair", false); show("retry", false); show("login", false);
    setStatus("Connexion au Bridge…", "warn");
    if (!running) { running = true; poll(); }
  }

  // ----- appairage automatique -----
  function pollPairing() {
    if (!pairId) { return; }
    request("GET", "/api/pane/pair/status?id=" + pairId, null, 8000, false, function (err, status, data) {
      if (!pairId) { return; }
      if (err) { window.setTimeout(pollPairing, 2000); return; }
      if (status === 200 && data) {
        if (data.state === "approved" && data.token) {
          token = data.token; lsSet(TOKEN_KEY, token); pairId = "";
          startRun();
          return;
        }
        if (data.state === "denied") {
          pairId = ""; show("pair", false);
          setStatus("Connexion refusée dans le Studio.", "err"); show("retry", true);
          return;
        }
        if (data.state === "pending") { window.setTimeout(pollPairing, 1500); return; }
      }
      pairId = ""; show("pair", false);
      setStatus("La demande d'autorisation a expiré.", "warn"); show("retry", true);
    });
  }

  function startPairing() {
    show("retry", false); show("pair", false);
    setStatus("Demande d'autorisation au Studio…", "warn");
    request("POST", "/api/pane/pair/request", null, 8000, false, function (err, status, data) {
      if (err || status !== 200 || !data) {
        setStatus(status === 429 ? "Trop de demandes : patientez une minute puis réessayez." : "Bridge injoignable. Lancez BERKIOS GRAPHIC Studio.", "err");
        show("retry", true);
        return;
      }
      pairId = data.id;
      el("code").innerHTML = "";
      el("code").appendChild(document.createTextNode(formatCode(data.code)));
      show("pair", true);
      setStatus("Autorisez ce volet dans le Studio (ouvert).", "warn");
      pollPairing();
    });
  }

  // ----- saisie manuelle (secours) -----
  function connectManual() {
    var value = el("token").value.replace(/^\s+|\s+$/g, "");
    if (!value) { setStatus("Collez le jeton du Bridge.", "warn"); return; }
    token = value;
    setStatus("Connexion…", "warn");
    request("GET", "/api/pane/ping", null, 8000, true, function (err, status) {
      if (err) { setStatus("Bridge injoignable. Lancez BERKIOS GRAPHIC Studio.", "err"); return; }
      if (status !== 200) { setStatus("Jeton incorrect.", "err"); return; }
      lsSet(TOKEN_KEY, token);
      pairId = "";
      startRun();
    });
  }

  function init() {
    if (started) { return; }
    started = true;
    el("connect").onclick = connectManual;
    el("retry").onclick = function () { startPairing(); };
    el("manual").onclick = function () { show("login", true); return false; };
    el("token").onkeydown = function (e) { e = e || window.event; if (e.keyCode === 13) { connectManual(); } };
    // Installation automatique : le manifeste porte une clé propre à cette installation (?k=...).
    // Elle est essayée en premier ; en cas d'échec on retombe sur le jeton mémorisé puis sur l'appairage.
    var urlKey = queryParam("k");
    if (/^[0-9a-f]{64}$/.test(urlKey)) {
      token = urlKey;
      request("GET", "/api/pane/ping", null, 8000, true, function (err, status) {
        if (!err && status === 200) { lsSet(TOKEN_KEY, urlKey); stripKeyFromUrl(); startRun(); return; }
        token = lsGet(TOKEN_KEY);
        if (!token) { startPairing(); return; }
        request("GET", "/api/pane/ping", null, 8000, true, function (err2, status2) {
          if (err2) { setStatus("Bridge injoignable. Lancez BERKIOS GRAPHIC Studio.", "err"); show("retry", true); return; }
          if (status2 === 200) { startRun(); } else { token = ""; lsSet(TOKEN_KEY, ""); startPairing(); }
        });
      });
      return;
    }
    token = lsGet(TOKEN_KEY);
    if (!token) { startPairing(); return; }
    request("GET", "/api/pane/ping", null, 8000, true, function (err, status) {
      if (err) { setStatus("Bridge injoignable. Lancez BERKIOS GRAPHIC Studio.", "err"); show("retry", true); return; }
      if (status === 200) { startRun(); } else { token = ""; lsSet(TOKEN_KEY, ""); startPairing(); }
    });
  }

  if (window.Office) {
    window.Office.initialize = function () { init(); };
  }
  window.setTimeout(function () {
    if (!started) {
      setStatus(window.BERKIOS_OFFICE_SOURCE === "none"
        ? "Office.js est introuvable : pas de copie locale et pas d'Internet. Lancez une fois « node scripts/vendor-office-js.mjs » (avec Internet) pour l'installer en local, ou utilisez le mode « Fichier direct » du Studio, qui n'a besoin ni d'Excel ni d'Internet."
        : "Office.js n'a pas démarré. Vérifiez que ce volet est ouvert dans Excel.", "err");
    }
  }, 6000);
})();
