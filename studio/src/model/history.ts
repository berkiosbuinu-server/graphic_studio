// Historique annuler/rétablir par instantanés JSON.
//
// Un instantané est une liste de morceaux de texte (`string[]`). Par défaut un seul morceau (tout l'état en JSON) ; avec un
// `codec`, l'état est découpé (pour un projet : un morceau d'en-tête + un par interface). Quand un morceau n'a pas changé
// depuis l'instantané précédent, on réutilise la même chaîne : l'historique d'un projet de 300 interfaces ne coûte alors que
// les interfaces réellement modifiées à chaque étape, pas 14 Mo par étape.
export interface HistoryCodec<T> {
  /** État → morceaux de texte. Le premier morceau est l'« en-tête » (champs qui changent à chaque modification). */
  encode(state: T): string[];
  decode(pieces: string[]): T;
  /** Facultatif : ré-encode seulement l'en-tête (ex. date de modification), sans toucher aux autres morceaux. */
  encodeHead?(state: T): string;
}

export class History<T> {
  private past: string[][] = [];
  private future: string[][] = [];
  private current: string[];
  private readonly limit: number;
  private readonly codec: HistoryCodec<T>;

  constructor(initial: T, limit = 100, codec?: HistoryCodec<T>) {
    this.codec = codec ?? { encode: (s) => [JSON.stringify(s)], decode: (p) => JSON.parse(p[0]) as T };
    this.current = this.codec.encode(initial);
    this.limit = limit;
  }

  /** Réutilise les chaînes inchangées de l'instantané `base` (même position, même contenu). */
  private share(next: string[], base: string[]): string[] {
    for (let i = 0; i < next.length && i < base.length; i++) if (next[i] === base[i]) next[i] = base[i];
    return next;
  }
  private same(a: string[], b: string[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  /**
   * Enregistre un nouvel état. merge=true remplace l'état courant sans créer d'étape (ex. flèches répétées).
   * headOnly=true (avec merge) : seul l'en-tête est ré-encodé — pour intégrer une date de modification sans relire tout le projet.
   */
  commit(state: T, merge = false, headOnly = false): boolean {
    let snapshot: string[];
    if (headOnly && this.codec.encodeHead) { snapshot = this.current.slice(); snapshot[0] = this.codec.encodeHead(state); }
    else snapshot = this.share(this.codec.encode(state), this.current);
    if (this.same(snapshot, this.current)) return false;
    if (!merge) {
      this.past.push(this.current);
      if (this.past.length > this.limit) this.past.shift();
    }
    this.current = snapshot;
    this.future = [];
    return true;
  }

  undo(): T | null {
    const previous = this.past.pop();
    if (previous === undefined) return null;
    this.future.push(this.current);
    this.current = previous;
    return this.codec.decode(previous);
  }

  redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.current);
    this.current = next;
    return this.codec.decode(next);
  }

  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.future.length > 0; }

  reset(state: T): void {
    this.past = [];
    this.future = [];
    this.current = this.codec.encode(state);
  }
}
