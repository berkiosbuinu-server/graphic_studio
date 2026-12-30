# BERKIOS GRAPHIC v0.7.299 — Dossier lié mémorisé, modifications externes détectées

Complète la v0.7.298 (cumulative : ce patch contient aussi tous les fichiers de la v0.7.298).

## Ajouts
- **Dossier mémorisé** : le dernier dossier lié est conservé dans le navigateur (IndexedDB). Après un rechargement ou une nouvelle session, un bouton **« Reprendre "nom" »** apparaît dans le ruban : un clic (+ la confirmation d'accès du navigateur) relit le dossier et rétablit l'enregistrement incrémental. Rien n'est relu ni remplacé automatiquement au démarrage (un état non enregistré restauré n'est jamais écrasé).
- **Modifications faites hors du Studio** : le Studio retient la taille et la date de chaque fichier lu ou écrit.
  - À l'enregistrement : si un fichier qu'il s'apprête à écrire ou supprimer a changé sur le disque, il liste ces fichiers et demande avant d'écraser. Les autres fichiers modifiés à la main ne sont jamais touchés.
  - Au retour sur l'onglet (focus) : si le dossier a changé et que rien n'est en cours d'édition, il propose de recharger ; sinon il prévient et laisse le choix à l'enregistrement. Aucune fenêtre d'accès n'est ouverte par cette surveillance.
  - Ce que le Studio écrit lui-même n'est pas signalé comme modification externe.
- **Mémoire** : le Studio ne garde plus une seconde copie du texte du projet pour l'enregistrement incrémental, seulement des empreintes (≈ 0,04 Mo au lieu de ≈ 11 Mo pour 300 interfaces de 80 composants).
- Enregistrer dans un dossier qui contient déjà un projet demande confirmation.

## Vérifications
- +4 tests (Studio : 1314, 1304 réussis, mêmes 10 échecs préexistants).
- Mesure (300 interfaces × 80 composants = 24 000 composants, 11 Mo de texte) : projet assemblé ≈ 26 Mo en mémoire ; `splitProject` ≈ 155 ms, `assembleProject` ≈ 206 ms.

## Limites connues
- **Chargement des interfaces à la demande : non fait.** Le Studio, l'aperçu et l'export lisent `interfaces[].widgets` à une centaine d'endroits de `main.ts` ; le rendre paresseux demande un chantier dédié, à faire avec un navigateur pour le tester. Aux tailles mesurées ci-dessus, la mémoire n'est pas le goulot.
- Non essayé dans un vrai navigateur (disque simulé en test). La mémorisation IndexedDB et la surveillance au focus n'ont pas été exercées en réel.
- Un navigateur peut redemander l'accès au dossier après un redémarrage (choix « Autoriser à chaque visite » de Chrome pour l'éviter).
