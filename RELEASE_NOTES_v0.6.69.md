# BERKIOS GRAPHIC v0.6.69 — langue de projet effective dans BERKIOS Core (première étape)

## Changements

- `parseCore(source, { language })` accepte les codes `fr`, `en`, `es` et `sw`.
- Lorsque `language` est fourni, les principaux mots-clés de déclaration et d'instruction sont contrôlés selon la langue configurée.
- Les mots-clés associés à une autre langue provoquent `E_CORE_LANGUAGE_MISMATCH`, avec la ligne et la colonne concernées.
- Une langue non prise en charge provoque `E_CORE_LANGUAGE`.
- Ajout de tests pour le français, l'espagnol, le swahili et le refus des mélanges.
- La forme espagnole accentuée `función` est reconnue.

## Vérification

- Suite complète : 62 tests réussis, 0 échec avec `node --experimental-strip-types --test tests/*.test.mjs`.

## Limites connues

- Cette étape expose le contrôle de langue dans l'API BERKIOS Core; le raccordement automatique à la configuration du projet et à l'interface Studio reste à faire.
- Les noms de types, les fonctions natives et tous les mots-clés d'expression ne sont pas encore soumis à une validation linguistique exhaustive.
- Les diagnostics Core restent principalement en anglais.
- La terminologie swahilie est une proposition technique à valider avec des locuteurs compétents.
