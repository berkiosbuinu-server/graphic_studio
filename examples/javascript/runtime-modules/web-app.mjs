/**
 * Exemple navigateur : relie des modules à des interfaces .berkios.json.
 * Fournir `project` (objet chargé depuis votre fichier .berkios.json) et un élément #app.
 */
import { mountModularApp } from '../../../compiler/web/berkios-web.mjs';

export async function startBerkiosExample(project, container) {
  return mountModularApp(container, project, [
    {
      id: 'service-session',
      setup: ({ state, services, events }) => {
        state.set('utilisateur', 'Amina');
        services.provide('session', {
          utilisateur: () => state.get('utilisateur'),
          connecter: (nom) => {
            state.set('utilisateur', nom);
            events.emit('session:connectee', { utilisateur: nom });
          },
        });
      },
    },
    {
      id: 'ecrans-application',
      dependencies: ['service-session'],
      screens: [
        { name: 'accueil', interfaceId: 'page_accueil' },
        { name: 'parametres', interfaceId: 'page_parametres' },
      ],
      setup: ({ services, events }) => {
        events.on('session:connectee', ({ utilisateur }) => {
          console.info(`Session active : ${utilisateur}`);
        });
        console.info(`Application prête pour ${services.get('session').utilisateur()}`);
      },
    },
  ], { initialScreen: 'accueil' });
}
