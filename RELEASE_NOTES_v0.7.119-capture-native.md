# v0.7.119 — Lecteur QR, caméra et notes vocales dans les applications Flutter

L'aperçu du Studio existait déjà ; les applications générées reçoivent maintenant les trois composants natifs.

- **Extensions natives** `capture.qr` (mobile_scanner), `capture.camera` (image_picker), `capture.audio` (record + audioplayers) : dépendances ajoutées seulement si le composant est utilisé.
- **Contrat d'adaptateur** : un rendu peut déclarer `"host": true` et reçoit alors `config` (propriétés du composant) et un `BerkiosHost` (écriture dans le champ cible + événement « change », messages, ligne sélectionnée).
- **Lecteur QR** : caméra (Android/iOS/macOS), lecture d'image, douchette USB / saisie ; reconnaissance instantanée (lien, EAN-13/EAN-8/UPC-A avec clé GS1, ticket clé=valeur, JSON, e-mail, téléphone, Wi-Fi) ; scan continu ; historique.
- **Caméra** : photo native (Android/iOS) ou fichier image (ordinateur) ; copie dans `berkios_photos`, chemin transmis au champ cible.
- **Notes vocales** : liées à la ligne sélectionnée du tableau (sélection ajoutée aux tableaux générés) ; enregistrement, réécoute, suppression ; fichiers `berkios_voice_notes/<modèle>/<ligne>/`.
- Android : permissions CAMERA / RECORD_AUDIO ajoutées au manifeste selon les composants utilisés.
- Versions des paquets (mobile_scanner ^5.2.3, image_picker ^1.1.2, record ^5.1.2, audioplayers ^6.1.0) à confirmer lors du premier `flutter pub get`.
