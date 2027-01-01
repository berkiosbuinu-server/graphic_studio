# Exemples — Appareil & capteurs

Ces exemples illustrent les 22 commandes déclarées dans le registre BERKIOS.
Elles nécessitent un hôte mobile (Android/iOS), les permissions natives correspondantes
et un `deviceAdapter` fourni par l'application. Le Bridge seul renvoie `501` si cet
adaptateur n'est pas configuré : aucune donnée matérielle n'est simulée.

## Position GPS
```berkios
gps-position
gps-distance 48.8566 2.3522 45.7640 4.8357
gps-suivre 5000
```

## Caméra, photo, vidéo et scans
```berkios
camera-ouvrir "photo"
photo-prendre "haute"
video-enregistrer 15
scan-qr
scan-code-barres
```

## NFC, Bluetooth et USB
```berkios
nfc-lire
nfc-emettre "BERKIOS-DEMO"
bluetooth-connecter "capteur-01"
bluetooth-lire "capteur-01" "mesures"
usb-lire "peripherique-01"
```

## Impression, balance et biométrie
```berkios
imprimante-connecter "imprimante-01"
imprimante-imprimer "rapport.pdf" "pdf"
balance-lire "balance-01"
biometrie-verifier
```

## Écran, vibration, notifications et état système
```berkios
vibrer 150
luminosite 0.7
orientation-ecran "portrait"
notifications-locales-planifier "Rappel" "Votre tâche est prête" "2026-12-01T09:00:00"
mode-avion-verifier
```

## Permissions et limites
- GPS : autorisation de localisation et, pour le suivi en arrière-plan, autorisation dédiée.
- Caméra/scans : autorisation caméra ; l'enregistrement vidéo peut aussi nécessiter le micro.
- NFC, Bluetooth, USB, imprimante et balance : matériel compatible et autorisations OS.
- Biométrie : vérification locale via l'API du système ; BERKIOS ne reçoit jamais de données biométriques brutes.
- Luminosité, orientation, vibrations et notifications dépendent des restrictions de la plateforme.
- `mode-avion-verifier` est indicatif : certains systèmes ne permettent pas aux applications de lire cet état.
- Les paramètres ci-dessus sont des exemples conceptuels ; l'adaptateur natif définit les formats précis.
