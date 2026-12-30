// Pont unique vers le compilateur BERKIOS (copie navigateur produite par scripts/build.mjs dans vendor/compiler/).
// Tous les modules de l'éditeur importent le compilateur d'ici : aucun autre chemin à maintenir.
export {
  compile, formatDiagnostic, parse, translate, printAst, runCli,
  availableLanguages, getLexicon, parseCore, checkCore, runCore,
} from "../../vendor/compiler/src/browser.mjs";
export { executeBrowserSystemCommand } from "../../vendor/compiler/web/system-commands.mjs";
import registry from "../../vendor/compiler/src/system-command-registry.json" with { type: "json" };
export const SYSTEM_COMMAND_REGISTRY = registry;
