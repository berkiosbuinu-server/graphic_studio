# Exemple de projet modulaire BERKIOS

Cette structure montre comment séparer l'application en écrans, services et modèles, tout en conservant des imports relatifs entre fichiers.

```text
projet-modulaire/
├── main.bk
└── src/
    ├── screens/
    │   └── accueil.bk
    ├── services/
    │   └── session.bk
    └── models/
```

## Communication entre modules

Un fichier importe un autre fichier avec un chemin relatif et un alias :

```text
importer "src/services/session.bk" comme Session
```

Il appelle ensuite une fonction exportée du module avec `Session.nomFonction(...)`. Les imports peuvent être imbriqués : l'écran `accueil.bk` importe lui-même le service de session. Les cycles d'import sont refusés.

## Exécuter

Depuis ce dossier :

```powershell
node ../../bin/berkios.mjs core main.bk
```

La commande `core` exécute le point d'entrée et résout les chemins relativement au fichier qui contient chaque import.
