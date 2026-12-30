import test from "node:test";
import assert from "node:assert/strict";
import { ICON_MAX_CHARS, iconKindOf, iconMimeFor, isValidIconDataUrl } from "../src/model/icon.ts";

test("isValidIconDataUrl accepte les images en base64 et refuse le reste", () => {
  assert.equal(isValidIconDataUrl("data:image/png;base64,iVBORw0KGgo="), true);
  assert.equal(isValidIconDataUrl("data:image/x-icon;base64,AAABAAEA"), true);
  assert.equal(isValidIconDataUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="), true);
  assert.equal(isValidIconDataUrl("data:text/html;base64,PHNjcmlwdD4="), false);
  assert.equal(isValidIconDataUrl("data:image/png;base64,"), false);
  assert.equal(isValidIconDataUrl("https://exemple.org/icone.png"), false);
  assert.equal(isValidIconDataUrl("javascript:alert(1)"), false);
  assert.equal(isValidIconDataUrl(42), false);
});

test("isValidIconDataUrl refuse une icône trop volumineuse", () => {
  assert.equal(isValidIconDataUrl("data:image/png;base64," + "A".repeat(ICON_MAX_CHARS)), false);
});

test("iconKindOf reconnaît png, ico et svg par type MIME ou extension", () => {
  assert.equal(iconKindOf("logo.png", ""), "raster");
  assert.equal(iconKindOf("photo.JPG", "image/jpeg"), "raster");
  assert.equal(iconKindOf("app.ico", ""), "ico");
  assert.equal(iconKindOf("x", "image/vnd.microsoft.icon"), "ico");
  assert.equal(iconKindOf("vector.svg", ""), "svg");
  assert.equal(iconKindOf("notes.txt", "text/plain"), null);
  assert.equal(iconKindOf("archive.zip", ""), null);
  assert.equal(iconMimeFor("ico"), "image/x-icon");
  assert.equal(iconMimeFor("svg"), "image/svg+xml");
});


import { BERKIOS_ICONS, findBerkiosIcon } from "../src/model/icon-library.ts";

test("la bibliothèque BERKIOS contient des icônes nommées, catégorisées et sans doublons", () => {
  assert.ok(BERKIOS_ICONS.length >= 90);
  assert.equal(new Set(BERKIOS_ICONS.map((icon) => icon.name)).size, BERKIOS_ICONS.length);
  assert.ok(BERKIOS_ICONS.every((icon) => icon.glyph && icon.label && icon.category));
  assert.equal(findBerkiosIcon("home")?.glyph, "⌂");
});

import { BERKIOS_ICON_CATALOG } from "../src/model/berkios-icon-catalog.ts";
import { ALL_BERKIOS_ICONS } from "../src/model/icon-library.ts";

test("le catalogue central Berkios Icons utilise les familles et ressources officielles", () => {
  assert.ok(BERKIOS_ICON_CATALOG.length >= 95);
  assert.ok(BERKIOS_ICON_CATALOG.some((icon) => icon.family === "berkios" && icon.id === "berkios:home"));
  assert.ok(BERKIOS_ICON_CATALOG.every((icon) => icon.id && icon.libraryId && icon.license));
  assert.ok(BERKIOS_ICON_CATALOG.every((icon) => icon.family !== "material" && icon.family !== "cupertino" ||
    (Number.isInteger(icon.unicodeCodepoint) && icon.unicodeCodepoint! > 0 && icon.unicodeCodepoint! <= 0x10ffff &&
     typeof icon.glyphName === "string" && typeof icon.fontFamily === "string")));
  assert.ok(ALL_BERKIOS_ICONS.length === BERKIOS_ICON_CATALOG.length);
});


import { IconLibraryRegistry, validateIconLibraryManifest } from "../src/model/icon-registry.ts";
import { describeIconRender } from "../src/model/icon-renderer.ts";
import type { IconLibraryManifest, IconRecord } from "../src/model/icon-types.ts";

test("le registre accepte une bibliothèque versionnée et recherche ses icônes", () => {
  const registry = new IconLibraryRegistry();
  const manifest: IconLibraryManifest = { id: "org.berkios.icons.demo", name: "Démo", version: "1.0.0", type: "icon-library", format: "font", fontFamily: "DemoIcons", license: "MIT", dependencies: [] };
  const icons: IconRecord[] = [
    { name: "home", label: "Accueil", category: "Navigation", libraryId: manifest.id, family: "custom", glyphName: "home" },
    { name: "search", label: "Rechercher", category: "Actions", libraryId: manifest.id, family: "custom", glyphName: "search" },
  ];
  assert.equal(validateIconLibraryManifest(manifest), true);
  registry.register(manifest, icons);
  assert.equal(registry.listLibraries().length, 1);
  assert.equal(registry.search("accueil")[0]?.name, "home");
  assert.equal(registry.find(manifest.id, "search")?.name, "search");
});

test("le registre refuse les identifiants incohérents et les codepoints invalides", () => {
  const registry = new IconLibraryRegistry();
  const manifest: IconLibraryManifest = { id: "org.berkios.icons.demo", name: "Démo", version: "1.0.0", type: "icon-library", format: "font", license: "MIT" };
  assert.throws(() => registry.register(manifest, [{ name: "x", label: "X", category: "Test", libraryId: "autre", family: "custom" }]));
  assert.throws(() => registry.register(manifest, [{ name: "x", label: "X", category: "Test", libraryId: manifest.id, family: "custom", unicodeCodepoint: 99999999 }]));
  assert.equal(validateIconLibraryManifest({ ...manifest, version: "latest" }), false);
});

test("le rendu ne traite pas les codes ordinaux du catalogue comme des codepoints Unicode", () => {
  const icon: IconRecord = { name: "HOME", label: "Accueil", category: "Material", libraryId: "org.berkios.icons.material", family: "material", glyphName: "HOME" };
  const preview = describeIconRender(icon);
  assert.equal(preview.mode, "placeholder");
  assert.match(preview.accessibleLabel, /police d’icônes à installer/);
  const realFont = describeIconRender({ ...icon, unicodeCodepoint: 0xe88a }, new Set(["BerkiosMaterialIcons"]));
  assert.equal(realFont.mode, "font");
  assert.equal(realFont.codepoint, 0xe88a);
});

import { resolveCupertinoCodepoint } from "../src/model/cupertino-map.ts";

test("la résolution Cupertino utilise uniquement des codepoints privés Unicode vérifiés", () => {
  const officialMap = { airplane: 0xf4d4, heart_fill: 0xf498 };
  assert.equal(resolveCupertinoCodepoint("AIRPLANE", officialMap), 0xf4d4);
  assert.equal(resolveCupertinoCodepoint("cupertino:heart_fill", officialMap), 0xf498);
  assert.equal(resolveCupertinoCodepoint("missing", officialMap), undefined);
  assert.equal(resolveCupertinoCodepoint("airplane", { airplane: 131072 }), undefined);
  assert.equal(resolveCupertinoCodepoint("airplane", { airplane: 0x41 }), undefined);
});

import { validateIconLibraryCatalog, validateRemoteLibrary } from "../src/model/icon-catalog.ts";
import { IconLibraryManager, MemoryIconLibraryStore, type FetchLike } from "../src/model/icon-library-manager.ts";
import type { RemoteIconLibrary } from "../src/model/icon-catalog.ts";

const demoRemoteLibrary: RemoteIconLibrary = {
  id: "org.berkios.icons.demo", name: "Démo", version: "1.0.0", type: "icon-library",
  format: "font", fontFamily: "DemoIcons", license: "MIT", description: "Collection de démonstration",
  downloadUrl: "https://cdn.example.org/demo/1.0.0", assets: [
    { path: "fonts/demo.woff2", url: "https://cdn.example.org/demo/1.0.0/demo.woff2", sizeBytes: 4 },
  ], iconCount: 12, tags: ["demo"],
};

test("le catalogue de bibliothèques valide les URL HTTPS, manifestes et chemins", () => {
  assert.equal(validateRemoteLibrary(demoRemoteLibrary), true);
  assert.equal(validateIconLibraryCatalog({ schemaVersion: 1, libraries: [demoRemoteLibrary] }), true);
  assert.equal(validateIconLibraryCatalog({ schemaVersion: 1, libraries: [demoRemoteLibrary, demoRemoteLibrary] }), false);
  assert.equal(validateRemoteLibrary({ ...demoRemoteLibrary, downloadUrl: "http://example.org/demo" }), false);
  assert.equal(validateRemoteLibrary({ ...demoRemoteLibrary, assets: [{ path: "../secret", url: "https://example.org/a" }] }), false);
});

test("le gestionnaire installe, met à jour et désinstalle une bibliothèque sans toucher au compilateur", async () => {
  const store = new MemoryIconLibraryStore();
  const fetcher: FetchLike = async (url) => {
    if (url.endsWith("catalog.json")) return new Response(JSON.stringify({ schemaVersion: 1, libraries: [demoRemoteLibrary] }), { status: 200, headers: { "content-type": "application/json" } });
    return new Response(new Uint8Array([1, 2, 3, 4]), { status: 200, headers: { "content-type": "font/woff2" } });
  };
  const manager = new IconLibraryManager(store, fetcher);
  assert.equal((await manager.fetchCatalog("https://catalog.example.org/catalog.json")).libraries.length, 1);
  const installed = await manager.install(demoRemoteLibrary);
  assert.equal(installed.assets[0]?.content.byteLength, 4);
  assert.equal((await manager.listInstalled()).length, 1);
  const updated = await manager.update({ ...demoRemoteLibrary, version: "1.0.1" });
  assert.equal(updated.manifest.version, "1.0.1");
  await manager.uninstall(demoRemoteLibrary.id);
  assert.equal((await manager.listInstalled()).length, 0);
});

test("le gestionnaire ne remplace pas la bibliothèque installée si un téléchargement échoue", async () => {
  const store = new MemoryIconLibraryStore();
  let fail = false;
  const fetcher: FetchLike = async () => fail
    ? new Response("erreur", { status: 503 })
    : new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 });
  const manager = new IconLibraryManager(store, fetcher);
  await manager.install(demoRemoteLibrary);
  fail = true;
  await assert.rejects(() => manager.update({ ...demoRemoteLibrary, version: "1.0.1" }), /Téléchargement impossible/);
  assert.equal((await manager.getInstalled(demoRemoteLibrary.id))?.manifest.version, "1.0.0");
});
