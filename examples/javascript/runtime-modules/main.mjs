import { ModuleRuntime } from '../../../compiler/src/module-runtime.mjs';

const runtime = new ModuleRuntime({
  renderer: (screen, { params }) => console.log(`Écran affiché : ${screen.name}`, params),
});

runtime.register({
  id: 'services-session',
  setup: ({ state, services, events }) => {
    state.set('utilisateur', 'Amina');
    services.provide('session', { utilisateur: () => state.get('utilisateur') });
    events.emit('session:prete', { utilisateur: state.get('utilisateur') });
  },
});

runtime.register({
  id: 'ecran-accueil',
  dependencies: ['services-session'],
  setup: ({ services, screens }) => {
    screens.register('accueil', {
      onEnter: () => console.log(`Bienvenue ${services.get('session').utilisateur()} dans BERKIOS !`),
    });
  },
});

await runtime.startAll();
await runtime.openScreen('accueil', { origine: 'demarrage' });
