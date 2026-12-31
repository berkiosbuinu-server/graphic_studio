// APK d'un projet « Python uniquement » avec berkios_android (ni Flutter, ni SDK Android, ni JDK).
import path from "node:path";
import { buildAndroidApk } from "../berkios_android/pack.mjs";
import { appFolder, documentsDir } from "./python-app.mjs";

export async function buildPythonAndroid({ project, outputRoot, keyFile }) {
  const lines = [];
  const outputDir = path.join(outputRoot || documentsDir(), appFolder(project?.name), "android");
  const result = await buildAndroidApk({ project, outputDir, keyFile, log: (line) => lines.push(line) });
  return { ...result, log: lines.join("\n") };
}
