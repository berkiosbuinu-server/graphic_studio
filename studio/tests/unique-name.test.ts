import test from "node:test";
import assert from "node:assert/strict";
import { uniqueName, uniqueNameAmong, parseProject, createStarterProject, serializeProject } from "../src/model/project.ts";

// uniqueNameAmong avec `resume` doit donner EXACTEMENT les mêmes noms que l'ancienne méthode (un ensemble reconstruit à chaque appel).
test("uniqueNameAmong + resume == uniqueName, sur des suites de noms mélangées", () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const bases = ["Bouton_1", "Bouton", "Bouton_10", "Bouton_3", "Champ_1", "Champ_2", "Texte", "Texte_7", "A_B_2"];
  for (let round = 0; round < 40; round++) {
    const reference: any[] = [], taken = new Set<string>(), resume = new Map<string, [number, number]>();
    for (let i = 0; i < 120; i++) {
      const base = bases[Math.floor(rnd() * bases.length)];
      const expected = uniqueName(base, reference);
      const got = uniqueNameAmong(base, taken, resume);
      assert.equal(got, expected, `tour ${round}, appel ${i}, base ${base}`);
      reference.push({ id: String(i), name: expected }); taken.add(got);
    }
  }
});

test("ouvrir un projet de 5000 composants de même nom est rapide (linéaire)", () => {
  const p: any = createStarterProject("standalone");
  const base = p.widgets[0];
  p.widgets = Array.from({ length: 5000 }, (_, k) => ({ ...structuredClone(base), id: `w${k}`, name: "Bouton_1" }));
  p.interfaces[0].widgets = p.widgets;
  const t = performance.now();
  const r: any = parseProject(JSON.parse(serializeProject(p)));
  const ms = performance.now() - t;
  assert.ok(r.ok, r.error);
  assert.equal(new Set(r.project.widgets.map((w: any) => w.name)).size, 5000);
  assert.ok(ms < 3000, `${ms.toFixed(0)} ms`);
});
