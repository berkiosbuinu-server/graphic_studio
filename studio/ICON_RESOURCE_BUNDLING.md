# Embarquement des ressources des bibliothèques d’icônes

## Paquet `.berkios` 1.1

Lors de l’export, le Studio repère les composants qui utilisent une icône sous la forme `bg:library:<id>/<nom>`. Pour chaque bibliothèque référencée, il ajoute au paquet les métadonnées (identifiant, nom, version, licence) et les fichiers installés, encodés en Base64. Les bibliothèques non utilisées ne sont pas ajoutées.

Le checksum SHA-256 du format 1.1 couvre à la fois le projet et les ressources embarquées. Les anciens paquets 1.0 restent acceptés et continuent d’être exportés lorsque le projet ne dépend d’aucune bibliothèque d’icônes installée.

## Contrat à appliquer dans les générateurs de cibles

Le contenu `resources.iconLibraries[].assets[]` est une source portable de fichiers. Un générateur doit :

1. décoder `base64` en octets sans modifier le fichier ;
2. écrire chaque ressource sous un dossier de ressources de l’application, en conservant `path` ;
3. enregistrer les polices dans le système de ressources de la cible et utiliser le `fontFamily` déclaré par le manifeste ;
4. résoudre les icônes SVG à partir du fichier embarqué, sans requête réseau ;
5. conserver la licence de chaque bibliothèque dans les notices de distribution ;
6. ne jamais télécharger les ressources au démarrage de l’application générée.

## Limite actuelle

Cette évolution rend l’export `.berkios` transportable et vérifiable. Les adaptateurs de génération Flutter, Web et desktop doivent encore consommer ce contrat pour copier les fichiers dans leurs dossiers de build et enregistrer automatiquement les polices. Il ne faut donc pas considérer l’intégration finale aux trois chaînes de compilation comme achevée tant que leurs builds et tests hors ligne n’ont pas été exécutés.
