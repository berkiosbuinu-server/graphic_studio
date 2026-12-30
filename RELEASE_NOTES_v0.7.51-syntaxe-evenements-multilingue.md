# BERKIOS GRAPHIC v0.7.51 — Syntaxe événementielle selon la langue

## Objectif

La langue du projet peut désormais influencer la syntaxe utilisée pour décrire les événements et les actions. Le moteur convertit les variantes localisées vers le schéma interne stable avant exécution.

## Exemple en français

```json
[
  {
    "evenement": "clic",
    "actions": [
      {
        "type": "calculer",
        "champGauche": "price",
        "champDroit": "discount",
        "champCible": "amount",
        "operateur": "multiplier"
      },
      {
        "type": "message",
        "messages": {
          "fr": "Remise calculée.",
          "en": "Discount calculated.",
          "es": "Descuento calculado.",
          "sw": "Punguzo limekokotolewa.",
          "ar": "تم حساب الخصم."
        }
      }
    ]
  }
]
```

## Alias reconnus

- Événements : `clic` → `click`, `changement` → `change`.
- Calcul : `calculer` → `calculate`.
- Champs : `champGauche`, `champDroit`, `champCible`.
- Opérations : `additionner`, `soustraire`, `multiplier`, `diviser`.
- Des alias espagnols, swahilis et arabes sont également acceptés pour les principaux champs et opérations.

Le schéma historique (`event`, `leftWidgetId`, `rightWidgetId`, `targetWidgetId`, `operator: "multiply"`) reste compatible. Les identifiants de widgets (`price`, `discount`, `amount`) sont des identifiants techniques stables et ne doivent pas être traduits, sauf si les identifiants réels des composants du projet sont eux-mêmes différents.
