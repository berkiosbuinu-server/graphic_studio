# Correctif de génération Windows — 19 octobre 2026

## Correction

- Corrige l'erreur `Target already exists: cp returned EEXIST` lors du premier assemblage Windows.
- La distribution Electron peut contenir un dossier `resources/app` préexistant. Le moteur copie désormais l'hôte sans échouer sur les fichiers déjà présents, puis supprime l'application Electron par défaut avant d'écrire l'application BERKIOS.
- Ajout d'une régression de test qui simule le dossier `resources/app` présent dans l'hôte Electron.

## Validation

- Tests Bridge : 51 réussis, 0 échec.
- La génération complète sur Windows doit encore être confirmée dans l'environnement utilisateur.
