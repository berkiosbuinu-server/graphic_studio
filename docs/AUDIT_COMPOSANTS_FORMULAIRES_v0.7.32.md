# Audit des 25 composants « Entrées & formulaires » — v0.7.32

**Périmètre :** 25 entrées du catalogue ; 25 au statut `ready`, 0 au statut `preview`.

Le statut `ready` est le statut déclaré dans le catalogue et ne constitue pas, à lui seul, une certification d’exécution sur toutes les plateformes. Les tests de cette version contrôlent le catalogue et la présence des chemins de rendu connus dans le code source. Les essais interactifs Windows, navigateur et Android restent distincts.

| # | Composant | Identifiant | Statut catalogue | Note de vérification |
|---:|---|---|---|---|
| 1 | Champ de texte simple (TextField) | `input.textfield` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 2 | Zone de texte multiligne (TextArea) | `input.textarea` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 3 | Champ numérique sécurisé / Compteur (NumberInput) | `input.numberinput` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 4 | Champ monétaire (avec symbole devise auto) | `input.champ.monetaire` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 5 | Champ de pourcentage (%) | `input.champ.pourcentage` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 6 | Champ de code postal / Ville | `input.champ.code.postal` | **ready** | Rendu spécialisé et interactions Studio disponibles ; vérifier sur les cibles de déploiement. |
| 7 | Champ de numéro de téléphone | `input.champ.numero.telephone` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 8 | Champ e-mail (avec validation syntaxique) | `input.champ.email` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 9 | Champ de mot de passe (PasswordInput) | `input.passwordinput` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 10 | Champ de recherche dynamique (SearchInput) | `input.searchinput` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 11 | Bouton bascule simple (Switch) | `input.switch` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 12 | Case à cocher unitaire (Checkbox) | `input.checkbox` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 13 | Groupe de cases à cocher (CheckboxGroup) | `input.checkboxgroup` | **ready** | Cases multiples interactives et liaison de données ; essais runtime natifs encore à effectuer. |
| 14 | Boutons radio (RadioGroup) | `input.radio` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 15 | Sélecteur de menu déroulant simple (Dropdown / Select) | `input.dropdown` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 16 | Menu déroulant avec recherche intégrée (Searchable Select) | `input.searchable.select` | **ready** | Filtrage des options et sélection ; essais runtime natifs encore à effectuer. |
| 17 | Sélecteur multiple (Tags / Chips) | `input.tags.chips` | **ready** | Sélection multiple par puces et liaison de données ; essais runtime natifs encore à effectuer. |
| 18 | Sélecteur de date (DatePicker) | `input.date` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 19 | Sélecteur d'heure (TimePicker) | `input.timepicker` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 20 | Sélecteur de plage de dates (DateRangePicker) | `input.daterangepicker` | **ready** | Rendu spécialisé et interactions Studio disponibles ; vérifier sur les cibles de déploiement. |
| 21 | Sélecteur de couleur (ColorPicker) | `input.colorpicker` | **ready** | Rendu spécialisé et interactions Studio disponibles ; vérifier sur les cibles de déploiement. |
| 22 | Curseur de valeur (Slider) | `input.slider` | **ready** | Rendu/contrôle disponible ; tester en exécution sur chaque cible. |
| 23 | Double curseur de plage (RangeSlider) | `input.rangeslider` | **ready** | Rendu spécialisé et interactions Studio disponibles ; vérifier sur les cibles de déploiement. |
| 24 | Sélecteur de fichier / Pièce jointe (FilePicker) | `input.filepicker` | **ready** | Rendu spécialisé et interactions Studio disponibles ; vérifier sur les cibles de déploiement. |
| 25 | Capture de signature numérique (SignaturePad) | `input.signaturepad` | **ready** | Rendu spécialisé et interactions Studio disponibles ; vérifier sur les cibles de déploiement. |

## Critères à confirmer pour déclarer un composant réellement prêt

1. Le contrôle s’affiche dans l’application générée, pas seulement dans l’éditeur Studio.
2. Sa valeur est lue correctement, y compris les états vide, coché/décoché et les limites numériques applicables.
3. La validation bloque les données invalides et affiche un message accessible.
4. La valeur est incluse dans la soumission, puis dans le cycle création → tableau → modification → suppression.
5. La valeur est conservée après rechargement/redémarrage selon le stockage de la plateforme.
6. Le comportement est essayé au minimum dans un navigateur desktop et sur les cibles natives prises en charge.

## Mise à jour v0.7.29 — DateRangePicker, ColorPicker, RangeSlider

- `input.daterangepicker` : deux contrôles date avec libellés explicites, statut de plage visible, contraintes min/max, validation de plage inversée et prise en charge du caractère obligatoire configuré.
- `input.colorpicker` : synchronisation du contrôle couleur natif et d'un champ `#RRGGBB`, validation du format et valeur conservée dans l'état du formulaire.
- `input.rangeslider` : cohérence minimum/maximum et valeur composite maintenue.
- Ces composants sont `ready` dans le catalogue Studio. La certification manuelle multiplateforme et les tests de bout en bout dans une application générée restent des vérifications de livraison distinctes.


## Portée du statut `ready` en v0.7.32

Le statut confirme la disponibilité dans le catalogue et le rendu/interactions dans l’aperçu Studio. Il ne doit pas être interprété comme une certification manuelle de toutes les cibles. Le FilePicker accepte 1 Mio maximum par fichier et 2 Mio au total ; les suggestions de ville du champ postal sont locales et indicatives.
