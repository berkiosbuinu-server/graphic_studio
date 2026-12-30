# Runtime de feuilles Excel dans BERKIOS Studio

Après importation d'un classeur avec la version desktop, ouvrir **Fichier → Feuilles importées / données Excel**. Choisir une feuille, éditer une cellule puis quitter le champ pour appliquer la modification. Les formules commençant par `=` sont recalculées avec le sous-ensemble pris en charge. Utiliser **Recalculer les formules** pour forcer le recalcul, puis **Appliquer et enregistrer dans le projet** pour exporter le projet BERKIOS modifié.

La grille ne lance pas Excel et ne réexécute pas les macros VBA. Les fonctions non prises en charge restent à vérifier via les diagnostics du moteur.
