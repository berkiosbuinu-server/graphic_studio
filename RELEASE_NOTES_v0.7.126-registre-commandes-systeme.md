# BERKIOS GRAPHIC v0.7.126 — Registre commun des commandes système

- Ajout de `bridge/system-command-registry.mjs`, registre déclaratif versionné des commandes réellement activées.
- Chaque entrée expose un identifiant stable, une version de contrat, un domaine, des libellés FR/EN/ES/SW, les paramètres, le type de retour, les plateformes annoncées, une permission et le mode d'exécution.
- Ajout de `POST /api/system/commands` pour consulter le catalogue, avec filtre optionnel `domain`.
- Ajout de `POST /api/system/resolve` pour résoudre un identifiant stable ou un libellé dans la langue choisie.
- Les routes restent protégées par le jeton du Bridge et le contrôle de compte existant.
- Tests ajoutés pour vérifier la couverture exacte du catalogue, les métadonnées et la résolution multilingue.

## Limites

Le registre décrit uniquement les commandes activées dans `system-commands.mjs`. Les plateformes indiquées décrivent les environnements Node/Bridge pris en charge, et ne garantissent pas qu'une commande soit disponible dans un runtime mobile isolé. Les permissions sont des métadonnées de contrat; l'autorisation effective reste appliquée par les handlers et la configuration du Bridge.
