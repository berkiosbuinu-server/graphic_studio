# BERKIOS SETUP et BERKIOS Store

## Ajouts
- `berkios_setup/` : notre installateur (moteur Rust), à la place d'Inno Setup.
- `store/` : marché en ligne (API, page `/store`, modération, déploiement Docker + HTTPS).

- Studio : bouton « Publier sur BERKIOS Store » (résultat d'un build Windows et ruban Déploiement),
  routes du Bridge `/api/store/inspect` et `/api/store/publish`.
- Store : une fiche approuvée renvoyée à l'identique reste en ligne.

## Changements
- Le Studio produit un `.bksp` et un `Setup.exe` pour les builds Windows (moteurs natif et Flutter).
- `configure-inno-setup.ps1` supprimé.
- L'assistant d'installation est précompilé : plus de compilation Rust à chaque installateur.

## Corrections apportées à BERKIOS SETUP 3.0
- La désinstallation ne supprime plus tout le dossier, seulement les fichiers installés.
- L'adaptateur du Designer vise le moteur `native` (l'ancien `berkios` n'existe plus).
- Le Store ne laisse plus lister ni télécharger sans clé une application non approuvée.
- Le catalogue affiche la version la plus haute, et non la dernière envoyée.

## Vérifié / non vérifié
- Tests du Bridge : 442 réussis, 4 ignorés, 2 échecs déjà présents avant ces changements
  (fichiers générés `textfield` et `datatable` à régénérer). Tests Desktop : 30 sur 30.
- Publication : essayée dans Chrome avec le vrai Bridge et un faux Store.
- Rust : seule la détection du paquet dans l'exécutable a été compilée et testée. Le moteur et
  l'assistant d'installation n'ont pas été compilés ; à faire sous Windows avec `build-engine.bat`.
- Store : règles d'accès vérifiées avec des modules FastAPI simulés. Lancer `tests/test_store.py`.

## À savoir
- Une application installée auparavant avec Inno Setup n'est pas reconnue comme mise à jour :
  la désinstaller d'abord.
