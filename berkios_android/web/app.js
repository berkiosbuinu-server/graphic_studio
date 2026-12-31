// Client BERKIOS : affiche l'état envoyé par Python (runtime.py) et lui renvoie les événements.
// Même protocole que le client de bureau (berkios_installer/client/main.dart).
"use strict";

const native = window.BerkiosAndroid || null;
const VALUED = new Set(["gamecanvas", "qrscanner", "audiorecorder", "pdfreader", "drawing", "checkbox", "switch", "radio", "slider", "dropdown", "select", "datepicker"]);
const stage = document.getElementById("stage");
const canvas = document.getElementById("canvas");
const errorBox = document.getElementById("error");

const values = {};
const nodes = new Map();
const PORTRAIT_WIDTH = 460;
const MARGIN = 10;
let step = null;
let ui = null;
let tick = 0;
let timer = null;
let queue = Promise.resolve();

const store = {
  load: () => native ? native.loadState() : localStorage.getItem("berkios.state") || "",
  save: (text) => native ? native.saveState(text) : localStorage.setItem("berkios.state", text),
};

const host = {
  speak(text, language, rate) {
    if (native) native.speak(String(text), String(language), Number(rate));
    else if (window.speechSynthesis) {
      const utterance = new SpeechSynthesisUtterance(String(text));
      utterance.lang = String(language);
      utterance.rate = Number(rate);
      speechSynthesis.cancel();
      speechSynthesis.speak(utterance);
    }
  },
};

function showError(message) {
  errorBox.textContent = message || "";
  errorBox.hidden = !message;
  fit();
}

async function start() {
  try {
    const pyodide = await loadPyodide({ indexURL: "pyodide/" });
    const read = async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Fichier absent : ${url}`);
      return new Uint8Array(await response.arrayBuffer());
    };
    const files = JSON.parse(new TextDecoder().decode(await read("files.json")));
    for (const file of files.files) {
      const target = `/berkios/${file}`;
      pyodide.FS.mkdirTree(target.slice(0, target.lastIndexOf("/")));
      pyodide.FS.writeFile(target, await read(file));
    }
    pyodide.registerJsModule("berkios_host", host);
    pyodide.runPython("import sys; sys.path[:0] = ['/berkios/engine', '/berkios/app']");
    const boot = pyodide.pyimport("boot");
    boot.start(`/berkios/${files.project}`, store.load());
    step = (event) => {
      const answer = boot.step(event ? JSON.stringify(event) : "");
      store.save(boot.snapshot());
      return JSON.parse(answer);
    };
    send(null);
  } catch (error) {
    document.getElementById("waiting").hidden = true;
    showError(`L'application n'a pas pu démarrer.\n${error && error.message || error}\nVérifiez que « Android System WebView » est à jour.`);
  }
}

function send(event) {
  queue = queue.then(() => {
    try {
      render(step(event));
    } catch (error) {
      showError(`Le moteur Python a échoué : ${error && error.message || error}`);
    }
  });
}

const emit = (id, name) => send({ id, event: name, values: { ...values } });

const number = (value, fallback = 0) => typeof value === "number" ? value : fallback;
const color = (value, fallback) => /^#?[0-9a-f]{6}$/i.test(String(value || "")) ? "#" + String(value).replace("#", "") : fallback;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, action, className = "flat") {
  const node = element("button", className, label);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function picture(source) {
  if (!String(source || "").startsWith("data:image/")) return element("div", "", "🖼");
  const image = element("img", "picture");
  image.src = source;
  return image;
}

function decorate(node, style) {
  node.style.background = color(style.background, "transparent");
  node.style.borderRadius = number(style.radius) + "px";
  node.style.color = color(style.color, "rgba(0,0,0,.87)");
  node.style.fontSize = number(style.fontSize, 14) + "px";
}

// Chaque composeur crée l'élément une fois et renvoie la fonction qui le met à jour.
const builders = {
  button(box, w) {
    const node = button("", () => emit(w.id, "click"), "fill");
    box.append(node);
    return (v) => {
      const style = v.style || {};
      node.textContent = values[v.id];
      node.style.background = color(style.background, "#2196f3");
      node.style.color = color(style.color, "#fff");
      node.style.borderRadius = style.radius != null ? number(style.radius) + "px" : "999px";
      node.style.fontSize = number(style.fontSize, 14) + "px";
    };
  },
  input(box, w) {
    const node = element("input", "field");
    node.addEventListener("input", () => { values[w.id] = node.value; });
    node.addEventListener("keydown", (e) => { if (e.key === "Enter") { node.blur(); emit(w.id, "change"); } });
    box.append(node);
    return (v) => { decorate(box, { ...v.style, background: "" }); if (node.value !== values[v.id]) node.value = values[v.id]; };
  },
  checkbox(box, w) {
    const node = element("input");
    node.type = "checkbox";
    if (w.type === "switch") node.setAttribute("role", "switch");
    const text = element("span");
    box.classList.add("check");
    box.append(node, text);
    node.addEventListener("change", () => { values[w.id] = String(node.checked); emit(w.id, "change"); });
    return (v) => { decorate(box, v.style || {}); node.checked = values[v.id] === "true"; text.textContent = v.text || ""; };
  },
  radio(box, w) {
    box.classList.add("radio", "scroll");
    return (v) => {
      decorate(box, v.style || {});
      box.replaceChildren(element("div", "", v.text || ""), ...(v.options || []).map((option) => {
        const line = element("label");
        const node = element("input");
        node.type = "radio";
        node.name = w.id;
        node.checked = values[w.id] === String(option);
        node.addEventListener("change", () => { values[w.id] = String(option); emit(w.id, "change"); });
        line.append(node, String(option));
        return line;
      }));
    };
  },
  datepicker(box, w) {
    const node = element("input", "field");
    node.type = "date";
    node.addEventListener("change", () => { values[w.id] = node.value; emit(w.id, "change"); });
    box.append(node);
    return (v) => { node.value = values[v.id]; node.title = v.text || "Date"; };
  },
  slider(box, w) {
    const node = element("input", "field");
    node.type = "range";
    node.min = 0;
    node.max = 100;
    node.addEventListener("input", () => { values[w.id] = node.value; });
    node.addEventListener("change", () => emit(w.id, "change"));
    box.append(node);
    return (v) => { node.value = Number(values[v.id]) || 0; };
  },
  dropdown(box, w) {
    const node = element("select", "field");
    node.addEventListener("change", () => { values[w.id] = node.value; emit(w.id, "change"); });
    box.append(node);
    return (v) => {
      const options = [...new Set((v.options || []).map(String))];
      node.replaceChildren(...options.map((o) => new Option(o, o)));
      node.selectedIndex = options.indexOf(values[v.id]);
    };
  },
  kpi(box) {
    box.classList.add("kpi");
    return (v) => {
      decorate(box, v.style || {});
      box.replaceChildren(element("div", "", v.text || ""), element("b", "", `${v.kpiValue ?? 0} ${v.kpiUnit ?? ""}`));
    };
  },
  table(box) {
    box.classList.add("scroll");
    return (v) => {
      decorate(box, v.style || {});
      if (!(v.header || []).length) { box.textContent = values[v.id]; return; }
      const table = element("table");
      for (const [tag, cells] of [["th", v.header], ...(v.cells || []).map((r) => ["td", r])]) {
        const row = table.insertRow();
        for (const cell of cells) row.append(element(tag, "", String(cell)));
      }
      box.replaceChildren(table);
    };
  },
  chart(box) {
    box.classList.add("chart");
    const title = element("div"), plot = element("canvas"), labels = element("div");
    box.append(title, plot, labels);
    return (v) => {
      decorate(box, v.style || {});
      title.textContent = v.text || "";
      labels.textContent = (v.chartLabels || []).join("  ·  ");
      requestAnimationFrame(() => drawChart(plot, v.chartKind || "bar", (v.chartValues || []).map((n) => number(n))));
    };
  },
  image(box) {
    return (v) => box.replaceChildren(picture(v.src || v.imageSource || values[v.id]));
  },
  panel(box) {
    return (v) => {
      decorate(box, v.style || {});
      box.classList.toggle("scroll", !!v.panelScroll);
      box.classList.toggle("panel-fixed", !v.panelScroll);
      if (!v.panelScroll) box.textContent = values[v.id];
      else {
        box.style.overflowX = v.panelScroll === "vertical" ? "hidden" : "auto";
        box.style.overflowY = v.panelScroll === "horizontal" ? "hidden" : "auto";
      }
    };
  },
  drawing(box, w) {
    box.classList.add("drawing");
    const plot = element("canvas");
    let strokes = [], stroke = null;
    const point = (e) => {
      const area = plot.getBoundingClientRect();
      return [Math.round((e.clientX - area.left) * plot.width / area.width), Math.round((e.clientY - area.top) * plot.height / area.height)];
    };
    const paint = () => {
      const context = plot.getContext("2d");
      context.clearRect(0, 0, plot.width, plot.height);
      context.lineWidth = 3;
      context.lineCap = context.lineJoin = "round";
      for (const line of stroke ? [...strokes, stroke] : strokes) {
        context.beginPath();
        line.forEach(([x, y], i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
        context.stroke();
      }
    };
    plot.addEventListener("pointerdown", (e) => { plot.setPointerCapture(e.pointerId); stroke = [point(e)]; });
    plot.addEventListener("pointermove", (e) => { if (stroke) { stroke.push(point(e)); paint(); } });
    const end = () => {
      if (!stroke) return;
      strokes = [...strokes, stroke];
      stroke = null;
      values[w.id] = JSON.stringify(strokes);
      emit(w.id, "change");
    };
    plot.addEventListener("pointerup", end);
    plot.addEventListener("pointercancel", end);
    box.append(plot, button("Effacer", () => { values[w.id] = ""; emit(w.id, "change"); }));
    return (v) => {
      if (plot.width !== v.width || plot.height !== v.height) { plot.width = v.width; plot.height = v.height; }
      strokes = values[v.id].startsWith("[") ? JSON.parse(values[v.id]) : [];
      paint();
    };
  },
  gamecanvas(box, w) {
    box.classList.add("game");
    const plot = element("canvas");
    plot.addEventListener("pointerdown", () => emit(w.id, "click"));
    box.append(plot);
    return (v) => {
      decorate(box, v.style || {});
      plot.width = v.width;
      plot.height = v.height;
      const context = plot.getContext("2d");
      for (const s of v.shapes || []) {
        context.fillStyle = color(s.color, "#000");
        context.beginPath();
        if (s.type === "circle") { context.arc(number(s.x), number(s.y), number(s.r), 0, 2 * Math.PI); context.fill(); }
        else if (s.type === "text") { context.font = "16px Roboto, sans-serif"; context.textBaseline = "top"; context.fillText(String(s.text || ""), number(s.x), number(s.y)); }
        else context.fillRect(number(s.x), number(s.y), number(s.w), number(s.h));
      }
    };
  },
  label(box) {
    box.classList.add("label");
    return (v) => {
      const style = v.style || {};
      decorate(box, style);
      box.style.fontWeight = style.fontWeight || "normal";
      box.style.justifyContent = { center: "center", right: "flex-end" }[style.align] || "flex-start";
      box.style.textAlign = style.align || "left";
      box.textContent = values[v.id];
    };
  },
};
builders.switch = builders.checkbox;
builders.select = builders.dropdown;
builders.datatable = builders.table;

function drawChart(plot, kind, data) {
  plot.width = plot.clientWidth;
  plot.height = plot.clientHeight;
  const top = Math.max(0, ...data);
  if (!top) return;
  const context = plot.getContext("2d"), { width, height } = plot, step = width / data.length;
  const total = data.reduce((sum, v) => sum + Math.max(0, v), 0);
  const y = (i) => height * (1 - Math.max(0, data[i]) / top);
  let angle = -Math.PI / 2;
  context.fillStyle = context.strokeStyle = "#2196f3";
  context.lineWidth = 3;
  data.forEach((v, i) => {
    context.beginPath();
    if (kind === "pie") {
      const sweep = Math.max(0, v) / total * 2 * Math.PI;
      context.fillStyle = `hsl(${i * 67 % 360} 70% 50%)`;
      context.moveTo(width / 2, height / 2);
      context.arc(width / 2, height / 2, Math.min(width, height) / 2, angle, angle + sweep);
      context.fill();
      angle += sweep;
    } else if (kind === "line") {
      context.arc(step * (i + .5), y(i), 4, 0, 2 * Math.PI);
      context.fill();
      if (i) { context.beginPath(); context.moveTo(step * (i - .5), y(i - 1)); context.lineTo(step * (i + .5), y(i)); context.stroke(); }
    } else context.fillRect(step * i + 4, y(i), step - 8, height - y(i));
  });
}

function place(box, x, y, width, height, k = 1) {
  box.style.left = x + "px";
  box.style.top = y + "px";
  box.style.width = width + "px";
  box.style.height = height + "px";
  box.style.transform = k === 1 ? "" : `scale(${k})`;
}

// Un écran conçu en largeur est réorganisé (layout.js) quand le téléphone est tenu en portrait.
// « screen » et non la fenêtre : l'ouverture du clavier ne doit pas changer la disposition.
// En portrait, un texte sans fond n'occupe que sa propre largeur : un bandeau tient alors sur une ligne.
const ruler = document.createElement("canvas").getContext("2d");
function textWidth(w) {
  const style = w.style || {}, width = number(w.width);
  if (w.type !== "label" || (style.background && style.background !== "transparent") || !values[w.id]) return width;
  ruler.font = `${style.fontWeight || "normal"} ${number(style.fontSize, 14)}px Roboto, sans-serif`;
  return Math.min(width, Math.ceil(Math.max(...values[w.id].split("\n").map((line) => ruler.measureText(line).width))) + 16);
}

function fit() {
  if (!ui) return;
  let width = number(ui.canvas.width, 800), height = number(ui.canvas.height, 600);
  const top = ui.widgets.filter((w) => !w.parent && nodes.has(w.id));
  const narrow = width > height && screen.height > screen.width;
  let positions, scale;
  if (narrow) {
    const flow = BerkiosLayout.portrait(top.map((w) => ({ id: w.id, type: w.type, x: number(w.x), y: number(w.y), w: textWidth(w), h: number(w.height) })), PORTRAIT_WIDTH);
    positions = new Map(flow.items.map((i) => [i.id, i]));
    width = PORTRAIT_WIDTH + 2 * MARGIN;
    height = flow.height + 2 * MARGIN;
    scale = stage.clientWidth / width;
  } else {
    positions = new Map(top.map((w) => [w.id, { x: number(w.x), y: number(w.y), w: number(w.width), h: number(w.height), k: 1 }]));
    scale = Math.min(stage.clientWidth / width, stage.clientHeight / height);
  }
  const edge = narrow ? MARGIN : 0;
  for (const [id, p] of positions) place(nodes.get(id).box, p.x + edge, p.y + edge, p.w, p.h, p.k);
  // Un texte qui passe à la ligne dans une zone rétrécie est réduit jusqu'à tenir.
  for (const w of top) {
    if (w.type !== "label") continue;
    const { box } = nodes.get(w.id);
    let size = number(w.style?.fontSize, 14);
    box.style.fontSize = size + "px";
    while (narrow && size > 10 && box.scrollHeight > box.clientHeight) box.style.fontSize = --size + "px";
  }
  stage.style.overflowY = narrow ? "auto" : "hidden";
  canvas.style.width = width + "px";
  canvas.style.height = height + "px";
  canvas.style.left = (stage.clientWidth - width * scale) / 2 + "px";
  canvas.style.top = Math.max(0, (stage.clientHeight - height * scale) / 2) + "px";
  canvas.style.transform = `scale(${scale})`;
}

function render(state) {
  if (state.fatal) { showError(state.fatal); return; }
  ui = state;
  document.getElementById("waiting").hidden = true;
  document.title = state.title;
  document.body.style.background = color(state.canvas.background, "#fff");
  for (const key of Object.keys(values)) delete values[key];
  const byId = new Map(state.widgets.map((w) => [w.id, w]));
  for (const w of state.widgets) values[w.id] = String((VALUED.has(w.type) ? w.value : w.text) ?? "");
  for (const [id, entry] of nodes) {
    if (byId.get(id)?.type !== entry.type) { entry.box.remove(); nodes.delete(id); }
  }
  // Les panneaux d'abord : leurs enfants s'y placent.
  for (const w of state.widgets) {
    if (!nodes.has(w.id)) {
      const box = element("div", "w");
      box.dataset.id = w.id;
      box.dataset.name = w.name || "";
      nodes.set(w.id, { type: w.type, box, update: (builders[w.type] || builders.label)(box, w) });
    }
  }
  for (const w of state.widgets) {
    const { box, update } = nodes.get(w.id);
    const parent = w.parent ? byId.get(w.parent) : null;
    const target = parent ? nodes.get(parent.id).box : canvas;
    if (parent) place(box, number(w.x) - number(parent.x), number(w.y) - number(parent.y), number(w.width), number(w.height));
    update(w);
    target.append(box);  // l'ordre du projet fixe la superposition
  }
  if ((state.tick || 0) !== tick) {
    tick = state.tick || 0;
    clearInterval(timer);
    timer = tick ? setInterval(() => ui.widgets.filter((w) => w.type === "gamecanvas").forEach((w) => emit(w.id, "tick")), tick) : null;
  }
  showError(state.error);
}

addEventListener("resize", fit);
addEventListener("keydown", (e) => {
  const game = ui?.widgets.find((w) => w.type === "gamecanvas");
  if (game && !e.repeat) { values[game.id] = e.key; emit(game.id, "key"); }
});
start();
