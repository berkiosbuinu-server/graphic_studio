"""Test réel (Chromium) d'un site publié contenant des zones de texte (TextArea) : avec et sans JavaScript.
Facultatif (non lancé par `node --test`). Prérequis : pip install playwright && playwright install chromium.
Lancement : python bridge/tests/browser/site-textarea.py
"""
import os, subprocess, sys, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
SITE = tempfile.mkdtemp(prefix="berkios-site-ta-")
GEN = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "site-textarea-gen.mjs"), encoding="utf8").read().replace("__ROOT__", ROOT.replace(os.sep, "/")).replace("__SITE__", SITE.replace(os.sep, "/"))
gen_path = os.path.join(SITE, "gen.mjs"); open(gen_path, "w", encoding="utf8").write(GEN)
env = dict(os.environ, NODE_OPTIONS="--experimental-strip-types")
subprocess.run(["node", gen_path], check=True, env=env)
BASE = "file://" + SITE.replace(os.sep, "/")
from playwright.sync_api import sync_playwright
res=[]
def check(n,c,x=""):
    res.append(bool(c)); print("OK  " if c else "FAIL", n, x)
with sync_playwright() as p:
    b=p.chromium.launch()
    # --- sans JavaScript
    ctx=b.new_context(java_script_enabled=False,viewport={"width":1000,"height":1000}); pg=ctx.new_page(); pg.goto(""+BASE+"/index.html")
    html=pg.content()
    check("sans JS : contenu initial lisible dans la page","Bonjour" in html and "le monde" in html)
    check("sans JS : repli <textarea> natif visible", pg.is_visible("#ta-msg-fallback") if pg.locator("#ta-msg-fallback").count() else False)
    check("sans JS : script piégé absent","<script>window.__pwn" not in html)
    pg.screenshot(path=""+SITE+"/nojs.png"); ctx.close()
    # --- avec JavaScript
    ctx=b.new_context(viewport={"width":1000,"height":1100}); pg=ctx.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto(""+BASE+"/index.html"); pg.wait_for_timeout(300)
    check("avec JS : aucun script piégé exécuté", pg.evaluate("window.__pwn===undefined"))
    ed="[data-ta-site=ta-msg] .ta-editor"
    check("zone activée (éditable)", pg.get_attribute(ed,"contenteditable")=="true", str(pg.get_attribute(ed,"contenteditable")))
    check("repli natif masqué après activation", not pg.locator("#ta-msg-fallback").is_visible() if pg.locator("#ta-msg-fallback").count() else True)
    check("barre d'outils présente", pg.locator("[data-ta-site=ta-msg] .ta-toolbar").count()==1)
    pg.click(ed); pg.keyboard.press("Control+End"); pg.keyboard.press("Enter"); pg.keyboard.press("Tab"); pg.keyboard.type("ajout")
    txt=pg.evaluate("(()=>{const t=document.querySelector('[data-ta-site=ta-msg] textarea[name], [data-ta-site=ta-msg] textarea.ta-shadow'); return t?t.value:null})()")
    check("saisie Entrée/Tab reflétée dans la valeur du formulaire", txt and txt.endswith("\n\tajout"), repr(txt))
    pg.keyboard.press("Control+a"); pg.click("[data-ta-site=ta-msg] [data-ta-cmd=bold]")
    check("gras via la barre d'outils", "<b>" in pg.inner_html(ed) or "font-weight" in pg.inner_html(ed))
    pos=pg.evaluate("(()=>{const f=document.querySelector('[data-ta-site=ta-msg] .ta-scroll').getBoundingClientRect(),e=document.querySelector('[data-ta-site=ta-msg] .ta-editor').getBoundingClientRect();return [Math.round(e.top-f.top),Math.round(f.bottom-e.bottom)]})()")
    check("alignement vertical bas respecté sur le site", pos[1]<4 and pos[0]>20, str(pos))
    cs=pg.evaluate("(()=>{const f=getComputedStyle(document.querySelector('[data-ta-site=ta-msg] .ta-frame'));const e=getComputedStyle(document.querySelector('[data-ta-site=ta-msg] .ta-editor'));return [f.borderTopStyle,f.borderTopColor,f.boxShadow!=='none',e.textShadow!=='none',e.textAlign]})()")
    check("bordure tirets rouge, ombre, lueur, centrage", cs==["dashed","rgb(255, 0, 0)",True,True,"center"], str(cs))
    # vertical + longueur max
    v="[data-ta-site=ta-vert] .ta-editor"
    check("orientation verticale appliquée", pg.evaluate("getComputedStyle(document.querySelector('[data-ta-site=ta-vert] .ta-scroll')).writingMode")=="vertical-rl")
    pg.click(v); pg.keyboard.press("Control+a"); pg.keyboard.type("x"*60)
    vv=pg.evaluate("document.querySelector('[data-ta-site=ta-vert] textarea.ta-shadow, [data-ta-site=ta-vert] textarea[name]').value")
    check("longueur maximale (40) respectée", len(vv)==40, str(len(vv)))
    # lecture seule
    check("lecture seule : non éditable, sans barre d'outils", pg.get_attribute("[data-ta-site=ta-ro] .ta-editor","contenteditable")=="false" and pg.locator("[data-ta-site=ta-ro] .ta-toolbar").count()==0)
    # label cliquable
    pg.click("#ta-msg-label"); pg.wait_for_timeout(100)
    check("clic sur l'étiquette met le curseur dans la zone", pg.evaluate("document.activeElement && document.activeElement.classList.contains('ta-editor')"))
    # responsive mobile
    pg.set_viewport_size({"width":375,"height":800}); pg.wait_for_timeout(150)
    ov=pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"); check("mobile 375px : pas de défilement horizontal de la page", ov, str(pg.evaluate("document.documentElement.scrollWidth")))
    pg.set_viewport_size({"width":1000,"height":1100}); pg.screenshot(path=""+SITE+"/js.png",full_page=True)
    check("aucune erreur JavaScript/console", not errs, str(errs))
    b.close()
print(f"{sum(res)}/{len(res)} OK")
