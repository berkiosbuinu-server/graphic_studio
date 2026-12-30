import test from "node:test";
import assert from "node:assert/strict";
import { formatCell, interpolateTemplate, interpolateUrlTemplate, normalizeApiRows } from "../src/model/data-binding.ts";

test("normalise les tableaux JSON et les enveloppes courantes", () => {
  assert.deepEqual(normalizeApiRows([{id:1},{id:2}]), [{id:1},{id:2}]);
  assert.deepEqual(normalizeApiRows({data:[{name:"Ada"}]}), [{name:"Ada"}]);
  assert.deepEqual(normalizeApiRows({id:1}), [{id:1}]);
  assert.deepEqual(normalizeApiRows("texte"), []);
});

test("remplace les variables de formulaire en échappant le contenu", () => {
  const output = interpolateTemplate('{"name":"{{client_name}}","active":"{{active}}"}', {
    client_name: 'A"da', active: true
  });
  assert.deepEqual(JSON.parse(output), { name: 'A"da', active: "true" });
});

test("signale un champ manquant dans un modèle", () => {
  assert.throws(() => interpolateTemplate('{"id":"{{customer_id}}"}', {}), /customer_id/);
});

test("formate les cellules et objets JSON", () => {
  assert.equal(formatCell(null), "");
  assert.equal(formatCell(42), "42");
  assert.equal(formatCell({ok:true}), '{"ok":true}');
});

test("encode les variables intégrées dans une URL", () => {
  assert.equal(interpolateUrlTemplate("https://api.example.test/clients/{{client_id}}", {client_id:"A B/1"}), "https://api.example.test/clients/A%20B%2F1");
});


test("formate les pièces jointes dans les tableaux sans exposer les données base64", () => {
  const attachments = JSON.stringify([{ name: "contrat.pdf", type: "application/pdf", size: 12, dataUrl: "data:application/pdf;base64,QUJD" }]);
  assert.equal(formatCell(attachments), "1 pièce(s) jointe(s) : contrat.pdf");
});
