# BERKIOS GRAPHIC v0.7.274 — Responsive, groupe 1 : Entrées & formulaires

## Composants traités (6)
1. Champ de texte simple (`input.textfield`)
2. Zone de texte multiligne (`input.textarea`)
3. Champ numérique / compteur (`input.numberinput`)
4. Groupe de cases à cocher (`input.checkboxgroup`)
5. Plage de dates (`input.daterangepicker`)
6. Double curseur / plage numérique (`input.rangeslider`)

## Principe
Chaque composant réagit à la largeur de **son propre cadre** (container query `wf`), pas à celle de la fenêtre : même comportement dans une grille, un panneau ou une page entière.
- Cadre ≤ 260 px : tout s'empile, marges et textes d'aide réduits.
- Cadre ≥ 420 px : cases en colonnes automatiques, dates de début/fin côte à côte, deux curseurs côte à côte.
- Écrans tactiles (`pointer: coarse`) : zones de toucher ≥ 40 px.
- Zone multiligne : n'est plus redimensionnable à la main (`resize:both` retiré, ce qui cassait la mise en page) ; elle remplit le cadre sous son libellé.

## Flutter généré
- Groupe de cases : `LayoutBuilder` → 1 colonne sous 420 px, 2 colonnes au-delà (`Wrap`).

## Limites
- Plage de dates et double curseur : non générés côté Flutter actuellement (repli texte) ; hors périmètre responsive, à traiter à part.
- Dart non compilé ici (pas de SDK Flutter) ; Studio non lancé dans un navigateur : contrôle par tests unitaires uniquement.

## Tests
Studio : `responsive.test.ts` + `responsive-forms-group1.test.ts` 14/14. Générateur : 46/46.
