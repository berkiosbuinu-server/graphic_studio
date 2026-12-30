/* Pont Excel par le Bridge (v0.7.194).
 * Quand un volet BERKIOS est ouvert dans Excel (ex. Excel 2016, qui ne peut pas afficher le Studio),
 * ce module expose un `window.Excel` minimal : le code existant du Studio (Excel.run, getRange,
 * range.load, range.values, ctx.sync) fonctionne sans changement, mais les opérations passent par
 * le Bridge puis par le volet Excel. Dès que le volet n'est plus connecté, `window.Excel` disparaît
 * et le Studio revient au mode autonome (feuilles importées). Un vrai Office.js n'est jamais remplacé.
 */
const SHIM_FLAG = "__berkiosRelay";
const TOKEN_KEY = "berkios.relay.token";

type RelayOp = { op: "read" | "write"; sheet: string | null; address: string; values?: unknown[][] };
type QueuedOp = RelayOp & { target?: RelayRange };

let capturedToken = "";
try {
  const fromUrl = new URLSearchParams(window.location.search).get("bridgeToken") || "";
  if (fromUrl) { capturedToken = fromUrl; sessionStorage.setItem(TOKEN_KEY, fromUrl); }
  else capturedToken = sessionStorage.getItem(TOKEN_KEY) || "";
} catch { /* stockage indisponible : ignoré */ }

const globalWindow = window as unknown as Record<string, any>;
const bridgeUrl = (): string => (globalWindow.berkiosDesktop?.bridgeUrl as string | undefined) || "http://127.0.0.1:3000";
const bridgeToken = (): string => (globalWindow.berkiosDesktop?.bridgeToken as string | undefined) || capturedToken;

class RelayRange {
  address: string;
  private current: unknown[][] = [];
  constructor(private readonly ctx: RelayContext, private readonly sheet: string | null, private readonly requested: string) {
    this.address = requested;
  }
  get values(): unknown[][] { return this.current; }
  set values(value: unknown[][]) {
    this.current = value;
    this.ctx.pending.push({ op: "write", sheet: this.sheet, address: this.requested, values: value });
  }
  load(_properties?: string): RelayRange {
    this.ctx.pending.push({ op: "read", sheet: this.sheet, address: this.requested, target: this });
    return this;
  }
  applyRead(address: string, values: unknown[][]) { this.address = address; this.current = values; }
}

class RelaySheet {
  constructor(private readonly ctx: RelayContext, private readonly name: string | null) {}
  getRange(address: string): RelayRange { return new RelayRange(this.ctx, this.name, address); }
}

class RelayContext {
  pending: QueuedOp[] = [];
  workbook = {
    worksheets: {
      getActiveWorksheet: () => new RelaySheet(this, null),
      getItem: (name: string) => new RelaySheet(this, name),
    },
  };
  async sync(): Promise<void> {
    const batch = this.pending.splice(0);
    if (!batch.length) return;
    const response = await fetch(`${bridgeUrl()}/api/excel/exec`, {
      method: "POST",
      headers: { Authorization: `Bearer ${bridgeToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ops: batch.map(({ op, sheet, address, values }) => ({ op, sheet, address, values })) }),
      signal: AbortSignal.timeout(25000),
    });
    const data = await response.json().catch(() => ({} as Record<string, any>));
    if (!response.ok || data.ok === false) throw new Error(String(data.message || data.error || `Relais Excel : HTTP ${response.status}`));
    const results = Array.isArray(data.results) ? data.results : [];
    batch.forEach((item, index) => {
      const result = results[index];
      if (item.op === "read" && item.target && result) item.target.applyRead(String(result.address ?? item.address), Array.isArray(result.values) ? result.values : []);
    });
  }
}

const relayExcel = {
  [SHIM_FLAG]: true,
  async run<T>(callback: (context: RelayContext) => Promise<T> | T): Promise<T> {
    const ctx = new RelayContext();
    const result = await callback(ctx);
    if (ctx.pending.length) await ctx.sync();
    return result;
  },
};

const shimActive = (): boolean => globalWindow.Excel?.[SHIM_FLAG] === true;

let askedPairing = "";
/** Un volet Excel demande à se connecter : le Studio (déjà authentifié auprès du Bridge) le confirme. */
async function answerPairing(pairing: { id: string; code: string }): Promise<void> {
  if (askedPairing === pairing.id) return;
  askedPairing = pairing.id;
  const code = `${pairing.code.slice(0, 3)} ${pairing.code.slice(3)}`;
  const accepted = window.confirm(`Un volet Excel demande à se connecter au Studio.\n\nCode : ${code}\n\nAutorisez uniquement si ce même code est affiché dans le volet BERKIOS d'Excel.`);
  try {
    await fetch(`${bridgeUrl()}/api/excel/pairing/${accepted ? "approve" : "deny"}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${bridgeToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id: pairing.id, code: pairing.code }),
      signal: AbortSignal.timeout(5000),
    });
  } catch { /* le volet affichera que la demande a expiré */ }
}

async function refresh(): Promise<void> {
  if (globalWindow.Excel && !shimActive()) return; // vrai Office.js : on n'y touche pas
  let connected = false;
  if (bridgeToken()) {
    try {
      const response = await fetch(`${bridgeUrl()}/api/excel/status`, { headers: { Authorization: `Bearer ${bridgeToken()}` }, cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (response.ok) {
        const status = await response.json() as { connected?: boolean; localReady?: boolean; pairing?: { id: string; code: string } | null };
        // Volet Office connecté, OU classeur lié lisible directement par le Bridge (arrière-plan, hors ligne).
        connected = Boolean(status.connected) || Boolean(status.localReady);
        if (status.pairing && typeof status.pairing.id === "string" && typeof status.pairing.code === "string") void answerPairing(status.pairing);
      }
    } catch { connected = false; }
  }
  if (connected && !shimActive()) globalWindow.Excel = relayExcel;
  else if (!connected && shimActive()) delete globalWindow.Excel;
}

void refresh();
window.setInterval(() => { void refresh(); }, 3000);

export {};
