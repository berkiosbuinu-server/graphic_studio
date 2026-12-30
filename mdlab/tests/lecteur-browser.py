"""Test navigateur du lecteur Markdown (Chromium via Playwright).
Usage : python3 mdlab/tests/lecteur-browser.py   (nécessite `pip install playwright` + `playwright install chromium`)
Les fichiers d'essai sont créés dans un dossier temporaire ; la page testée est examples/application/markdown/index.html."""
import base64, json, os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
URL = "file://" + os.path.abspath(os.path.join(HERE, "..", "..", "examples", "application", "markdown", "index.html"))
FILES = tempfile.mkdtemp(prefix="mdlab-lecteur-")
def w(name, data):
    with open(os.path.join(FILES, name), "wb") as f: f.write(data)
w("first.md", "# Premier\n\nVoir le [second](second.md#fin) et l image :\n\n![pixel](pic.png)\n\n- [ ] a faire\n".encode())
w("second.md", "# Second\n\ntexte\n\n## Fin\n\nretour vers [premier](first.md).\n".encode())
w("pic.png", base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="))
w("latin1.md", "# Café résumé\n\nÉté à Kinshasa\n".encode("cp1252"))
SHOTS = os.environ.get("SHOTS")  # dossier de captures d'écran facultatif
from playwright.sync_api import sync_playwright
errors=[]; ok=0; fails=[]
def check(name, cond, extra=""):
    global ok
    if cond: ok+=1
    else: fails.append(f"{name} {extra}")
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={"width":1360,"height":860}, accept_downloads=True)
    pg=ctx.new_page()
    pg.on("pageerror", lambda e: errors.append("pageerror: "+str(e)))
    pg.on("console", lambda m: errors.append("console."+m.type+": "+m.text) if m.type in("error","warning") else None)
    pg.goto(URL)
    check("welcome visible", pg.is_visible("#welcome"))
    SHOTS and pg.screenshot(path=os.path.join(SHOTS, "01-welcome.png"))
    pg.click("#wSample")
    pg.wait_for_selector("#doc h1")
    check("h1", pg.inner_text("#doc h1")=="Découvrir le lecteur Markdown")
    check("fm card", pg.is_visible("#doc .fm") and "Équipe BERKIOS" in pg.inner_text("#doc .fm"))
    check("toc generated", pg.locator("#doc ul a[href^='#md-']").count()>=4)
    n_out=pg.locator("#outline .ol-item").count()
    check("outline items", n_out>=5, str(n_out))
    check("code bars", pg.locator(".codewrap").count()==5, str(pg.locator(".codewrap").count()))
    check("highlight", pg.locator(".md-tok-k").count()>=8)
    check("alerts", pg.locator(".md-alert").count()==2)
    check("table", pg.locator("#doc table tbody tr").count()==3)
    check("footnote", pg.locator(".md-footnotes li").count()==1)
    check("details", pg.locator("#doc details summary").count()==1)
    pg.evaluate("document.querySelector('#doc img').scrollIntoView()"); pg.wait_for_timeout(500)
    check("svg image data", pg.evaluate("document.querySelector('#doc img').naturalWidth")>0, pg.evaluate("document.querySelector('#doc img').getAttribute('src').slice(0,40)"))
    pg.evaluate("document.querySelector('#readPane').scrollTop=0")
    check("no script in doc", pg.locator("#doc script").count()==0)
    check("stats", "mots" in pg.inner_text("#stStats"))
    SHOTS and pg.screenshot(path=os.path.join(SHOTS, "02-sample.png"))
    # TOC anchor click scrolls
    pg.click("#outline .ol-item >> text=Code")
    pg.wait_for_timeout(700)
    check("scrolled", pg.evaluate("document.querySelector('#readPane').scrollTop")>300)
    check("active outline", pg.locator("#outline .ol-item.active").count()==1)
    # internal anchor in text
    pg.evaluate("document.querySelector('#readPane').scrollTop=0")
    pg.click("#doc a[href='#tableaux-et-tâches']")
    pg.wait_for_timeout(700)
    check("anchor link", pg.evaluate("document.querySelector('#readPane').scrollTop")>100)
    # task toggle changes source
    cbs=pg.locator("#doc input[type=checkbox]")
    check("3 tasks", cbs.count()==4, str(cbs.count()))
    cbs.nth(2).check()
    pg.wait_for_timeout(200)
    src=pg.input_value("#src")
    check("task source updated", "- [x] Cocher cette case" in src)
    check("dirty shown", pg.is_visible("#stDirty"))
    # search
    pg.fill("#q","markdown")
    pg.wait_for_timeout(300)
    cnt=pg.inner_text("#cnt")
    check("search count", "/" in cnt, cnt)
    check("marks", pg.locator("mark.md-hit").count()>=3)
    pg.press("#q","Enter")
    check("current mark", pg.locator("mark.md-hit.cur").count()==1)
    pg.fill("#q","zzzzqqq"); pg.wait_for_timeout(300)
    check("no result", pg.inner_text("#cnt")=="Aucun résultat")
    pg.fill("#q","cafe"); pg.wait_for_timeout(300)
    pg.fill("#q","")
    pg.wait_for_timeout(200)
    check("marks cleared", pg.locator("mark.md-hit").count()==0)
    # copy button
    pg.locator(".codewrap .copy").first.click()
    # views
    pg.click(".views button[data-view=source]"); check("source view", pg.is_visible("#srcPane") and not pg.is_visible("#readPane"))
    pg.click(".views button[data-view=split]"); check("split view", pg.is_visible("#srcPane") and pg.is_visible("#readPane"))
    SHOTS and pg.screenshot(path=os.path.join(SHOTS, "03-split.png"))
    # edit source live
    pg.fill("#src","# Édité\n\nBonjour **monde**\n")
    pg.wait_for_timeout(400)
    check("live render", pg.inner_text("#doc h1")=="Édité")
    pg.click(".views button[data-view=read]")
    # themes
    for th in ["dark","sepia","light"]:
        pg.select_option("#selTheme", th) if pg.is_visible("#selTheme") else (pg.click("#menuView summary"), pg.select_option("#selTheme", th))
        bg=pg.evaluate("getComputedStyle(document.querySelector('#doc')).backgroundColor")
        check("theme "+th, pg.evaluate("document.documentElement.dataset.theme")==th)
        if th!="light": SHOTS and pg.screenshot(path=os.path.join(SHOTS, f"04-{th}.png"))
    # format tool on messy text
    pg.click(".views button[data-view=source]")
    pg.fill("#src","Titre\n=====\n\n* a\n* b\n")
    pg.wait_for_timeout(300)
    pg.click("#menuTools summary"); pg.click("[data-act=format]")
    pg.wait_for_timeout(200)
    check("format", pg.input_value("#src")=="# Titre\n\n- a\n- b\n", repr(pg.input_value("#src")))
    # toc insert
    pg.fill("#src","# T\n\n## A\n\n## B\n"); pg.wait_for_timeout(300)
    pg.click("#menuTools summary"); pg.click("[data-act=toc]"); pg.wait_for_timeout(200)
    check("toc insert", "<!-- toc -->" in pg.input_value("#src") and "- [A](#a)" in pg.input_value("#src"), pg.input_value("#src"))
    # lint
    pg.fill("#src","# A\n\n### B\n"); pg.wait_for_timeout(300)
    pg.click("#menuTools summary"); pg.click("[data-act=lint]")
    check("lint dialog", "Niveau de titre sauté" in pg.inner_text("#lintBody"))
    SHOTS and pg.screenshot(path=os.path.join(SHOTS, "05-lint.png"))
    pg.keyboard.press("Escape")
    # save download
    with pg.expect_download() as d:
        pg.click("#menuTools summary"); pg.click("[data-act=save]")
    dl=d.value
    check("download name", dl.suggested_filename=="exemple.md", dl.suggested_filename)
    # html export
    with pg.expect_download() as d2:
        pg.click("#menuTools summary"); pg.click("[data-act=html]")
    check("html export", d2.value.suggested_filename=="exemple.html")
    html=open(d2.value.path(),encoding="utf-8").read()
    check("html standalone", "<!DOCTYPE html>" in html and "<h1" in html and "prefers-color-scheme:dark" in html)
    # reload -> restored
    pg.keyboard.press("Escape"); pg.click(".views button[data-view=read]")
    pg.reload(); pg.wait_for_selector("#doc h1")
    check("restored after reload", pg.inner_text("#doc h1")=="A")
    # multi-file open with image + relative links
    pg.set_input_files("#fileInput",[FILES + "/first.md",FILES + "/second.md",FILES + "/pic.png"])
    pg.wait_for_selector("#doc h1")
    check("first opened", pg.inner_text("#doc h1")=="Premier")
    check("files tab", pg.locator("#files .file-item").count()==3)
    check("local image", pg.evaluate("document.querySelector('#doc img').naturalWidth")==1 and pg.evaluate("document.querySelector('#doc img').src").startswith("blob:"))
    pg.click("#doc a[href='second.md#fin']"); pg.wait_for_timeout(400)
    check("relative nav", pg.inner_text("#doc h1")=="Second")
    pg.click("#doc a[href='first.md']"); pg.wait_for_timeout(300)
    check("relative back", pg.inner_text("#doc h1")=="Premier")
    # latin1 file
    pg.set_input_files("#fileInput",FILES + "/latin1.md"); pg.wait_for_selector("#doc h1 >> text=Café")
    check("cp1252 decoded", "Été à Kinshasa" in pg.inner_text("#doc") and "WINDOWS-1252" in pg.inner_text("#stEnc"), pg.inner_text("#stEnc"))
    # paste dialog
    pg.click("#btnPaste"); pg.fill("#pasteText","# Collé\n\n<script>alert(1)</script><b onclick='x()'>x</b>"); pg.click("#pasteOk")
    pg.wait_for_selector("#doc h1 >> text=Collé")
    check("paste sanitized", pg.locator("#doc script").count()==0 and pg.locator("#doc [onclick]").count()==0)
    # mobile
    pg.set_viewport_size({"width":390,"height":800})
    pg.reload(); pg.wait_for_selector("#doc")
    check("mobile sidebar hidden", not pg.is_visible("#side"))
    pg.click("#btnSide"); check("mobile sidebar opens", pg.is_visible("#side"))
    SHOTS and pg.screenshot(path=os.path.join(SHOTS, "06-mobile.png"))
    b.close()
print(json.dumps({"ok": ok, "fails": fails, "errors": errors}, ensure_ascii=False))
sys.exit(1 if fails or errors else 0)
