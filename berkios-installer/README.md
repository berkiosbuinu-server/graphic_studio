# berkios-installer

Applications de bureau pour les projets « Python uniquement » : un client Flutter générique affiche l'interface,
Python (embarqué avec PyInstaller) exécute `pyCode/main.py`. Rien n'est traduit en Dart.

Prérequis : Python 3.10+, Flutter et les outils de compilation de la plateforme.

```
pip install ./python ./berkios-installer
berkios-installer build windows mon-projet.berkios.json -o dist
```

Composants : label, button, input, checkbox, switch, slider, dropdown, select, panel (défilement compris), image (data URI),
radio, datepicker, kpi, chart (bar, line, pie), table et datatable.

Depuis `pyCode/main.py` :

```python
app["case"].value                      # saisie ; .text reste le libellé
app["tableau"].columns = "nom:Nom, age:Âge"
app["tableau"].rows = [{"nom": "Ada", "age": 36}]
app["graphique"].chartValues = [3, 5, 2]
```

Dans l'Aperçu du Studio, seul `.text` agit en direct : ces exemples valent pour l'application compilée.
Cibles : windows, linux, macos (chacune compilée sur son propre système). Android, iOS et web : pas encore.
