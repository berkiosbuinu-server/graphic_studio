import test from "node:test";
import assert from "node:assert/strict";
import { describeScan, formatDuration, gs1ChecksumOk, parseKeyValues, photoFileName, pushHistory, voiceNoteKey } from "../src/model/capture.ts";

test("clé de contrôle GS1 (EAN-13, EAN-8, UPC-A)", () => {
  assert.equal(gs1ChecksumOk("4006381333931"), true);
  assert.equal(gs1ChecksumOk("4006381333932"), false);
  assert.equal(gs1ChecksumOk("96385074"), true);
  assert.equal(gs1ChecksumOk("036000291452"), true);
  assert.equal(gs1ChecksumOk("123"), false);
});

test("reconnaissance instantanée du contenu scanné", () => {
  assert.equal(describeScan("https://exemple.cd/p/12").kind, "url");
  assert.deepEqual([describeScan("4006381333931").kind, describeScan("4006381333931").checksumOk], ["ean13", true]);
  assert.equal(describeScan("4006381333930").checksumOk, false);
  assert.equal(describeScan("mailto:a@b.cd").value, "a@b.cd");
  assert.equal(describeScan("tel:+243810000000").kind, "phone");
  assert.equal(describeScan("WIFI:T:WPA;S:Maison;P:secret;;").fields?.S, "Maison");
  assert.equal(describeScan('{"a":1}').kind, "json");
  const ticket = describeScan("ref=TK-77;total=1250;devise=FC");
  assert.equal(ticket.kind, "ticket");
  assert.equal(ticket.fields?.total, "1250");
  assert.equal(describeScan("bonjour").kind, "text");
});

test("tickets clé=valeur, journal et noms de fichiers", () => {
  assert.equal(parseKeyValues("seul"), null);
  assert.equal(parseKeyValues("a=1;b"), null);
  assert.deepEqual(pushHistory(["b", "a"], "c"), ["c", "b", "a"]);
  assert.deepEqual(pushHistory(["a"], "a"), ["a"]);
  assert.equal(pushHistory(Array.from({ length: 8 }, (_, i) => String(i)), "x").length, 8);
  assert.equal(photoFileName(new Date(2026, 9, 26, 4, 5, 6)), "photo-20261026-040506.jpg");
  assert.equal(voiceNoteKey("ventes", "r1"), "ventes::r1");
  assert.equal(formatDuration(75000), "01:15");
});
