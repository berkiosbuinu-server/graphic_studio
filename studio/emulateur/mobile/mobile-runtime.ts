const token = new URL(import.meta.url).searchParams.get("session");
if (token) {
  const deviceId = (() => {
    const key = `berkios.emulator.device.${token}`;
    try {
      let id = sessionStorage.getItem(key);
      if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(key, id); }
      return id;
    } catch { return crypto.randomUUID(); }
  })();
  const deviceName = /iPhone|iPad/.test(navigator.userAgent) ? "Apple iPhone / iPad" :
    /Android/.test(navigator.userAgent) ? "Android" : "Navigateur mobile";
  const endpoint = `/__berkios/emulator/session/${token}`;
  const register = () => fetch(`${endpoint}/device`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: deviceId, name: deviceName, userAgent: navigator.userAgent })
  }).catch(() => undefined);
  void register();
  let version = 1;
  let busy = false;
  window.setInterval(async () => {
    if (busy || document.visibilityState === "hidden") return;
    busy = true;
    try {
      const response = await fetch(`${endpoint}/status`, { cache: "no-store" });
      if (!response.ok) return;
      const state = await response.json();
      if (state.version > version) location.reload();
    } catch { /* réseau temporairement indisponible */ }
    finally { busy = false; }
  }, 1800);
  window.setInterval(() => { void register(); }, 7000);
}
