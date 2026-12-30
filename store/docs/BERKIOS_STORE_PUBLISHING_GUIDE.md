# Guide éditeur — BERKIOS Store

## Avant de soumettre une application
- Créez un identifiant stable (`app_id`) et ne le changez plus.
- Générez et testez le package `.bksp`.
- Publiez une version `stable` dans le Package Repository.
- Joignez le `Setup.exe` correspondant et signez-le avec Authenticode.
- Préparez une description claire, les plateformes prises en charge et les liens de support/confidentialité.

## Soumettre une fiche
Copiez `client/example-store-listing.json`, complétez les champs et exécutez :

```powershell
$env:BKSP_REPOSITORY_API_KEY="VOTRE_TOKEN_EDITEUR"
python client/store_publish.py ma-fiche.json --url https://store.exemple.com
```

Le statut initial est `pending_review`. La fiche reste invisible du public jusqu'à l'approbation.

## Règles éditoriales minimales
1. Publier uniquement une application dont vous détenez les droits de distribution.
2. Décrire fidèlement les fonctionnalités et les plateformes supportées.
3. Fournir une URL HTTPS de politique de confidentialité lorsque l'application collecte des données.
4. Ne pas distribuer de logiciel malveillant, de logiciel trompeur ou de contenu illégal.
5. Utiliser un nom, une icône et des captures qui ne violent pas les droits de tiers.
6. Maintenir le package et les liens de support.
7. Informer les utilisateurs des permissions, accès réseau et dépendances importantes.

## Modération
Le modérateur peut approuver ou rejeter une fiche. Une fiche rejetée peut être corrigée et soumise à nouveau. Le Store peut retirer une application en cas de risque de sécurité, de violation de droits ou de non-conformité.

## Modèle économique
La version 3.0 est un catalogue gratuit sans paiement intégré. Les ventes, abonnements, commissions, remboursements et facturation ne sont pas encore implémentés.
