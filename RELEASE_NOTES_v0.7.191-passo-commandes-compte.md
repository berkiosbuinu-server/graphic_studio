# Berkios v0.7.191 — Passo : changement de mot de passe et purge de sessions

- Nouvelles commandes Bridge (permission `security.password`) : `passo-mot-de-passe-changer` (identifiant, ancien, nouveau) et `passo-sessions-purger`.
- Déclarées dans `bridge/system-command-definitions-extra.mjs` (fr/en/es/sw), registre du compilateur resynchronisé (195 commandes), manifeste `passo.manifest.json` mis à jour (15 commandes).
- Test Bridge de bout en bout ajouté ; compteurs de commandes mis à jour (134 → 136 extra, 193 → 195 total).
