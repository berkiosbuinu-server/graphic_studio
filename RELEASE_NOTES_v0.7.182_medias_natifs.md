# BERKIOS GRAPHIC v0.7.182 — Adaptateurs médias natifs Flutter

## Ajouts
- `fichier-choisir` utilise `file_picker` et retourne chemin, nom, taille et extension; prend en charge la sélection multiple et les extensions filtrées.
- `photo-prendre` utilise `image_picker` avec la caméra et retourne le chemin de l’image ou un état annulé.
- `image-charger` lit un fichier et retourne ses métadonnées et son contenu encodé en base64.
- `image-redimensionner` et `image-compresser` utilisent le package `image` et écrivent un JPEG dans le répertoire privé de l’application.
- `audio-jouer` utilise `audioplayers`; `audio-enregistrer` démarre un enregistrement AAC avec `record` et accepte une durée facultative.
- Le runtime généré injecte désormais cet adaptateur au moteur de commandes.

## À vérifier sur les appareils cibles
- Les permissions Android/iOS et la disponibilité de la caméra dépendent du manifeste et de l’appareil.
- La sélection de fichiers et l’audio varient selon l’hôte; la compilation Flutter et les essais réels Windows/Android doivent être exécutés avec Flutter et les dépendances installés.
- Les contrôles de permissions BERKIOS doivent être effectués par le répartiteur d’actions avant d’appeler ces commandes.
