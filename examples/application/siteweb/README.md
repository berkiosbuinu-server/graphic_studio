# Site vitrine — BERKIOS GRAPHIC Studio

Exemple de projet « site web » : un site vitrine de 4 pages qui présente BERKIOS GRAPHIC Studio et la création de site web.

| Page | Adresse |
|---|---|
| Accueil | `/` |
| Fonctionnalités | `/fonctionnalites/` |
| Création de site web | `/creation-de-site-web/` |
| Contact | `/contact/` |

**Bouton WhatsApp** (sur chaque page) : action « Ouvrir un lien » vers
`https://wa.me/243820586551?text=…` — il ouvre WhatsApp avec le message
« Bonjour, je souhaite en savoir plus sur BERKIOS GRAPHIC Studio et la création de site web. » adressé au +243 820 586 551.
Pour changer le numéro ou le message, modifiez le lien du bouton dans l'éditeur (propriété « Lien »).

**PWA** : activée (propriétés du projet › PWA). Pour qu'elle soit installable, importez une icône PNG carrée de 512 × 512 px
et renseignez l'adresse publique du site.

## Utilisation
1. Studio › Ouvrir › `siteweb-vitrine.berkios.json`.
2. Déploiements › Web › moteur « Site web (HTML) » › dossier de sortie › Générer.
3. « Ouvrir dans le navigateur » pour tester, puis déposez le dossier `site` sur votre hébergement.
