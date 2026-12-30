# BERKIOS GRAPHIC v0.7.97 — Exemple de navigation latérale

## Ajout

Le dossier `examples/` contient maintenant `navigation-laterale-contenu-droit.berkios.json`, une maquette importable d’espace de gestion avec une barre latérale et quatre sections : Tableau de bord, Produits, Ventes et Paramètres. Chaque section conserve visuellement le menu et présente son propre contenu à droite.

## Vérification manuelle

1. Importer le fichier depuis **Fichier → Importer**.
2. Passer en **Aperçu**.
3. Cliquer sur les quatre entrées du menu latéral.

## Limite importante

Les boutons utilisent l’action existante `open-interface`. Le runtime ouvre une interface distincte ; la barre latérale est donc répétée dans chaque interface. Le vrai modèle « shell principal persistant + remplacement du seul panneau droit » nécessite encore une action/primitive de navigation dédiée et n’est pas revendiqué comme implémenté dans cette version.
