# Applications — Python + BERKIOS CODE ensemble

Deux applications où **le code BERKIOS et des blocs Python vivent dans le même script**, au niveau des composants et des fonctions. BERKIOS gère l'interface, la validation, les décisions et les tableaux ; Python apporte ses bibliothèques.

| Fichier | Bibliothèques Python | Ce que BERKIOS fait | Ce que Python fait |
|---|---|---|---|
| `analyse-ventes-numpy-pandas.berkios.json` | NumPy, pandas | DataTable typé, formulaire validé, filtres par région, cartes de synthèse, couleur de la tendance (`si "$pente" < 0 …`) | NumPy tire 300 ventes reproductibles (graine) ; pandas calcule total, panier moyen, médiane, groupes par région ; `np.polyfit` donne la tendance hebdomadaire ; une « console pandas » évalue une expression sur le tableau |
| `atelier-facturation-pdf-excel.berkios.json` | Pillow, ReportLab, openpyxl | Lignes de facture, totaux HT / TVA / TTC (commandes de calcul), numérotation, suivi des factures dans un 2ᵉ DataTable | Pillow dessine un logo PNG ; ReportLab produit la facture PDF (logo intégré, pages multiples) ; openpyxl écrit un classeur Excel avec de vraies formules |

## Utilisation
**Fichier → Importer** dans le Studio, puis **Aperçu**. Le Bridge BERKIOS doit tourner et Python 3.10+ être installé ; les bibliothèques se gèrent dans **Sources de données → Bibliothèques externes** (NumPy, pandas, Pillow, ReportLab, openpyxl y sont au catalogue). Pour l'application de facturation, définissez le **dossier du projet** dans les paramètres du Studio : les fichiers sont écrits dans son sous-dossier `factures/` (sinon dans le dossier courant du Bridge ; le chemin complet est toujours affiché sous les tableaux).

Régénération des fichiers : `node scripts/build-python-ventes-example.mjs` et `node scripts/build-python-facturation-example.mjs`.

## Comment mélanger Python et BERKIOS (le modèle utilisé par les deux exemples)
```text
fonction analyser
  dt-exporter "ventes" "$donnees" json total          # BERKIOS prépare la donnée
  python :                                            # bloc Python : indenté, code Python brut
    import json
    import pandas as pd
    df = pd.DataFrame(json.loads({{berkios.$donnees}}))
    print(round(df["montant"].sum()), target="$total", end="")   # Python renvoie une valeur
  set "k_total" "{$total} €"                          # BERKIOS reprend la main
  si "$pente" < 0 alors tendance_baisse
```
- **Entrée** : `{{berkios.nom}}` (texte d'un composant) ou `{{berkios.$variable}}` (variable BERKIOS) sont remplacés par un **littéral Python sûr**. Ils arrivent **toujours comme texte** : `int(...)` / `float(...)` côté Python.
- **Sortie** : `print(valeur, target="$variable", end="")` écrit une variable BERKIOS ; `target="composant"` écrit directement dans un composant. Mettre `end=""` évite un retour à la ligne final. Un `print` **sans** `target` affiche un message à l'écran.
- **Données structurées** : passer par du JSON (`json.dumps` côté Python, `dt-remplir "tableau" "$json"` côté BERKIOS ; `dt-exporter … json` dans l'autre sens).
- **Erreurs** : une exception Python arrête le script avec son message (`$python_ok` = `false`, `$python_erreur`). Pour une erreur « attendue » (expression saisie par l'utilisateur), l'attraper dans Python et la renvoyer par `print` (voir la console pandas).
- **Conditions et répétitions** : le code des composants n'a pas de blocs `si` / `repeter` multilignes ; on appelle une fonction (`si … alors ma_fonction`, `repeter 3 ma_fonction`) et c'est cette fonction qui contient le bloc `python :`.

## Pièges rencontrés (à connaître)
- **Chaque bloc est un processus Python neuf, sans mémoire** : rien ne persiste d'un bloc au suivant (ni variables, ni imports). Les données vivent dans les composants et les variables BERKIOS ; chaque bloc ré-importe ses bibliothèques (mesuré ici : ≈ 50 ms pour Python seul, ≈ 130 ms avec NumPy, ≈ 300 ms avec pandas).
- **Taille d'un bloc : 100 000 caractères au maximum**, données interpolées comprises (≈ 800 lignes de tableau en JSON). Au-delà, filtrer ou agréger côté BERKIOS avant d'appeler Python.
- Un nom de fonction ne doit pas être celui d'une commande (`evaluer` est refusé : « déjà le nom d'une commande »).
- Un JSON écrit entre apostrophes dans `dt-remplir '…'` ne doit pas contenir d'apostrophe (utiliser une variable, comme le fait `generer`).
- Une comparaison est numérique seulement si le nombre de droite est écrit **sans guillemets** : `si "$pente" < 0`.
- Le composant **Image** ne peut pas être changé par le code (il ne prend que des images intégrées au projet) : un graphique Matplotlib se sauvegarde donc en fichier plutôt qu'il ne s'affiche dans l'application.
- Le code Python s'exécute **sans bac à sable** : n'exécuter que du code de confiance (la console pandas de l'exemple évalue du texte saisi : acceptable pour une démo locale, pas pour une application distribuée).

## Corrections du moteur livrées avec ces exemples (`bridge/python-engine.mjs`)
Les tests de ces applications avec le **vrai** Python ont mis en évidence deux défauts, corrigés :
1. **Dossier de travail ignoré** : `workingDirectory` était validé puis jamais appliqué ; les fichiers Python partaient dans le dossier courant du Bridge au lieu du dossier du projet.
2. **Blocs volumineux refusés** : le code passait par `python -c`, limité par le système (≈ 32 000 caractères sous Windows, ≈ 128 Ko sous Linux — erreur `E2BIG`). Il passe maintenant par l'entrée standard (UTF-8).
Tests ajoutés : `bridge/tests/python-engine.test.mjs` (2 tests).

## Limites (non masquées)
- Testé avec Python 3.12, NumPy 2.5.4, pandas 3.0.6, Pillow 13, ReportLab 5, openpyxl 3.1 : `studio/tests/example-python-analyse-ventes.test.ts` (8 tests) et `example-python-facturation.test.ts` (8 tests) exécutent le **vrai moteur Python du Bridge** branché sur le moteur de script du Studio (pas de Python simulé), relisent le PDF (`pdftotext`, pages), l'image (PNG 240×240) et le classeur (formules).
- **Non vérifié ici** : le Studio complet n'a pas été lancé (clics, mise en page à l'écran), aucun build Flutter / Tauri n'a été fait, et **Windows n'a pas été testé** (la correction de la limite de ligne de commande est validée sous Linux avec un bloc de 90 000 caractères, au-delà de la limite Windows).
- Applications compilées : sous Windows/Linux/macOS le runtime Python embarqué est prévu (moteur 1.2) ; Android et Web restent sujets aux limites décrites dans `BERKIOS_PYTHON_ENGINE_1_4_AUTOMATIC_INTEGRATION.md` (NumPy/pandas sur Android : disponibilité des *wheels* à confirmer à la compilation). Ces deux exemples ciblent le bureau.
- L'export **site web** d'un DataTable rempli par code donne un tableau vide (voir `examples/application/donnees/README.md`).
