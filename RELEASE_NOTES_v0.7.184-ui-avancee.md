# v0.7.184 — Extension des commandes UI avancées

Ajout de 25 commandes au langage de scripts des composants Studio :
navigation et paramètres de route, ouverture/fermeture de modales, menu contextuel,
activation d’onglets, sélection/tri/filtrage de tableaux, grille de données,
graphiques, cartes, Kanban, calendrier, glisser-déposer, infobulles, toast,
états de chargement et skeletons, pagination, vérifications d’accessibilité,
contraste et responsive, changement de thème.

Les commandes passent par `ScriptHost.uiCommand(action, args)`. Les hôtes doivent
implémenter cet adaptateur pour activer les fonctions qui dépendent du rendu ou du
framework UI. En l’absence d’adaptateur, elles échouent explicitement au lieu de
simuler une réussite. `toast` utilise `notify` si disponible.
