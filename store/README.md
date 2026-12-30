# BERKIOS Store

Marché en ligne des applications créées avec BERKIOS GRAPHIC : page `/store`, API, modération.

## Essai local (Windows)

Lancer `start-store-local.bat`, puis ouvrir http://127.0.0.1:8080/store.

## Mise en ligne (serveur Linux avec Docker)

1. Faire pointer le nom de domaine (enregistrement DNS A) vers le serveur, ports 80 et 443 ouverts.
2. Copier le dossier `store/` sur le serveur.
3. `cp .env.example .env`, puis renseigner le domaine et deux clés différentes (`openssl rand -hex 32`).
4. `docker compose up -d --build`
5. Vérifier `https://VOTRE_DOMAINE/health`.

Sauvegarder régulièrement le dossier `repository-data/` (base et fichiers).

## Publier une application

**Depuis le Studio** : après un build Windows, bouton « Publier sur BERKIOS Store » (ou ruban Déploiement,
« Publier sur le Store »). Saisir l'adresse du Store, la clé éditeur et la fiche. Le Bridge peut aussi lire
`BERKIOS_STORE_URL` et `BERKIOS_STORE_API_KEY`. L'approbation reste faite par le modérateur.

**En ligne de commande** :

Le Studio produit le `.bksp` et le `Setup.exe` dans le dossier `installer` de l'application. Sur le poste
de l'éditeur (PowerShell) :

```powershell
$env:BKSP_REPOSITORY_URL="https://VOTRE_DOMAINE"
$env:BKSP_REPOSITORY_API_KEY="CLE_EDITEUR"
python client\bksp_repo.py publish MonApp_1.0.0.bksp --setup-exe MonApp_Setup_1.0.0.exe
# Copier client\example-store-listing.json ; app_id = celui du paquet (com.berkios.…)
python client\store_publish.py ma-fiche.json
```

Puis, côté modérateur :

```powershell
$env:BKSP_STORE_ADMIN_KEY="CLE_MODERATEUR"
python client\store_admin.py list
python client\store_admin.py approve com.berkios.monapp
```

## Règles d'accès

- Sans clé : seules les applications **approuvées** sont listées et téléchargeables.
- Renvoyer une fiche **modifiée** la remet en attente : l'application n'est plus publique jusqu'à approbation.
- Une nouvelle version d'une application déjà approuvée est publique dès son envoi.

## Limites actuelles

- Une seule clé éditeur, partagée : ne la donnez pas à des développeurs tiers. Des comptes par éditeur
  sont nécessaires avant d'ouvrir la publication à d'autres.
- Pas d'analyse antivirus, de paiement ni de signalement d'abus.
