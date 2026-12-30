import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyProject, parseProject, serializeProject, isWidgetImageSource, WIDGET_TYPES, defaultStyle, defaultSize, createWidget } from "../src/model/project.ts";

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

function projectWith(widget: Record<string, unknown>) {
  const p = createEmptyProject("standalone");
  const raw = JSON.parse(serializeProject(p));
  raw.interfaces[0].widgets = [{ id: "img1", name: "logo", text: "", x: 10, y: 10, width: 200, height: 120, visible: true, locked: false, style: defaultStyle("image"), ...widget }];
  return parseProject(raw);
}

test("« image » est un type de composant avec un cadre par défaut sans bordure ni fond", () => {
  assert.ok((WIDGET_TYPES as readonly string[]).includes("image"));
  const st = defaultStyle("image");
  assert.equal(st.borderWidth, 0); assert.equal(st.background, "transparent");
  assert.ok(defaultSize("image").width > 0);
});

test("seules les images raster intégrées sont acceptées (pas de SVG, pas d'URL, pas de script)", () => {
  assert.equal(isWidgetImageSource(PNG), true);
  assert.equal(isWidgetImageSource("data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4="), false);
  assert.equal(isWidgetImageSource("https://exemple.com/a.png"), false);
  assert.equal(isWidgetImageSource("data:image/png;base64,AAAA\"onerror=alert(1)"), false);
  assert.equal(isWidgetImageSource("data:text/html;base64,PGI+"), false);
});

test("l'image, son texte alternatif et son ajustement survivent à l'enregistrement", () => {
  const r = projectWith({ type: "image", imageSrc: PNG, imageAlt: "  Logo   de la   boutique ", imageFit: "cover" });
  assert.equal(r.ok, true);
  if (r.ok) {
    const w = r.project.interfaces[0].widgets[0];
    assert.equal(w.type, "image"); assert.equal(w.imageSrc, PNG); assert.equal(w.imageAlt, "Logo de la boutique"); assert.equal(w.imageFit, "cover");
  }
});

test("une image invalide ou un ajustement inconnu est écarté sans refuser le projet", () => {
  const r = projectWith({ type: "image", imageSrc: "data:image/svg+xml;base64,PHN2Zz4=", imageFit: "zoom" });
  assert.equal(r.ok, true);
  if (r.ok) { const w = r.project.interfaces[0].widgets[0]; assert.equal(w.imageSrc, undefined); assert.equal(w.imageFit, undefined); }
});

test("les champs image ne sont conservés que sur un composant image", () => {
  const r = projectWith({ type: "label", imageSrc: PNG, imageAlt: "x" });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.project.interfaces[0].widgets[0].imageSrc, undefined);
});

test("createWidget : un nouveau composant image est vide, visible et prêt à recevoir un fichier", () => {
  const w = createWidget("image", [], { width: 800, height: 600 });
  assert.equal(w.type, "image"); assert.equal(w.imageSrc, undefined); assert.equal(w.visible, true);
  assert.match(w.name, /^image/);
});
