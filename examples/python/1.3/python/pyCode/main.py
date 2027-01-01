# Exemple « Python uniquement » : fonctionne dans l'Aperçu du Studio et dans l'application compilée.
# « app » est fourni par BERKIOS : aucun import n'est nécessaire pour lui.


@app.on("click", "btn_saluer")
def saluer(bouton):
    nom = app["champ_nom"].text.strip()
    app["message"].text = f"Bonjour, {nom} !" if nom else "Écrivez d'abord votre nom."


@app.on("click", "btn_compter")
def compter(bouton):
    # La valeur est gardée dans le composant lui-même.
    app["compteur"].text = str(int(app["compteur"].text or "0") + 1)


@app.on("click", "btn_effacer")
def effacer(bouton):
    app["champ_nom"].text = ""
    app["message"].text = ""
    app["compteur"].text = "0"
