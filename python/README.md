# berkios

```
pip install ./python
berkios init mon-projet.berkios.json
python pyCode/main.py
```

```python
import berkios
app = berkios.load("mon-projet.berkios.json")

@app.on("click", "bouton")
def clic(bouton):
    bouton.text = "Cliqué"

app.emit("click", "bouton")   # exécute le gestionnaire depuis Python
app.save()
```

La bibliothèque agit sur le fichier du projet. Dans le Studio (Aperçu, avec le Bridge), pyCode/main.py reçoit un objet « app » prêt à l’emploi (sans import) : app["nom"].text se lit et s’écrit en direct.

Dans le Studio, projet « Python uniquement » :

```python
def on_click():
    berkios_set("etat", "terminé")
```
