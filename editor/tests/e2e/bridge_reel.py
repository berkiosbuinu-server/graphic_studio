"""Scénario de bout en bout de BERKIOS Editor (Playwright + Chromium). Lancé par `node tests/e2e/run-e2e.mjs` : ne pas exécuter à la main."""
import os
EDITOR_URL = os.environ.get("EDITOR_URL", "http://127.0.0.1:8101/index.html")
from playwright.sync_api import sync_playwright
import os
errs=[]
def log(*a): print(*a, flush=True)
URL = f"{EDITOR_URL}#bridgeToken={os.environ['BRIDGE_TOKEN']}&bridge={os.environ['BRIDGE_URL']}"
WORK = os.environ["E2E_DIR"]
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":900})
    pg.on("console", lambda m: errs.append(("console."+m.type, m.text)) if m.type=="error" else None)
    pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    pg.goto(URL); pg.wait_for_selector(".welcome-card"); pg.wait_for_timeout(500)
    log("1. statut:", pg.inner_text(".status span:last-child"), "| URL nettoyée:", pg.url.endswith("index.html"))
    log("   bouton Ouvrir un dossier présent:", pg.query_selector("text=Ouvrir un dossier") is not None)
    # création d'un projet sur disque (le sélecteur natif n'existe pas en headless : on appelle la même route)
    pg.evaluate("""async(parent)=>{
      const {createProjectFiles}=await import('/src/core/templates.js'); const {BridgeStore}=await import('/src/services/stores.js');
      const a=window.berkiosEditor; const {files}=createProjectFiles({name:'Réel',engine:'code',language:'fr'});
      const r=await a.client.call('/api/editor/project/create',{parent,name:'reel',files});
      await a.loadProject(new BridgeStore(a.client,r.root)); }""", WORK)
    pg.wait_for_selector(".ce-input", state="visible")
    log("2. projet disque:", pg.inner_text(".status .grow"), "| fichiers:", pg.eval_on_selector_all(".node","e=>e.map(x=>x.dataset.path)"))
    pg.fill(".term-in input", "Ana --repetitions=3"); pg.click("#b-run")
    pg.wait_for_selector(".term-status:not([hidden])", timeout=15000)
    log("3. exécution réelle:", pg.eval_on_selector_all(".term-line","e=>e.map(x=>x.textContent)"), "|", pg.inner_text(".term-status"))
    # édition + enregistrement sur disque
    pg.click(".ce-input"); pg.keyboard.press("Control+End"); pg.keyboard.type("\n// ajout test"); pg.keyboard.press("Control+s"); pg.wait_for_timeout(500)
    disk=open(os.path.join(WORK, "reel", "src", "main.bk"),encoding="utf8").read()
    log("4. enregistré sur disque:", "// ajout test" in disk)
    # argument manquant -> code 2 (erreur du vrai CLI)
    pg.fill(".term-in input", ""); pg.click("#b-run"); pg.wait_for_function("document.querySelector('.term-status') && document.querySelector('.term-status').textContent.includes('code')", timeout=15000)
    log("5. sans argument:", pg.eval_on_selector_all(".term-line.err","e=>e.map(x=>x.textContent)"), "|", pg.inner_text(".term-status"))
    # modification extérieure -> conflit à l'enregistrement
    pg.keyboard.press("Escape")
    pg.click(".ce-input"); pg.keyboard.press("Control+End"); pg.keyboard.type("\n// deuxième")
    import time; time.sleep(0.05); open(os.path.join(WORK, "reel", "src", "main.bk"),"a",encoding="utf8").write("\n// ailleurs\n")
    pg.keyboard.press("Control+s"); pg.wait_for_selector(".dlg", timeout=5000)
    log("6. conflit détecté:", pg.inner_text(".dlg-head"))
    pg.click(".dlg >> text=Annuler")
    # bibliothèques
    pg.click("#b-libs"); pg.wait_for_selector(".dlg"); pg.wait_for_timeout(1200)
    log("7. bibliothèques:", pg.inner_text(".dlg .muted, .dlg .problem-box")[:120] if pg.query_selector(".dlg .muted, .dlg .problem-box") else "(liste)")
    pg.click(".dlg .ptab >> nth=1"); pg.wait_for_timeout(2500)
    log("   catalogue:", pg.inner_text(".dlg .muted, .dlg .problem-box")[:140] if pg.query_selector(".dlg .muted, .dlg .problem-box") else "(liste)")
    pg.screenshot(path="/tmp/s5.png")
    pg.click(".dlg >> text=Fermer")
    log("ERREURS JS:", [e for e in errs if "Failed to load resource" not in e[1]])
    b.close()
