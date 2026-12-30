import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_DESIGN_THEME, normalizeDesignTheme, designThemeCssVariables } from "../src/model/design-tokens.ts";

test("thème absent : valeurs par défaut compatibles", () => {
  const theme = normalizeDesignTheme(undefined);
  assert.equal(theme.name, "Océan");
  assert.equal(theme.mode, "auto");
  assert.equal(theme.color.primary, "#2563eb");
});
test("normalisation des couleurs courtes et rejet des valeurs invalides", () => {
  const theme = normalizeDesignTheme({ name: "Test", mode: "dark", color: { primary: "#abc", danger: "url(javascript:alert(1))" } });
  assert.equal(theme.color.primary, "#aabbcc");
  assert.equal(theme.color.danger, DEFAULT_DESIGN_THEME.color.danger);
  assert.equal(theme.mode, "dark");
});
test("variables CSS : clés camelCase converties en kebab-case", () => {
  const css = designThemeCssVariables(DEFAULT_DESIGN_THEME);
  assert.match(css, /--bk-on-primary:#ffffff/);
  assert.match(css, /--bk-focus-ring:#2563eb/);
});

test("normalise la typographie, l'espacement et les états avec des limites sûres", () => {
  const theme = normalizeDesignTheme({ typography: { fontFamily: "Inter", baseSize: 100, lineHeight: 1.6 }, spacing: { unit: 6, radius: -4, controlHeight: 48 }, states: { hover: "#abc", disabledOpacity: 5, focusWidth: 3 } });
  assert.equal(theme.typography.fontFamily, "Inter");
  assert.equal(theme.typography.baseSize, 32);
  assert.equal(theme.typography.lineHeight, 1.6);
  assert.equal(theme.spacing.unit, 6);
  assert.equal(theme.spacing.radius, 0);
  assert.equal(theme.spacing.controlHeight, 48);
  assert.equal(theme.states.hover, "#aabbcc");
  assert.equal(theme.states.disabledOpacity, 0.9);
  assert.equal(theme.states.focusWidth, 3);
});
test("variables CSS incluent la typographie et les états", () => {
  const css = designThemeCssVariables(DEFAULT_DESIGN_THEME);
  assert.match(css, /--bk-font-family:Roboto/);
  assert.match(css, /--bk-radius:10px/);
  assert.match(css, /--bk-disabled-opacity:0.55/);
});
