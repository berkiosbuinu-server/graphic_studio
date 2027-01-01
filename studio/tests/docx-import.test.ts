import { test } from "node:test";
import assert from "node:assert/strict";
import { docxToHtml } from "../src/model/docx-import.ts";

test("import Word : un fichier qui n'est pas un .docx est refusé avec un message clair", async () => {
  await assert.rejects(docxToHtml(new TextEncoder().encode("pas une archive zip, juste du texte")), /document Word/);
});
