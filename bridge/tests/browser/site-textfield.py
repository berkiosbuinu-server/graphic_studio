"""Test réel (Chromium) d'un site publié contenant des champs de texte simples (TextField) : avec et sans JavaScript.
Facultatif (non lancé par `node --test`). Prérequis : pip install playwright && playwright install chromium.
Lancement : python bridge/tests/browser/site-textfield.py   (variable SHOTS=dossier pour conserver les captures d'écran)
"""
import os, subprocess, sys, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", ".."))
SITE = tempfile.mkdtemp(prefix="berkios-site-tf-")
SHOTS = os.environ.get("SHOTS") or SITE
GEN = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "site-textfield-gen.mjs"), encoding="utf8").read().replace("__ROOT__", ROOT.replace(os.sep, "/")).replace("__SITE__", SITE.replace(os.sep, "/"))
gen_path = os.path.join(SITE, "gen.mjs"); open(gen_path, "w", encoding="utf8").write(GEN)
subprocess.run(["node", gen_path], check=True, env=dict(os.environ, NODE_OPTIONS="--experimental-strip-types"))
BASE = "file://" + SITE.replace(os.sep, "/")
from playwright.sync_api import sync_playwright
res = []
def check(n, c, x=""):
    res.append(bool(c)); print("OK  " if c else "FAIL", n, x)
I = lambda k: f"#tf-{k}-input"
def float_top(pg, k):
    return pg.evaluate(f"(()=>{{const l=document.querySelector('#tf-{k}-input ~ .tf-float');const f=document.querySelector('#tf-{k}-input').closest('.tf-frame').getBoundingClientRect();return Math.round(l.getBoundingClientRect().top-f.top)}})()")
with sync_playwright() as p:
    b = p.chromium.launch()
    # --- sans JavaScript
    ctx = b.new_context(java_script_enabled=False, viewport={"width": 700, "height": 760}, device_scale_factor=2); pg = ctx.new_page(); pg.goto(BASE + "/index.html")
    check("sans JS : champ visible et saisissable", pg.is_visible(I("ville")))
    t0 = float_top(pg, "ville")
    pg.click(I("ville")); pg.keyboard.type("goma")
    pg.wait_for_timeout(350)
    t1 = float_top(pg, "ville")
    check("sans JS : le libellé flotte quand le champ est rempli (CSS seul)", t1 < t0 - 6 and t1 <= 8, f"{t0} -> {t1}")
    check("sans JS : bouton d'effacement visible quand le champ est rempli", pg.is_visible("#tf-ville-input ~ .tf-clear"))
    pg.fill(I("ville"), "")
    check("sans JS : bouton d'effacement caché quand le champ est vide", not pg.is_visible("#tf-ville-input ~ .tf-clear"))
    check("sans JS : <datalist> native de repli", pg.locator("datalist#tf-ville-dl option").count() == 6 and pg.get_attribute(I("ville"), "list") == "tf-ville-dl")
    check("sans JS : lecture seule respectée", pg.get_attribute(I("ro"), "readonly") is not None)
    ctx.close()
    # --- avec JavaScript
    ctx = b.new_context(viewport={"width": 700, "height": 760}, device_scale_factor=2); pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(BASE + "/index.html"); pg.wait_for_timeout(200)
    check("avec JS : champs activés", pg.locator("[data-tf-bound='1']").count() == 6, str(pg.locator("[data-tf-bound='1']").count()))
    check("avec JS : <datalist> retirée (la liste du champ la remplace)", pg.get_attribute(I("ville"), "list") is None)
    pg.click(I("ville")); pg.keyboard.type("jean-pierre")
    v = pg.input_value(I("ville"))
    check("casse « chaque mot » pendant la frappe", v == "Jean-Pierre", v)
    check("compteur à jour (11 / 20)", pg.inner_text("#tf-ville-input ~ * >> nth=0") != None and pg.locator("[data-tf-counter]").first.inner_text() == "11 / 20", pg.locator("[data-tf-counter]").first.inner_text())
    pg.click("#tf-ville-input ~ .tf-clear")
    check("effacer : champ vidé et focus conservé", pg.input_value(I("ville")) == "" and pg.evaluate("document.activeElement.id") == "tf-ville-input")
    check("effacer : compteur remis à 0", pg.locator("[data-tf-counter]").first.inner_text() == "0 / 20")
    # suggestions
    pg.keyboard.type("gom")
    opts = pg.locator("#tf-ville-list li")
    check("suggestions : liste ouverte avec correspondances", pg.is_visible("#tf-ville-list") and opts.count() == 2 and pg.get_attribute(I("ville"), "aria-expanded") == "true", str(opts.count()))
    check("suggestions : partie saisie surlignée", pg.locator("#tf-ville-list li mark").first.inner_text().lower() == "gom")
    pg.keyboard.press("ArrowDown"); pg.keyboard.press("ArrowDown")
    check("suggestions : élément actif annoncé (aria-activedescendant)", pg.get_attribute("#tf-ville-list li:nth-child(2)", "aria-selected") == "true" and pg.get_attribute(I("ville"), "aria-activedescendant") == "tf-ville-list-o1")
    pg.keyboard.press("Enter")
    check("suggestions : Entrée choisit, liste refermée", pg.input_value(I("ville")) == "Gomme (test)" and not pg.is_visible("#tf-ville-list") and pg.get_attribute(I("ville"), "aria-expanded") == "false", pg.input_value(I("ville")))
    pg.fill(I("ville"), ""); pg.keyboard.type("el")
    check("suggestions : insensible aux accents (el → Éléphant)", pg.locator("#tf-ville-list li").count() == 1 and pg.locator("#tf-ville-list li").first.inner_text() == "Éléphant")
    pg.keyboard.press("Escape")
    check("suggestions : Échap referme", not pg.is_visible("#tf-ville-list"))
    pg.fill(I("ville"), ""); pg.keyboard.type("go")
    pg.locator("#tf-ville-list li").first.click()
    check("suggestions : choix à la souris sans perdre le focus", pg.input_value(I("ville")) == "Goma" and pg.evaluate("document.activeElement.id") == "tf-ville-input")
    # espaces
    pg.fill(I("ville"), ""); pg.keyboard.type("  a   b  "); pg.keyboard.press("Tab")
    check("espaces : supprimés aux extrémités et regroupés en quittant le champ", pg.input_value(I("ville")) == "A B", repr(pg.input_value(I("ville"))))
    # Entrée -> suivant
    pg.click(I("tel")); pg.keyboard.type("812345678"); pg.keyboard.press("Enter")
    check("Entrée passe au champ suivant", pg.evaluate("document.activeElement.id") == "tf-nom-input", pg.evaluate("document.activeElement.id"))
    check("clavier mobile : inputmode tel", pg.get_attribute(I("tel"), "inputmode") == "tel")
    # présentation
    check("libellé au-dessus", pg.locator("label.tf-label").count() == 1 and pg.locator("label.tf-label").inner_text().startswith("Nom complet"))
    check("label cliquable donne le focus", (pg.click("#tf-ville-input ~ .tf-float", force=True) or True) and pg.evaluate("document.activeElement.id") in ("tf-ville-input",))
    pg.wait_for_timeout(350)
    focus_shadow = pg.evaluate("getComputedStyle(document.querySelector('#tf-ville-input').closest('.tf-frame')).boxShadow")
    check("anneau de focus à la couleur d'accent", focus_shadow != "none" and "3px" in focus_shadow, focus_shadow)
    pill = pg.evaluate("getComputedStyle(document.querySelector('#tf-pilule-input').closest('.tf-frame')).borderRadius")
    check("variante pilule : arrondi complet", float(pill.replace('px','')) >= 28, pill)
    check("lecture seule : pas de bouton d'effacement", pg.locator("#tf-ro-input ~ .tf-clear").count() == 0)
    pg.screenshot(path=os.path.join(SHOTS, "desktop.png"), full_page=True)
    # champ étroit : le compteur est masqué par la requête de conteneur
    check("champ étroit : compteur masqué (requête de conteneur)", not pg.locator("#tf-etroit-input").locator("xpath=ancestor::div[contains(@class,'tf-root')]//*[@data-tf-counter]").is_visible())
    check("aucune erreur de console", not errs, "; ".join(errs))
    ctx.close()
    # --- mobile
    ctx = b.new_context(viewport={"width": 375, "height": 740}, device_scale_factor=2, has_touch=True, is_mobile=True); pg = ctx.new_page(); pg.goto(BASE + "/index.html"); pg.wait_for_timeout(200)
    sw = pg.evaluate("document.documentElement.scrollWidth")
    check("mobile 375 px : pas de défilement horizontal de la page", sw <= 376, str(sw))
    h = pg.evaluate("document.querySelector('#tf-ville-input').closest('.tf-frame').getBoundingClientRect().height")
    check("mobile : cible tactile d'au moins 44 px", h >= 44, str(h))
    fs = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('#tf-ville-input')).fontSize)")
    check("mobile : police 16 px minimum (pas de zoom automatique)", fs >= 16, str(fs))
    pg.screenshot(path=os.path.join(SHOTS, "mobile.png"), full_page=True)
    ctx.close(); b.close()
print(f"{sum(res)}/{len(res)} contrôles réussis"); sys.exit(0 if all(res) else 1)
