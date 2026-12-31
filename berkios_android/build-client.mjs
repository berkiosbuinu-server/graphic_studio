// Réservé au mainteneur : recompile prebuilt/client.apk après une modification de client/.
// Demande un JDK, android.jar, aapt et dx (ou d8). Les utilisateurs du Studio n'en ont pas besoin.
//   ANDROID_JAR=/chemin/android.jar node build-client.mjs
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeEntry, readZip, writeZip } from "./lib/zip.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const jar = process.env.ANDROID_JAR;
if (!jar) throw new Error("Indiquez ANDROID_JAR=/chemin/vers/android.jar");
const run = (command, args) => execFileSync(command, args, { stdio: "inherit" });

const work = await mkdtemp(path.join(os.tmpdir(), "berkios-client-"));
try {
  const classes = path.join(work, "classes"), dex = path.join(work, "classes.dex"), base = path.join(work, "base.apk");
  await mkdir(classes);
  run("javac", ["--release", "8", "-encoding", "utf-8", "-cp", jar, "-d", classes, path.join(root, "client/java/com/berkios/client/MainActivity.java")]);
  run(process.env.DX || "dalvik-exchange", ["--dex", `--output=${dex}`, classes]);
  run(process.env.AAPT || "aapt", ["package", "-f", "--no-crunch", "-M", path.join(root, "client/AndroidManifest.xml"), "-S", path.join(root, "client/res"), "-I", jar, "-F", base]);
  const entries = readZip(await readFile(base)).map((e) => ({ ...e }));
  entries.push(makeEntry("classes.dex", await readFile(dex)));
  const { files, directory, end } = writeZip(entries);
  await writeFile(path.join(root, "prebuilt/client.apk"), Buffer.concat([files, directory, end]));
} finally {
  await rm(work, { recursive: true, force: true });
}
