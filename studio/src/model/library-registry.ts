// Registre des bibliothèques BERKIOS CODE (extensions) actives dans le projet.
// Une bibliothèque est un fichier de données (JSON, « berkios-library/1 ») : ses commandes sont des MACROS écrites en
// BERKIOS CODE qui se développent, à l'analyse du script, en commandes déjà connues. Aucune exécution de code externe :
// l'aperçu du Studio et le runtime Flutter exécutent exactement les mêmes commandes intégrées.

export const LIBRARY_FORMAT = "berkios-library/1";

export interface LibraryCommand {
  /** Identifiant unique dans la bibliothèque (ex. « sauvegarder »). */
  id: string;
  /** Noms utilisables dans un script, en minuscules (français, anglais, espagnol, swahili…). */
  names: string[];
  usage: string;
  summary: string;
  /** Nombre minimal / maximal d'arguments (%1, %2…). */
  minArgs: number;
  maxArgs?: number;
  /** Lignes BERKIOS CODE. %1…%9 = arguments, %* = tous les arguments. Seules les commandes intégrées sont autorisées. */
  body: string[];
}

export interface LibraryDef {
  format: typeof LIBRARY_FORMAT;
  id: string;
  version: string;
  title: string;
  description?: string;
  author?: string;
  license?: string;
  /** Capacités de l'hôte utilisées : reseau, fichiers, presse-papiers, impression, audio, video, stockage. */
  permissions: string[];
  commands: LibraryCommand[];
}

export interface RegisteredCommand { library: LibraryDef; command: LibraryCommand }

const byName = new Map<string, RegisteredCommand>();
let active: LibraryDef[] = [];

/**
 * Active les bibliothèques données (remplace les précédentes). Un nom court déjà pris par une commande intégrée ou par
 * une autre bibliothèque n'est pas enregistré : on l'appelle alors par son nom qualifié « bibliothèque.nom ».
 * Retourne les messages de conflit.
 */
export function setActiveLibraries(libraries: readonly LibraryDef[], isBuiltin: (name: string) => boolean): string[] {
  byName.clear();
  active = [...libraries];
  const notes: string[] = [];
  const ambiguous = new Set<string>();
  for (const lib of active) {
    for (const command of lib.commands) {
      for (const raw of command.names) {
        const name = raw.toLocaleLowerCase();
        byName.set(`${lib.id}.${name}`, { library: lib, command });
        if (isBuiltin(name)) { notes.push(`« ${name} » (${lib.id}) existe déjà dans BERKIOS CODE : utilisez ${lib.id}.${name}.`); continue; }
        const previous = byName.get(name);
        if (previous && previous.library.id !== lib.id) {
          ambiguous.add(name);
          notes.push(`« ${name} » est défini par ${previous.library.id} et ${lib.id} : utilisez le nom qualifié.`);
        } else byName.set(name, { library: lib, command });
      }
    }
  }
  for (const name of ambiguous) byName.delete(name);
  return notes;
}

export function clearActiveLibraries(): void { byName.clear(); active = []; }
export function activeLibraries(): readonly LibraryDef[] { return active; }
export function findLibraryCommand(name: string): RegisteredCommand | undefined { return byName.get(name.toLocaleLowerCase()); }
