# BERKIOS GRAPHIC v0.7.45 — Navigation et fenêtres

## Améliorations
- La barre de navigation principale et le menu latéral ouvrent les options configurées dans les propriétés du composant.
- Le menu de la barre de navigation utilise une disposition horizontale ; le menu latéral conserve une disposition verticale.
- Le composant Réduire/Restaurer réduit un panneau à une barre de titre puis le restaure.
- Le composant Agrandir/Plein écran bascule un composant entre sa taille normale et une présentation couvrant la fenêtre d’aperçu.
- Les contrôles gardent leurs actions d’options existantes : lien HTTP(S), cible `#identifiant` ou interface `@nom`.

## Vérifications
- Tests automatisés Node : `npm test`
- Vérification TypeScript : `npm run typecheck`
- Build Vite à vérifier localement après installation des dépendances : `npm run build`
