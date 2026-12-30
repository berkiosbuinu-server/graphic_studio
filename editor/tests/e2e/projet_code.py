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
    pg.goto(EDITOR_URL); pg.wait_for_timeout(800)
    pg.click(".welcome-card .btn.primary"); pg.wait_for_selector(".dlg")
    pg.fill(".dlg input[type=text]", "Outil démo")
    pg.click(".dlg >> text=Créer"); pg.wait_for_selector(".ce-input", state="visible", timeout=8000)
    log("1. projet créé :", pg.inner_text(".top .badge >> nth=0"), "|", pg.inner_text(".top .badge >> nth=1"))
    log("   fichiers:", pg.eval_on_selector_all(".node", "els=>els.map(e=>e.dataset.path)"))
    log("   éditeur lignes:", pg.eval_on_selector_all(".ln", "e=>e.length"), "| mots-clés colorés:", pg.eval_on_selector_all(".t-kw", "e=>e.length"))
    log("   statut:", pg.inner_text(".status"))
    # émulation avec arguments
    pg.fill(".term-in input", "Ana --repetitions=2")
    pg.click("#b-emu"); pg.wait_for_selector(".term-status:not([hidden])", timeout=8000)
    log("2. émulation sortie:", pg.eval_on_selector_all(".term-line", "e=>e.map(x=>x.textContent)"))
    log("   statut terminal:", pg.inner_text(".term-status"))
    # débogage avec point d'arrêt sur la ligne 'afficher' (ligne 12)
    src=pg.input_value(".ce-input"); lines=src.split("\n"); n=[i+1 for i,l in enumerate(lines) if "Bonjour" in l][0]
    pg.click(f".ln[data-line='{n}'] .bp"); 
    log("3. point d'arrêt ligne", n, "posé:", pg.eval_on_selector(f".ln[data-line='{n}']","e=>e.classList.contains('bp-on')"))
    pg.click("#b-dbg"); pg.wait_for_selector(".state-pill.paused", timeout=8000)
    log("   état:", pg.inner_text(".state-pill"), "|", pg.inner_text(".dbg-bar .hint"), "| ligne courante:", pg.eval_on_selector_all(".ln.cur","e=>e.map(x=>x.dataset.line)"))
    log("   variables:", pg.eval_on_selector_all(".dbg-sec.var-tree .var","e=>e.map(x=>x.textContent)"))
    pg.screenshot(path="/tmp/s2.png")
    pg.click("[data-act=continue]"); pg.wait_for_timeout(300)
    log("   après continuer:", pg.inner_text(".state-pill"), pg.inner_text(".dbg-bar .hint"), "| ligne:", pg.eval_on_selector_all(".ln.cur","e=>e.map(x=>x.dataset.line)"))
    pg.click("[data-act=stop]"); pg.wait_for_timeout(200)
    log("   arrêt débogage: lecture seule levée:", not pg.eval_on_selector(".ce-input","e=>e.readOnly"))
    # erreur de syntaxe -> Problèmes
    pg.click(".ce-input"); pg.keyboard.press("Control+End"); pg.keyboard.type("\nn'importe quoi ici")
    pg.wait_for_timeout(900)
    log("4. problèmes:", pg.inner_text(".ptab[data-pane=problems]"), "| marqueurs gouttière:", pg.eval_on_selector_all(".ln.err","e=>e.map(x=>x.dataset.line)"))
    pg.screenshot(path="/tmp/s3.png")
    log("ERREURS JS:", errs)
    b.close()
