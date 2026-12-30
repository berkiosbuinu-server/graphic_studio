# BERKIOS GRAPHIC v0.7.151 — Import Excel et fichiers associés

## Changements
- Le sélecteur Excel du Studio navigateur autorise la sélection multiple : choisissez le classeur `.xlsx`, `.xlsm` ou `.xls` et, dans la même boîte de dialogue, ses fichiers associés.
- Les sources `.bas`, `.cls`, `.frm` et `.vba` sont conservées comme sources VBA dans `excelTranslation.macros` et dans `excelTranslation.associatedFiles`.
- Les ressources de formulaires `.frx`, bibliothèques `.xla` / `.xlam`, DLL/OCX et autres fichiers sélectionnés sont conservés en texte UTF-8 ou base64 selon leur type.
- Les métadonnées des ressources contiennent le nom, l’extension, la taille, l’encodage et l’état de traitement. Des diagnostics signalent les sources VBA qui nécessitent encore une traduction.
- Limites de sécurité : 20 Mo par fichier associé, 50 Mo au total pour les fichiers associés, en plus de la limite de 100 Mo pour le classeur.

## Limites
- Le code VBA est conservé, mais n’est pas exécuté par le Studio navigateur. La conversion des UserForms, événements et appels à Excel en interfaces/actions BERKIOS nécessite un moteur de traduction compatible.
- Les fichiers associés doivent être sélectionnés en même temps que le classeur dans le sélecteur de fichiers.
