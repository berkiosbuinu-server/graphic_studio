// Signature APK « v1 » (JAR, META-INF) et « v2 » avec le module crypto de Node : ni JDK ni apksigner.
import { X509Certificate, createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { content, makeEntry } from "./zip.mjs";

const RSA_SHA256 = 0x0103;

// ── Certificat auto-signé (DER) ──
function der(tag, ...parts) {
  const body = Buffer.concat(parts);
  const length = [];
  for (let n = body.length; n > 0; n >>= 8) length.unshift(n & 0xff);
  const header = body.length < 128 ? [tag, body.length] : [tag, 0x80 | length.length, ...length];
  return Buffer.concat([Buffer.from(header), body]);
}
const sequence = (...parts) => der(0x30, ...parts);
const ALGORITHM = sequence(Buffer.from("06092a864886f70d01010b", "hex"), Buffer.from("0500", "hex")); // sha256WithRSA

function certificate(privateKey) {
  const name = sequence(der(0x31, sequence(Buffer.from("0603550403", "hex"), der(0x0c, Buffer.from("BERKIOS")))));
  const serial = randomBytes(8);
  serial[0] = (serial[0] & 0x7f) | 0x40;
  const date = new Date().toISOString().replace(/[-:T]/g, "").slice(2, 14) + "Z";
  const validity = sequence(der(0x17, Buffer.from(date)), der(0x18, Buffer.from("20561231235959Z")));
  const publicKey = createPublicKey(privateKey).export({ type: "spki", format: "der" });
  const tbs = sequence(der(0x02, serial), ALGORITHM, name, validity, name, publicKey);
  return sequence(tbs, ALGORITHM, der(0x03, Buffer.from([0]), sign("sha256", tbs, privateKey)));
}

/** Clé de signature du développeur, créée une seule fois : Android l'exige identique pour les mises à jour. */
export async function signingKey(file) {
  if (!existsSync(file)) {
    const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const cert = new X509Certificate(certificate(privateKey));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, privateKey.export({ type: "pkcs8", format: "pem" }) + cert.toString(), { mode: 0o600, flag: "wx" });
  }
  const pem = await readFile(file, "utf8");
  return { privateKey: createPrivateKey(pem), certificate: new X509Certificate(pem).raw };
}

// ── Signature JAR (v1) : lue par les outils et les analyseurs qui ignorent le bloc v2 ──
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("base64");

/** Lignes de 72 octets au plus, les suites commencent par une espace. */
function attributes(pairs) {
  const lines = [];
  for (const [name, value] of pairs) {
    let rest = Buffer.from(`${name}: ${value}`, "utf8");
    lines.push(rest.subarray(0, 70), Buffer.from("\r\n"));
    for (rest = rest.subarray(70); rest.length; rest = rest.subarray(69)) lines.push(Buffer.from(" "), rest.subarray(0, 69), Buffer.from("\r\n"));
  }
  return Buffer.concat([...lines, Buffer.from("\r\n")]);
}

/** Longueur totale et début du contenu de l'élément DER situé en « at ». */
function element(buffer, at) {
  let start = at + 2, length = buffer[at + 1];
  if (length & 0x80) {
    const count = length & 0x7f;
    length = buffer.readUIntBE(start, count);
    start += count;
  }
  return { start, end: start + length };
}

function pkcs7(signature, cert) {
  let at = element(cert, element(cert, 0).start).start; // début du TBSCertificate
  if (cert[at] === 0xa0) at = element(cert, at).end; // version
  const serial = cert.subarray(at, element(cert, at).end);
  at = element(cert, element(cert, at).end).end; // après l'algorithme
  const issuer = cert.subarray(at, element(cert, at).end);
  const oid = (hex) => Buffer.from(hex, "hex");
  const digestAlgorithm = sequence(oid("0609608648016503040201"), oid("0500"));
  const one = der(0x02, Buffer.from([1]));
  const signer = sequence(one, sequence(issuer, serial), digestAlgorithm,
    sequence(oid("06092a864886f70d010101"), oid("0500")), der(0x04, signature));
  const data = sequence(one, der(0x31, digestAlgorithm), sequence(oid("06092a864886f70d010701")), der(0xa0, cert), der(0x31, signer));
  return sequence(oid("06092a864886f70d010702"), der(0xa0, data));
}

/** Entrées META-INF à ajouter à l'archive. */
export function jarSignature(entries, { privateKey, certificate: cert }) {
  const head = attributes([["Manifest-Version", "1.0"], ["Created-By", "BERKIOS"]]);
  const sections = entries.map((e) => [e.name, attributes([["Name", e.name], ["SHA-256-Digest", sha256(content(e))]])]);
  const manifest = Buffer.concat([head, ...sections.map(([, section]) => section)]);
  // « X-Android-APK-Signed » empêche de retirer la signature v2 à l'insu d'Android.
  const file = Buffer.concat([
    attributes([["Signature-Version", "1.0"], ["Created-By", "BERKIOS"], ["SHA-256-Digest-Manifest", sha256(manifest)], ["X-Android-APK-Signed", "2"]]),
    ...sections.map(([name, section]) => attributes([["Name", name], ["SHA-256-Digest", sha256(section)]])),
  ]);
  return [
    makeEntry("META-INF/MANIFEST.MF", manifest),
    makeEntry("META-INF/BERKIOS.SF", file),
    makeEntry("META-INF/BERKIOS.RSA", pkcs7(sign("sha256", file, privateKey), cert)),
  ];
}

// ── Bloc de signature v2 ──
const u32 = (value) => { const b = Buffer.alloc(4); b.writeUInt32LE(value >>> 0); return b; };
const u64 = (value) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(value)); return b; };
const prefixed = (...parts) => { const body = Buffer.concat(parts); return Buffer.concat([u32(body.length), body]); };

function digest(sections) {
  const chunks = [];
  for (const section of sections) {
    for (let at = 0; at < section.length; at += 1 << 20) {
      const chunk = section.subarray(at, at + (1 << 20));
      chunks.push(createHash("sha256").update(Buffer.from([0xa5])).update(u32(chunk.length)).update(chunk).digest());
    }
  }
  return createHash("sha256").update(Buffer.from([0x5a])).update(u32(chunks.length)).update(Buffer.concat(chunks)).digest();
}

/** Assemble l'APK signé à partir des parties produites par writeZip. */
export function signApk({ files, directory, end }, { privateKey, certificate: cert }) {
  // La fin d'archive pointe déjà sur files.length, où commencera le bloc : c'est la valeur à condenser.
  const signed = Buffer.concat([
    prefixed(prefixed(u32(RSA_SHA256), prefixed(digest([files, directory, end])))),
    prefixed(prefixed(cert)),
    prefixed(),
  ]);
  const signer = Buffer.concat([
    prefixed(signed),
    prefixed(prefixed(u32(RSA_SHA256), prefixed(sign("sha256", signed, privateKey)))),
    prefixed(createPublicKey(privateKey).export({ type: "spki", format: "der" })),
  ]);
  const value = prefixed(prefixed(signer));
  const pair = Buffer.concat([u64(4 + value.length), u32(0x7109871a), value]);
  const size = u64(pair.length + 8 + 16);
  const block = Buffer.concat([size, pair, size, Buffer.from("APK Sig Block 42")]);
  const patched = Buffer.from(end);
  patched.writeUInt32LE(files.length + block.length, 16);
  return Buffer.concat([files, block, directory, patched]);
}
