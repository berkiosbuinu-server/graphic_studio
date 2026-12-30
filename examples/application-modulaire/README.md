# Application modulaire BERKIOS

Cet exemple sépare maintenant le code Core des interfaces graphiques.

```text
application-modulaire/
├── berkios.project.json
├── main.bk
└── src/
    ├── screens/
    │   ├── navigation.bk       # fonctions Core et imports
    │   ├── accueil-ui.bk       # interface graphique compilée séparément
    │   └── parametres-ui.bk    # deuxième interface graphique
    └── services/
        └── session.bk
```

Le manifeste associe chaque écran à son fichier déclaratif via `screens[].file`.
Chaque fichier d'écran est un fichier BERKIOS autonome (`application ...`, `type interface`, puis `interface ...`). Le compilateur le compile, ajoute ses interfaces au projet principal et valide `interfaceId` lorsqu'il est fourni. Si `interfaceId` est omis, le fichier doit déclarer exactement une interface et son identifiant est déduit automatiquement.

Les fichiers `.bk` Core restent chargés via `modules[].entry`. Ils peuvent importer les services et fonctions Core comme dans `navigation.bk`.

Depuis la racine du dépôt :

```bash
cd compiler
node bin/berkios.mjs apercu ../examples/application-modulaire/main.bk
```

Le manifeste `berkios.project.json` doit se trouver à côté de `main.bk`.


## Composants réutilisables

Le manifeste accepte un catalogue `components`. Chaque entrée déclare un `id`, un
fichier `.bk` contenant exactement une interface et des `props` par défaut.
Un écran peut instancier ces composants avec `screens[].components` :

```json
{
  "component": "carte-info",
  "id": "carte_accueil",
  "props": { "titre": "Bienvenue", "message": "Contenu personnalisé" },
  "x": 30,
  "y": 170
}
```

Les chaînes du composant peuvent contenir `{{nomDeProp}}`. Les widgets sont clonés
dans l'interface cible, leurs identifiants sont préfixés par l'identifiant de
l'instance et leurs positions sont décalées par `x` et `y`. Les propriétés sont
des valeurs simples (texte, nombre ou booléen). Chaque composant doit déclarer
une seule interface. Les actions qui ciblent des widgets internes sont remappées.
