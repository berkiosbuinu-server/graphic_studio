# Intégration du registre commun au catalogue Studio

1. Lancer le Bridge et ouvrir BERKIOS GRAPHIC avec une session de compte active.
2. Dans la bibliothèque, cliquer sur « Charger extensions ».
3. Le Studio appelle `POST /api/packages/registry`, valide la réponse et affiche les composants déclaratifs externes dans « Extensions externes ».
4. Chaque entrée montre le paquet, la version et les cibles déclarées.
5. Les entrées restent désactivées tant que le rendu n’est pas relié à un adaptateur vérifié. Le manifeste n’est jamais exécuté par le navigateur.

Le registre lit les racines locales configurées par `BERKIOS_PACKAGE_REGISTRY_PATHS` ou, par défaut, `libraries-repo` et `~/.berkios/packages`. Cette étape connecte le catalogue aux paquets déjà présents sur le Bridge ; elle ne constitue pas encore un registre distant public ni un mécanisme de publication.
