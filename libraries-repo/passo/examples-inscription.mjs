// Exemple minimal : ne jamais stocker ni journaliser le mot de passe en clair.
import passo from './src/index.mjs';

const motDePasse = process.env.PASSO_DEMO_PASSWORD;
if (!motDePasse) throw new Error('Définissez PASSO_DEMO_PASSWORD pour exécuter la démonstration.');

// Passo Native utilise PBKDF2-HMAC-SHA256 sans dépendance externe.
const empreinte = await passo.hacher(motDePasse);
const authentificationReussie = await passo.verifier(motDePasse, empreinte);
console.log({ authentificationReussie, metadata: passo.inspecter(empreinte) });
