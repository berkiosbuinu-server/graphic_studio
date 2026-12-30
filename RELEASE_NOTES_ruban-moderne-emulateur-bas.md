# Ruban moderne, menu Exécuter, émulateur en bas, Berkios AI au pied

- **Onglet Design** : les boutons « Thème du Studio » et « Langue du Studio » sont retirés. Le thème et la langue du Studio restent réglables depuis l'écran d'accueil.
- **Menu déroulant Exécuter** : dans la rangée d'onglets du ruban, juste à droite du bouton **Fichier**, un bouton vert « Exécuter » avec flèche ▾ ouvre un menu : **Exécuter**, **Émulateur**, **Design app**. Navigation clavier (↓ ↑ Début Fin, Échap). La barre du haut (ancien emplacement de Exécuter et du bouton barre latérale, déjà présent dans l'onglet Affichage) est masquée sur bureau : le ruban remonte et récupère cette hauteur. Sur écran compact (≤ 1180 px) elle reste pour le bouton Propriétés et le menu ⋮, et le menu Exécuter reste accroché à droite de la rangée d'onglets.
- **Accueil** : le bouton « ⌂ Accueil » quitte la barre de titre et devient la première entrée du menu **Fichier**.
- **Émulateur** : il n'est plus une fenêtre modale. Il s'ouvre dans un panneau ancré en bas du Studio, au-dessus du pied, comme le terminal de VS Code : poignée de redimensionnement (souris, toucher, flèches ↑ ↓), double-clic pour réinitialiser, bouton agrandir/rétablir, bouton fermer. La hauteur est mémorisée. La session, le QR Code et la liste des appareils fonctionnent comme avant.
- **Berkios AI** : le bouton passe dans le pied du Studio, à droite ; le panneau de l'assistant s'ouvre au-dessus, en bas à droite.
- **Ruban** : nouveau style (onglets en pastille avec indicateur, Fichier en dégradé, icônes sur pastilles, séparateurs dégradés, relief au survol, menu à carte arrondie). Tout passe par les variables du thème du Studio : les 10 thèmes clairs et sombres sont couverts. Mouvements désactivés si « réduire les animations » est actif.
- **Fichiers** : `studio/src/ribbon-modern.css` (nouveau), `studio/emulateur/ui/EmulatorPanel.ts`, `studio/emulateur/ui/emulator.css`, `studio/src/android-shell.ts`, `studio/src/android-shell.css`, `studio/src/berkios-ai-studio.ts`, `studio/src/main.ts`.
- **À savoir** : `desktop-tauri/dist-studio` est un ancien build ; relancer `npm run build` dans `studio/` pour le régénérer.

## Émulateur : accessible depuis n'importe quel réseau

- Le téléphone n'a plus besoin d'être sur le même réseau que l'ordinateur. Le panneau propose **🌐 N'importe quel réseau** (par défaut, mémorisé) ou **📶 Même Wi-Fi**.
- En mode Internet, le Studio ouvre un tunnel HTTPS sortant (`cloudflared` s'il est installé, sinon OpenSSH vers localhost.run, ou `BERKIOS_PUBLIC_URL` pour ton propre domaine). Aucun réglage de box ni de pare-feu. Le lien est en HTTPS : caméra, géolocalisation et PWA fonctionnent.
- Le tunnel pointe sur une **passerelle locale filtrante** (`emulateur/core/gateway.ts`), pas sur le Studio : sans cookie de session tout est refusé, et l'administration des sessions n'est pas joignable depuis Internet.
- Si l'accès Internet est impossible, le lien réseau local est fourni avec l'explication et ce qu'il faut installer.
- Bouton **Arrêter** : ferme la session et l'accès public. Le tunnel se ferme tout seul quand la dernière session publique prend fin.
- Tests : `tests/emulator-gateway.test.ts`, `tests/emulator-tunnel.test.ts` et `tests/emulator-server.test.ts` (19 tests, sans réseau).
