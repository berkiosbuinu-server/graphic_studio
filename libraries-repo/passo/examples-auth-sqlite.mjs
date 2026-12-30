import PassoAuthStore from './src/auth-store.mjs';

const auth = new PassoAuthStore({ filename: './passo-demo.sqlite' });
try {
  await auth.enregistrer('admin', 'MonSecretFort2026!');
  const connexion = await auth.authentifier('admin', 'MonSecretFort2026!');
  if (!connexion.ok) throw new Error('Accès refusé');
  console.log('Bienvenue');
  console.log('Session valide :', Boolean(auth.verifierSession(connexion.token)));
  auth.revoquerSession(connexion.token);
} finally {
  auth.fermer();
}
