// Personnalisation PE facultative de l'hôte Rust Windows.
import path from 'node:path';
export async function brandExecutable({ exePath, iconIco, appName, version, company, rcedit }) {
  if (typeof rcedit !== "function") return { status: "skipped", message: "rcedit indisponible : l'EXE garde l'icône intégrée à l'hôte Rust." };
  const options = {
    "version-string": { ProductName: appName, FileDescription: appName, InternalName: path.basename(exePath), OriginalFilename: path.basename(exePath), CompanyName: company || "", LegalCopyright: company ? `© ${company}` : "" },
    "file-version": version, "product-version": version,
    ...(iconIco ? { icon: iconIco } : {}),
  };
  try { await rcedit(exePath, options); return { status: "succeeded" }; }
  catch (e) { return { status: "failed", message: `Personnalisation de l'EXE impossible : ${e?.message || e}` }; }
}
