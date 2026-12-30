import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/style.css", import.meta.url), "utf8");

test("le bouton de thème applique un état clair/sombre à la scène d’aperçu", () => {
  assert.match(source, /isThemeToggleComponent\(button\)/);
  assert.match(source, /classList\.toggle\("runtime-theme-dark", mode === "preview" && dark\)/);
  assert.match(css, /#canvas\.runtime-theme-dark/);
});

test("les composants de verrouillage désactivent les contrôles de saisie", () => {
  assert.match(source, /layout\.bouton\.verrouillage\.deverrouillage/);
  assert.match(source, /classList\.toggle\("runtime-inputs-locked", locked\)/);
  assert.match(source, /control\.disabled = locked/);
});

test("la copie rapide utilise le presse-papiers avec une solution de repli", () => {
  assert.match(source, /navigator\.clipboard\?\.writeText/);
  assert.match(source, /document\.execCommand\("copy"\)/);
  assert.match(source, /Données copiées dans le presse-papiers/);
});

test("le partage de rapport utilise Web Share ou un e-mail de repli", () => {
  assert.match(source, /navigator\.share\(\{ title:/);
  assert.match(source, /mailto:\?subject=/);
  assert.match(source, /layout\.bouton\.partage\.rapport/);
});
