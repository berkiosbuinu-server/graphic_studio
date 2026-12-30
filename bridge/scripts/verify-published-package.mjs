#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { createHash, createPublicKey, verify as verifySignature } from "node:crypto";
import path from "node:path";

function fail(message) { console.error(`ÉCHEC: ${message}`); process.exitCode = 1; }
const [downloadPath, publicKeyPath] = process.argv.slice(2);
if (!downloadPath || !publicKeyPath) {
  console.error("Usage: node scripts/verify-published-package.mjs <download.json> <trusted-public-key.pem>");
  process.exit(2);
}
try {
  const downloaded = JSON.parse(await readFile(path.resolve(downloadPath), "utf8"));
  const publicPem = await readFile(path.resolve(publicKeyPath), "utf8");
  const key = createPublicKey(publicPem);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("La clé publique de confiance doit être Ed25519.");
  if (downloaded?.format !== "berkios-package-download/1") throw new Error("Format de téléchargement inconnu.");
  const signature = downloaded.signature;
  if (signature?.format !== "berkios-package-signature/1" || signature.algorithm !== "Ed25519") throw new Error("Signature Ed25519 absente.");
  const fingerprint = createHash("sha256").update(key.export({ type: "spki", format: "der" })).digest("hex");
  if (fingerprint !== signature.publicKeyFingerprint) throw new Error("La clé publique ne correspond pas à l'empreinte signée.");
  const signedBytes = Buffer.from(signature.payloadBase64 || "", "base64url");
  if (!verifySignature(null, signedBytes, key, Buffer.from(signature.signatureBase64 || "", "base64url"))) throw new Error("Signature cryptographique invalide.");
  const signed = JSON.parse(signedBytes.toString("utf8"));
  if (signed?.format !== "berkios-signed-package/1") throw new Error("Contenu signé invalide.");
  if (JSON.stringify(signed.manifest) !== JSON.stringify(downloaded.manifest) || JSON.stringify(signed.receipt) !== JSON.stringify(downloaded.receipt)) throw new Error("Le manifeste ou le reçu diffère du contenu signé.");
  const files = new Map((downloaded.files || []).map((f) => [f.path, f]));
  if (files.size !== signed.receipt.files.length) throw new Error("Le nombre de fichiers ne correspond pas au reçu signé.");
  for (const item of signed.receipt.files) {
    const file = files.get(item.path);
    if (!file || typeof file.contentBase64 !== "string") throw new Error(`Fichier manquant: ${item.path}`);
    const bytes = Buffer.from(file.contentBase64, "base64");
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== item.sha256 || digest !== file.sha256 || bytes.length !== item.size || bytes.length !== file.size) throw new Error(`Intégrité incorrecte: ${item.path}`);
  }
  console.log(`OK: ${signed.manifest.id}@${signed.manifest.version}`);
  console.log(`Signature Ed25519 valide; ${files.size} fichier(s) vérifié(s).`);
  console.log(`Empreinte de la clé de confiance: ${fingerprint}`);
} catch (error) { fail(error instanceof Error ? error.message : String(error)); }
