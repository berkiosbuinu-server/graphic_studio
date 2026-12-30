# v0.7.141 — Importer Excel depuis le Studio

- Ajout d'une commande **Fichier → Importer un classeur Excel (.xlsx, .xlsm, .xls)**.
- Le dialogue natif accepte les trois extensions demandées et impose une limite de 64 Mio.
- L'import appelle `excel_engine` et crée un projet JSON BERKIOS sans exécuter les macros VBA du classeur.
- Le Studio affiche un résumé du nombre de feuilles, cellules, formules et diagnostics détectés.
- Les métadonnées `excelImport`, `excelWorkbook` et `excelTranslation` sont conservées par le modèle de projet lors de l'ouverture et de la sauvegarde.
- La création de l'installateur desktop prépare la dépendance `xlsx` de `excel_engine` et embarque le moteur dans les ressources de l'application.

## Limites

Il s'agit d'une première intégration : la conversion complète des formules, la traduction générale de VBA, les liaisons externes, les UserForms et la reproduction exacte de la présentation Excel ne sont pas garanties. Le code VBA n'est pas exécuté. Les diagnostics de conversion doivent être vérifiés avant une utilisation en production.

## Vérifications effectuées

- `node --check` sur le processus principal Electron, le preload et le convertisseur.
- `node --test tests/*.test.mjs` dans `excel_engine` : 3 tests réussis.
- Le build complet du Studio et un test avec un véritable classeur n'ont pas été exécutés dans cet environnement.
