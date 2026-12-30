# BERKIOS GRAPHIC v0.7.70 — Relations entre modèles

## Nouveautés
- `dataRelations` et `relationLayout` dans le projet (facultatifs : les anciens projets restent identiques).
- `studio/src/model/relations.ts` : validation, détection, suivi des renommages, contrôles d'intégrité et plans de cascade.
- `studio/src/relations-editor.ts` : fenêtre Relations façon Access. Ruban Sources de données › Relations / Détecter les relations ; bouton « Relations… » dans le gestionnaire de sources.

## Vue Création de table (éditeur de modèle)
- Remplace l'ancien éditeur en cartes : `studio/src/model-designer.ts` (règles pures testées + vue DOM). `main.ts` ne garde que le câblage (`openDataModelEditor`).
- Champs : `description`, `primaryKey` ; renommages suivis par les relations et les données initiales (`seed`).
- Les tests de présence de texte de `data-model-editor.test.ts` lisent maintenant `main.ts` et `model-designer.ts`.

## Enregistrements et intégrité (rétablis dans cette version)
- Fonctions absentes de l'archive 0.7.69, réécrites dans `main.ts` : lecture, création, modification, suppression, rechargement des tableaux liés, lecture/chargement du formulaire, import JSON/CSV.
- Stockage : SQLite (desktop) ou localStorage (navigateur) pour les modèles « sqlite » ; mémoire de session pour « memory ». NuméroAuto attribué à la création.
- Chaque écriture applique les relations avec intégrité : `checkChildWrite`, `planParentDelete`, `planParentKeyUpdate`.

## Tests
- `tests/relations.test.ts` (10), `tests/model-designer.test.ts` (8) et `tests/model-records-integrity.test.ts` (9, exécute réellement le bloc d'enregistrements de `main.ts`).
- Suite complète : 235/236. Reste en échec le test 108 (pièces jointes FilePicker : `StoredAttachment`, `readFileAsDataUrl`… absents de l'archive d'origine, sans lien avec les modèles).
- Fenêtre Relations vérifiée dans Chromium (glisser-déposer, dialogue, validation, déplacement, suppression).

## Limites
- Les cascades sur SQLite desktop sont exécutées en plusieurs appels successifs (pas de transaction unique) : une erreur au milieu peut laisser une cascade partielle.
- Ruban et gestionnaire de sources non testés dans le Studio complet (Vite non installé ici) : typage et tests unitaires uniquement.
- `scripts/check-consistency.mjs` signalait déjà des incohérences de version avant cette livraison.
