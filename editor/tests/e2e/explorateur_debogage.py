"""Scénario de bout en bout de BERKIOS Editor (Playwright + Chromium). Lancé par `node tests/e2e/run-e2e.mjs` : ne pas exécuter à la main."""
import os
EDITOR_URL = os.environ.get("EDITOR_URL", "http://127.0.0.1:8101/index.html")
from playwright.sync_api import sync_playwright
errs=[]
def log(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":1400,"height":900}, color_scheme="dark"); pg=ctx.new_page()
    pg.on("console", lambda m: errs.append(("console."+m.type, m.text)) if m.type=="error" and "ERR_CONNECTION_REFUSED" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    pg.goto(EDITOR_URL); pg.wait_for_selector(".welcome-card")
    pg.click(".welcome-card .btn.primary"); pg.wait_for_selector(".dlg"); pg.fill(".dlg input[type=text]","Essai"); pg.click(".dlg .card >> nth=1"); pg.click(".dlg >> text=Créer"); pg.wait_for_selector(".ce-input", state="visible")
    # --- explorateur
    pg.click(".side-head >> text=＋ fichier"); pg.wait_for_selector(".dlg"); pg.fill(".dlg input[type=text]","src/outils.bks"); pg.keyboard.press("Enter"); pg.wait_for_timeout(400)
    log("1. créé:", pg.eval_on_selector_all(".node","e=>e.map(x=>x.dataset.path)"), "| onglet actif:", pg.inner_text(".tab.active span"))
    pg.hover(".node[data-path='src/outils.bks']"); pg.click(".node[data-path='src/outils.bks'] [aria-label^='Renommer']"); pg.wait_for_selector(".dlg"); pg.fill(".dlg input[type=text]","src/maths.bks"); pg.keyboard.press("Enter"); pg.wait_for_timeout(500)
    log("   renommé:", pg.eval_on_selector_all(".node","e=>e.map(x=>x.dataset.path)"), "| onglet:", pg.inner_text(".tab.active span"))
    pg.hover(".node[data-path='src/maths.bks']"); pg.click(".node[data-path='src/maths.bks'] [aria-label^='Supprimer']"); pg.wait_for_selector(".dlg"); pg.click(".dlg-foot .btn.danger"); pg.wait_for_timeout(500)
    log("   supprimé:", pg.eval_on_selector_all(".node","e=>e.map(x=>x.dataset.path)"), "| onglets:", pg.eval_on_selector_all(".tab span:first-child","e=>e.map(x=>x.textContent)"))
    pg.click(".node[data-path='src/main.bks']"); pg.wait_for_timeout(300)
    # --- point d'arrêt qui suit les insertions de lignes
    src=pg.input_value(".ce-input").split("\n"); n=[i+1 for i,l in enumerate(src) if "soit message" in l][0]
    pg.click(f".ln[data-line='{n}'] .bp")
    pg.click(".ce-input"); pg.keyboard.press("Control+Home"); pg.keyboard.press("Enter"); pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
    log("2. point d'arrêt ligne", n, "→", pg.eval_on_selector_all(".ln.bp-on","e=>e.map(x=>x.dataset.line)"), "(attendu", n+2, ")")
    pg.keyboard.press("Control+z"); pg.keyboard.press("Control+z"); pg.wait_for_timeout(200)
    # --- raccourcis
    pg.click(".ce-input"); pg.keyboard.press("F5"); pg.wait_for_function("document.querySelector('.term-status') && !document.querySelector('.term-status').hidden", timeout=8000)
    log("3. F5 :", pg.eval_on_selector_all(".term-line","e=>e[0].textContent"), "|", pg.inner_text(".term-status"))
    pg.keyboard.press("F6"); pg.wait_for_selector(".state-pill.paused", timeout=8000)
    log("   F6 → pause:", pg.inner_text(".dbg-bar .hint"))
    pg.keyboard.press("F10"); pg.keyboard.press("F11"); pg.wait_for_timeout(200); log("   F10,F11 →", pg.inner_text(".dbg-bar .hint"))
    pg.keyboard.press("F8"); pg.wait_for_timeout(300); log("   F8 →", pg.inner_text(".state-pill"), "|", pg.inner_text(".dbg-bar .hint"))
    pg.keyboard.press("Shift+F5"); pg.wait_for_timeout(200); log("   Maj+F5 → bouton Arrêter masqué:", pg.eval_on_selector("#b-stop","e=>e.hidden"))
    # --- boucle infinie en émulation
    pg.evaluate("""()=>{const t=document.querySelector('.ce-input'); t.focus(); t.select(); document.execCommand('insertText',false,'fonction principal() -> Int\\n  tant que vrai\\n    soit x: Int = 1\\n  retourner 0\\n');}""")
    pg.wait_for_timeout(300); pg.click("#b-emu"); pg.wait_for_function("document.querySelector('.term-status') && document.querySelector('.term-status').textContent.includes('Échec')", timeout=15000)
    log("4. boucle infinie:", pg.eval_on_selector_all(".term-line.err","e=>e.map(x=>x.textContent)"), "|", pg.inner_text(".term-status"))
    log("   problème signalé:", pg.inner_text(".ptab[data-pane=problems]"))
    # --- trace tronquée
    pg.click("#b-set"); pg.wait_for_selector(".dlg"); pg.fill(".dlg input[aria-label='Étapes de trace']","200"); pg.click(".dlg >> text=Enregistrer"); pg.wait_for_timeout(500)
    pg.click("#b-dbg"); pg.wait_for_selector(".state-pill", timeout=10000); pg.wait_for_timeout(300)
    log("5. trace tronquée:", pg.inner_text(".state-pill"), "|", pg.inner_text(".dbg-bar .hint"), "| toast:", [t for t in pg.eval_on_selector_all(".toast","e=>e.map(x=>x.textContent)") if "Trace" in t][:1])
    pg.click("[data-act=stop]")
    # --- annulation d'un Worker
    r=pg.evaluate("""async()=>{const {SandboxRunner}=await import('/src/services/runners.js'); const r=new SandboxRunner();
      const files={'a.bks':'fn main() -> Int\\n  while true\\n    let x: Int = 1\\n  return 0\\n'}; const t0=performance.now();
      const p=r.run({engine:'core',files,entry:'a.bks',language:'en',maxSteps:2000000000},{timeoutSec:30}); setTimeout(()=>r.cancel(),300);
      const res=await p; return {cancelled:res.cancelled, ms:Math.round(performance.now()-t0), code:res.error?.code, running:r.running}}""")
    log("6. annulation Worker:", r)
    pg.screenshot(path="/tmp/s6.png")
    log("ERREURS JS:", errs)
    b.close()
