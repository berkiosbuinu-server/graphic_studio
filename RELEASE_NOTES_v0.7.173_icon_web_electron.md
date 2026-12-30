# BERKIOS GRAPHIC v0.7.173 — rendu des icônes Web / Electron

## Ajouts
- Ajout de `compiler/web/icon-resources.mjs` pour lire les ressources d’icônes embarquées (contrat `schemaVersion: 1`) en URLs Blob locales.
- Prise en charge des manifestes `icons.json` déclarant des fichiers SVG/images ou des codepoints de polices.
- Le runtime Web accepte `mountApp(container, project, { resources })` et affiche les icônes personnalisées sur les widgets `label` et `button`.
- Les polices sont déclarées avec `@font-face`; `destroy()` révoque les URLs et retire les styles injectés.
- Validation des identifiants, chemins relatifs et contenus Base64.
- Documentation d’utilisation Web et Electron dans `compiler/web/ICON_RESOURCES_RUNTIME.md`.

## Vérification
- `npm test` dans `compiler/` : 118 tests réussis.
- `node --check` des modules du runtime : réussi.
- Tests spécifiques : 3 tests passent (SVG hors ligne, police/codepoint, rejet de chemin dangereux).

## Limite
L’adaptateur est utilisable dans une fenêtre Electron qui affiche le runtime Web, mais le dépôt ne contient pas encore de générateur Electron autonome distinct. Les widgets `label` et `button` affichent les icônes personnalisées ; les autres widgets doivent appeler le même résolveur dans leur adaptateur.
