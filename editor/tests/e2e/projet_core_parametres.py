"""Scénario de bout en bout de BERKIOS Editor (Playwright + Chromium). Lancé par `node tests/e2e/run-e2e.mjs` : ne pas exécuter à la main."""
import os
EDITOR_URL = os.environ.get("EDITOR_URL", "http://127.0.0.1:8101/index.html")
from playwright.sync_api import sync_playwright
errs=[]
def log(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={"width":1400,"height":900})
    pg.on("console", lambda m: errs.append(("console."+m.type, m.text)) if m.type=="error" and "ERR_CONNECTION_REFUSED" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))
    pg.goto(EDITOR_URL); pg.wait_for_selector(".welcome-card")
    # --- projet Core
    pg.click(".welcome-card .btn.primary"); pg.wait_for_selector(".dlg")
    pg.fill(".dlg input[type=text]", "Calculs")
    pg.click(".dlg .card >> nth=1"); pg.select_option(".dlg select", "en")
    pg.click(".dlg >> text=Créer"); pg.wait_for_selector(".ce-input", state="visible")
    log("1. Core créé :", pg.inner_text(".top .badge >> nth=1"), "| entrée:", pg.eval_on_selector_all(".node","e=>e.map(x=>x.dataset.path)"))
    log("   terminal entrée désactivée:", pg.eval_on_selector(".term-in input","e=>e.disabled"), "| placeholder:", pg.get_attribute(".term-in input","placeholder"))
    src=pg.input_value(".ce-input"); log("   début du code:", src.split("\n")[0], "|", src.split("\n")[2])
    pg.click("#b-emu"); pg.wait_for_selector(".term-status:not([hidden])")
    log("2. émulation Core:", pg.eval_on_selector_all(".term-line","e=>e.slice(1).map(x=>x.textContent)"), "|", pg.inner_text(".term-status"))
    # --- débogage avec pile
    n=[i+1 for i,l in enumerate(src.split("\n")) if l.strip().startswith("let message")][0]
    pg.click(f".ln[data-line='{n}'] .bp"); pg.click("#b-dbg"); pg.wait_for_selector(".state-pill.paused")
    pg.click("[data-act=continue]"); pg.wait_for_timeout(200)
    log("3. dans greet : pile =", pg.eval_on_selector_all(".dbg-sec:nth-child(3) .list-row","e=>e.map(x=>x.textContent)"), "| ligne:", pg.eval_on_selector_all(".ln.cur","e=>e.map(x=>x.dataset.line)"))
    log("   variables:", pg.eval_on_selector_all(".dbg-sec.var-tree .var","e=>e.map(x=>x.textContent)"))
    pg.click("[data-act=out]"); pg.wait_for_timeout(200); log("   après Sortir, pile:", pg.eval_on_selector_all(".dbg-sec:nth-child(3) .list-row","e=>e.map(x=>x.textContent)"))
    pg.click("[data-act=back]"); pg.wait_for_timeout(200); log("   après Reculer:", pg.inner_text(".dbg-bar .hint"))
    pg.click("[data-act=stop]")
    # --- saisie clavier
    pg.click(".ce-input"); pg.keyboard.press("Control+End")
    pg.keyboard.type("\nfn extra() -> Int:"); pg.keyboard.press("Enter"); pg.keyboard.type("return 1")
    pg.wait_for_timeout(300)
    tail=pg.input_value(".ce-input").split("\n")[-3:]
    log("4. auto-indentation:", tail)
    pg.keyboard.press("Control+/"); pg.wait_for_timeout(150)
    log("   Ctrl+/ :", pg.input_value(".ce-input").split("\n")[-1])
    pg.keyboard.press("Control+z"); pg.wait_for_timeout(150)
    log("   Ctrl+Z annule le commentaire:", repr(pg.input_value(".ce-input").split("\n")[-1]))
    log("   fichier marqué modifié:", pg.eval_on_selector(".tab.active .dirty","e=>!!e"))
    pg.keyboard.press("Control+s"); pg.wait_for_timeout(300)
    log("   après Ctrl+S, modifié:", pg.query_selector(".tab.active .dirty") is not None)
    # --- paramètres : Core -> CODE, langue fr
    pg.click("#b-set"); pg.wait_for_selector(".dlg")
    pg.click(".dlg .card >> nth=0"); pg.select_option(".dlg select[aria-label='Langue de syntaxe']", "fr")
    log("5. avertissements:", pg.eval_on_selector_all(".dlg .warn-box div","e=>e.map(x=>x.textContent)"))
    pg.screenshot(path="/tmp/s4.png")
    pg.click(".dlg >> text=Enregistrer"); pg.wait_for_timeout(600)
    log("   badge:", pg.inner_text(".top .badge >> nth=1"), "| fichiers:", pg.eval_on_selector_all(".node","e=>e.map(x=>x.dataset.path)"), "| onglet actif:", pg.inner_text(".tab.active span"))
    log("   persisté dans le manifeste:", pg.evaluate("""async()=>{const a=window.berkiosEditor; const r=await a.s.store.read('berkios.project.json'); const m=JSON.parse(r.content); return [m.entry,m.language,m.editor.engine]}"""))
    log("ERREURS JS:", errs)
    b.close()
