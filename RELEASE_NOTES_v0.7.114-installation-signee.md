# BERKIOS GRAPHIC v0.7.114 — Installation de paquets signés

## Ajouts
- Nouvelle route authentifiée `POST /api/packages/install`.
- Vérification Ed25519 avec la clé publique locale de confiance avant installation.
- Vérification du manifeste, du reçu signé, des chemins et des empreintes SHA-256.
- Installation atomique sous `~/.berkios/packages/<id>` (modifiable via `BERKIOS_PACKAGE_INSTALL_DIR`).
- Refus de remplacer un paquet déjà installé; les mises à jour doivent être explicites.
- Action « Installer un paquet signé » dans le catalogue du Studio; elle demande l’identifiant et la version.

## Limites
Cette route installe les paquets publiés dans le registre configuré sur le Bridge local. Elle ne configure pas à elle seule une URL de registre cloud distante. Les composants restent désactivés tant qu’un adaptateur n’est pas pris en charge par le générateur. Le service n’est pas déployé automatiquement.
