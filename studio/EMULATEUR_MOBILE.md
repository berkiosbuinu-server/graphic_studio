# Émulateur mobile BERKIOS GRAPHIC

Le module `emulateur/` ajoute un aperçu sur appareil réel via le navigateur mobile, sans APK/IPA.
Le téléphone peut être **sur n'importe quel réseau** : Wi-Fi différent, données mobiles, autre pays.

## Démarrage

1. Depuis `studio/`, installer les dépendances (`npm install`).
2. Démarrer le Studio (`npm run dev`).
3. Ouvrir le menu déroulant du ruban (▾ à côté de « Exécuter », à droite de **Fichier**) puis **Émulateur** : le panneau s'ouvre en bas du Studio, comme le terminal de VS Code (poignée du bord haut pour le redimensionner, ⤢ pour l'agrandir, ✕ pour le fermer).
4. Choisir le mode de connexion (mémorisé), puis **Démarrer une session**.
5. Scanner le QR Code avec le téléphone, ou ouvrir le lien affiché. **Arrêter** referme la session et l'accès public.

## Deux modes de connexion

| Mode | Réseau du téléphone | Comment |
|---|---|---|
| **🌐 N'importe quel réseau** (par défaut) | Aucune contrainte | Le Studio ouvre un tunnel HTTPS *sortant* ; aucun réglage de box, de routeur ni de pare-feu. |
| **📶 Même Wi-Fi** | Même réseau local que l'ordinateur | Lien `http://<IP locale>:5173/...` ; le pare-feu doit autoriser Node/Vite. |

Si l'accès Internet ne peut pas s'ouvrir, le Studio donne le lien réseau local et explique pourquoi dans le panneau.

### Outil de tunnel (mode « N'importe quel réseau »)

Le Studio essaie, dans l'ordre :

1. **`BERKIOS_PUBLIC_URL`** : une URL publique que tu gères toi-même (domaine, ngrok, Tailscale Funnel, reverse proxy), qui doit pointer vers la passerelle locale. Fixer son port avec `BERKIOS_GATEWAY_PORT`. Exemple : `BERKIOS_GATEWAY_PORT=47831 BERKIOS_PUBLIC_URL=https://studio.exemple.org npm run dev`.
2. **`cloudflared`** (recommandé, gratuit, sans compte) : <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/>. Il doit être dans le `PATH` (`cloudflared --version`).
3. **OpenSSH** vers localhost.run : rien à installer sur Windows 10/11, macOS et Linux, tant que la commande `ssh` existe.

L'URL publique du tunnel change à chaque ouverture. Le tunnel est fermé quand la dernière session publique est arrêtée ou expire, et à l'arrêt du Studio.

## Sécurité

- Le tunnel ne pointe **jamais** directement sur le serveur du Studio : il pointe sur une passerelle (`core/gateway.ts`) qui n'écoute que sur `127.0.0.1`. Sans cookie de session, tout est refusé (401) : l'éditeur du Studio, ses sources et ses API ne sont pas exposés.
- Le lien contient un jeton aléatoire de 192 bits. Ouvrir le lien donne un cookie `HttpOnly` limité à cette session. Avec ce cookie, le téléphone ne peut atteindre que les fichiers du lecteur, la liaison de l'appareil (`device`) et le suivi de version (`status`). La création, la mise à jour, l'arrêt de session et la lecture du projet restent réservés au Studio local (403 depuis Internet).
- **Toute personne qui a le lien ou le QR Code peut voir ton application** tant que la session est active. Ne les publie pas, et arrête la session quand tu as fini. Elle expire de toute façon après 12 heures.
- Les relais (Cloudflare, localhost.run) voient passer le trafic chiffré de bout en bout jusqu'à eux : ne mets pas de données confidentielles dans un projet d'aperçu.

## Architecture

- `core/emulator-server.ts` : sessions aléatoires, API locale, expiration après 12 heures, stockage mémoire, choix du mode.
- `core/tunnel.ts` : ouverture du tunnel (cloudflared, sinon OpenSSH), extraction de l'URL, attente que l'URL réponde.
- `core/gateway.ts` : passerelle filtrante locale (cookie de session, liste blanche de chemins, WebSocket de rechargement à chaud).
- `ui/EmulatorPanel.ts` et `emulator.css` : panneau ancré en bas du Studio (au-dessus du pied), mode de connexion, QR Code, copie du lien, avertissements, arrêt de session, statut multi-appareils, hauteur mémorisée.
- `mobile/mobile-runtime.ts` : présence appareil et contrôle de version.
- `vite.config.ts` : middleware du serveur de développement et écoute LAN.
- `main.ts` : signal de sauvegarde pour pousser les changements au serveur.

## Synchronisation et limites actuelles

Les sauvegardes du projet sont poussées vers la session. Les appareils détectent une nouvelle version et rechargent l'application. Les appareils sont recensés par session, avec une présence renouvelée périodiquement.

Le canal de synchronisation repose sur HTTP et interrogation périodique, pas encore sur WebSocket. Les journaux d'erreurs du runtime mobile ne sont pas encore relayés dans une console dédiée du Studio.

L'ordinateur doit rester allumé avec le Studio ouvert : le téléphone charge l'application depuis lui, par le tunnel. La première ouverture d'un lien Internet peut prendre quelques secondes (propagation du nom de domaine du relais) ; le Studio attend que l'adresse réponde avant de l'annoncer.

## HTTPS et permissions mobiles

Le mode « N'importe quel réseau » fournit un vrai certificat HTTPS : les API qui exigent un contexte sécurisé (caméra, géolocalisation, service workers, installation PWA) fonctionnent sans configuration. Le mode « Même Wi-Fi » reste en HTTP ; pour y tester ces API, il faut un certificat HTTPS dont le nom ou l'IP LAN figure dans les SAN, avec une chaîne de confiance acceptée par le téléphone.
