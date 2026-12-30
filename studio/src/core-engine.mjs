// Moteur Core partagé avec le compilateur : le Studio vérifie les modules avec le MÊME analyseur que le compilateur et l'hôte.
export { parseCore, checkCore, exportedFunctionNames } from "../../compiler/src/core-language.mjs";
export { resolveStartOrder, APPLICATION_HOOK_NAMES } from "../../compiler/src/app-modules.mjs";
export { createApplicationHost } from "../../compiler/src/app-modules.mjs";
