# BERKIOS GRAPHIC v0.7.228 — Runtime modulaire unifié

## Ajouts
- Nouveau `ModuleRuntime`, exporté depuis l'entrée principale du package.
- Enregistrement et démarrage de modules avec dépendances, ordre de démarrage et détection des cycles.
- État partagé avec lecture, écriture et mise à jour, notifications `state:changed`.
- Bus d'événements avec abonnements, désabonnements et écouteurs ponctuels.
- Registre de services avec propriétaire de module et accès depuis les autres modules.
- Registre d'écrans, navigation avec paramètres et hooks `onLeave` / `onEnter`.
- Adaptateur `renderer` injectable afin de conserver un même cœur pour les hôtes Web et Desktop.
- Arrêt d'un module et libération de ses services et écrans.

## Vérification
- 6 nouveaux tests ciblent le cycle de vie, les dépendances, les événements, les services, les écrans et l'arrêt.
- Suite complète : 164 tests réussis, 0 échec.

## Limite explicite
Le runtime fournit maintenant le gestionnaire commun et le contrat d'intégration du renderer. Le chargement automatique des fichiers d'écrans `.bk` et leur conversion en widgets reste une étape ultérieure ; aucune intégration UI automatique n'est revendiquée dans cette version.
