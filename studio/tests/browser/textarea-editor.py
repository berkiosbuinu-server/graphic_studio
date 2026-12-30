"""Test réel (Chromium) de l'éditeur TextArea : Entrée, Tab, gras, surlignage, effets, collage sécurisé,
défilement, alignement, orientation, bordures, lecture seule…  Facultatif (non lancé par `node --test`).

Prérequis : `pip install playwright && playwright install chromium`, et esbuild (`npx esbuild`).
Lancement  : python studio/tests/browser/textarea-editor.py
"""
import os, shutil, subprocess, tempfile
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
STUDIO = os.path.abspath(os.path.join(HERE, "..", ".."))
BUILD = tempfile.mkdtemp(prefix="berkios-ta-")
ESBUILD = [shutil.which("esbuild")] if shutil.which("esbuild") else ["npx", "esbuild"]
subprocess.run(ESBUILD + [ os.path.join(STUDIO, "src", "textarea-view.ts"), "--bundle", "--format=iife", "--global-name=TA", "--outdir=" + BUILD, "--log-level=error"], check=True, cwd=STUDIO, shell=(os.name == "nt"))
shutil.copy(os.path.join(HERE, "textarea-page.html"), os.path.join(BUILD, "page.html"))
shutil.copy(os.path.join(STUDIO, "src", "style.css"), os.path.join(BUILD, "style.css"))
import json
res = []
def check(name, cond, extra=""):
    res.append((name, bool(cond), extra)); print(("OK  " if cond else "FAIL"), name, extra)

with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={"width":900,"height":700})
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("file://" + os.path.join(BUILD, "page.html").replace(os.sep, "/"))
    base = dict(rich=True,html="",toolbar=True,placeholder="Écrivez ici",readOnly=False,spellcheck=False,maxLength=0,vAlign="top",hAlign="left",orientation="horizontal",direction="ltr",scroll="auto",scrollThin=False,wrap=True,tabMode="tab",tabSize=4,resize="none",lineHeight=1.4,letterSpacing=0,padding=8,borderStyle="solid",borderWidth=1,borderColor="#98a2b3",borderSides="trbl",borderRadius=6,textEffect="none",boxEffect="none",effectColor="#2563eb",highlightColor="#fff59d")
    def mk(cfg, value=None, host="host"):
        pg.evaluate("([h,c,v]) => mk(h,c,v === null ? undefined : v)", [host, {**base, **cfg}, value])
    val = lambda: pg.evaluate("document.querySelector('#host textarea.ta-shadow').value")
    ed = "#host .ta-editor"

    # 1. Saisie multiligne : Entrée + Tab
    mk({})
    pg.click(ed); pg.keyboard.type("Ligne 1"); pg.keyboard.press("Enter"); pg.keyboard.press("Tab"); pg.keyboard.type("Ligne 2 retrait"); pg.keyboard.press("Enter"); pg.keyboard.press("Enter"); pg.keyboard.type("Ligne 4")
    check("Entrée crée des lignes, Tab insère une tabulation", val() == "Ligne 1\n\tLigne 2 retrait\n\nLigne 4", repr(val()))
    check("la façade <textarea> reçoit l'événement input (liaisons)", pg.evaluate("window.vals.w1") == val())
    check("pas de <div> parasite (un seul modèle de ligne)", "<div" not in pg.inner_html(ed))
    # Shift+Tab
    pg.keyboard.press("Home"); pg.keyboard.press("ArrowUp"); pg.keyboard.press("ArrowUp"); pg.keyboard.press("Home"); pg.keyboard.press("ArrowRight")
    # 2. Gras / italique / surlignage via la barre d'outils
    mk({}, None)
    pg.click(ed); pg.keyboard.type("Bonjour monde"); pg.keyboard.press("Control+a")
    pg.click("#host [data-ta-cmd=bold]"); pg.click("#host [data-ta-cmd=italic]")
    h = pg.inner_html(ed)
    check("gras + italique appliqués", ("font-weight: bold" in h or "<b>" in h) and ("font-style: italic" in h or "<i>" in h), h)
    pg.click("#host [data-ta-cmd=highlight]")
    h = pg.inner_html(ed)
    check("surlignage appliqué (couleur de fond)", "background-color" in h, h)
    check("le texte brut reste intact", val() == "Bonjour monde", repr(val()))
    # effet sur la sélection
    pg.select_option("#host [data-ta-effect]", "glow")
    h = pg.inner_html(ed)
    check("effet « lueur » appliqué à la sélection", "text-shadow" in h, h)
    pg.select_option("#host [data-ta-size]", "24")
    check("taille appliquée", "font-size:24px" in pg.inner_html(ed).replace(" ",""))
    # couleur
    pg.evaluate("document.querySelector('#host [data-ta-fc]').value='#00aa00'")
    pg.click("#host [data-ta-cmd=foreColor]")
    check("couleur du texte appliquée", "rgb(0, 170, 0)" in pg.inner_html(ed) or "#00aa00" in pg.inner_html(ed), pg.inner_html(ed)[:200])
    # effacer le format
    pg.keyboard.press("Control+a"); pg.click("#host [data-ta-cmd=removeFormat]")
    check("effacer la mise en forme", "background-color" not in pg.inner_html(ed) and "font-weight" not in pg.inner_html(ed), pg.inner_html(ed))
    # sans sélection : message
    pg.evaluate("window.events.length=0")
    pg.click(ed); pg.keyboard.press("End"); pg.wait_for_timeout(150); pg.select_option("#host [data-ta-size]", "18")
    check("effet/taille sans sélection : message à l'utilisateur", len(pg.evaluate("window.events")) >= 1)

    # 3. Persistance à la reconstruction du canevas
    mk({}, None); pg.click(ed); pg.keyboard.type("Texte "); pg.keyboard.press("Control+b"); pg.keyboard.type("gras"); 
    t = val(); html_before = pg.inner_html(ed)
    mk({}, t)  # re-rendu avec la valeur d'exécution
    check("re-rendu : le texte est restitué", val() == t == "Texte gras", repr(val()))
    check("re-rendu : la mise en forme est restituée", ("<b>" in pg.inner_html(ed) or "font-weight" in pg.inner_html(ed)), pg.inner_html(ed))

    # 4. .value / focus / reset comme un <textarea> natif
    pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = 'défini par le code\\nligne 2'")
    check("écrire .value met à jour l'éditeur", "défini par le code" in pg.inner_text(ed) and pg.inner_text(ed).count("\n") >= 1)
    pg.evaluate("document.querySelector('#host textarea.ta-shadow').focus()")
    check("focus() de la façade met le curseur dans l'éditeur", pg.evaluate("document.activeElement.classList.contains('ta-editor')"))
    pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = ''")
    check("vider .value vide l'éditeur et affiche le texte indicatif", pg.evaluate("document.querySelector('#host .ta-editor').classList.contains('is-empty')"))
    ph = pg.evaluate("getComputedStyle(document.querySelector('#host .ta-editor'),'::before').content")
    check("texte indicatif visible", "Écrivez ici" in ph, ph)

    # 5. Collage sécurisé
    mk({}); pg.click(ed)
    pg.evaluate("""() => { const e=document.querySelector('#host .ta-editor'); const dt=new DataTransfer();
      dt.setData('text/html','<p>x<script>window.__pwn=1</script><b onclick=\"window.__pwn=2\">gras</b><img src=x onerror=\"window.__pwn=3\"></p>');
      dt.setData('text/plain','x gras'); e.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true})); }""")
    h = pg.inner_html(ed)
    check("collage : HTML dangereux purgé", "script" not in h and "onclick" not in h and "onerror" not in h and "<img" not in h, h)
    check("collage : mise en forme sûre conservée", "gras" in h and "<b>" in h, h)
    check("collage : aucun code exécuté", pg.evaluate("window.__pwn === undefined"))

    # 6. Longueur maximale
    mk({"maxLength": 10}); pg.click(ed); pg.keyboard.type("0123456789ABCDEF")
    check("longueur maximale respectée", val() == "0123456789", repr(val()))
    # 7. Tab en mode espaces / focus
    mk({"tabMode":"spaces","tabSize":3}); pg.click(ed); pg.keyboard.type("a"); pg.keyboard.press("Tab"); pg.keyboard.type("b")
    check("Tab → espaces", val() == "a   b", repr(val()))
    mk({"tabMode":"focus"}); pg.click(ed); pg.keyboard.type("a"); pg.keyboard.press("Tab")
    check("Tab → passe au champ suivant (rien inséré)", val() == "a", repr(val()))
    mk({"tabMode":"tab"}); pg.click(ed); pg.keyboard.type("a"); pg.keyboard.press("Tab"); pg.keyboard.press("Shift+Tab")
    check("Maj+Tab retire la tabulation", val() == "a", repr(val()))

    # 8. Défilement : débordement + barre
    mk({"scroll":"always"}); pg.click(ed)
    pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = Array.from({length:60},(_,i)=>'ligne '+i).join('\\n')")
    m = pg.evaluate("(() => { const s=document.querySelector('#host .ta-scroll'); return [s.scrollHeight>s.clientHeight, getComputedStyle(s).overflowY]; })()")
    check("long texte : la zone défile (barre toujours visible)", m[0] and m[1] == "scroll", str(m))
    mk({"scroll":"hidden"}); pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = Array.from({length:60},(_,i)=>'l'+i).join('\\n')")
    m = pg.evaluate("(() => { const s=document.querySelector('#host .ta-scroll'); return [s.scrollHeight>s.clientHeight, getComputedStyle(s).scrollbarWidth, s.offsetWidth-s.clientWidth]; })()")
    check("barre masquée mais défilement conservé", m[0] and m[1] == "none" and m[2] == 0, str(m))

    # 9. Alignement vertical haut / milieu / bas
    pos = {}
    for v in ("top","middle","bottom"):
        mk({"vAlign": v, "placeholder":""}); pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = 'X'")
        pos[v] = pg.evaluate("(() => { const f=document.querySelector('#host .ta-scroll').getBoundingClientRect(), e=document.querySelector('#host .ta-editor').getBoundingClientRect(); return [e.top-f.top, f.bottom-e.bottom]; })()")
    check("alignement haut : texte collé en haut", pos["top"][0] < 2 and pos["top"][1] > 50, str(pos["top"]))
    check("alignement milieu : texte centré", abs(pos["middle"][0]-pos["middle"][1]) < 3 and pos["middle"][0] > 20, str(pos["middle"]))
    check("alignement bas : texte collé en bas", pos["bottom"][1] < 2 and pos["bottom"][0] > 50, str(pos["bottom"]))
    # alignement horizontal
    xs = {}
    for a in ("left","center","right"):
        mk({"hAlign": a}); pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = 'X'")
        xs[a] = pg.evaluate("getComputedStyle(document.querySelector('#host .ta-editor')).textAlign")
    check("alignement horizontal appliqué", xs == {"left":"left","center":"center","right":"right"}, str(xs))

    # 10. Orientation
    wm = {}
    for o in ("horizontal","vertical-rl","vertical-lr","bottom-up"):
        mk({"orientation": o}); pg.evaluate("document.querySelector('#host textarea.ta-shadow').value = 'Texte vertical\\nsur deux colonnes'")
        wm[o] = pg.evaluate("(() => { const e=document.querySelector('#host .ta-editor'); const r=e.getBoundingClientRect(); return [getComputedStyle(e).writingMode, Math.round(r.width), Math.round(r.height)]; })()")
    check("orientation horizontale", wm["horizontal"][0].startswith("horizontal"), str(wm["horizontal"]))
    check("orientation verticale (rl)", wm["vertical-rl"][0] == "vertical-rl", str(wm["vertical-rl"]))
    check("orientation verticale (lr)", wm["vertical-lr"][0] == "vertical-lr", str(wm["vertical-lr"]))
    check("orientation bas → haut", wm["bottom-up"][0] in ("sideways-lr","vertical-lr"), str(wm["bottom-up"]))
    mk({"orientation":"vertical-rl"}); pg.click(ed); pg.keyboard.type("abc")
    check("saisie possible en orientation verticale", val() == "abc", repr(val()))

    # 11. Bordures / effets / lecture seule / désactivation
    mk({"borderStyle":"dashed","borderWidth":3,"borderColor":"#ff0000","borderSides":"b","borderRadius":14,"textEffect":"glow","boxEffect":"shadow"})
    cs = pg.evaluate("(() => { const f=getComputedStyle(document.querySelector('#host .ta-frame')); const e=getComputedStyle(document.querySelector('#host .ta-editor')); return [f.borderBottomStyle, f.borderBottomWidth, f.borderTopWidth, f.borderBottomColor, f.borderTopLeftRadius, f.boxShadow !== 'none', e.textShadow !== 'none']; })()")
    check("bordure basse en tirets rouge, sans autres côtés", cs[:5] == ["dashed","3px","0px","rgb(255, 0, 0)","14px"], str(cs))
    check("ombre du cadre et lueur du texte actives", cs[5] and cs[6], str(cs))
    mk({"readOnly": True}); 
    check("lecture seule : non éditable, sans barre d'outils", pg.evaluate("document.querySelector('#host .ta-editor').getAttribute('contenteditable')") == "false" and pg.locator("#host .ta-toolbar").count() == 0)
    mk({"rich": False}); pg.click(ed); pg.keyboard.type("a"); pg.keyboard.press("Enter"); pg.keyboard.type("b")
    ce = pg.evaluate("document.querySelector('#host .ta-editor').getAttribute('contenteditable')")
    check("saisie simple : texte brut multiligne, sans barre d'outils", val() == "a\nb" and pg.locator("#host .ta-toolbar").count() == 0, f"{ce} {val()!r}")
    mk({}); pg.evaluate("document.querySelector('#host textarea.ta-shadow').disabled = true"); pg.wait_for_timeout(50)
    check("désactiver la façade verrouille l'éditeur", pg.evaluate("document.querySelector('#host .ta-editor').getAttribute('contenteditable')") == "false")
    mk({}); pg.evaluate("document.querySelector('#host textarea.ta-shadow').setAttribute('aria-invalid','true')"); pg.wait_for_timeout(50)
    check("champ invalide : cadre signalé", pg.evaluate("document.querySelector('#host .ta-frame').classList.contains('is-invalid')"))
    # contenu initial
    mk({"html":"<b>Gras</b> et <mark style=\"background-color:#ffff00\">surligné</mark>"})
    check("contenu initial enrichi affiché et exposé en texte brut", val() == "Gras et surligné" and "<mark" in pg.inner_html(ed), repr(val()))
    check("la façade <textarea> n'est jamais visible", pg.evaluate("getComputedStyle(document.querySelector('#host textarea.ta-shadow')).display") == "none")
    check("aucune erreur JavaScript", not errs, str(errs))
    pg.screenshot(path=os.path.join(BUILD, "textarea.png")); b.close()
bad=[r for r in res if not r[1]]
print(f"\n{len(res)-len(bad)}/{len(res)} OK")

raise SystemExit(1 if bad else 0)
