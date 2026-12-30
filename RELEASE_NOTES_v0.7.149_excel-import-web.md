# BERKIOS GRAPHIC v0.7.149 — Import Excel dans le Studio navigateur

## Changements
- Le menu **Fichier → Importer un classeur Excel (.xlsx, .xlsm, .xls)** fonctionne aussi dans le Studio web.
- Le navigateur ouvre un sélecteur local, lit le classeur dans la mémoire du navigateur et génère un projet BERKIOS autonome ; le classeur n'est pas envoyé à un serveur.
- Les feuilles, cellules, formules reconnues, formats numériques, plages, noms définis et tables sont conservés dans `excelWorkbook` / `excelTables`.
- Les diagnostics signalent les formules inconnues et la présence d'un projet VBA binaire. Le code VBA n'est jamais exécuté.
- L'importation web utilise SheetJS depuis un CDN ; une connexion réseau est requise pour charger le lecteur Excel. L'import natif Electron continue d'utiliser le pont desktop.
- Limite de sécurité/ressources : classeurs de 100 Mo maximum dans le navigateur ; les tables générées sont plafonnées à 100 colonnes et 10 000 lignes par feuille.

## Vérifications
- `tsc --noEmit` : réussi.
- Tests ciblés Studio : 5 réussis.
- Tests Excel Engine : 13 réussis.
- Le build Vite complet n'a pas été exécuté, car les dépendances du Studio ne sont pas installées dans cet environnement.

## Limites connues
- La conversion VBA binaire n'est pas effectuée dans le navigateur. Pour traduire les macros, exporter les modules VBA et les passer au moteur desktop/CLI.
- Le traducteur de formules est partiel ; les formules inconnues sont conservées avec diagnostics, pas garanties équivalentes à Excel.
