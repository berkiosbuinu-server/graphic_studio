export type StudioPlan = "free" | "starter" | "pro" | "premium";
export type StudioMode = "excel" | "standalone" | "client-server" | "website" | "mobile" | "cli";

export function canUseStudioMode(plan: StudioPlan, mode: StudioMode): boolean {
  // Excel, sites Web et développement client-serveur : réservés à Pro et Premium.
  if (mode === "excel" || mode === "website" || mode === "client-server") return plan === "pro" || plan === "premium";
  return true; // Free et Starter incluent les applications autonomes et la ligne de commande.
}

export function canBuildTarget(plan: StudioPlan, target: string): boolean {
  const t = target.toLowerCase();
  if (t.startsWith("android") || t.startsWith("ios")) return plan !== "free";
  if (t === "web" || t.startsWith("web-")) return plan === "pro" || plan === "premium";
  if (["windows", "macos", "linux", "desktop"].includes(t) || /^(windows|macos|linux)-/.test(t)) return plan === "pro" || plan === "premium";
  return true;
}
