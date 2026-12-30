// BERKIOS CODE v0.7.76 — 100 commandes supplémentaires pour le code des composants.
// Module pur (sans DOM, sans eval) : chaque commande lit/écrit les composants via l'hôte du Studio.
// Les commandes qui touchent l'interface (activer, couleur, presse-papiers, impression…) utilisent des
// méthodes OPTIONNELLES de l'hôte : si l'hôte ne les fournit pas, la commande échoue avec un message clair.
//
// Conventions :
//   • « Cible »  = composant (id, nom ou libellé), variable « $nom » ou position « brique.x » ;
//   • une valeur « source » est soit un composant/variable (sans guillemets ou avec), soit un texte littéral
//     dans lequel {Composant} et {$variable} sont remplacés ;
//   • les booléens s'écrivent « true » / « false » (comme une case à cocher) ;
//   • une liste est un texte dont les éléments sont séparés par des virgules : « pomme, poire, kiwi » ;
//   • une date s'écrit AAAA-MM-JJ (champ date) ; JJ/MM/AAAA est aussi accepté en lecture.
import type { ScriptHost, ScriptStatement } from "./component-script.ts";
import { UI_COMMANDS } from "./component-ui-commands.ts";
import { RandomDomainError, globalRandom, secureBelow, systemRandomBytes } from "./random-engine.ts";
import { AudioDomainError, formatFrequency, noteFrequency, parseDuration, parseMelody, parseVolume, parseWaveform } from "./audio-engine.ts";
import {
  MatrixDomainError, add as addMatrices, angle, cross, determinant, diagonal as diagonalMatrix, distance, dot, filled as filledMatrix, formatMatrix, formatNumber, formatVector,
  hasProperty, identity as identityMatrix, inverse as inverseMatrix, multiply as multiplyMatrices, norm, normalize, parseMatrix, parseVector, power as powerMatrix, project,
  rank as rankOf, rref, scale as scaleMatrix, solve as solveSystem, subtract as subtractMatrices, trace as traceOf, transpose as transposeMatrix, vecAdd, vecSub,
  type Matrix, type MatrixProperty,
} from "./matrix-engine.ts";
import { PathDomainError, PurePath, abspath, commonpath, globalPaths, normpath, relpath, resolveStyle, splitPath, splitext, type PathStyle } from "./path-engine.ts";
import { ApiDomainError, globalApi, type ApiRole } from "./rest-api-engine.ts";
import { DataTableError } from "./datatable.ts";
import { DatePickerError } from "./datepicker.ts";
import { NUMLIB_COMMANDS } from "./numlib-commands.ts";
import { SQL_COMMANDS } from "./sql-commands.ts";
import { listItems, setLoopItem } from "./sql-engine.ts";
import { THEME_TOGGLE_PROP_LIST, THEME_WORDS_HELP, parseThemeWord, themeWord } from "./theme-toggle.ts";

export interface CommandContext {
  readonly line: number;
  readonly args: string[];
  readonly quoted: boolean[];
  readonly host: ScriptHost;
  /** Lève une erreur de script rattachée à la ligne courante. */
  fail(message: string): never;
  /** Vérifie le nombre minimal d'arguments (affiche la syntaxe de la commande sinon). */
  need(count: number): void;
  /** Cible validée (le composant ou la variable doit exister). */
  target(index: number): string;
  /** Valeur d'un argument : composant/variable s'il existe, sinon texte littéral interpolé. */
  value(index: number): string;
  /** Valeurs des arguments à partir de `from`. */
  values(from: number): string[];
  /** Valeur numérique d'un argument (virgule décimale et espaces de milliers acceptés). */
  number(index: number, label?: string): number;
  /** Texte avec {Composant} / {$variable} remplacés. */
  text(index: number): string;
  /** Écrit dans la cible indiquée. */
  write(targetIndex: number, value: string): void;
  /** Formate un nombre (12 chiffres significatifs). */
  format(n: number): string;
  /** Exécute la commande imbriquée qui commence à l'argument `index` (« si … alors », « repeter … »). */
  nested(index: number): Promise<void> | void;
  /** Évalue une condition « gauche opérateur droite » aux arguments index, index+1, index+2. */
  condition(index: number): boolean;
  /** Corps indenté d'une commande à bloc (« cartes … » suivie de ses commandes en retrait) ; absent pour une commande sur une seule ligne. */
  readonly body?: readonly ScriptStatement[];
  /** Exécute le corps du bloc ; `extra` s'ajoute à l'hôte pendant ce corps (ex. { card } : la carte en cours de construction). */
  runBody(extra?: object): Promise<void> | void;
  /** Vrai si le mot désigne une commande, une commande de bibliothèque ou une fonction déclarée du script. */
  knownCommand(name: string): boolean;
}

export interface CommandDef {
  id: string;
  /** Alias en minuscules : français d'abord, anglais ensuite. */
  names: string[];
  category: string;
  usage: string;
  summary: string;
  run(c: CommandContext): Promise<void> | void;
}

// Moteur Klondike de l’aperçu Studio : état propre au canevas, rendu sur le canevas MyGame.
type SolCard = { r: number; s: number; up: boolean };
type SolState = { stock: SolCard[]; waste: SolCard[]; cols: SolCard[][]; foundations: SolCard[][]; history: string[]; draw: number; selected: { pile: "waste" | "col"; col: number; index: number } | null; message: string };
const SOL_SUITS = ["♠", "♥", "♦", "♣"];
const solRed = (s: number) => s === 1 || s === 2;
const solStateKey = (t: string) => `studio:solitaire:${t}`;
function solLoad(c: CommandContext, t: string): SolState | null { try { const v=c.host.recall?.(solStateKey(t)); return v ? JSON.parse(v) as SolState : null; } catch { return null; } }
function solStore(c: CommandContext,t:string,s:SolState):void { c.host.store?.(solStateKey(t),JSON.stringify(s)); }
function solNewState(draw:number):SolState { const d:SolCard[]=[];for(let s=0;s<4;s++)for(let r=1;r<=13;r++)d.push({r,s,up:false});for(let i=d.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[d[i],d[j]]=[d[j],d[i]];}const cols:SolCard[][]=[];for(let x=0;x<7;x++){cols[x]=[];for(let j=0;j<=x;j++){const k=d.pop()!;k.up=j===x;cols[x].push(k);}}return{stock:d,waste:[],cols,foundations:[[],[],[],[]],history:[],draw:draw===3?3:1,selected:null,message:"Cliquez sur la pioche, puis sélectionnez une carte et sa destination."}; }
function solRank(r:number):string{return r===1?"A":r===11?"J":r===12?"Q":r===13?"K":String(r);}
function solDraw(c:CommandContext,t:string,s:SolState):void {const cv=c.host.canvas;if(!cv)return;const rect=(x:number,y:number,w:number,h:number,color:string,stroke=0)=>cv(t,{op:"rect",x,y,w,h,color,stroke});const text=(x:number,y:number,v:string,size:number,color:string,align:"left"|"center"|"right"="left")=>cv(t,{op:"text",x,y,text:v,size,color,align});const card=(x:number,y:number,k:SolCard|undefined,covered=false)=>{if(!k){rect(x,y,64,88,"#14563a",1);return;}if(covered||!k.up){rect(x,y,64,88,"#244b91");rect(x+5,y+5,54,78,"#315fa7",1);for(let z=0;z<4;z++)cv(t,{op:"line",x1:x+8,y1:y+10+z*18,x2:x+56,y2:y+35+z*8,color:"#9db8e8",width:1});return;}const color=solRed(k.s)?"#c62828":"#20252b";rect(x,y,64,88,"#ffffff",1);text(x+5,y+17,solRank(k.r),15,color);text(x+32,y+53,SOL_SUITS[k.s],25,color,"center");text(x+59,y+81,solRank(k.r),11,color,"right");};cv(t,{op:"clear",color:"#176b45"});text(16,22,"SOLITAIRE · KLONDIKE",18,"#ffffff");card(16,34,s.stock[s.stock.length-1],s.stock.length>0);card(92,34,s.waste[s.waste.length-1]);for(let i=0;i<4;i++)card(340+i*76,34,s.foundations[i][s.foundations[i].length-1]);text(16,139,`Pioche ${s.stock.length} · Défausse ${s.waste.length}`,11,"#e7f4eb");for(let col=0;col<7;col++){const x=16+col*76,pile=s.cols[col];card(x,158,undefined);for(let j=0;j<pile.length;j++){const y=158+j*(pile[j].up?23:12);card(x,y,pile[j],!pile[j].up);if(s.selected?.pile==="col"&&s.selected.col===col&&j>=s.selected.index)rect(x-2,y-2,68,92,"transparent",2);}}text(16,495,s.message,13,"#ffffff");text(600,495,"N nouvelle partie · U annuler · R redessiner",10,"#e7f4eb");cv(t,{op:"present"});}
function solSaveHistory(s:SolState):void{const cp={...s,history:[],selected:null};s.history.push(JSON.stringify(cp));if(s.history.length>100)s.history.shift();}
function solTapAt(s:SolState,x:number,y:number):SolState{if(y>=34&&y<=122&&x>=16&&x<80){if(s.stock.length){solSaveHistory(s);for(let i=0;i<s.draw&&s.stock.length;i++){const k=s.stock.pop()!;k.up=true;s.waste.push(k);}s.message="Carte piochée.";}else if(s.waste.length){solSaveHistory(s);s.stock=s.waste.reverse().map(k=>({...k,up:false}));s.waste=[];s.message="Pioche recyclée.";}s.selected=null;return s;}if(y>=34&&y<=122&&x>=92&&x<156&&s.waste.length){s.selected={pile:"waste",col:-1,index:s.waste.length-1};s.message="Carte sélectionnée : touchez une destination.";return s;}if(y>=34&&y<=122&&x>=340&&x<644){const fidx=Math.floor((x-340)/76);if(s.selected){const src=s.selected.pile==="waste"?s.waste:s.cols[s.selected.col];const k=src[s.selected.index],f=s.foundations[fidx];if(k&&src.length-1===s.selected.index&&((!f.length&&k.r===1)||(f.length&&f[f.length-1].s===k.s&&k.r===f[f.length-1].r+1))){solSaveHistory(s);const moved=src.splice(s.selected.index);if(src.length&&s.selected.pile==="col")src[src.length-1].up=true;f.push(...moved.map(q=>({...q,up:true})));s.message="Carte placée sur la fondation.";s.selected=null;}else s.message="Déplacement illégal vers la fondation.";}return s;}if(y>=158&&x>=16&&x<548){const col=Math.max(0,Math.min(6,Math.floor((x-16)/76))),pile=s.cols[col];let idx=-1;for(let j=0;j<pile.length;j++){const yy=158+j*(pile[j].up?23:12);if(y>=yy&&y<=yy+(pile[j].up?88:12))idx=j;}if(idx<0)return s;const target=pile[idx];if(!target.up){solSaveHistory(s);target.up=true;s.selected=null;s.message="Carte retournée.";return s;}if(s.selected){const src=s.selected.pile==="waste"?s.waste:s.cols[s.selected.col],k=src[s.selected.index],dest=pile[pile.length-1];if(k&&s.selected.pile!=="col"||k&&s.selected.col!==col){if(k&&((!dest&&k.r===13)||(dest?.up&&solRed(k.s)!==solRed(dest.s)&&k.r===dest.r-1))){solSaveHistory(s);const moved=src.splice(s.selected.index);if(src.length&&s.selected.pile==="col")src[src.length-1].up=true;pile.push(...moved.map(q=>({...q,up:true})));s.message="Déplacement effectué.";s.selected=null;return s;}}s.selected={pile:"col",col,index:idx};s.message="Déplacement impossible : choisissez une destination légale.";return s;}s.selected={pile:"col",col,index:idx};s.message="Sélectionnez une destination.";}return s;}
function solUndoState(s:SolState):SolState{const raw=s.history.pop();if(!raw){s.message="Aucun coup à annuler.";return s;}const prev=JSON.parse(raw) as SolState;prev.history=s.history;prev.message="Dernier coup annulé.";return prev;}

// ───────────────────────────── utilitaires ─────────────────────────────
// ───────────────────────────── canevas de jeu (v0.7.115) ─────────────────────────────
/** Canevas visé : un composant, ou une variable « $ecran » qui contient son nom (c'est ce que fait la bibliothèque MyGame). */
function canvasTarget(c: CommandContext): string {
  const raw = c.args[0];
  if (raw === undefined) return c.fail("Indiquez le canevas de jeu (ex. canevas-effacer \"jeu\").");
  if (raw.startsWith("$") && c.host.has(raw)) {
    const name = c.host.get(raw).trim();
    if (!name) return c.fail(`Aucun canevas actif : la variable ${raw} est vide (écrivez jeu-canevas "Canevas" au chargement).`);
    if (!c.host.has(name)) return c.fail(`Composant introuvable : « ${name} »`);
    return name;
  }
  return c.target(0);
}
const CANVAS_COLOR = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|transparent|rgba?\([0-9 ,.%]+\))$/i;
function canvasColor(c: CommandContext, index: number): string {
  const value = c.value(index).trim();
  if (!CANVAS_COLOR.test(value)) c.fail(`Couleur invalide « ${value} » (ex. #535353, red ou rgba(0,0,0,0.5)).`);
  return value;
}
/** Épaisseur du contour : 0 = rempli ; « contour [n] » = contour de n pixels (1 par défaut). */
function canvasStroke(c: CommandContext, index: number): number {
  if (c.args[index] === undefined) return 0;
  const word = c.value(index).toLowerCase();
  if (!/^(contour|outline|stroke|vide)$/.test(word)) c.fail(`Option inconnue « ${c.args[index]} » (écrivez contour, éventuellement suivi de l'épaisseur).`);
  return c.args[index + 1] === undefined ? 1 : Math.max(0.5, c.number(index + 1, "épaisseur"));
}

const bool = (v: boolean) => (v ? "true" : "false");
export function parseNumber(text: string): number {
  const cleaned = String(text).replace(/[\s\u00a0\u202f]/g, "").replace(",", ".");
  return cleaned === "" ? NaN : Number(cleaned);
}
export const splitList = (text: string): string[] => text.split(",").map((s) => s.trim()).filter((s) => s !== "");
export const joinList = (items: string[]): string => items.join(", ");
/** Prépare un élément de liste : la virgule sépare les éléments, donc 49,5 devient 49.5 et toute autre virgule devient une espace. */
export const listItem = (text: string): string => { const t = text.trim(); return (/^[+-]?\d+,\d+$/.test(t) ? t.replace(",", ".") : t.replace(/,/g, " ")).trim(); };
const isNum = (s: string) => Number.isFinite(parseNumber(s));
const pad = (n: number, width = 2) => String(n).padStart(width, "0");

/** Lit AAAA-MM-JJ[ HH:mm[:ss]] ou JJ/MM/AAAA ; retourne des composantes locales ou null. */
export function parseDateParts(text: string): { y: number; m: number; d: number; h: number; mi: number; s: number } | null {
  const t = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  let y: number, mo: number, d: number, rest: RegExpExecArray | null = m;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else {
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(t);
    if (!m) return null;
    d = +m[1]; mo = +m[2]; y = +m[3]; rest = m;
  }
  const h = +(rest![4] ?? 0), mi = +(rest![5] ?? 0), s = +(rest![6] ?? 0);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return null;
  return { y, m: mo, d, h, mi, s };
}
const isoDate = (y: number, m: number, d: number) => `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
const utcDay = (p: { y: number; m: number; d: number }) => Date.UTC(p.y, p.m - 1, p.d) / 86400000;
const dateFromDay = (day: number) => { const d = new Date(day * 86400000); return isoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
const DAYS_FR = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const DAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export function formatDateTokens(p: { y: number; m: number; d: number; h: number; mi: number; s: number }, pattern: string): string {
  return pattern.replace(/YYYY|AAAA|YY|AA|MM|DD|JJ|HH|mm|ss/g, (token) => ({
    YYYY: pad(p.y, 4), AAAA: pad(p.y, 4), YY: pad(p.y % 100), AA: pad(p.y % 100), MM: pad(p.m), DD: pad(p.d), JJ: pad(p.d), HH: pad(p.h), mm: pad(p.mi), ss: pad(p.s),
  } as Record<string, string>)[token]);
}
const nowParts = () => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate(), h: n.getHours(), mi: n.getMinutes(), s: n.getSeconds() }; };

/** Facteurs de conversion vers l'unité de base de chaque famille (la température est traitée à part). */
const UNIT_FAMILIES: Record<string, Record<string, number>> = {
  longueur: { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, po: 0.0254, ft: 0.3048, pi: 0.3048, yd: 0.9144, mi: 1609.344 },
  masse: { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237 },
  volume: { ml: 0.001, cl: 0.01, dl: 0.1, l: 1, m3: 1000, gal: 3.785411784, floz: 0.0295735295625 },
  duree: { ms: 0.001, s: 1, min: 60, h: 3600, j: 86400, d: 86400, sem: 604800, wk: 604800 },
  surface: { cm2: 0.0001, m2: 1, ha: 10000, km2: 1000000, ft2: 0.09290304, ac: 4046.8564224 },
  vitesse: { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704, kt: 0.514444444 },
  donnees: { o: 1, b: 1, ko: 1000, kb: 1000, mo: 1e6, mb: 1e6, go: 1e9, gb: 1e9, to: 1e12, tb: 1e12 },
};
export function convertUnits(value: number, from: string, to: string): number {
  const a = from.trim().toLowerCase().replace("°", ""), b = to.trim().toLowerCase().replace("°", "");
  const temp = ["c", "f", "k"];
  if (temp.includes(a) && temp.includes(b)) {
    const kelvin = a === "c" ? value + 273.15 : a === "f" ? (value - 32) * 5 / 9 + 273.15 : value;
    return b === "c" ? kelvin - 273.15 : b === "f" ? (kelvin - 273.15) * 9 / 5 + 32 : kelvin;
  }
  for (const family of Object.values(UNIT_FAMILIES)) if (a in family && b in family) return value * family[a] / family[b];
  throw new Error(`Conversion impossible de « ${from} » vers « ${to} » (unités de même famille attendues : longueur, masse, volume, durée, surface, vitesse, données, température).`);
}

function gcd(a: number, b: number): number { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; }
function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text); let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}
function base64ToUtf8(text: string): string {
  const bin = atob(text.replace(/\s+/g, "")); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}
function newUuid(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b); else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u;
function sortItems(items: string[], descending: boolean): string[] {
  const allNumbers = items.length > 0 && items.every(isNum);
  const sorted = allNumbers ? [...items].sort((x, y) => parseNumber(x) - parseNumber(y)) : [...items].sort((x, y) => x.localeCompare(y, "fr", { sensitivity: "base", numeric: true }));
  return descending ? sorted.reverse() : sorted;
}
const numbersOf = (c: CommandContext, items: string[], what: string): number[] => items.map((s) => { const n = parseNumber(s); if (!Number.isFinite(n)) c.fail(`« ${s} » n'est pas un nombre (${what}).`); return n; });
const wantsDescending = (word: string | undefined) => /^(desc|decroissant|décroissant|descending|z-a|inverse)$/i.test(word ?? "");
const flagWord = (word: string | undefined, ...yes: string[]) => yes.includes((word ?? "").toLowerCase());

// ───────────────────────────── utilitaires v0.7.122 (100 commandes supplémentaires) ─────────────────────────────
/** Arrondi « moitié vers l'extérieur » (identique dans l'interpréteur Dart). */
const rnd = (x: number) => Math.sign(x) * Math.floor(Math.abs(x) + 0.5);
const rndTo = (x: number, decimals: number) => { const f = 10 ** decimals; return rnd(x * f) / f; };
const ACCENT_FROM = "àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ";
const ACCENT_TO = "aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY";
const LIGATURES: Record<string, string> = { "æ": "ae", "Æ": "AE", "œ": "oe", "Œ": "OE", "ß": "ss" };
function stripAccents(text: string): string {
  let out = "";
  for (const ch of text) { const i = ACCENT_FROM.indexOf(ch); out += i >= 0 ? ACCENT_TO[i] : (LIGATURES[ch] ?? ch); }
  return out;
}
const MONTHS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const MONTHS_EN = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const ymdOfDay = (day: number) => { const d = new Date(day * 86400000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const isLeapYear = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysInMonthOf = (y: number, m: number) => [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
/** 1 = lundi … 7 = dimanche (le 1970-01-01 était un jeudi). */
const isoWeekday = (day: number) => ((((day + 3) % 7) + 7) % 7) + 1;
function isoWeek(day: number): number {
  const thursday = day - isoWeekday(day) + 4;
  const year = ymdOfDay(thursday).y;
  return Math.floor((thursday - Date.UTC(year, 0, 1) / 86400000) / 7) + 1;
}
function addBusinessDays(day: number, n: number): number {
  const step = n < 0 ? -1 : 1; let left = Math.abs(n);
  while (left > 0) { day += step; if (isoWeekday(day) < 6) left--; }
  return day;
}
function dateOf(c: CommandContext, text: string) { const p = parseDateParts(text); if (!p) c.fail("Date invalide (attendu AAAA-MM-JJ)."); return p!; }
function parseHexColor(text: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim()); if (!m) return null;
  let h = m[1]; if (h.length === 3) h = Array.from(h, (x) => x + x).join("");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
const hex2 = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");
const toHexColor = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
function colorOf(c: CommandContext, text: string): [number, number, number] { const rgb = parseHexColor(text); if (!rgb) c.fail(`Couleur invalide « ${text} » (attendu #RGB ou #RRGGBB).`); return rgb!; }
function crc32Hex(text: string): string {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) { crc ^= byte; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
}
function toRoman(n: number): string {
  const table: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = ""; for (const [v, s] of table) while (n >= v) { out += s; n -= v; }
  return out;
}
function parseInBase(text: string, base: number): number | null {
  const m = /^([+-]?)([0-9a-z]+)$/.exec(text.trim().toLowerCase()); if (!m) return null;
  let n = 0;
  for (const ch of m[2]) { const d = parseInt(ch, 36); if (d >= base) return null; n = n * base + d; if (n > Number.MAX_SAFE_INTEGER) return null; }
  return m[1] === "-" ? -n : n;
}
const HTML_ENCODE: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" };
const HTML_DECODE: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", "#39": "'" };
const shiftLetters = (text: string, n: number) => text.replace(/[A-Za-z]/g, (ch) => { const base = ch <= "Z" ? 65 : 97; return String.fromCharCode((((ch.charCodeAt(0) - base + n) % 26) + 26) % 26 + base); });
function isPrimeNumber(n: number): boolean { if (n < 2) return false; if (n % 2 === 0) return n === 2; for (let k = 3; k * k <= n; k += 2) if (n % k === 0) return false; return true; }
const isIntegerValue = (n: number) => Number.isFinite(n) && Math.floor(n) === n;
const IPV4_RE = /^(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])(\.(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])){3}$/;
const flipBoolean = (word: string): string | null => /^(true|vrai|oui|yes|on|1)$/i.test(word) ? "false" : /^(false|faux|non|no|off|0|)$/i.test(word) ? "true" : null;
const medianOf = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const varianceOf = (v: number[]) => { const mean = v.reduce((a, b) => a + b, 0) / v.length; return v.reduce((a, b) => a + (b - mean) * (b - mean), 0) / v.length; };
const itemIndex = (items: string[], wanted: string) => items.findIndex((x) => x.toLocaleLowerCase() === wanted.toLocaleLowerCase());

// ───────────────────────────── les 100 commandes ─────────────────────────────
/** Arguments des commandes de fenêtre : [interface?] puis `min`..`max` nombres entiers positifs (pixels ou coordonnées). */
function windowArgs(c: CommandContext, min: number, name: string, max = min): { iface: string; nums: number[] } {
  const texts = c.args.map((_, i) => c.text(i));
  const isNum = (t: string) => /^-?\d+([.,]\d+)?$/.test(t.trim());
  const hasIface = texts.length > 0 && !isNum(texts[0]);
  const rest = hasIface ? texts.slice(1) : texts;
  if (rest.length < min || rest.length > max) c.fail(`Syntaxe : ${name} ["Interface"] ${min === 2 ? "largeur hauteur" : ""}${max > min ? " [x y]" : ""}`.replace(/\s+/g, " ").trim());
  const nums = rest.map((t, i) => {
    if (!isNum(t)) c.fail(`Valeur numérique attendue (reçu « ${t} »).`);
    const n = Math.round(Number(t.replace(",", ".")));
    if (i < 2 && (n < 200 || n > 4000)) c.fail(`Largeur/hauteur entre 200 et 4000 px (reçu ${n}).`);
    return n;
  });
  if (nums.length === 3) c.fail("Position incomplète : indiquez x et y.");
  return { iface: hasIface ? texts[0] : "", nums };
}

// ───────────────────────── Entrées / Sorties (v0.7.292) ─────────────────────────
type InputKind = "texte" | "entier" | "nombre" | "date" | "choix";
/** Demande une valeur typée : redemande tant que la saisie est invalide ; annuler (ou 20 essais) renvoie null. */
async function askTyped(c: CommandContext, kind: InputKind, question: string, dflt: string, choices: string[] = []): Promise<string | null> {
  if (!c.host.ask) return c.fail("Saisie non prise en charge ici.");
  let message = question;
  for (let attempt = 0; attempt < 20; attempt++) {
    const raw = await c.host.ask(message, dflt);
    if (raw === null || raw === undefined) return null;
    const v = String(raw).trim();
    let problem = "";
    if (kind === "entier") { const n = parseNumber(v); if (!Number.isInteger(n)) problem = "Entrez un nombre entier."; else return String(n); }
    else if (kind === "nombre") { const n = parseNumber(v); if (!Number.isFinite(n)) problem = "Entrez un nombre."; else return c.format(n); }
    else if (kind === "date") { const d = parseDateParts(v); if (!d) problem = "Entrez une date (AAAA-MM-JJ)."; else return `${String(d.y).padStart(4, "0")}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`; }
    else if (kind === "choix") { const hit = choices.find((x) => x.toLowerCase() === v.toLowerCase()); if (hit === undefined) problem = `Choisissez parmi : ${choices.join(", ")}.`; else return hit; }
    else return v;
    message = `${problem}\n${question}`;
  }
  return null;
}
const inputDef = (id: string, names: string[], kind: InputKind, usage: string, summary: string) =>
  def(id, names, "Entrées / Sorties", usage, summary, async (c) => {
    c.need(2); c.target(1);
    const v = await askTyped(c, kind, c.text(0), c.args[2] === undefined ? "" : c.text(2));
    c.write(1, v ?? "");
  });
const outputDef = (id: string, names: string[], kind: "info" | "error" | "success", summary: string) =>
  def(id, names, "Entrées / Sorties", `${names[0]} "Texte"`, summary, (c) => { c.need(1); c.host.notify(c.text(0), kind); });

const def = (id: string, names: string[], category: string, usage: string, summary: string, run: CommandDef["run"]): CommandDef => ({ id, names, category, usage, summary, run });


// ───────────────────────── Commandes « Classeur Excel » (v0.7.245) ─────────────────────────
// Chaque commande est décrite par une ligne de EXCEL_COMMAND_SPECS : action transmise à l'hôte, nombre minimal d'arguments,
// index de l'argument qui reçoit le résultat (« "$cible" »), et arguments booléens / énumérés normalisés avant l'appel.
// L'interpréteur Dart (bridge/runtime/berkios_script.dart) applique la même table : gardez-les synchronisées (test de parité).
export interface ExcelCommandSpec {
  id: string; names: string[]; usage: string; summary: string;
  /** Action transmise à ScriptHost.workbook. */
  action: string;
  /** Nombre minimal d'arguments. */
  min: number;
  /** Index de l'argument qui reçoit la valeur retournée (cible « $variable »), ou -1. */
  result: number;
  /** Index d'un argument vrai/faux normalisé en true|false. */
  flag?: number;
  /** Index d'un argument énuméré : valeurs acceptées (alias → valeur normalisée). */
  choice?: { index: number; label: string; values: Record<string, string> };
}
const TRUE_WORDS = new Set(["true", "vrai", "oui", "yes", "on", "1"]);
const FALSE_WORDS = new Set(["false", "faux", "non", "no", "off", "0"]);
export const EXCEL_COMMAND_SPECS: ExcelCommandSpec[] = [
  { id: "xl-sheet-activate", names: ["feuille-activer", "sheet-activate"], usage: 'feuille-activer "Feuille"', summary: "Affiche la feuille (son interface) et en fait la feuille active pour les références sans nom de feuille (VBA : Sheets(\"X\").Activate).", action: "sheet.activate", min: 1, result: -1 },
  { id: "xl-sheet-visibility", names: ["feuille-visibilite", "feuille-visibilité", "sheet-visibility"], usage: 'feuille-visibilite "Feuille" visible|masquee|tres-masquee', summary: "Affiche ou masque une feuille (VBA : Sheets(\"X\").Visible = …) ; « tres-masquee » = xlSheetVeryHidden.", action: "sheet.visibility", min: 2, result: -1, choice: { index: 1, label: "état", values: { visible: "visible", true: "visible", vrai: "visible", masquee: "hidden", "masquée": "hidden", hidden: "hidden", false: "hidden", faux: "hidden", "tres-masquee": "veryhidden", "très-masquée": "veryhidden", veryhidden: "veryhidden" } } },
  { id: "xl-sheet-print", names: ["feuille-imprimer", "sheet-print"], usage: "feuille-imprimer", summary: "Imprime la feuille active (sa zone d'impression seulement, sans l'interface du Studio ni le bouton Berkios AI) (VBA : ActiveSheet.PrintOut).", action: "sheet.print", min: 0, result: -1 },
  { id: "xl-sheet-export-pdf", names: ["feuille-exporter-pdf", "sheet-export-pdf"], usage: 'feuille-exporter-pdf "Fichier.pdf"', summary: "Exporte la feuille active en PDF — uniquement sa zone d'impression, sous le nom du fichier indiqué (VBA : ExportAsFixedFormat xlTypePDF).", action: "sheet.export-pdf", min: 1, result: -1 },
  { id: "xl-cell-write", names: ["cellule-ecrire", "cellule-écrire", "cell-write"], usage: 'cellule-ecrire "Réf" valeur', summary: "Écrit une valeur dans une cellule : « G7 » (feuille active) ou « FACTURE!G7 » (VBA : Range(\"G7\") = …).", action: "cell.write", min: 2, result: -1 },
  { id: "xl-cell-read", names: ["cellule-lire", "cell-read"], usage: 'cellule-lire "Réf" "Résultat"', summary: "Lit la valeur d'une cellule dans la cible (VBA : x = Range(\"G7\").Value).", action: "cell.read", min: 2, result: 1 },
  { id: "xl-cell-clear", names: ["cellule-vider", "cell-clear"], usage: 'cellule-vider "Plage"', summary: "Vide le contenu d'une cellule ou d'une plage « G7:G10 » (VBA : ClearContents).", action: "cell.clear", min: 1, result: -1 },
  { id: "xl-cell-select", names: ["cellule-selectionner", "cellule-sélectionner", "cell-select"], usage: 'cellule-selectionner "Réf"', summary: "Place la sélection sur une cellule (VBA : Range(\"G9\").Select).", action: "cell.select", min: 1, result: -1 },
  { id: "xl-cell-offset", names: ["cellule-decaler", "cellule-décaler", "cell-offset"], usage: 'cellule-decaler "Réf" lignes colonnes "Résultat"', summary: "Adresse de la cellule décalée de N lignes / M colonnes (VBA : cellule.Offset(0, 1)).", action: "cell.offset", min: 4, result: 3 },
  { id: "xl-table-count", names: ["table-compter", "table-count"], usage: 'table-compter "Table" "Colonne" "Résultat"', summary: "Nombre de valeurs numériques d'une colonne de tableau (VBA : WorksheetFunction.Count).", action: "table.count", min: 3, result: 2 },
  { id: "xl-table-max", names: ["table-maximum", "table-max"], usage: 'table-maximum "Table" "Colonne" "Résultat"', summary: "Plus grande valeur d'une colonne de tableau (VBA : WorksheetFunction.Max).", action: "table.max", min: 3, result: 2 },
  { id: "xl-table-min", names: ["table-minimum", "table-min"], usage: 'table-minimum "Table" "Colonne" "Résultat"', summary: "Plus petite valeur d'une colonne de tableau (VBA : WorksheetFunction.Min).", action: "table.min", min: 3, result: 2 },
  { id: "xl-table-sum", names: ["table-somme", "table-sum"], usage: 'table-somme "Table" "Colonne" "Résultat"', summary: "Somme d'une colonne de tableau (VBA : WorksheetFunction.Sum).", action: "table.sum", min: 3, result: 2 },
  { id: "xl-table-average", names: ["table-moyenne", "table-average"], usage: 'table-moyenne "Table" "Colonne" "Résultat"', summary: "Moyenne d'une colonne de tableau (VBA : WorksheetFunction.Average).", action: "table.average", min: 3, result: 2 },
  { id: "xl-table-row-add", names: ["table-ligne-ajouter", "table-row-add"], usage: 'table-ligne-ajouter "Table" "Résultat"', summary: "Ajoute une ligne vide à la fin du tableau ; le résultat identifie la ligne (VBA : ListRows.Add).", action: "table.row-add", min: 2, result: 1 },
  { id: "xl-table-cell-write", names: ["table-cellule-ecrire", "table-cellule-écrire", "table-cell-write"], usage: 'table-cellule-ecrire "Table" "Ligne" colonne valeur', summary: "Écrit dans une colonne (numéro à partir de 1, ou nom) de la ligne identifiée par table-ligne-ajouter (VBA : ligne.Range(1, 2) = …).", action: "table.cell-write", min: 4, result: -1 },
  { id: "xl-table-find", names: ["table-chercher", "table-find"], usage: 'table-chercher "Table" "Colonne" valeur "Résultat"', summary: "Adresse de la première cellule de la colonne égale à la valeur (sans tenir compte de la casse), vide si absente (VBA : Range.Find(…, Lookat:=xlWhole) puis Is Nothing).", action: "table.find", min: 4, result: 3 },
  { id: "xl-row-delete", names: ["ligne-supprimer", "row-delete"], usage: 'ligne-supprimer "Réf"', summary: "Supprime la ligne entière de la cellule indiquée (VBA : cellule.EntireRow.Delete).", action: "row.delete", min: 1, result: -1 },
  // Enregistrements d'une feuille (v0.7.286) : CRUD sans tableau Excel — les titres de la ligne d'en-têtes désignent les colonnes ; la ligne est son numéro dans la feuille.
  { id: "xl-record-next", names: ["enregistrement-prochaine-ligne", "record-next"], usage: 'enregistrement-prochaine-ligne "Feuille" "Résultat"', summary: "Numéro de la prochaine ligne libre de la feuille, sous le dernier enregistrement (VBA : Cells(Rows.Count, 1).End(xlUp).Row + 1).", action: "record.next", min: 2, result: 1 },
  { id: "xl-record-count", names: ["enregistrement-compter", "record-count"], usage: 'enregistrement-compter "Feuille" "Résultat"', summary: "Nombre d'enregistrements (lignes de données sous la ligne d'en-têtes) de la feuille.", action: "record.count", min: 2, result: 1 },
  { id: "xl-record-find", names: ["enregistrement-chercher", "record-find"], usage: 'enregistrement-chercher "Feuille" "Résultat" "Colonne" valeur ["Colonne2" valeur2 …]', summary: "Numéro de la première ligne dont les colonnes valent les valeurs données (casse, accents et espaces ignorés), vide si aucune : sert à détecter un doublon (VBA : CountIf / Range.Find).", action: "record.find", min: 4, result: 1 },
  { id: "xl-record-add", names: ["enregistrement-ajouter", "record-add"], usage: 'enregistrement-ajouter "Feuille" "Résultat" "Colonne" valeur ["Colonne2" valeur2 …]', summary: "Écrit une nouvelle ligne sous le dernier enregistrement (formules des colonnes non données recopiées, totaux étendus) ; le résultat est son numéro de ligne.", action: "record.add", min: 4, result: 1 },
  { id: "xl-record-add-unique", names: ["enregistrement-ajouter-unique", "record-add-unique"], usage: 'enregistrement-ajouter-unique "Feuille" "Résultat" "ColonneUnique" valeur ["Colonne2" valeur2 …]', summary: "Comme enregistrement-ajouter, mais refuse (erreur « Doublon ») si la première colonne donnée contient déjà cette valeur.", action: "record.add-unique", min: 4, result: 1 },
  { id: "xl-record-update", names: ["enregistrement-modifier", "record-update"], usage: 'enregistrement-modifier "Feuille" ligne "Colonne" valeur ["Colonne2" valeur2 …]', summary: "Modifie les colonnes données de la ligne indiquée (numéro obtenu par enregistrement-chercher) ; les autres cellules sont conservées.", action: "record.update", min: 4, result: -1 },
  { id: "xl-record-delete", names: ["enregistrement-supprimer", "record-delete"], usage: 'enregistrement-supprimer "Feuille" ligne', summary: "Supprime la ligne indiquée : les lignes du dessous remontent et les formules sont ajustées (VBA : Rows(n).Delete).", action: "record.delete", min: 2, result: -1 },
  { id: "xl-table-sort", names: ["table-trier", "xl-table-sort"], usage: 'table-trier "Table" "Colonne" croissant|decroissant', summary: "Trie le tableau sur une colonne (nom, numéro ou cellule d'en-tête « B9 ») (VBA : Range.Sort).", action: "table.sort", min: 3, result: -1, choice: { index: 2, label: "ordre", values: { croissant: "asc", asc: "asc", ascending: "asc", xlascending: "asc", decroissant: "desc", "décroissant": "desc", desc: "desc", descending: "desc", xldescending: "desc" } } },
  { id: "xl-table-filter", names: ["table-filtrer", "xl-table-filter"], usage: 'table-filtrer "Table" colonne valeur', summary: "Filtre le tableau : ne garde que les lignes dont la colonne (numéro ou nom) égale la valeur (VBA : AutoFilter champ, critère).", action: "table.filter", min: 3, result: -1 },
  { id: "xl-table-filter-clear", names: ["table-filtre-effacer", "table-filter-clear"], usage: 'table-filtre-effacer "Table"', summary: "Retire le filtre du tableau et réaffiche toutes les lignes (VBA : AutoFilter.ShowAllData).", action: "table.filter-clear", min: 1, result: -1 },
  { id: "xl-workbook-save", names: ["classeur-enregistrer", "workbook-save"], usage: "classeur-enregistrer", summary: "Enregistre le classeur (VBA : ThisWorkbook.Save).", action: "workbook.save", min: 0, result: -1 },
  { id: "xl-workbook-path", names: ["classeur-chemin", "workbook-path"], usage: 'classeur-chemin "Résultat"', summary: "Dossier du classeur (VBA : ThisWorkbook.Path).", action: "workbook.path", min: 1, result: 0 },
  { id: "xl-app-quit", names: ["application-quitter", "application-quit"], usage: "application-quitter", summary: "Ferme l'application (VBA : Application.Quit).", action: "app.quit", min: 0, result: -1 },
  { id: "xl-app-visible", names: ["application-visible", "app-visible"], usage: "application-visible vrai|faux", summary: "Affiche ou cache la fenêtre de l'application (VBA : Application.Visible = …).", action: "app.visible", min: 1, result: -1, flag: 0 },
  { id: "xl-app-option", names: ["application-option", "app-option"], usage: 'application-option "barre-formule|barre-etat|ruban|onglets" vrai|faux', summary: "Affiche ou masque un élément de l'environnement (VBA : DisplayFormulaBar, DisplayStatusBar, ExecuteExcel4Macro \"SHOW.TOOLBAR…\").", action: "app.option", min: 2, result: -1, flag: 1, choice: { index: 0, label: "option", values: { "barre-formule": "formula-bar", "barre-de-formule": "formula-bar", "formula-bar": "formula-bar", "barre-etat": "status-bar", "barre-d'etat": "status-bar", "barre-d'état": "status-bar", "status-bar": "status-bar", ruban: "ribbon", ribbon: "ribbon", onglets: "sheet-tabs", "sheet-tabs": "sheet-tabs" } } },
  { id: "xl-interface-close", names: ["interface-fermer", "interface-close"], usage: "interface-fermer", summary: "Ferme l'interface courante (VBA : Unload Me) ; l'événement « quand fermeture » reçoit $modefermeture = 1.", action: "form.close", min: 0, result: -1 },
];

function runWorkbookCommand(spec: ExcelCommandSpec, c: CommandContext): Promise<void> | void {
  c.need(spec.min);
  if (spec.result >= 0) c.target(spec.result);
  const call = c.host.workbook;
  if (!call) return c.fail("Cette commande agit sur un classeur Excel importé : l'hôte n'en fournit pas (voir le projet issu de l'import Excel).");
  const args: string[] = [];
  for (let i = 0; i < c.args.length; i++) {
    if (i === spec.result) continue;
    // Un texte entre guillemets est littéral (jamais confondu avec un composant du même nom) ; « "$variable" » et les mots sans guillemets sont résolus.
    const raw = c.args[i];
    let value = /^\$[\p{L}_]/u.test(raw) && c.host.has(raw) ? c.host.get(raw) : c.quoted[i] ? c.text(i) : c.value(i);
    if (spec.flag === i) {
      const word = value.trim().toLocaleLowerCase();
      if (TRUE_WORDS.has(word)) value = "true"; else if (FALSE_WORDS.has(word)) value = "false"; else c.fail(`Valeur vrai/faux attendue (reçu « ${value} »).`);
    }
    if (spec.choice?.index === i) {
      const normalized = spec.choice.values[value.trim().toLocaleLowerCase()];
      if (normalized === undefined) c.fail(`Valeur inconnue pour ${spec.choice.label} : « ${value} ».`);
      value = normalized;
    }
    args.push(value);
  }
  const done = (v: string | void) => {
    if (spec.result >= 0) c.write(spec.result, v ?? "");
    // « feuille-activer » affiche aussi l'interface de la feuille (navigation de l'application).
    if (spec.action === "sheet.activate") c.host.goto?.(args[0]);
  };
  let out: Promise<string | void> | string | void;
  try { out = call.call(c.host, spec.action, args); }
  catch (error) { return c.fail(error instanceof Error ? error.message : String(error)); }
  if (out && typeof (out as Promise<string | void>).then === "function") return (out as Promise<string | void>).then(done, (error) => c.fail(error instanceof Error ? error.message : String(error)));
  done(out as string | void);
}

// ───────────────────────────── v0.7.288 : génération aléatoire (clone de `random` de Python) ─────────────────────────────
const RND_FIRST_NAMES = ["Amina", "Joseph", "Marie", "Samuel", "Fatou", "Daniel", "Esther", "Moussa", "Grace", "Patrick", "Aïcha", "Emmanuel", "Chantal", "Ibrahim", "Judith", "Olivier", "Nadia", "Pascal", "Rebecca", "Thomas", "Sarah", "Kevin", "Mireille", "Yves", "Léa", "Hugo", "Inès", "Karim", "Sophie", "Antoine"];
const RND_LAST_NAMES = ["Mukendi", "Diallo", "Martin", "Kabongo", "Traoré", "Dubois", "Mbuyi", "Ndiaye", "Bernard", "Kasongo", "Camara", "Moreau", "Tshibola", "Keita", "Laurent", "Mwamba", "Sow", "Petit", "Ilunga", "Cissé", "Roux", "Banza", "Fofana", "Girard", "Lukusa", "Bah", "Lambert", "Kalala", "Touré", "Mercier"];
const RND_CARD_RANKS = ["As", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Valet", "Dame", "Roi"];
const RND_CARD_SUITS = ["pique", "cœur", "carreau", "trèfle"];
const RND_LOWER = "abcdefghijklmnopqrstuvwxyz", RND_UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ", RND_DIGITS = "0123456789", RND_SYMBOLS = "!@#$%&*+-=?";

/** Exécute les 50 commandes « Génération aléatoire » (v0.7.288) sur le générateur global, compatible CPython. */
function runRandomCommand(c: CommandContext, op: string): void {
  const rng = globalRandom;
  const out = (i: number, value: string | number) => c.write(i, String(value));
  const num = (i: number, label: string): number => { const x = c.number(i, label); if (!Number.isFinite(x)) c.fail(`${label} : nombre fini attendu.`); return x; };
  const opt = (i: number, label: string, fallback: number): number => (c.args[i] === undefined ? fallback : num(i, label));
  const int = (i: number, label: string): number => { const x = num(i, label); if (!Number.isSafeInteger(x)) c.fail(`${label} doit être un entier.`); return x; };
  const bounded = (i: number, label: string, lo: number, hi: number): number => { const x = int(i, label); if (x < lo || x > hi) c.fail(`${label} doit être compris entre ${lo} et ${hi}.`); return x; };
  const list = (i: number): string[] => splitList(c.value(i));
  const real = (x: number): string => { if (!Number.isFinite(x)) c.fail("Résultat non défini pour ces paramètres."); return String(x); };
  const weights = (i: number): number[] => list(i).map((w) => { const x = parseNumber(w); if (!Number.isFinite(x) || x < 0) c.fail(`Poids invalide : « ${w} ».`); return x; });
  const pick = <T>(items: readonly T[]): T => items[rng.randbelow(items.length)];
  const chars = (alphabet: string, n: number): string => { const a = Array.from(alphabet); let s = ""; for (let i = 0; i < n; i++) s += a[rng.randbelow(a.length)]; return s; };
  try {
    switch (op) {
      // ── état du générateur ──
      case "seed": {
        const s = c.args[0] === undefined ? "" : c.value(0).trim();
        if (s === "") rng.seed();
        else if (/^[+-]?\d{1,1000}$/.test(s)) rng.seed(BigInt(s));
        else rng.seed(s);
        break;
      }
      case "getstate": c.need(1); out(0, rng.getState()); break;
      case "setstate": c.need(1); rng.setState(c.value(0)); break;
      case "float": c.need(1); out(0, rng.random()); break;
      case "bits": c.need(2); out(0, rng.getrandbits(bounded(1, "Le nombre de bits", 1, 8192)).toString()); break;
      case "bytes": c.need(2); out(0, Array.from(rng.randbytes(bounded(1, "Le nombre d'octets", 0, 4096)), (b) => b.toString(16).padStart(2, "0")).join("")); break;
      case "coin": c.need(1); out(0, pick(["pile", "face"])); break;
      // ── entiers ──
      case "int": c.need(3); out(0, rng.randint(int(1, "Minimum"), int(2, "Maximum"))); break;
      case "range": {
        c.need(2);
        if (c.args[2] === undefined) out(0, rng.randrange(int(1, "Borne")));
        else out(0, rng.randrange(int(1, "Début"), int(2, "Fin"), c.args[3] === undefined ? 1 : int(3, "Pas")));
        break;
      }
      case "below": c.need(2); out(0, rng.randbelow(int(1, "Borne"))); break;
      case "binomial": c.need(1); out(0, rng.binomialvariate(c.args[1] === undefined ? 1 : int(1, "n"), opt(2, "p", 0.5))); break;
      case "bool": { c.need(1); const p = opt(1, "Probabilité", 0.5); if (p < 0 || p > 1) c.fail("La probabilité doit être comprise entre 0 et 1."); out(0, rng.random() < p ? "true" : "false"); break; }
      // ── lois de probabilité ──
      case "uniform": c.need(3); out(0, real(rng.uniform(num(1, "a"), num(2, "b")))); break;
      case "triangular": c.need(1); out(0, real(rng.triangular(opt(1, "Minimum", 0), opt(2, "Maximum", 1), c.args[3] === undefined ? undefined : num(3, "Mode")))); break;
      case "gauss": c.need(1); out(0, real(rng.gauss(opt(1, "mu", 0), opt(2, "sigma", 1)))); break;
      case "normal": c.need(1); out(0, real(rng.normalvariate(opt(1, "mu", 0), opt(2, "sigma", 1)))); break;
      case "lognormal": c.need(3); out(0, real(rng.lognormvariate(num(1, "mu"), num(2, "sigma")))); break;
      case "expo": c.need(1); out(0, real(rng.expovariate(opt(1, "lambd", 1)))); break;
      case "gamma": c.need(3); out(0, real(rng.gammavariate(num(1, "alpha"), num(2, "beta")))); break;
      case "beta": c.need(3); out(0, real(rng.betavariate(num(1, "alpha"), num(2, "beta")))); break;
      case "pareto": c.need(2); out(0, real(rng.paretovariate(num(1, "alpha")))); break;
      case "weibull": c.need(3); out(0, real(rng.weibullvariate(num(1, "alpha"), num(2, "beta")))); break;
      case "vonmises": c.need(3); out(0, real(rng.vonmisesvariate(num(1, "mu"), num(2, "kappa")))); break;
      // ── listes ──
      case "choice": c.need(2); out(0, rng.choice(list(1))); break;
      case "choices": c.need(3); out(0, joinList(rng.choices(list(1), bounded(2, "k", 0, 100000), c.args[3] === undefined ? undefined : weights(3)))); break;
      case "sample": c.need(3); out(0, joinList(rng.sample(list(1), bounded(2, "k", 0, 100000)))); break;
      case "shuffle": { c.need(1); const t = c.target(0); c.write(0, joinList(rng.shuffle(splitList(c.host.get(t))))); break; }
      case "sampleRange": {
        c.need(4); const lo = int(1, "Début"), hi = int(2, "Fin"), k = bounded(3, "k", 0, 100000);
        if (hi < lo) c.fail("Intervalle vide : la fin est inférieure au début.");
        out(0, joinList(rng.sampleIndices(hi - lo + 1, k).map((i) => String(lo + i)))); break;
      }
      case "permutation": { c.need(2); const n = bounded(1, "n", 1, 10000); out(0, joinList(rng.shuffle(Array.from({ length: n }, (_, i) => String(i + 1))))); break; }
      case "draw": {
        c.need(2); const t = c.target(0); c.target(1); const items = splitList(c.host.get(t));
        if (!items.length) c.fail("La liste est vide.");
        const taken = items.splice(rng.randbelow(items.length), 1)[0]; c.write(0, joinList(items)); out(1, taken); break;
      }
      case "shuffleText": { c.need(1); const t = c.target(0); c.write(0, rng.shuffle(Array.from(c.host.get(t))).join("")); break; }
      case "intList": {
        c.need(4); const n = bounded(1, "n", 0, 10000), lo = int(2, "Minimum"), hi = int(3, "Maximum");
        if (hi < lo) c.fail("Intervalle vide : le maximum est inférieur au minimum.");
        out(0, joinList(Array.from({ length: n }, () => String(rng.randint(lo, hi))))); break;
      }
      // ── jeux ──
      case "die": c.need(1); out(0, rng.randint(1, c.args[1] === undefined ? 6 : bounded(1, "Le nombre de faces", 1, 1000000))); break;
      case "dice": {
        c.need(2); const m = /^(\d{0,3})d(\d{1,7})([+-]\d{1,9})?$/i.exec(c.value(1).trim().replace(/\s+/g, ""));
        if (!m) c.fail("Notation de dés attendue : 2d6, d20 ou 3d8+2.");
        const count = m![1] === "" ? 1 : Number(m![1]), faces = Number(m![2]);
        if (count < 1 || count > 100 || faces < 1 || faces > 1000000) c.fail("Entre 1 et 100 dés de 1 à 1 000 000 faces.");
        let total = m![3] ? Number(m![3]) : 0; for (let i = 0; i < count; i++) total += rng.randint(1, faces); out(0, total); break;
      }
      case "card": { c.need(1); const i = rng.randbelow(52); out(0, `${RND_CARD_RANKS[i % 13]} de ${RND_CARD_SUITS[Math.floor(i / 13)]}`); break; }
      case "lottery": {
        c.need(3); const k = bounded(1, "Le nombre de numéros", 0, 10000), max = bounded(2, "Le plus grand numéro", 1, 1000000);
        out(0, joinList(rng.sampleIndices(max, k).map((i) => i + 1).sort((a, b) => a - b).map(String))); break;
      }
      case "weighted": c.need(3); out(0, rng.choices(list(1), 1, weights(2))[0]); break;
      // ── texte et identifiants ──
      case "letters": {
        c.need(2); const n = bounded(1, "Le nombre de lettres", 0, 4096); const mode = c.args[2] === undefined ? "mixtes" : c.value(2).trim().toLowerCase();
        const alphabet = /^(min|minuscules?|lower|lowercase)/.test(mode) ? RND_LOWER : /^(maj|majuscules?|upper|uppercase)/.test(mode) ? RND_UPPER : RND_LOWER + RND_UPPER;
        out(0, chars(alphabet, n)); break;
      }
      case "digits": c.need(2); out(0, chars(RND_DIGITS, bounded(1, "Le nombre de chiffres", 0, 4096))); break;
      case "string": {
        c.need(2); const n = bounded(1, "La longueur", 0, 10000); const alphabet = c.args[2] === undefined ? RND_LOWER + RND_UPPER + RND_DIGITS : c.text(2);
        if (!alphabet) c.fail("L'alphabet est vide."); out(0, chars(alphabet, n)); break;
      }
      case "hex": c.need(2); out(0, chars("0123456789abcdef", bounded(1, "Le nombre de chiffres", 0, 4096))); break;
      case "name": c.need(1); out(0, `${pick(RND_FIRST_NAMES)} ${pick(RND_LAST_NAMES)}`); break;
      case "uuid": {
        c.need(1); let v = rng.getrandbits(128);
        v &= ~(0xc000n << 48n); v |= 0x8000n << 48n; v &= ~(0xf000n << 64n); v |= 4n << 76n;
        const h = v.toString(16).padStart(32, "0"); out(0, `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`); break;
      }
      case "color": c.need(1); out(0, `#${rng.getrandbits(24).toString(16).padStart(6, "0")}`); break;
      case "ip": {
        c.need(1);
        for (;;) {
          const a = rng.randint(1, 223), b = rng.randint(0, 255), x = rng.randint(0, 255), d = rng.randint(1, 254);
          if (a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) continue;
          out(0, `${a}.${b}.${x}.${d}`); break;
        }
        break;
      }
      // ── dates et heures ──
      case "date": {
        c.need(3); const a = parseDateParts(c.value(1)), b = parseDateParts(c.value(2));
        if (!a || !b) c.fail("Dates attendues au format AAAA-MM-JJ (ou JJ/MM/AAAA).");
        const d1 = utcDay(a!), d2 = utcDay(b!); if (d2 < d1) c.fail("La date de fin précède la date de début.");
        out(0, dateFromDay(rng.randint(d1, d2))); break;
      }
      case "time": {
        c.need(1);
        const minutes = (i: number, fallback: number): number => {
          if (c.args[i] === undefined) return fallback;
          const m = /^(\d{1,2}):(\d{2})$/.exec(c.value(i).trim()); if (!m || +m[1] > 23 || +m[2] > 59) c.fail("Heure attendue au format HH:mm.");
          return +m![1] * 60 + +m![2];
        };
        const lo = minutes(1, 0), hi = minutes(2, 1439); if (hi < lo) c.fail("L'heure de fin précède l'heure de début.");
        const t = rng.randint(lo, hi); out(0, `${pad(Math.floor(t / 60))}:${pad(t % 60)}`); break;
      }
      // ── sécurisé (générateur du système, jamais la graine) ──
      case "secureInt": { c.need(3); const lo = int(1, "Minimum"), hi = int(2, "Maximum"); if (hi < lo) c.fail("Intervalle vide : le maximum est inférieur au minimum."); out(0, lo + secureBelow(hi - lo + 1)); break; }
      case "token": c.need(1); out(0, Array.from(systemRandomBytes(c.args[1] === undefined ? 16 : bounded(1, "Le nombre d'octets", 1, 1024)), (b) => b.toString(16).padStart(2, "0")).join("")); break;
      case "password": {
        c.need(1); const n = c.args[1] === undefined ? 16 : bounded(1, "La longueur", 8, 128), all = RND_LOWER + RND_UPPER + RND_DIGITS + RND_SYMBOLS;
        const secure = (alphabet: string) => alphabet[secureBelow(alphabet.length)];
        const result = [secure(RND_LOWER), secure(RND_UPPER), secure(RND_DIGITS), secure(RND_SYMBOLS)];
        while (result.length < n) result.push(secure(all));
        for (let i = result.length - 1; i > 0; i--) { const j = secureBelow(i + 1); [result[i], result[j]] = [result[j], result[i]]; }
        out(0, result.join("")); break;
      }
      default: c.fail(`Commande aléatoire inconnue : ${op}.`);
    }
  } catch (error) {
    if (error instanceof RandomDomainError) c.fail(error.message);
    throw error;
  }
}

// ───────────────────────────── v0.7.297 : matrices & vecteurs (calcul matriciel, voir matrix-engine.ts) ─────────────────────────────
const MX_PROPERTIES: Record<string, MatrixProperty> = {
  carree: "square", square: "square", symetrique: "symmetric", symmetric: "symmetric", diagonale: "diagonal", diagonal: "diagonal",
  identite: "identity", identity: "identity", orthogonale: "orthogonal", orthogonal: "orthogonal", inversible: "invertible", invertible: "invertible", nulle: "zero", zero: "zero",
};

/** Exécute les 31 commandes « Matrices & vecteurs » (v0.7.297). Matrice : « 1, 2; 3, 4 » ; vecteur : « 1, 2, 3 » ; sorties à 12 chiffres significatifs. */
function runMatrixCommand(c: CommandContext, op: string): void {
  const matrix = (i: number, label = "La matrice"): Matrix => parseMatrix(c.value(i), label);
  const vector = (i: number, label = "Le vecteur"): number[] => parseVector(c.value(i), label);
  const writeMatrix = (m: Matrix): void => c.write(0, formatMatrix(m));
  const writeVector = (v: number[]): void => c.write(0, formatVector(v));
  const writeNumber = (x: number): void => c.write(0, formatNumber(x));
  const finite = (i: number, label: string): number => { const x = c.number(i, label); if (!Number.isFinite(x)) c.fail(`${label} : nombre fini attendu.`); return x; };
  const size = (i: number, label: string): number => { const x = finite(i, label); if (!Number.isInteger(x)) c.fail(`${label} doit être un entier.`); return x; };
  /** Indice à partir de 1 (comme dans un tableur). */
  const index = (i: number, label: string, max: number): number => { const x = size(i, label); if (x < 1 || x > max) c.fail(`${label} doit être compris entre 1 et ${max}.`); return x - 1; };
  try {
    switch (op) {
      // ── constructions ──
      case "identity": c.need(2); writeMatrix(identityMatrix(size(1, "La taille"))); break;
      case "zeros": c.need(3); writeMatrix(filledMatrix(size(1, "Le nombre de lignes"), size(2, "Le nombre de colonnes"), c.args[3] === undefined ? 0 : finite(3, "La valeur"))); break;
      case "diag": c.need(2); writeMatrix(diagonalMatrix(vector(1))); break;
      case "size": { c.need(2); const m = matrix(1); c.write(0, `${m.length}x${m[0].length}`); break; }
      // ── opérations ──
      case "transpose": c.need(2); writeMatrix(transposeMatrix(matrix(1))); break;
      case "add": c.need(3); writeMatrix(addMatrices(matrix(1, "A"), matrix(2, "B"))); break;
      case "sub": c.need(3); writeMatrix(subtractMatrices(matrix(1, "A"), matrix(2, "B"))); break;
      case "mul": c.need(3); writeMatrix(multiplyMatrices(matrix(1, "A"), matrix(2, "B"))); break;
      case "scale": c.need(3); writeMatrix(scaleMatrix(matrix(1), finite(2, "Le facteur"))); break;
      case "pow": c.need(3); writeMatrix(powerMatrix(matrix(1), size(2, "L'exposant"))); break;
      case "det": c.need(2); writeNumber(determinant(matrix(1))); break;
      case "inv": c.need(2); writeMatrix(inverseMatrix(matrix(1))); break;
      case "trace": c.need(2); writeNumber(traceOf(matrix(1))); break;
      case "rank": c.need(2); c.write(0, String(rankOf(matrix(1)))); break;
      case "rref": c.need(2); writeMatrix(rref(matrix(1)).matrix); break;
      case "solve": c.need(3); writeVector(solveSystem(matrix(1, "A"), vector(2, "B"))); break;
      // ── accès aux éléments (indices à partir de 1) ──
      case "row": { c.need(3); const m = matrix(1); writeVector(m[index(2, "Le numéro de ligne", m.length)]); break; }
      case "col": { c.need(3); const m = matrix(1), j = index(2, "Le numéro de colonne", m[0].length); writeVector(m.map((r) => r[j])); break; }
      case "get": { c.need(4); const m = matrix(1); writeNumber(m[index(2, "Le numéro de ligne", m.length)][index(3, "Le numéro de colonne", m[0].length)]); break; }
      case "set": {
        c.need(4); const t = c.target(0), m = parseMatrix(c.host.get(t));
        m[index(1, "Le numéro de ligne", m.length)][index(2, "Le numéro de colonne", m[0].length)] = finite(3, "La valeur");
        writeMatrix(m); break;
      }
      case "is": {
        c.need(3); const key = c.value(2).trim().toLowerCase(), property = MX_PROPERTIES[key];
        if (!property) c.fail(`Propriété inconnue : « ${key} ». Valeurs : carree, symetrique, diagonale, identite, orthogonale, inversible, nulle.`);
        c.write(0, hasProperty(matrix(1), property!) ? "true" : "false"); break;
      }
      // ── vecteurs ──
      case "vadd": c.need(3); writeVector(vecAdd(vector(1, "u"), vector(2, "v"))); break;
      case "vsub": c.need(3); writeVector(vecSub(vector(1, "u"), vector(2, "v"))); break;
      case "vscale": c.need(3); { const k = finite(2, "Le facteur"); writeVector(vector(1).map((x) => x * k)); } break;
      case "dot": c.need(3); writeNumber(dot(vector(1, "u"), vector(2, "v"))); break;
      case "cross": c.need(3); writeVector(cross(vector(1, "u"), vector(2, "v"))); break;
      case "norm": {
        c.need(2); let p = 2;
        if (c.args[2] !== undefined) { const raw = c.value(2).trim().toLowerCase(); p = raw === "inf" || raw === "infini" || raw === "max" ? Infinity : finite(2, "L'ordre"); }
        writeNumber(norm(vector(1), p)); break;
      }
      case "normalize": c.need(2); writeVector(normalize(vector(1))); break;
      case "angle": {
        c.need(3); const unit = c.args[3] === undefined ? "degres" : c.value(3).trim().toLowerCase();
        if (!/^(deg|degres?|degrees?|rad|radians?)$/.test(unit)) c.fail("Unité d'angle attendue : degres ou radians.");
        const a = angle(vector(1, "u"), vector(2, "v")); writeNumber(/^rad/.test(unit) ? a : (a * 180) / Math.PI); break;
      }
      case "project": c.need(3); writeVector(project(vector(1, "u"), vector(2, "v"))); break;
      case "distance": c.need(3); writeNumber(distance(vector(1, "u"), vector(2, "v"))); break;
      default: c.fail(`Commande de matrice inconnue : ${op}.`);
    }
  } catch (error) {
    if (error instanceof MatrixDomainError) c.fail(error.message);
    throw error;
  }
}

// ───────────────────────────── v0.7.298 : audio (parole, tons, mélodies, lecture de sons ; voir audio-engine.ts) ─────────────────────────────
/** Exécute les commandes « Audio ». Le son lui-même est joué par l'hôte (`host.audio`) ; `dire` retombe sur le classeur Excel importé si l'hôte n'a pas d'audio. */
function runAudioCommand(c: CommandContext, op: string): Promise<void> | void {
  const audio = c.host.sound;
  const call = (action: string, args: string[] = []): Promise<string | void> | string | void => {
    if (!audio) return c.fail("Le son n'est pas pris en charge ici (aperçu du Studio requis).");
    return audio.call(c.host, action, args);
  };
  const literal = (i: number): string => (c.quoted[i] ? c.text(i) : c.value(i));
  const finish = (r: Promise<string | void> | string | void, resultIndex = -1): Promise<void> | void => {
    const done = (v: string | void) => { if (resultIndex >= 0) c.write(resultIndex, v === undefined ? "" : String(v)); };
    const wrap = (e: unknown): never => c.fail(e instanceof Error ? e.message : String(e));
    if (r && typeof (r as Promise<unknown>).then === "function") return (r as Promise<string | void>).then(done, wrap);
    done(r as string | void);
  };
  const guard = <T>(fn: () => T): T => { try { return fn(); } catch (e) { if (e instanceof AudioDomainError) return c.fail(e.message); throw e; } };
  const bool = (i: number, label: string): string => {
    const w = c.value(i).trim().toLocaleLowerCase();
    if (TRUE_WORDS.has(w)) return "true"; if (FALSE_WORDS.has(w)) return "false";
    return c.fail(`${label} : valeur vrai/faux attendue (reçu « ${c.value(i)} »).`);
  };
  const run = (): Promise<void> | void => {
    switch (op) {
      case "speak": {
        c.need(1); const text = literal(0);
        const lang = c.args[1] === undefined ? "" : c.value(1).trim();
        if (lang && !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/i.test(lang)) c.fail(`Langue attendue au format fr, fr-FR ou en-US (reçu « ${lang} »).`);
        const rate = c.args[2] === undefined ? 1 : c.number(2, "La vitesse");
        if (!(rate >= 0.25 && rate <= 4)) c.fail("La vitesse doit être comprise entre 0,25 et 4.");
        if (!audio) {
          if (!c.host.workbook) return c.fail("La synthèse vocale n'est pas prise en charge ici.");
          return finish(c.host.workbook("app.speak", [text]));
        }
        return finish(call("speak", [text, lang, String(rate)]));
      }
      case "speakStop": return finish(call("speak.stop"));
      case "voices": c.need(1); c.target(0); return finish(call("voices"), 0);
      case "voice": c.need(1); return finish(call("voice", [c.value(0).trim()]));
      case "speaking": c.need(1); c.target(0); return finish(call("speaking"), 0);
      case "volume": c.need(1); return finish(call("volume", [String(guard(() => parseVolume(c.value(0))))]));
      case "note": {
        c.need(1); const hz = guard(() => noteFrequency(c.value(0))), ms = guard(() => parseDuration(c.args[1] === undefined ? undefined : c.value(1))), wave = guard(() => parseWaveform(c.args[2] === undefined ? undefined : c.value(2)));
        return finish(call("tone", [String(hz), String(ms), wave]));
      }
      case "melody": {
        c.need(1); const steps = guard(() => parseMelody(c.value(0))), wave = guard(() => parseWaveform(c.args[1] === undefined ? undefined : c.value(1)));
        return finish(call("melody", [JSON.stringify(steps), wave]));
      }
      case "frequency": c.need(2); c.target(0); c.write(0, guard(() => formatFrequency(noteFrequency(c.value(1))))); return;
      case "stopAll": return finish(call("stop-all"));
      case "play": {
        c.need(1); const src = c.value(0).trim(); if (!src) c.fail("Indiquez le son à jouer (adresse, nom de fichier ou data:).");
        return finish(call("play", [src, c.args[1] === undefined ? "false" : bool(1, "Boucle")]));
      }
      case "pause": return finish(call("pause"));
      case "resume": return finish(call("resume"));
      case "stop": return finish(call("stop"));
      case "seek": { c.need(1); const s = c.number(0, "La position"); if (!(s >= 0 && s <= 86400)) c.fail("La position doit être comprise entre 0 et 86 400 secondes."); return finish(call("seek", [String(s)])); }
      case "position": c.need(1); c.target(0); return finish(call("position"), 0);
      case "duration": c.need(1); c.target(0); return finish(call("duration"), 0);
      case "loop": c.need(1); return finish(call("loop", [bool(0, "Boucle")]));
      case "state": c.need(1); c.target(0); return finish(call("state"), 0);
      default: return c.fail(`Commande audio inconnue : ${op}.`);
    }
  };
  return run();
}

// ───────────────────────────── v0.7.296 : golib — chemins (clone de pathlib / os.path de Python) ─────────────────────────────
/** Exécute les commandes « Chemins » (v0.7.296) : calcul lexical, sans accès au disque, compatible pathlib de CPython 3.12. */
function runPathCommand(c: CommandContext, op: string): void {
  const out = (i: number, value: string | number | boolean) => c.write(i, String(value));
  const list = (items: string[]) => items.join(", ");
  const text = (i: number): string => c.value(i);
  /** Style retenu : réglage global, sinon détecté (lecteur, UNC ou antislash sans barre oblique = Windows). */
  const styleOf = (...texts: string[]): PathStyle => resolveStyle(...texts);
  const pure = (i: number): PurePath => { const t = text(i); return PurePath.of(styleOf(t), t); };
  try {
    switch (op) {
      // ── propriétés d'un chemin : « Résultat » puis le chemin ──
      case "name": c.need(2); out(0, pure(1).name); break;
      case "stem": c.need(2); out(0, pure(1).stem); break;
      case "suffix": c.need(2); out(0, pure(1).suffix); break;
      case "suffixes": c.need(2); out(0, list(pure(1).suffixes)); break;
      case "parent": c.need(2); out(0, pure(1).parent.toString()); break;
      case "parents": c.need(2); out(0, list(pure(1).parents.map(String))); break;
      case "parts": c.need(2); out(0, list(pure(1).parts)); break;
      case "drive": c.need(2); out(0, pure(1).drive); break;
      case "root": c.need(2); out(0, pure(1).root); break;
      case "anchor": c.need(2); out(0, pure(1).anchor); break;
      case "isAbsolute": c.need(2); out(0, pure(1).isAbsolute()); break;
      case "isReserved": c.need(2); out(0, pure(1).isReserved()); break;
      case "asPosix": c.need(2); out(0, pure(1).asPosix()); break;
      case "asWindows": c.need(2); out(0, PurePath.of("windows", text(1)).toString()); break;
      case "asUri": c.need(2); out(0, pure(1).asUri()); break;
      case "depth": c.need(2); out(0, pure(1).tail.length); break;
      case "part": {
        c.need(3); const parts = pure(1).parts; let k = c.number(2, "Position");
        if (!Number.isInteger(k)) c.fail("La position doit être un entier.");
        if (k < 0) k += parts.length + 1;
        if (k < 1 || k > parts.length) c.fail(`Position hors limites : le chemin a ${parts.length} partie(s) (de 1 à ${parts.length}, ou négatif depuis la fin).`);
        out(0, parts[k - 1]); break;
      }
      // ── construction et comparaison ──
      case "joinpath": { c.need(2); const items = c.values(1); out(0, PurePath.of(styleOf(...items), ...items).toString()); break; }
      case "withName": c.need(3); out(0, pure(1).withName(text(2)).toString()); break;
      case "withStem": c.need(3); out(0, pure(1).withStem(text(2)).toString()); break;
      case "withSuffix": c.need(3); out(0, pure(1).withSuffix(text(2)).toString()); break;
      case "relativeTo": {
        c.need(3); const a = text(1), b = text(2), style = styleOf(a, b);
        const walk = c.args[3] !== undefined && /^(true|vrai|oui|yes|1|remonter)$/i.test(text(3).trim());
        out(0, PurePath.of(style, a).relativeTo(PurePath.of(style, b), walk).toString()); break;
      }
      case "isRelativeTo": { c.need(3); const a = text(1), b = text(2), st = styleOf(a, b); out(0, PurePath.of(st, a).isRelativeTo(PurePath.of(st, b))); break; }
      case "match": { c.need(3); const a = text(1), pat = text(2); out(0, PurePath.of(styleOf(a, pat), a).match(pat)); break; }
      case "fullMatch": { c.need(3); const a = text(1), pat = text(2); out(0, PurePath.of(styleOf(a, pat), a).fullMatch(pat)); break; }
      case "same": { c.need(3); const a = text(1), b = text(2), st = styleOf(a, b); out(0, PurePath.of(st, a).equals(PurePath.of(st, b))); break; }
      // ── os.path ──
      case "normpath": { c.need(2); const t = text(1); out(0, normpath(styleOf(t), t)); break; }
      case "abspath": {
        c.need(2); const t = text(1), base = c.args[2] === undefined ? globalPaths.cwd : text(2);
        out(0, abspath(styleOf(t, base), t, base)); break;
      }
      case "relpath": {
        c.need(2); const t = text(1), start = c.args[2] === undefined ? globalPaths.cwd : text(2);
        out(0, relpath(styleOf(t, start), t, start, globalPaths.cwd)); break;
      }
      case "commonpath": { c.need(2); const items = c.values(1); out(0, commonpath(styleOf(...items), items)); break; }
      case "splitext": { c.need(3); const t = text(2); const [root, ext] = splitext(styleOf(t), t); out(0, root); out(1, ext); break; }
      case "split": { c.need(3); const t = text(2); const [head, tail] = splitPath(styleOf(t), t); out(0, head); out(1, tail); break; }
      case "basename": { c.need(2); const t = text(1); out(0, splitPath(styleOf(t), t)[1]); break; }
      case "dirname": { c.need(2); const t = text(1); out(0, splitPath(styleOf(t), t)[0]); break; }
      // ── réglages : style et répertoire courant virtuel (lexical, sans disque) ──
      case "style": {
        c.need(1); const v = text(0).trim().toLowerCase();
        if (v === "auto" || v === "automatique") globalPaths.style = "auto";
        else if (v === "posix" || v === "linux" || v === "unix") globalPaths.style = "posix";
        else if (v === "windows" || v === "win") globalPaths.style = "windows";
        else c.fail("Style attendu : auto, posix ou windows.");
        break;
      }
      case "cwd": c.need(1); out(0, globalPaths.cwd); break;
      case "chdir": { c.need(1); const t = text(0); globalPaths.cwd = abspath(styleOf(t, globalPaths.cwd), t, globalPaths.cwd); break; }
      default: c.fail(`Commande de chemin inconnue : ${op}.`);
    }
  } catch (error) {
    if (error instanceof PathDomainError) return c.fail(error.message);
    throw error;
  }
}

// ───────────────────────────── v0.7.294 : API REST (moteur EasyAPI, voir rest-api-engine.ts) ─────────────────────────────
const API_ROLES: Record<string, ApiRole> = { lecture: "read", lire: "read", read: "read", ecriture: "write", "écriture": "write", ecrire: "write", write: "write", admin: "admin", administrateur: "admin" };

/**
 * Commandes « Tableau de données » (v0.7.307, composant DataTable ; voir datatable.ts). Le premier argument est toujours le composant.
 * `result` : numéro de l'argument qui reçoit la valeur retournée (retiré des arguments de l'opération) ; `optionalResult` : il peut être absent.
 * `literal` : arguments lus tels quels (JSON, CSV : les accolades ne sont pas des {Composant}) ; un composant ou une variable est remplacé par sa valeur.
 * Les autres arguments (colonnes, mots-clés, valeurs de cellules) sont lus tels quels, sans chercher un composant du même nom : « dt-trier "T" stock » trie
 * la colonne « stock » même si un composant s'appelle « stock ». Une valeur variable s'écrit « $variable » ou « {Composant} ».
 * Exception voulue : un argument de colonne (`col`) ou de ligne (`row`) qui n'est PAS une colonne / une ligne du tableau mais qui nomme un composant ou une variable
 * est remplacé par la valeur de ce composant (« dt-trier "T" "Choix colonne" » avec une liste déroulante). Une vraie colonne l'emporte toujours.
 */
interface DtCommandSpec { min: number; result?: number; optionalResult?: boolean; literal?: number[]; col?: number[]; row?: number[] }
function runDataTableCommand(c: CommandContext, op: string, spec: DtCommandSpec): Promise<void> | void {
  c.need(spec.min);
  const table = c.target(0);
  if (!c.host.datatable) return c.fail("Le tableau de données n'est pas pris en charge ici (aperçu du Studio requis).");
  const hasResult = spec.result !== undefined && (!spec.optionalResult || c.args.length > spec.result);
  const args: string[] = [];
  for (let i = 1; i < c.args.length; i++) {
    if (hasResult && i === spec.result) continue;
    const raw = c.args[i];
    if (spec.literal?.includes(i)) args.push(c.host.has(raw) ? c.host.get(raw) : raw);
    else if (raw.startsWith("$") || /\{[^{}]+\}/.test(raw)) args.push(c.value(i));
    else if ((spec.col?.includes(i) || spec.row?.includes(i)) && c.host.has(raw) && c.host.datatable(table, spec.col?.includes(i) ? "has-column" : "has-row", [raw]) === "0") args.push(c.value(i));
    else args.push(raw);
  }
  try {
    const out = c.host.datatable(table, op, args);
    if (hasResult) c.write(spec.result!, out === undefined ? "" : String(out));
  } catch (error) {
    if (error instanceof DataTableError) c.fail(error.message);
    throw error;
  }
}

/**
 * Commandes « Sélecteur de date » (v0.7.309, composant DatePicker ; voir datepicker.ts). Le premier argument est toujours le composant.
 * `result` : numéro de l'argument qui reçoit la valeur lue (retiré des arguments de l'opération).
 * Les arguments (dates, formats, mots-clés) sont lus tels quels ; une valeur variable s'écrit « $variable » ou « {Composant} ».
 */
interface DpCommandSpec { min: number; result?: number }
function runDatePickerCommand(c: CommandContext, op: string, spec: DpCommandSpec): Promise<void> | void {
  c.need(spec.min);
  const picker = c.target(0);
  if (!c.host.datepicker) return c.fail("Le sélecteur de date n'est pas pris en charge ici (aperçu du Studio requis).");
  const args: string[] = [];
  for (let i = 1; i < c.args.length; i++) {
    if (spec.result !== undefined && i === spec.result) continue;
    const raw = c.args[i];
    args.push(raw.startsWith("$") || /\{[^{}]+\}/.test(raw) ? c.value(i) : raw);
  }
  try {
    const out = c.host.datepicker(picker, op, args);
    if (spec.result !== undefined) c.write(spec.result, out === undefined ? "" : String(out));
  } catch (error) {
    if (error instanceof DatePickerError) c.fail(error.message);
    throw error;
  }
}

/** Exécute les 19 commandes « API REST » sur l'API en cours de définition (une par session d'aperçu). */
function runApiCommand(c: CommandContext, op: string): Promise<void> | void {
  const api = globalApi;
  /** Valeur d'une variable ou d'un composant s'il existe ; sinon texte tel qu'écrit, sans remplacement des {…} (les {param} d'une route ne sont pas des composants). */
  const literal = (i: number): string => (c.host.has(c.args[i]) ? c.host.get(c.args[i]) : c.args[i]);
  const optional = (i: number, fallback: string): string => (c.args[i] === undefined ? fallback : c.value(i));
  try {
    switch (op) {
      case "create": c.need(1); api.create(c.value(0), optional(1, "/api"), optional(2, "1.0.0")); break;
      case "resource": c.need(2); api.addResource(c.value(0), c.value(1)); break;
      case "route": {
        c.need(3);
        const flag = c.args[4]?.toLocaleLowerCase();
        if (flag !== undefined && !["public", "publique"].includes(flag)) c.fail('Le dernier argument ne peut être que « public ».');
        api.addRoute(c.value(0), literal(1), literal(2), c.args[3] === undefined ? 200 : c.number(3, "Statut"), flag !== undefined);
        break;
      }
      case "seed": c.need(2); api.seed(c.value(0), literal(1)); break;
      case "secure": { const v = optional(0, "oui").trim().toLocaleLowerCase(); api.setSecure(!["non", "no", "false", "0", "off"].includes(v)); break; }
      case "key": {
        c.need(3);
        const role = API_ROLES[c.value(1).trim().toLocaleLowerCase()];
        if (!role) c.fail("Rôle inconnu : lecture, ecriture ou admin.");
        c.write(2, api.newKey(c.value(0), role));
        break;
      }
      case "cors": api.setCors(c.args[0] === undefined ? "" : c.value(0)); break;
      case "limit": c.need(1); api.setRateLimit(c.number(0, "Limite")); break;
      case "call": {
        c.need(3);
        const [method, path, body, key] = [c.value(1), c.value(2), optional(3, ""), optional(4, "")];
        const remote = api.remoteRequest(method, path, body, key);
        if (!remote) { c.write(0, api.call(method, path, body, key).body); break; }
        if (!c.host.fetchApi) return c.fail("Les appels à un serveur distant ne sont pas pris en charge ici.");
        return c.host.fetchApi(remote.method, remote.url, remote.body, remote.headers).then(
          (res) => { api.recordRemote(res.status, res.headers); c.write(0, res.body); },
          (error) => c.fail(error instanceof Error ? error.message : "Requête vers le serveur impossible."),
        );
      }
      case "base": api.setBase(c.args[0] === undefined ? "" : c.value(0)); break;
      case "status": c.need(1); c.write(0, String(api.lastStatus)); break;
      case "header": c.need(2); c.write(0, api.lastHeaders[c.value(1).trim().toLocaleLowerCase()] ?? ""); break;
      case "routes": c.need(1); c.write(0, joinList(api.routes())); break;
      case "openapi": c.need(1); c.write(0, api.openapi()); break;
      case "exportServer": c.need(1); c.write(0, api.exportServer()); break;
      case "exportSpec": c.need(1); c.write(0, api.exportSpec()); break;
      case "importSpec": c.need(1); api.importSpec(literal(0)); break;
      case "count": c.need(2); c.write(0, String(api.count(c.value(1)))); break;
      case "clear": api.clearData(c.args[0] === undefined ? undefined : c.value(0)); break;
      default: c.fail(`Commande API inconnue : ${op}.`);
    }
  } catch (error) {
    if (error instanceof ApiDomainError) c.fail(error.message);
    throw error;
  }
}

/** Exécute les 100 commandes métier ajoutées en v0.7.283. */
function runDomainCommand(c: CommandContext, op: string): void {
  const n = (i: number, label = "valeur") => c.number(i, label);
  const v = (i: number) => c.value(i);
  const out = (i: number, value: string | number) => c.write(i, String(value));
  const div = (a: number, b: number) => { if (b === 0) c.fail("Division par zéro."); return a / b; };
  switch (op) {
    case "mask": { c.need(2); const s=v(0); out(1,s.length<5?"*".repeat(s.length):s.slice(0,2)+"*".repeat(s.length-4)+s.slice(-2)); break; }
    case "email": { c.need(2); out(1,/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v(0).trim())?"true":"false"); break; }
    case "phone": { c.need(2); const s=v(0).trim(); out(1,(s.startsWith("+")?"+":"")+s.replace(/\D/g,"")); break; }
    case "password": { c.need(2); const s=v(0); const score=[s.length>=8,/[a-z]/.test(s),/[A-Z]/.test(s),/\d/.test(s),/[^A-Za-z0-9]/.test(s)].filter(Boolean).length; out(1,score<=2?"faible":score<=4?"moyen":"fort"); break; }
    case "code": { c.need(1); const len=c.args[1]===undefined?8:Math.max(4,Math.min(64,Math.trunc(n(1)))); const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s=""; for(let i=0;i<len;i++)s+=chars[Math.floor(Math.random()*chars.length)]; out(0,s); break; }
    case "redact": { c.need(2); out(1,v(0).replace(/\d{4,}/g,m=>"*".repeat(m.length))); break; }
    case "url": { c.need(2); let ok=false; try{const u=new URL(v(0));ok=u.protocol==="http:"||u.protocol==="https:";}catch{} out(1,ok?"true":"false"); break; }
    case "domain": { c.need(2); const s=v(0).trim(); let d=s; try{d=new URL(s.includes("://")?s:"https://"+s).hostname;}catch{d=s.includes("@")?s.split("@").pop()||"":"";} out(1,d.toLowerCase()); break; }
    case "uuid": { c.need(1); out(0,"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,ch=>{const r=Math.random()*16|0;return (ch==="x"?r:(r&3|8)).toString(16);})); break; }
    case "secureEqual": { c.need(3); const a=v(0),b=v(1); let diff=a.length^b.length; for(let i=0;i<Math.max(a.length,b.length);i++)diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0); out(2,diff===0?"true":"false"); break; }
    case "latitude": { c.need(2); const x=n(0); out(1,Number.isFinite(x)&&x>=-90&&x<=90?"true":"false"); break; }
    case "longitude": { c.need(2); const x=n(0); out(1,Number.isFinite(x)&&x>=-180&&x<=180?"true":"false"); break; }
    case "distance": { c.need(5); const rad=(x:number)=>x*Math.PI/180; const a=rad(n(0)),b=rad(n(2)),dlat=rad(n(2)-n(0)),dlon=rad(n(3)-n(1)); const h=Math.sin(dlat/2)**2+Math.cos(a)*Math.cos(b)*Math.sin(dlon/2)**2; out(4,6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h))); break; }
    case "degRad": { c.need(2); out(1,n(0)*Math.PI/180); break; }
    case "radDeg": { c.need(2); out(1,n(0)*180/Math.PI); break; }
    case "direction": { c.need(2); const dirs=["Nord","Nord-Est","Est","Sud-Est","Sud","Sud-Ouest","Ouest","Nord-Ouest"]; out(1,dirs[Math.round((((n(0)%360)+360)%360)/45)%8]); break; }
    case "coordinates": { c.need(3); out(2,n(0).toFixed(6)+", "+n(1).toFixed(6)); break; }
    case "quadrant": { c.need(3); out(2,(n(0)>=0?"Nord":"Sud")+" / "+(n(1)>=0?"Est":"Ouest")); break; }
    case "area": { c.need(3); out(2,n(0)*n(1)); break; }
    case "perimeter": { c.need(3); out(2,2*(n(0)+n(1))); break; }
    case "bmi": { c.need(3); out(2,div(n(0),n(1)**2)); break; }
    case "bsa": { c.need(3); out(2,Math.sqrt(n(0)*n(1)/3600)); break; }
    case "fahrenheit": { c.need(2); out(1,n(0)*9/5+32); break; }
    case "celsius": { c.need(2); out(1,(n(0)-32)*5/9); break; }
    case "flow": { c.need(3); out(2,div(n(0),n(1))); break; }
    case "mgG": { c.need(2); out(1,n(0)/1000); break; }
    case "gMg": { c.need(2); out(1,n(0)*1000); break; }
    case "range": { c.need(4); const x=n(0); out(3,x>=n(1)&&x<=n(2)?"true":"false"); break; }
    case "age": { c.need(2); const d=new Date(v(0)+"T00:00:00"); if(isNaN(d.getTime()))c.fail("Date attendue au format AAAA-MM-JJ."); const now=new Date(); let age=now.getFullYear()-d.getFullYear(); if(now.getMonth()<d.getMonth()||(now.getMonth()===d.getMonth()&&now.getDate()<d.getDate()))age--; out(1,age); break; }
    case "pressure": { c.need(3); out(2,v(0)+" / "+v(1)); break; }
    case "vat": { c.need(3); out(2,n(0)*n(1)/100); break; }
    case "beforeTax": { c.need(3); out(2,div(n(0),1+n(1)/100)); break; }
    case "withTax": { c.need(3); out(2,n(0)*(1+n(1)/100)); break; }
    case "discount": { c.need(3); out(2,n(0)*(1-n(1)/100)); break; }
    case "margin": { c.need(3); out(2,div(n(1)-n(0),n(0))*100); break; }
    case "markup": { c.need(3); out(2,div(n(1),n(0))); break; }
    case "interest": { c.need(4); out(3,n(0)*n(1)/100*n(2)); break; }
    case "compound": { c.need(4); out(3,n(0)*(1+n(1)/100)**n(2)); break; }
    case "installment": { c.need(3); out(2,div(n(0),n(1))); break; }
    case "balance": { c.need(3); out(2,n(0)-n(1)); break; }
    case "median": { c.need(2); const a=c.values(1).map(x=>parseNumber(x)).sort((x,y)=>x-y); const m=a.length; if(!m)c.fail("Au moins une valeur est requise."); out(0,m%2?a[(m-1)/2]:(a[m/2-1]+a[m/2])/2); break; }
    case "variance": { c.need(2); const a=c.values(1).map(x=>parseNumber(x)); if(!a.length)c.fail("Valeurs requises."); const m=a.reduce((s,x)=>s+x,0)/a.length; out(0,a.reduce((s,x)=>s+(x-m)**2,0)/a.length); break; }
    case "std": { c.need(2); const a=c.values(1).map(x=>parseNumber(x)); if(!a.length)c.fail("Valeurs requises."); const m=a.reduce((s,x)=>s+x,0)/a.length; out(0,Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/a.length)); break; }
    case "statRange": { c.need(2); const a=c.values(1).map(x=>parseNumber(x)); if(!a.length)c.fail("Valeurs requises."); out(0,Math.max(...a)-Math.min(...a)); break; }
    case "zscore": { c.need(4); out(3,div(n(0)-n(1),n(2))); break; }
    case "interpolation": { c.need(6); out(5,n(2)+(n(0)-n(1))*div(n(4)-n(2),n(3)-n(1))); break; }
    case "sin": { c.need(2); out(1,Math.sin(n(0)*Math.PI/180)); break; }
    case "cos": { c.need(2); out(1,Math.cos(n(0)*Math.PI/180)); break; }
    case "log": { c.need(2); if(n(0)<=0)c.fail("Le logarithme exige une valeur positive."); out(1,Math.log(n(0))); break; }
    case "exp": { c.need(2); out(1,Math.exp(n(0))); break; }
    case "urlEncode": { c.need(2); out(1,encodeURIComponent(v(0))); break; }
    case "urlDecode": { c.need(2); try{out(1,decodeURIComponent(v(0)));}catch{c.fail("Encodage URL invalide.");} break; }
    case "base64": { c.need(1); const target=c.target(0); c.write(0,btoa(unescape(encodeURIComponent(c.host.get(target))))); break; }
    case "base64d": { c.need(1); const target=c.target(0); try{c.write(0,decodeURIComponent(escape(atob(c.host.get(target)))));}catch{c.fail("Base64 invalide.");} break; }
    case "queryParam": { c.need(3); try{out(2,new URL(v(0)).searchParams.get(v(1))??"");}catch{c.fail("URL invalide.");} break; }
    case "host": { c.need(2); try{out(1,new URL(v(0)).hostname);}catch{c.fail("URL invalide.");} break; }
    case "path": { c.need(2); try{out(1,new URL(v(0)).pathname);}catch{c.fail("URL invalide.");} break; }
    case "joinUrl": { c.need(3); out(2,v(0).replace(/\/+$/,"")+"/"+v(1).replace(/^\/+/,"")); break; }
    case "jsonValid": { c.need(2); let ok=false; try{JSON.parse(v(0));ok=true;}catch{} out(1,ok?"true":"false"); break; }
    case "jsonPretty": { c.need(2); try{out(1,JSON.stringify(JSON.parse(v(0)),null,2));}catch{c.fail("JSON invalide.");} break; }
    case "words": { c.need(2); const s=v(0).trim(); out(1,s?s.split(/\s+/u).length:0); break; }
    case "lines": { c.need(2); out(1,v(0)===""?0:v(0).split(/\r\n|\r|\n/).length); break; }
    case "sentences": { c.need(2); const a=v(0).match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[]; out(1,a.filter(x=>x.trim()).length); break; }
    case "slug": { c.need(2); out(1,v(0).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")); break; }
    case "csv": { c.need(2); out(1,'"'+v(0).replace(/"/g,'""')+'"'); break; }
    case "markdown": { c.need(2); out(1,v(0).replace(/([\\`*_{}\[\]()#+\-.!|>])/g,"\\$1")); break; }
    case "stripHtml": { c.need(2); out(1,v(0).replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/\s+/g," ").trim()); break; }
    case "paragraphs": { c.need(2); out(1,v(0).replace(/\r\n?/g,"\n").split(/\n\s*\n/).map(x=>x.trim().replace(/[ \t]+/g," ")).filter(Boolean).join("\n\n")); break; }
    case "initials": { c.need(2); out(1,v(0).trim().split(/\s+/).filter(Boolean).map(x=>Array.from(x)[0].toLocaleUpperCase()).join("")); break; }
    case "reading": { c.need(2); const count=(v(0).trim().match(/\S+/g)||[]).length; out(1,Math.ceil(count/200)+" min"); break; }
    case "sku": { c.need(2); out(1,v(0).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,24)); break; }
    case "ean": { c.need(2); const s=v(0).replace(/\s/g,""); let ok=/^\d{13}$/.test(s); if(ok){let sum=0;for(let i=0;i<12;i++)sum+=Number(s[i])*(i%2?3:1);ok=((10-sum%10)%10)===Number(s[12]);} out(1,ok?"true":"false"); break; }
    case "quantity": { c.need(2); const x=n(0); out(1,Number.isFinite(x)&&x>=0?"true":"false"); break; }
    case "stock": { c.need(4); out(3,n(0)+n(1)-n(2)); break; }
    case "order": { c.need(3); const a=c.values(1).map(x=>parseNumber(x)); if(a.length%2)c.fail("Fournir des paires prix/quantité."); let total=0;for(let i=0;i<a.length;i+=2)total+=a[i]*a[i+1];out(0,total); break; }
    case "packages": { c.need(3); const q=n(0),p=n(1); if(q<0||p<=0)c.fail("Quantité positive et capacité de colis requises."); out(2,Math.ceil(q/p)); break; }
    case "weight": { c.need(3); out(2,n(0)*n(1)); break; }
    case "volume": { c.need(4); out(3,n(0)*n(1)*n(2)); break; }
    case "reorder": { c.need(4); out(3,n(0)*n(1)+n(2)); break; }
    case "profit": { c.need(3); out(2,n(0)-n(1)); break; }
    case "grade": { c.need(4); out(3,div(n(0),n(1))*n(2)); break; }
    case "gradeAvg": { c.need(2); const a=c.values(1).map(x=>parseNumber(x)); if(!a.length)c.fail("Notes requises."); out(0,a.reduce((s,x)=>s+x,0)/a.length); break; }
    case "mention": { c.need(2); const x=n(0); out(1,x>=16?"Très bien":x>=14?"Bien":x>=12?"Assez bien":x>=10?"Passable":"Insuffisant"); break; }
    case "pass": { c.need(3); out(2,n(0)>=n(1)?"admis":"échec"); break; }
    case "rank": { c.need(3); const x=n(0),a=v(1).split(",").map(y=>parseNumber(y)); out(2,1+a.filter(y=>y>x).length); break; }
    case "progress": { c.need(3); out(2,div(n(0),n(1))*100); break; }
    case "trimester": { c.need(2); const d=new Date(v(0)+"T00:00:00"); if(isNaN(d.getTime()))c.fail("Date ISO invalide."); out(1,Math.floor(d.getMonth()/3)+1); break; }
    case "week": { c.need(2); const d=new Date(v(0)+"T00:00:00Z"); if(isNaN(d.getTime()))c.fail("Date ISO invalide."); d.setUTCDate(d.getUTCDate()+4-(d.getUTCDay()||7)); const y=new Date(Date.UTC(d.getUTCFullYear(),0,1)); out(1,Math.ceil((((d.getTime()-y.getTime())/86400000)+1)/7)); break; }
    case "days": { c.need(3); const a=Date.parse(v(0)+"T00:00:00Z"),b=Date.parse(v(1)+"T00:00:00Z"); if(!Number.isFinite(a)||!Number.isFinite(b))c.fail("Dates ISO invalides."); out(2,Math.round((b-a)/86400000)); break; }
    case "letter": { c.need(2); const x=n(0); out(1,x>=90?"A":x>=80?"B":x>=70?"C":x>=60?"D":"F"); break; }
    case "yield": { c.need(3); out(2,div(n(0),n(1))); break; }
    case "seed": { c.need(3); out(2,div(n(0),n(1))); break; }
    case "moisture": { c.need(3); out(2,div(n(0)-n(1),n(0))*100); break; }
    case "rain": { c.need(3); out(2,n(0)*n(1)); break; }
    case "fertilizer": { c.need(3); out(2,n(0)*n(1)); break; }
    case "plants": { c.need(3); if(n(1)<=0)c.fail("Espacement positif requis."); out(2,Math.floor(n(0)*100/n(1))+1); break; }
    case "ph": { c.need(2); const x=n(0); out(1,x<7?"acide":x>7?"basique":"neutre"); break; }
    case "co2": { c.need(3); out(2,n(0)*n(1)); break; }
    case "water": { c.need(3); out(2,n(0)*n(1)); break; }
    case "loss": { c.need(3); out(2,div(n(1),n(0))*100); break; }
    default: c.fail("Opération métier inconnue.");
  }
}

export const EXTRA_COMMANDS: CommandDef[] = [
  // ───── Composants par code (v0.7.307) : boucle de cartes et création de panneaux, labels, boutons, champs… (voir component-ui-commands.ts) ─────
  ...UI_COMMANDS,
  // ───── Classeur Excel (v0.7.245) : traduction des instructions VBA sans équivalent (Range, ListObject, Sheets, Application…) ─────
  // Toutes ces commandes passent par l'hôte « workbook » (voir ScriptHost.workbook) : elles échouent clairement s'il n'y a pas de classeur.
  ...EXCEL_COMMAND_SPECS.map((spec) => def(spec.id, spec.names, "Classeur Excel", spec.usage, spec.summary, (c) => runWorkbookCommand(spec, c))),
  def("toggle-sidebar", ["basculer-barre-laterale", "basculer-barre-latérale", "toggle-sidebar", "toggle-sidebar-navigation"], "Interface", "basculer-barre-laterale", "Affiche ou masque la barre latérale du shell et agrandit automatiquement la zone de contenu.", (c) => {
    c.need(0);
    const toggleSidebar = c.host.toggleSidebar;
    if (toggleSidebar) toggleSidebar();
    else c.fail("La barre latérale repliable nécessite une interface principale configurée avec un panneau de barre latérale.");
  }),
  // ───── Thème clair / sombre (v0.7.345) : voir model/theme-toggle.ts ─────
  def("theme", ["theme", "thème", "mode-theme"], "Interface", 'theme "clair|sombre|auto|basculer"', "Change le thème de l'application : clair, sombre, celui du système (auto) ou bascule. $theme reçoit « clair » ou « sombre ».", (c) => {
    c.need(1);
    const request = parseThemeWord(c.text(0));
    if (!request) return c.fail(`Thème inconnu « ${c.text(0)} » (${THEME_WORDS_HELP}).`);
    const setTheme = c.host.setTheme;
    if (!setTheme) return c.fail("Le changement de thème n'est disponible qu'en aperçu ou dans l'application.");
    const active = setTheme(request.kind === "set" ? request.theme : request.kind === "system" ? "system" : "toggle");
    c.host.set("$theme", themeWord(active));
  }),
  def("theme-actuel", ["theme-actuel", "thème-actuel", "current-theme"], "Interface", 'theme-actuel "Cible"', "Écrit « clair » ou « sombre » (thème actif) dans la cible.", (c) => {
    c.need(1);
    const getTheme = c.host.getTheme;
    if (!getTheme) return c.fail("Le thème actif n'est disponible qu'en aperçu ou dans l'application.");
    c.write(0, themeWord(getTheme()));
  }),
  def("letter-style", ["style-lettres"], "Interface", 'style-lettres "Composant" "positions" propriété "valeur"', `Style lettre par lettre. Ex. : style-lettres "Titre" "1" taille "40".`, (c) => {
    c.need(4);
    const run = c.host.styleLetters;
    if (!run) return c.fail("style-lettres n'est disponible qu'en aperçu du Studio.");
    try { run(c.target(0), c.text(1), c.text(2), c.text(3)); } catch (error) { c.fail(error instanceof Error ? error.message : String(error)); }
  }),
  def("text-image", ["image-texte"], "Interface", 'image-texte "Composant" propriété "valeur"', `Déplace ou redimensionne l'image du texte. Ex. : image-texte "Titre" position "droite".`, (c) => {
    c.need(3);
    const run = c.host.textImage;
    if (!run) return c.fail("image-texte n'est disponible qu'en aperçu du Studio.");
    try { run(c.target(0), c.text(1), c.text(2)); } catch (error) { c.fail(error instanceof Error ? error.message : String(error)); }
  }),
  def("theme-config", ["theme-bouton", "thème-bouton", "theme-button"], "Interface", 'theme-bouton "Bouton" propriété "valeur"', `Règle un bouton de bascule de thème par code (${THEME_TOGGLE_PROP_LIST}). Ex. : theme-bouton "Thème" style interrupteur.`, (c) => {
    c.need(3);
    const target = c.target(0);
    const configure = c.host.configureThemeToggle;
    if (!configure) return c.fail("La configuration du bouton de thème n'est disponible qu'en aperçu ou dans l'application.");
    try { configure(target, c.text(1), c.text(2)); } catch (error) { c.fail(error instanceof Error ? error.message : String(error)); }
  }),
  // ───── Texte (17) ─────
  def("upper", ["majuscules", "uppercase"], "Texte", 'majuscules "Cible"', "Met le texte en majuscules.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).toLocaleUpperCase()); }),
  def("lower", ["minuscules", "lowercase"], "Texte", 'minuscules "Cible"', "Met le texte en minuscules.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).toLocaleLowerCase()); }),
  def("capitalize", ["capitaliser", "capitalize"], "Texte", 'capitaliser "Cible"', "Première lettre de chaque mot en majuscule.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).toLocaleLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toLocaleUpperCase())); }),
  def("trim", ["nettoyer", "trim"], "Texte", 'nettoyer "Cible"', "Supprime les espaces inutiles (début, fin, doublons).", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).replace(/\s+/g, " ").trim()); }),
  def("length", ["longueur", "length"], "Texte", 'longueur "Source" "Résultat"', "Nombre de caractères du texte.", (c) => { c.need(2); c.write(1, String(Array.from(c.value(0)).length)); }),
  def("replace", ["remplacer", "replace"], "Texte", 'remplacer "Cible" "ancien" "nouveau"', "Remplace toutes les occurrences d'un texte.", (c) => { c.need(3); const t = c.target(0); const from = c.text(1); if (!from) c.fail("Le texte à remplacer est vide."); c.write(0, c.host.get(t).split(from).join(c.text(2))); }),
  def("concat", ["concatener", "concaténer", "concat"], "Texte", 'concatener "Résultat" "A" "B" …', "Assemble plusieurs valeurs dans le résultat.", (c) => { c.need(2); c.write(0, c.values(1).join("")); }),
  def("substring", ["sous-texte", "substring"], "Texte", 'sous-texte "Source" début [longueur] "Résultat"', "Extrait une partie du texte (début à partir de 1).", (c) => {
    c.need(3); const hasLen = c.args.length >= 4; const start = c.number(1, "début"); const len = hasLen ? c.number(2, "longueur") : Infinity; const chars = Array.from(c.value(0));
    const from = Math.max(0, Math.trunc(start) - 1); c.write(hasLen ? 3 : 2, chars.slice(from, Number.isFinite(len) ? from + Math.max(0, Math.trunc(len)) : undefined).join(""));
  }),
  def("truncate", ["tronquer", "truncate"], "Texte", 'tronquer "Cible" nombre ["…"]', "Raccourcit le texte et ajoute une marque.", (c) => {
    c.need(2); const t = c.target(0); const n = Math.max(0, Math.trunc(c.number(1))); const chars = Array.from(c.host.get(t)); const mark = c.args[2] === undefined ? "…" : c.text(2);
    if (chars.length > n) c.write(0, chars.slice(0, n).join("") + mark);
  }),
  def("padstart", ["remplir-gauche", "padstart"], "Texte", 'remplir-gauche "Cible" largeur ["0"]', "Complète à gauche jusqu'à la largeur voulue (ex. 7 → 007).", (c) => {
    c.need(2); const t = c.target(0); const width = Math.trunc(c.number(1, "largeur")); const fill = c.args[2] === undefined ? "0" : c.text(2);
    if (!fill) c.fail("Le caractère de remplissage est vide."); c.write(0, c.host.get(t).padStart(width, fill));
  }),
  def("reverse", ["inverser", "reverse"], "Texte", 'inverser "Cible"', "Inverse l'ordre des caractères.", (c) => { c.need(1); const t = c.target(0); c.write(0, Array.from(c.host.get(t)).reverse().join("")); }),
  def("contains", ["contient", "contains"], "Texte", 'contient "Source" "texte" "Résultat"', "true si le texte contient la recherche (sans tenir compte de la casse).", (c) => { c.need(3); c.write(2, bool(c.value(0).toLocaleLowerCase().includes(c.text(1).toLocaleLowerCase()))); }),
  def("startswith", ["commence-par", "startswith"], "Texte", 'commence-par "Source" "texte" "Résultat"', "true si le texte commence par la recherche.", (c) => { c.need(3); c.write(2, bool(c.value(0).toLocaleLowerCase().startsWith(c.text(1).toLocaleLowerCase()))); }),
  def("endswith", ["finit-par", "endswith"], "Texte", 'finit-par "Source" "texte" "Résultat"', "true si le texte finit par la recherche.", (c) => { c.need(3); c.write(2, bool(c.value(0).toLocaleLowerCase().endsWith(c.text(1).toLocaleLowerCase()))); }),
  def("indexof", ["position-de", "indexof"], "Texte", 'position-de "Source" "texte" "Résultat"', "Position (à partir de 1) de la première occurrence ; 0 si absent.", (c) => { c.need(3); c.write(2, String(c.value(0).toLocaleLowerCase().indexOf(c.text(1).toLocaleLowerCase()) + 1)); }),
  def("part", ["partie", "part"], "Texte", 'partie "Source" "séparateur" n "Résultat"', "Nième morceau d'un texte découpé par un séparateur (n à partir de 1).", (c) => {
    c.need(4); const sep = c.text(1); if (!sep) c.fail("Le séparateur est vide."); const n = Math.trunc(c.number(2, "n")); c.write(3, (c.value(0).split(sep)[n - 1] ?? "").trim());
  }),
  def("countof", ["compter-texte", "countof"], "Texte", 'compter-texte "Source" "texte" "Résultat"', "Nombre d'occurrences d'un texte.", (c) => { c.need(3); const needle = c.text(1); if (!needle) c.fail("Le texte recherché est vide."); c.write(2, String(c.value(0).split(needle).length - 1)); }),

  // ───── Nombres et calculs (22) ─────
  def("round", ["arrondir", "round"], "Nombres", 'arrondir "Cible" [décimales]', "Arrondit à N décimales (0 par défaut).", (c) => { c.need(1); c.target(0); const d = c.args[1] === undefined ? 0 : Math.trunc(c.number(1, "décimales")); const x = c.number(0); const f = 10 ** d; c.write(0, c.format(Math.round((x + Number.EPSILON * Math.sign(x)) * f) / f)); }),
  def("floor", ["plancher", "floor"], "Nombres", 'plancher "Cible"', "Arrondit à l'entier inférieur.", (c) => { c.need(1); c.write(0, c.format(Math.floor(c.number(0)))); }),
  def("ceil", ["plafond", "ceil"], "Nombres", 'plafond "Cible"', "Arrondit à l'entier supérieur.", (c) => { c.need(1); c.write(0, c.format(Math.ceil(c.number(0)))); }),
  def("abs", ["absolu", "abs"], "Nombres", 'absolu "Cible"', "Valeur absolue.", (c) => { c.need(1); c.write(0, c.format(Math.abs(c.number(0)))); }),
  def("sqrt", ["racine", "sqrt"], "Nombres", 'racine "Cible"', "Racine carrée.", (c) => { c.need(1); const x = c.number(0); if (x < 0) c.fail("Racine carrée d'un nombre négatif."); c.write(0, c.format(Math.sqrt(x))); }),
  def("power", ["puissance", "power"], "Nombres", 'puissance "Cible" exposant', "Élève la valeur à une puissance.", (c) => { c.need(2); const r = c.number(0) ** c.number(1, "exposant"); if (!Number.isFinite(r)) c.fail("Résultat non défini."); c.write(0, c.format(r)); }),
  def("modulo", ["modulo", "mod"], "Nombres", 'modulo "Cible" diviseur', "Reste de la division.", (c) => { c.need(2); const d = c.number(1, "diviseur"); if (d === 0) c.fail("Division par zéro"); c.write(0, c.format(c.number(0) % d)); }),
  def("min", ["minimum", "min"], "Nombres", 'minimum "Résultat" "A" "B" …', "Plus petite des valeurs.", (c) => { c.need(3); c.write(0, c.format(Math.min(...numbersOf(c, c.values(1), "minimum")))); }),
  def("max", ["maximum", "max"], "Nombres", 'maximum "Résultat" "A" "B" …', "Plus grande des valeurs.", (c) => { c.need(3); c.write(0, c.format(Math.max(...numbersOf(c, c.values(1), "maximum")))); }),
  def("sum", ["somme", "sum"], "Nombres", 'somme "Résultat" "A" "B" …', "Additionne les valeurs.", (c) => { c.need(2); c.write(0, c.format(numbersOf(c, c.values(1), "somme").reduce((a, b) => a + b, 0))); }),
  def("average", ["moyenne", "average", "avg"], "Nombres", 'moyenne "Résultat" "A" "B" …', "Moyenne des valeurs.", (c) => { c.need(2); const v = numbersOf(c, c.values(1), "moyenne"); c.write(0, c.format(v.reduce((a, b) => a + b, 0) / v.length)); }),
  def("product", ["produit", "product"], "Nombres", 'produit "Résultat" "A" "B" …', "Multiplie les valeurs.", (c) => { c.need(2); c.write(0, c.format(numbersOf(c, c.values(1), "produit").reduce((a, b) => a * b, 1))); }),
  def("percent", ["pourcentage", "percent"], "Nombres", 'pourcentage "Résultat" "Partie" "Total" [décimales]', "Partie / Total × 100.", (c) => {
    c.need(3); const total = c.number(2, "total"); if (total === 0) c.fail("Division par zéro"); const d = c.args[3] === undefined ? 2 : Math.trunc(c.number(3)); const f = 10 ** d;
    c.write(0, c.format(Math.round(c.number(1, "partie") / total * 100 * f) / f));
  }),
  def("percentof", ["pourcent-de", "percentof"], "Nombres", 'pourcent-de "Résultat" "Valeur" taux', "Calcule taux % d'une valeur (ex. TVA, remise).", (c) => { c.need(3); c.write(0, c.format(Math.round(c.number(1, "valeur") * c.number(2, "taux") / 100 * 1e8) / 1e8)); }),
  def("clamp", ["borner", "clamp"], "Nombres", 'borner "Cible" minimum maximum', "Force la valeur à rester entre deux bornes.", (c) => { c.need(3); const lo = c.number(1, "minimum"), hi = c.number(2, "maximum"); if (lo > hi) c.fail("Le minimum dépasse le maximum."); c.write(0, c.format(Math.min(hi, Math.max(lo, c.number(0))))); }),
  def("random", ["aleatoire", "aléatoire", "random"], "Nombres", 'aleatoire "Résultat" [minimum maximum]', "Nombre entier au hasard (1 à 100 par défaut).", (c) => {
    c.need(1); let lo = c.args[1] === undefined ? 1 : Math.trunc(c.number(1, "minimum")); let hi = c.args[2] === undefined ? 100 : Math.trunc(c.number(2, "maximum")); if (lo > hi) [lo, hi] = [hi, lo];
    c.write(0, String(lo + Math.floor(Math.random() * (hi - lo + 1))));
  }),
  def("thousands", ["separer-milliers", "séparer-milliers", "thousands"], "Nombres", 'separer-milliers "Cible" [" "]', "Groupe les chiffres par milliers (1234567 → 1 234 567).", (c) => {
    c.need(1); const t = c.target(0); const sep = c.args[1] === undefined ? " " : c.text(1); const raw = c.host.get(t).replace(/[\s\u00a0\u202f]/g, "");
    const m = /^(-?)(\d+)([.,]\d+)?$/.exec(raw); if (!m) c.fail("La valeur doit être un nombre."); c.write(0, `${m![1]}${m![2].replace(/\B(?=(\d{3})+(?!\d))/g, sep)}${m![3] ?? ""}`);
  }),
  def("currency", ["monnaie", "currency"], "Nombres", 'monnaie "Cible" "EUR" ["fr-FR"]', "Met en forme un montant (devise ISO : EUR, USD, CDF…).", (c) => {
    c.need(2); const code = c.text(1).toUpperCase(); const locale = c.args[2] === undefined ? "fr-FR" : c.text(2);
    try { c.write(0, new Intl.NumberFormat(locale, { style: "currency", currency: code }).format(c.number(0))); } catch { c.fail(`Devise ou langue inconnue : « ${code} » / « ${locale} ».`); }
  }),
  def("toint", ["entier", "integer"], "Nombres", 'entier "Cible"', "Supprime la partie décimale.", (c) => { c.need(1); c.write(0, c.format(Math.trunc(c.number(0)))); }),
  def("gcdextra", ["pgcd-multiple", "gcd-multiple"], "Nombres", 'pgcd-multiple "Résultat" "A" "B"', "Plus grand commun diviseur.", (c) => { c.need(3); const a = c.number(1), b = c.number(2); if (!Number.isInteger(a) || !Number.isInteger(b)) c.fail("Le PGCD exige deux entiers."); c.write(0, String(gcd(a, b))); }),
  def("factorial", ["factorielle", "factorial"], "Nombres", 'factorielle "Cible"', "Factorielle d'un entier de 0 à 170.", (c) => { c.need(1); const n = c.number(0); if (!Number.isInteger(n) || n < 0 || n > 170) c.fail("La factorielle exige un entier de 0 à 170."); let r = 1; for (let i = 2; i <= n; i++) r *= i; c.write(0, c.format(r)); }),
  def("tofixed", ["formater-nombre", "formatnumber"], "Nombres", 'formater-nombre "Cible" décimales', "Affiche toujours N décimales (2 → 12,50).", (c) => { c.need(2); const d = Math.trunc(c.number(1, "décimales")); if (d < 0 || d > 20) c.fail("Les décimales vont de 0 à 20."); c.write(0, c.number(0).toFixed(d).replace(".", ",")); }),

  // ───── Logique et variables (11) ─────
  def("copy", ["copier", "copy"], "Logique", 'copier "Source" "Cible"', "Copie une valeur vers une cible.", (c) => { c.need(2); c.write(1, c.value(0)); }),
  def("swap", ["echanger", "échanger", "swap"], "Logique", 'echanger "A" "B"', "Échange les valeurs de deux cibles.", (c) => { c.need(2); const a = c.target(0), b = c.target(1); const va = c.host.get(a), vb = c.host.get(b); c.write(0, vb); c.write(1, va); }),
  def("default", ["par-defaut", "par-défaut", "default"], "Logique", 'par-defaut "Cible" "valeur"', "Donne une valeur si la cible est vide.", (c) => { c.need(2); const t = c.target(0); if (c.host.get(t).trim() === "") c.write(0, c.text(1)); }),
  def("isempty", ["est-vide", "isempty"], "Logique", 'est-vide "Source" "Résultat"', "true si la valeur est vide.", (c) => { c.need(2); c.write(1, bool(c.value(0).trim() === "")); }),
  def("isnumber", ["est-nombre", "isnumber"], "Logique", 'est-nombre "Source" "Résultat"', "true si la valeur est un nombre.", (c) => { c.need(2); c.write(1, bool(isNum(c.value(0)))); }),
  def("choose", ["choisir", "choose"], "Logique", 'choisir "Résultat" "Gauche" > "Droite" "si vrai" "si faux"', "Place l'une de deux valeurs selon une condition.", (c) => { c.need(6); c.write(0, c.condition(1) ? c.text(4) : c.text(5)); }),
  def("unless", ["sauf-si", "unless"], "Logique", 'sauf-si "Cible" = "x" alors commande …', "Exécute la commande seulement si la condition est fausse.", (c) => { c.need(5); if (!c.condition(0)) return c.nested(4); }),
  def("repeat", ["repeter", "répéter", "repeat"], "Logique", 'repeter 3 [fois] commande …', "Répète une commande N fois (1000 maximum).", (c) => {
    c.need(2); const n = Math.trunc(c.number(0, "nombre de répétitions")); if (n < 1 || n > 1000) c.fail("Le nombre de répétitions va de 1 à 1000.");
    const at = /^(fois|times|x)$/i.test(c.args[1] ?? "") && !c.quoted[1] ? 2 : 1; if (c.args[at] === undefined) c.fail("Indiquez la commande à répéter.");
    const loop = (left: number): Promise<void> | void => { for (let i = 0; i < left; i++) { const w = c.nested(at); if (w) return w.then(() => loop(left - i - 1)); } };
    return loop(n);
  }),
  def("while", ["pendant-que", "tant-que", "while"], "Logique", 'pendant-que "Cible" < "Valeur" alors commande …', "Répète une commande tant que la condition reste vraie (1000 itérations maximum).", (c) => {
    c.need(5); if (!/^(alors|then)$/i.test(c.args[3])) c.fail('Syntaxe : pendant-que "Cible" < "Valeur" alors commande …');
    let count = 0;
    const loop = (): Promise<void> | void => {
      while (c.condition(0)) {
        if (++count > 1000) c.fail("Boucle interrompue après 1000 itérations pour éviter un blocage.");
        const wait = c.nested(4);
        if (wait) return wait.then(loop);
      }
    };
    return loop();
  }),
  def("foreach", ["pour-chaque", "foreach"], "Logique", 'pour-chaque "$element" dans "pomme,poire" alors commande …', "Exécute une commande pour chaque élément d’une liste séparée par des virgules.", (c) => {
    c.need(5); const variable = c.args[0]; if (!/^\$[\p{L}_][\p{L}\p{N}_]*$/u.test(variable)) c.fail('La variable doit commencer par $, par exemple "$element".');
    if (!/^(dans|in)$/i.test(c.args[1])) c.fail('Syntaxe : pour-chaque "$element" dans "pomme,poire" alors commande …');
    const at = /^(alors|then)$/i.test(c.args[3] ?? "") ? 4 : 3;
    const items = listItems(c.value(2)); if (items.length > 1000) c.fail("La liste est limitée à 1000 éléments.");
    let fields: string[] = [];
    const loop = (index: number): Promise<void> | void => {
      for (let i = index; i < items.length; i++) {
        fields = setLoopItem((n, v) => c.host.set(n, v), variable, items[i], fields);
        const wait = c.nested(at);
        if (wait) return wait.then(() => loop(i + 1));
      }
    };
    return loop(0);
  }),
  def("assert", ["verifier", "vérifier", "assert"], "Logique", 'verifier "Cible" >= 0 ["message d\'erreur"]', "Arrête le script avec un message si la condition est fausse.", (c) => { c.need(3); if (!c.condition(0)) c.fail(c.args[3] === undefined ? "Vérification échouée." : c.text(3)); }),
  def("wait", ["attendre", "wait", "pause"], "Logique", 'attendre 500 [ms|s]', "Attend avant la commande suivante (60 s maximum).", (c) => {
    c.need(1); const n = c.number(0, "durée"); const unit = (c.args[1] ?? "ms").toLowerCase(); const ms = /^(s|sec|secondes?|seconds?)$/.test(unit) ? n * 1000 : n;
    if (!(ms >= 0 && ms <= 60000)) c.fail("La durée va de 0 à 60 secondes."); return new Promise<void>((resolve) => { setTimeout(resolve, ms); });
  }),
  def("log", ["journal", "log"], "Logique", 'journal "texte"', "Écrit un message dans la console de développement.", (c) => { c.need(1); const msg = c.values(0).join(" "); if (c.host.log) c.host.log(msg); else console.info("[BERKIOS]", msg); }),

  // ───── Dates et heure (10) ─────
  def("now", ["maintenant", "now"], "Dates", 'maintenant "Résultat" ["JJ/MM/AAAA HH:mm"]', "Date et heure actuelles (AAAA-MM-JJ HH:mm:ss par défaut).", (c) => { c.need(1); c.write(0, formatDateTokens(nowParts(), c.args[1] === undefined ? "YYYY-MM-DD HH:mm:ss" : c.text(1))); }),
  def("today", ["aujourdhui", "aujourd'hui", "today"], "Dates", 'aujourdhui "Résultat"', "Date du jour (AAAA-MM-JJ).", (c) => { c.need(1); const p = nowParts(); c.write(0, isoDate(p.y, p.m, p.d)); }),
  def("time", ["heure", "time"], "Dates", 'heure "Résultat"', "Heure actuelle (HH:mm:ss).", (c) => { c.need(1); const p = nowParts(); c.write(0, `${pad(p.h)}:${pad(p.mi)}:${pad(p.s)}`); }),
  def("adddays", ["ajouter-jours", "adddays"], "Dates", 'ajouter-jours "Date" n', "Ajoute (ou retire, si négatif) des jours à une date.", (c) => { c.need(2); const t = c.target(0); const p = parseDateParts(c.host.get(t)); if (!p) c.fail("Date invalide (attendu AAAA-MM-JJ)."); c.write(0, dateFromDay(utcDay(p!) + Math.trunc(c.number(1, "jours")))); }),
  def("addmonths", ["ajouter-mois", "addmonths"], "Dates", 'ajouter-mois "Date" n', "Ajoute des mois à une date (jour ramené à la fin du mois si besoin).", (c) => {
    c.need(2); const t = c.target(0); const p = parseDateParts(c.host.get(t)); if (!p) c.fail("Date invalide (attendu AAAA-MM-JJ).");
    const total = p!.y * 12 + (p!.m - 1) + Math.trunc(c.number(1, "mois")); const y = Math.floor(total / 12), m = total % 12; const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    c.write(0, isoDate(y, m + 1, Math.min(p!.d, last)));
  }),
  def("diffdays", ["ecart-jours", "écart-jours", "diffdays"], "Dates", 'ecart-jours "Début" "Fin" "Résultat"', "Nombre de jours entre deux dates (négatif si la fin précède le début).", (c) => {
    c.need(3); const a = parseDateParts(c.value(0)), b = parseDateParts(c.value(1)); if (!a || !b) c.fail("Date invalide (attendu AAAA-MM-JJ)."); c.write(2, String(utcDay(b!) - utcDay(a!)));
  }),
  def("weekday", ["jour-semaine", "weekday"], "Dates", 'jour-semaine "Date" "Résultat" [en]', "Nom du jour de la semaine (français, ou anglais avec « en »).", (c) => {
    c.need(2); const p = parseDateParts(c.value(0)); if (!p) c.fail("Date invalide (attendu AAAA-MM-JJ)."); const i = new Date(Date.UTC(p!.y, p!.m - 1, p!.d)).getUTCDay();
    c.write(1, flagWord(c.args[2], "en", "english", "anglais") ? DAYS_EN[i] : DAYS_FR[i]);
  }),
  def("formatdate", ["formater-date", "formatdate"], "Dates", 'formater-date "Cible" "JJ/MM/AAAA"', "Change le format d'une date (AAAA, MM, JJ, HH, mm, ss).", (c) => { c.need(2); const t = c.target(0); const p = parseDateParts(c.host.get(t)); if (!p) c.fail("Date invalide (attendu AAAA-MM-JJ)."); c.write(0, formatDateTokens(p!, c.text(1))); }),
  def("age", ["age", "âge"], "Dates", 'age "Naissance" "Résultat"', "Âge en années complètes à partir d'une date de naissance.", (c) => {
    c.need(2); const b = parseDateParts(c.value(0)); if (!b) c.fail("Date invalide (attendu AAAA-MM-JJ)."); const n = nowParts();
    let years = n.y - b!.y; if (n.m < b!.m || (n.m === b!.m && n.d < b!.d)) years--; c.write(1, String(Math.max(0, years)));
  }),
  def("timestamp", ["horodatage", "timestamp"], "Dates", 'horodatage "Résultat"', "Secondes écoulées depuis 1970 (identifiant temporel).", (c) => { c.need(1); c.write(0, String(Math.floor(Date.now() / 1000))); }),

  // ───── Listes (13) — éléments séparés par des virgules ─────
  def("listadd", ["liste-ajouter", "listadd"], "Listes", 'liste-ajouter "Liste" "élément"', "Ajoute un élément à la fin de la liste.", (c) => { c.need(2); const t = c.target(0); const item = listItem(c.text(1)); if (!item) c.fail("L'élément est vide."); c.write(0, joinList([...splitList(c.host.get(t)), item])); }),
  def("listremove", ["liste-retirer", "listremove"], "Listes", 'liste-retirer "Liste" "élément"', "Retire la première occurrence d'un élément.", (c) => { c.need(2); const t = c.target(0); const items = splitList(c.host.get(t)); const wanted = listItem(c.text(1)).toLocaleLowerCase(); const i = items.findIndex((x) => x.toLocaleLowerCase() === wanted); if (i >= 0) items.splice(i, 1); c.write(0, joinList(items)); }),
  def("listcount", ["liste-taille", "listcount"], "Listes", 'liste-taille "Liste" "Résultat"', "Nombre d'éléments de la liste.", (c) => { c.need(2); c.write(1, String(splitList(c.value(0)).length)); }),
  def("listget", ["liste-element", "liste-élément", "listget"], "Listes", 'liste-element "Liste" n "Résultat"', "Lit le Nième élément (à partir de 1 ; −1 = dernier).", (c) => {
    c.need(3); const items = splitList(c.value(0)); const n = Math.trunc(c.number(1, "n")); c.write(2, (n < 0 ? items[items.length + n] : items[n - 1]) ?? "");
  }),
  def("listsort", ["liste-trier", "listsort"], "Listes", 'liste-trier "Liste" [decroissant]', "Trie la liste (nombres ou texte).", (c) => { c.need(1); const t = c.target(0); c.write(0, joinList(sortItems(splitList(c.host.get(t)), wantsDescending(c.args[1])))); }),
  def("listunique", ["liste-unique", "listunique"], "Listes", 'liste-unique "Liste"', "Supprime les doublons.", (c) => { c.need(1); const t = c.target(0); const seen = new Set<string>(); c.write(0, joinList(splitList(c.host.get(t)).filter((x) => { const k = x.toLocaleLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }))); }),
  def("listreverse", ["liste-inverser", "listreverse"], "Listes", 'liste-inverser "Liste"', "Inverse l'ordre des éléments.", (c) => { c.need(1); const t = c.target(0); c.write(0, joinList(splitList(c.host.get(t)).reverse())); }),
  def("listjoin", ["liste-joindre", "listjoin"], "Listes", 'liste-joindre "Liste" "séparateur" "Résultat"', "Assemble les éléments avec un séparateur (ex. \" - \").", (c) => { c.need(3); c.write(2, splitList(c.value(0)).join(c.text(1))); }),
  def("listcontains", ["liste-contient", "listcontains"], "Listes", 'liste-contient "Liste" "élément" "Résultat"', "true si l'élément est dans la liste.", (c) => { c.need(3); const needle = listItem(c.text(1)).toLocaleLowerCase(); c.write(2, bool(splitList(c.value(0)).some((x) => x.toLocaleLowerCase() === needle))); }),
  def("listsum", ["liste-somme", "listsum"], "Listes", 'liste-somme "Liste" "Résultat"', "Somme des nombres de la liste.", (c) => { c.need(2); c.write(1, c.format(numbersOf(c, splitList(c.value(0)), "liste").reduce((a, b) => a + b, 0))); }),
  def("listmax", ["liste-max", "listmax"], "Listes", 'liste-max "Liste" "Résultat"', "Plus grand nombre de la liste.", (c) => { c.need(2); const v = numbersOf(c, splitList(c.value(0)), "liste"); if (!v.length) c.fail("La liste est vide."); c.write(1, c.format(Math.max(...v))); }),
  def("listmin", ["liste-min", "listmin"], "Listes", 'liste-min "Liste" "Résultat"', "Plus petit nombre de la liste.", (c) => { c.need(2); const v = numbersOf(c, splitList(c.value(0)), "liste"); if (!v.length) c.fail("La liste est vide."); c.write(1, c.format(Math.min(...v))); }),
  def("listshuffle", ["liste-melanger", "liste-mélanger", "listshuffle"], "Listes", 'liste-melanger "Liste"', "Mélange les éléments au hasard.", (c) => {
    c.need(1); const t = c.target(0); const items = splitList(c.host.get(t));
    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
    c.write(0, joinList(items));
  }),

  // ───── Validation (6) ─────
  def("isemail", ["est-email", "isemail"], "Validation", 'est-email "Source" "Résultat"', "true si la valeur ressemble à une adresse e-mail.", (c) => { c.need(2); c.write(1, bool(EMAIL_RE.test(c.value(0).trim()))); }),
  def("isurl", ["est-url", "isurl"], "Validation", 'est-url "Source" "Résultat"', "true si la valeur est une adresse http(s) valide.", (c) => { c.need(2); let ok = false; try { const u = new URL(c.value(0).trim()); ok = u.protocol === "http:" || u.protocol === "https:"; } catch { ok = false; } c.write(1, bool(ok)); }),
  def("isdate", ["est-date", "isdate"], "Validation", 'est-date "Source" "Résultat"', "true si la valeur est une date réelle (29/02/2023 → false).", (c) => { c.need(2); c.write(1, bool(parseDateParts(c.value(0)) !== null)); }),
  def("matches", ["correspond", "matches"], "Validation", 'correspond "Source" "motif" "Résultat"', "true si le texte correspond à une expression régulière (motif de 200 caractères max).", (c) => {
    c.need(3); const pattern = c.text(1); const source = c.value(0);
    if (pattern.length > 200 || source.length > 10000) c.fail("Motif ou texte trop long."); if (/\([^)]*[+*][^)]*\)[+*{]/.test(pattern)) c.fail("Motif trop complexe (quantificateurs imbriqués refusés).");
    let re: RegExp; try { re = new RegExp(pattern, "u"); } catch { c.fail("Motif invalide."); } c.write(2, bool(re!.test(source)));
  }),
  def("isbetween", ["est-entre", "isbetween"], "Validation", 'est-entre "Source" minimum maximum "Résultat"', "true si le nombre est compris entre deux bornes (incluses).", (c) => { c.need(4); const x = parseNumber(c.value(0)); c.write(3, bool(Number.isFinite(x) && x >= c.number(1, "minimum") && x <= c.number(2, "maximum"))); }),
  def("required", ["obligatoire", "required"], "Validation", 'obligatoire "Champ1" "Champ2" …', "Arrête le script si un champ est vide.", (c) => { c.need(1); for (let i = 0; i < c.args.length; i++) { const t = c.target(i); if (c.host.get(t).trim() === "") c.fail(`Le champ « ${t} » est obligatoire.`); } }),

  // ───── Encodage, identifiants, conversion (7) ─────
  def("base64enc", ["encoder-base64", "base64encode"], "Encodage", 'encoder-base64 "Cible"', "Encode le texte en Base64.", (c) => { c.need(1); const t = c.target(0); c.write(0, utf8ToBase64(c.host.get(t))); }),
  def("base64dec", ["decoder-base64", "décoder-base64", "base64decode"], "Encodage", 'decoder-base64 "Cible"', "Décode un texte Base64.", (c) => { c.need(1); const t = c.target(0); try { c.write(0, base64ToUtf8(c.host.get(t))); } catch { c.fail("Texte Base64 invalide."); } }),
  def("urlenc", ["encoder-url", "urlencode"], "Encodage", 'encoder-url "Cible"', "Encode le texte pour une adresse web.", (c) => { c.need(1); const t = c.target(0); c.write(0, encodeURIComponent(c.host.get(t))); }),
  def("urldec", ["decoder-url", "décoder-url", "urldecode"], "Encodage", 'decoder-url "Cible"', "Décode un texte d'adresse web.", (c) => { c.need(1); const t = c.target(0); try { c.write(0, decodeURIComponent(c.host.get(t))); } catch { c.fail("Texte encodé invalide."); } }),
  def("uuid", ["identifiant", "uuid"], "Encodage", 'identifiant "Résultat"', "Identifiant unique universel (UUID v4).", (c) => { c.need(1); c.write(0, newUuid()); }),
  def("hash", ["empreinte", "hash"], "Encodage", 'empreinte "Source" "Résultat"', "Empreinte SHA-256 d'un texte (64 caractères hexadécimaux).", (c) => {
    c.need(2); const subtle = (globalThis as { crypto?: Crypto }).crypto?.subtle; if (!subtle) c.fail("L'empreinte exige un contexte sécurisé (https).");
    const text = c.value(0); return subtle!.digest("SHA-256", new TextEncoder().encode(text)).then((buf) => { c.write(1, Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("")); });
  }),
  def("convert", ["convertir", "convert"], "Conversion", 'convertir "Valeur" "km" "mi" "Résultat"', "Convertit des unités (longueur, masse, volume, durée, surface, vitesse, données, température).", (c) => {
    c.need(4); try { c.write(3, c.format(convertUnits(c.number(0, "valeur"), c.text(1), c.text(2)))); } catch (e) { c.fail(e instanceof Error ? e.message : "Conversion impossible."); }
  }),

  // ───── Entrées / Sorties (12) ─────
  def("io-input", ["entree", "entrée", "input"], "Entrées / Sorties", 'entree "Question" "Résultat" [texte|entier|nombre|date] ["défaut"]', "Demande une saisie typée (redemandée tant qu'elle est invalide) ; vide si annulé.", async (c) => {
    c.need(2); c.target(1);
    const kinds: Record<string, InputKind> = { texte: "texte", text: "texte", entier: "entier", int: "entier", integer: "entier", nombre: "nombre", number: "nombre", date: "date" };
    const kind = c.args[2] === undefined ? "texte" : kinds[c.text(2).trim().toLowerCase()];
    if (!kind) return c.fail("Type inconnu : texte, entier, nombre ou date.");
    const v = await askTyped(c, kind, c.text(0), c.args[3] === undefined ? "" : c.text(3));
    c.write(1, v ?? "");
  }),
  inputDef("io-input-int", ["entree-entier", "entrée-entier", "input-int"], "entier", 'entree-entier "Question" "Résultat" ["défaut"]', "Demande un nombre entier."),
  inputDef("io-input-number", ["entree-nombre", "entrée-nombre", "input-number"], "nombre", 'entree-nombre "Question" "Résultat" ["défaut"]', "Demande un nombre (virgule ou point décimal)."),
  inputDef("io-input-date", ["entree-date", "entrée-date", "input-date"], "date", 'entree-date "Question" "Résultat" ["défaut"]', "Demande une date et la renvoie au format AAAA-MM-JJ."),
  def("io-input-yesno", ["entree-oui-non", "entrée-oui-non", "input-yesno"], "Entrées / Sorties", 'entree-oui-non "Question" "Résultat"', "Pose une question oui/non ; le résultat vaut true ou false.", async (c) => {
    c.need(2); c.target(1);
    if (!c.host.confirm) return c.fail("Confirmation non prise en charge ici.");
    c.write(1, bool(await c.host.confirm(c.text(0))));
  }),
  def("io-input-choice", ["entree-choix", "entrée-choix", "input-choice"], "Entrées / Sorties", 'entree-choix "Question" "Résultat" "a|b|c"', "Demande une valeur parmi une liste de choix séparés par | (redemandée si absente de la liste).", async (c) => {
    c.need(3); c.target(1);
    const choices = c.text(2).split("|").map((x) => x.trim()).filter(Boolean);
    if (!choices.length) return c.fail("Liste de choix vide.");
    const v = await askTyped(c, "choix", `${c.text(0)} (${choices.join(" / ")})`, choices[0], choices);
    c.write(1, v ?? "");
  }),
  outputDef("io-output", ["sortie", "output"], "info", "Affiche un message de sortie."),
  outputDef("io-output-error", ["sortie-erreur", "output-error"], "error", "Affiche un message d'erreur."),
  outputDef("io-output-success", ["sortie-succes", "sortie-succès", "output-success"], "success", "Affiche un message de réussite."),
  def("io-output-append", ["sortie-ajouter", "output-append"], "Entrées / Sorties", 'sortie-ajouter "Cible" "Texte"', "Ajoute une ligne à la fin du texte d'un composant (journal, console).", (c) => {
    c.need(2); const ref = c.target(0); const cur = c.host.get(ref);
    c.write(0, cur ? `${cur}\n${c.text(1)}` : c.text(1));
  }),
  def("io-output-clear", ["sortie-effacer", "output-clear"], "Entrées / Sorties", 'sortie-effacer "Cible"', "Vide le texte d'un composant de sortie.", (c) => { c.need(1); c.target(0); c.write(0, ""); }),
  def("io-output-format", ["sortie-formater", "output-format"], "Entrées / Sorties", 'sortie-formater "Modèle %1 %2" "Résultat" valeur1 valeur2…', "Compose un texte : %1, %2… sont remplacés par les valeurs ; %% donne un %.", (c) => {
    c.need(2); c.target(1);
    const vals = c.args.slice(2).map((_, i) => c.text(i + 2));
    c.write(1, c.text(0).replace(/%(%|\d+)/g, (_m, g: string) => g === "%" ? "%" : (vals[Number(g) - 1] ?? "")));
  }),
  // ───── Interface avancée (25) ─────
  def("naviguer-vers", ["naviguer-vers", "navigate-to"], "Interface avancée", 'naviguer-vers "Route" [parametres]', "Navigue vers une route.", (c) => { c.need(1); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("naviguer-vers", c.args.map((_, i) => c.text(i))); }),
  // ───── Fenêtre / interface (v0.7.288) : fermer, redimensionner, plein-ecran, geometrie ─────
  // Le premier argument est le nom (ou l'id) de l'interface visée ; s'il est numérique ou absent, c'est l'interface courante.
  // Le catalogue normalise les arguments pour l'hôte : [interface | "", valeurs…].
  def("fermer", ["fermer", "close"], "Interface avancée", 'fermer ["Interface"]', "Ferme l'interface nommée (ex. fermer \"interface_1\") ; sans argument, ferme l'interface courante.", (c) => {
    if (!c.host.uiCommand) return c.fail("Commande d'interface non prise en charge par cet hôte.");
    c.host.uiCommand("fermer", [c.args.length ? c.text(0) : ""]);
  }),
  def("redimensionner", ["redimensionner", "resize"], "Interface avancée", 'redimensionner ["Interface"] largeur hauteur', "Change la largeur et la hauteur de l'interface (en pixels).", (c) => {
    if (!c.host.uiCommand) return c.fail("Commande d'interface non prise en charge par cet hôte.");
    const g = windowArgs(c, 2, "redimensionner");
    c.host.uiCommand("redimensionner", [g.iface, String(g.nums[0]), String(g.nums[1])]);
  }),
  def("geometrie", ["geometrie", "géométrie", "geometry"], "Interface avancée", 'geometrie ["Interface"] largeur hauteur [x y]', "Définit par le code la taille (largeur × hauteur) et, en option, la position (x y) de l'interface.", (c) => {
    if (!c.host.uiCommand) return c.fail("Commande d'interface non prise en charge par cet hôte.");
    const g = windowArgs(c, 2, "geometrie", 4);
    c.host.uiCommand("geometrie", [g.iface, ...g.nums.map(String)]);
  }),
  def("plein-ecran", ["plein-ecran", "plein-écran", "fullscreen"], "Interface avancée", 'plein-ecran ["Interface"] [vrai|faux|basculer]', "Active, désactive ou bascule le plein écran de l'interface (sans option : active).", (c) => {
    if (!c.host.uiCommand) return c.fail("Commande d'interface non prise en charge par cet hôte.");
    const words = c.args.map((_, i) => c.text(i));
    let how = "vrai";
    const modes: Record<string, string> = { vrai: "vrai", true: "vrai", oui: "vrai", on: "vrai", "1": "vrai", faux: "faux", false: "faux", non: "faux", off: "faux", "0": "faux", basculer: "basculer", toggle: "basculer" };
    const last = words.length ? modes[words[words.length - 1].trim().toLowerCase()] : undefined;
    if (last) { how = last; words.pop(); }
    if (words.length > 1) return c.fail("Syntaxe : plein-ecran [\"Interface\"] [vrai|faux|basculer]");
    c.host.uiCommand("plein-ecran", [words[0] ?? "", how]);
  }),
  def("defilement", ["defilement", "défilement", "scrolling"], "Interface avancée", 'defilement ["Interface"] [vrai|faux|basculer] [vertical|horizontal|les-deux]', "Active, désactive ou bascule le défilement de l'interface par le code (sans option : active) ; le sens vertical, horizontal ou les-deux est facultatif.", (c) => {
    if (!c.host.uiCommand) return c.fail("Commande d'interface non prise en charge par cet hôte.");
    const words = c.args.map((_, i) => c.text(i));
    const flags: Record<string, string> = { vrai: "vrai", true: "vrai", oui: "vrai", on: "vrai", "1": "vrai", faux: "faux", false: "faux", non: "faux", off: "faux", "0": "faux", basculer: "basculer", toggle: "basculer" };
    const dirs: Record<string, string> = { vertical: "vertical", verticale: "vertical", horizontal: "horizontal", horizontale: "horizontal", both: "both", "les-deux": "both", deux: "both", tous: "both" };
    let how = "", dir = "";
    for (let k = 0; k < 2 && words.length; k++) {
      const last = words[words.length - 1].trim().toLowerCase();
      if (!how && flags[last]) { how = flags[last]; words.pop(); }
      else if (!dir && dirs[last]) { dir = dirs[last]; words.pop(); }
      else break;
    }
    if (words.length > 1) return c.fail("Syntaxe : defilement [\"Interface\"] [vrai|faux|basculer] [vertical|horizontal|les-deux]");
    c.host.uiCommand("defilement", [words[0] ?? "", how || "vrai", dir]);
  }),
  def("defiler", ["defiler", "défiler", "scroll-to"], "Interface avancée", 'defiler ["Interface"] haut|bas|gauche|droite|debut|fin | position y [x] | relatif dy [dx] | vers "Composant"', "Fait défiler l'interface par le code (le défilement doit être actif) : vers le haut, le bas, à une position en pixels, d'un décalage, ou jusqu'à un composant.", (c) => {
    if (!c.host.uiCommand) return c.fail("Commande d'interface non prise en charge par cet hôte.");
    const usage = 'Syntaxe : defiler ["Interface"] haut|bas|gauche|droite|debut|fin | position y [x] | relatif dy [dx] | vers "Composant"';
    const keys: Record<string, string> = { haut: "haut", top: "haut", bas: "bas", bottom: "bas", gauche: "gauche", left: "gauche", droite: "droite", right: "droite", debut: "debut", début: "debut", start: "debut", fin: "fin", end: "fin", position: "position", pos: "position", relatif: "relatif", relative: "relatif", vers: "vers", to: "vers" };
    const words = c.args.map((_, i) => c.text(i));
    const keyOf = (w: string | undefined) => (w === undefined ? undefined : keys[w.trim().toLowerCase()]);
    let at = keyOf(words[0]) ? 0 : (words.length > 1 && keyOf(words[1]) ? 1 : -1);
    if (at < 0) return c.fail(usage);
    const iface = at === 1 ? words[0] : "";
    const key = keyOf(words[at])!;
    const rest = words.slice(at + 1);
    const isNum = (t: string) => /^[+-]?\d+([.,]\d+)?$/.test(t.trim());
    if (["haut", "bas", "gauche", "droite", "debut", "fin"].includes(key)) { if (rest.length) return c.fail(usage); }
    else if (key === "vers") { if (rest.length !== 1 || !rest[0].trim()) return c.fail(usage); }
    else {
      if (rest.length < 1 || rest.length > 2) return c.fail(usage);
      for (const t of rest) if (!isNum(t)) return c.fail(`Valeur numérique attendue (reçu « ${t} »).`);
    }
    c.host.uiCommand("defiler", [iface, key, ...(key === "vers" ? rest : rest.map((t) => String(Number(t.trim().replace(",", ".")))))]);
  }),
  def("naviguer-retour", ["naviguer-retour", "navigate-back"], "Interface avancée", 'naviguer-retour', "Revient à la route précédente.", (c) => { c.need(0); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("naviguer-retour", c.args.map((_, i) => c.text(i))); }),
  def("parametre-route", ["parametre-route", "route-param"], "Interface avancée", 'parametre-route "Nom" "Résultat"', "Lit un paramètre de route.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Paramètres de route non pris en charge par cet hôte."); Promise.resolve(c.host.uiCommand("parametre-route", [c.text(0)])).then(v => c.write(1, String(v ?? ""))); }),
  def("dialogue-ouvrir", ["dialogue-ouvrir", "dialog-open"], "Interface avancée", 'dialogue-ouvrir "Titre" "Contenu"', "Ouvre une modale.", (c) => { c.need(2); if (c.host.uiCommand) c.host.uiCommand("dialogue-ouvrir", c.args.map((_, i) => c.text(i))); else c.fail("Modales non prises en charge par cet hôte."); }),
  def("dialogue-fermer", ["dialogue-fermer", "dialog-close"], "Interface avancée", 'dialogue-fermer', "Ferme la modale active.", (c) => { c.need(0); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("dialogue-fermer", c.args.map((_, i) => c.text(i))); }),
  def("menu-contextuel", ["menu-contextuel", "context-menu"], "Interface avancée", 'menu-contextuel "Cible" "Options"', "Affiche un menu contextuel.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("menu-contextuel", c.args.map((_, i) => c.text(i))); }),
  def("onglet-activer", ["onglet-activer", "tab-activate"], "Interface avancée", 'onglet-activer "Onglet"', "Active un onglet.", (c) => { c.need(1); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("onglet-activer", c.args.map((_, i) => c.text(i))); }),
  def("tableau-ligne-selectionner", ["tableau-ligne-selectionner", "table-row-select"], "Interface avancée", 'tableau-ligne-selectionner "Tableau" "Index"', "Sélectionne une ligne.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("tableau-ligne-selectionner", c.args.map((_, i) => c.text(i))); }),
  def("tableau-colonne-trier", ["tableau-colonne-trier", "table-sort"], "Interface avancée", 'tableau-colonne-trier "Tableau" "Colonne"', "Trie par colonne.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("tableau-colonne-trier", c.args.map((_, i) => c.text(i))); }),
  def("tableau-filtrer", ["tableau-filtrer", "table-filter"], "Interface avancée", 'tableau-filtrer "Tableau" "Colonne" "Valeur"', "Filtre un tableau.", (c) => { c.need(3); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("tableau-filtrer", c.args.map((_, i) => c.text(i))); }),
  def("grille-donnees", ["grille-donnees", "data-grid"], "Interface avancée", 'grille-donnees "Cible" "JSON"', "Configure une grille de données JSON.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("grille-donnees", c.args.map((_, i) => c.text(i))); }),
  def("graphique-afficher", ["graphique-afficher", "chart-show"], "Interface avancée", 'graphique-afficher "Cible" barres|courbes "JSON"', "Affiche un graphique à barres ou courbes.", (c) => { c.need(3); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("graphique-afficher", c.args.map((_, i) => c.text(i))); }),
  def("carte-afficher", ["carte-afficher", "map-show"], "Interface avancée", 'carte-afficher "Cible" "JSON"', "Affiche une carte.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("carte-afficher", c.args.map((_, i) => c.text(i))); }),
  def("kanban", ["kanban", "kanban-board"], "Interface avancée", 'kanban "Cible" "JSON"', "Configure un tableau Kanban.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("kanban", c.args.map((_, i) => c.text(i))); }),
  def("calendrier-afficher", ["calendrier-afficher", "calendar-show"], "Interface avancée", 'calendrier-afficher "Cible" "JSON"', "Affiche un calendrier.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("calendrier-afficher", c.args.map((_, i) => c.text(i))); }),
  def("drag-drop", ["drag-drop", "drag-and-drop"], "Interface avancée", 'drag-drop "Source" "Destination"', "Déplace un élément par glisser-déposer.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("drag-drop", c.args.map((_, i) => c.text(i))); }),
  def("tooltip", ["tooltip", "tooltip-show"], "Interface avancée", 'tooltip "Cible" "Texte"', "Définit une infobulle.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("tooltip", c.args.map((_, i) => c.text(i))); }),
  def("toast", ["toast", "toast-notification"], "Interface avancée", 'toast "Message" [type]', "Affiche une notification temporaire.", (c) => { c.need(1); if (c.host.notify) c.host.notify(c.text(0), "info"); else if (c.host.uiCommand) c.host.uiCommand("toast", c.args.map((_, i) => c.text(i))); else c.fail("Notifications non prises en charge par cet hôte."); }),
  def("etat-chargement", ["etat-chargement", "loading-state"], "Interface avancée", 'etat-chargement "Cible" vrai|faux', "Active ou désactive l’état de chargement.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("etat-chargement", c.args.map((_, i) => c.text(i))); }),
  def("skeleton", ["skeleton", "skeleton-toggle"], "Interface avancée", 'skeleton "Cible" vrai|faux', "Active ou désactive un squelette de chargement.", (c) => { c.need(2); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("skeleton", c.args.map((_, i) => c.text(i))); }),
  def("pagination", ["pagination", "pagination-configure"], "Interface avancée", 'pagination "Cible" "Page" "Taille"', "Configure la pagination.", (c) => { c.need(3); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("pagination", c.args.map((_, i) => c.text(i))); }),
  def("accessibilite-verifier", ["accessibilite-verifier", "accessibility-check"], "Interface avancée", 'accessibilite-verifier "Cible"', "Vérifie l’accessibilité.", (c) => { c.need(1); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("accessibilite-verifier", c.args.map((_, i) => c.text(i))); }),
  def("contraste-verifier", ["contraste-verifier", "contrast-check"], "Interface avancée", 'contraste-verifier "Cible"', "Vérifie le contraste.", (c) => { c.need(1); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("contraste-verifier", c.args.map((_, i) => c.text(i))); }),
  def("theme-changer", ["theme-changer", "theme-change"], "Interface avancée", 'theme-changer clair|sombre|systeme', "Change le thème.", (c) => { c.need(1); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("theme-changer", c.args.map((_, i) => c.text(i))); }),
  def("responsive-verifier", ["responsive-verifier", "responsive-check"], "Interface avancée", 'responsive-verifier "Cible"', "Vérifie le comportement responsive.", (c) => { c.need(1); if (!c.host.uiCommand) return c.fail("Commande UI avancée non prise en charge par cet hôte."); c.host.uiCommand("responsive-verifier", c.args.map((_, i) => c.text(i))); }),

  // ───── Interface (7) ─────
  def("enable", ["activer", "enable"], "Interface", 'activer "Cible"', "Rend un composant utilisable.", (c) => { c.need(1); const t = c.target(0); if (!c.host.enable) return c.fail("Activation non prise en charge ici."); c.host.enable(t, true); }),
  def("disable", ["desactiver", "désactiver", "disable"], "Interface", 'desactiver "Cible"', "Rend un composant inutilisable (grisé).", (c) => { c.need(1); const t = c.target(0); if (!c.host.enable) return c.fail("Désactivation non prise en charge ici."); c.host.enable(t, false); }),
  def("focus", ["focaliser", "focus"], "Interface", 'focaliser "Cible"', "Place le curseur dans un champ.", (c) => { c.need(1); const t = c.target(0); if (!c.host.focus) return c.fail("Focus non pris en charge ici."); c.host.focus(t); }),
  def("check", ["cocher", "check"], "Interface", 'cocher "Case"', "Coche une case.", (c) => { c.need(1); c.target(0); c.write(0, "true"); }),
  def("uncheck", ["decocher", "décocher", "uncheck"], "Interface", 'decocher "Case"', "Décoche une case.", (c) => { c.need(1); c.target(0); c.write(0, "false"); }),
  def("color", ["couleur", "color"], "Interface", 'couleur "Cible" "#ff0000" [fond]', "Change la couleur du texte (ou du fond avec « fond »).", (c) => {
    c.need(2); const t = c.target(0); const value = c.text(1).trim(); if (!/^(#[0-9a-f]{3,8}|[a-z]{3,20}|transparent)$/i.test(value)) c.fail("Couleur invalide (ex. #d32f2f ou red).");
    if (!c.host.style) return c.fail("Style non pris en charge ici."); c.host.style(t, flagWord(c.args[2], "fond", "background", "bg") ? "background" : "color", value);
  }),
  def("animate", ["animer", "animate"], "Interface", 'animer "Cible" secousse|secousse-verticale|pulsation|fondu|fondu-entree|rebond|rotation|zoom|glisser-gauche|glisser-droite|glisser-haut|glisser-bas', "Anime un composant ciblé par son identifiant, son nom ou son libellé.", (c) => {
    c.need(2);
    const kind = c.text(1).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, "-");
    const map: Record<string, string> = {
      secousse: "shake", shake: "shake", "secousse-verticale": "shake-y", "shake-y": "shake-y",
      pulsation: "pulse", pulse: "pulse", fondu: "fade", fade: "fade", "fondu-entree": "fade-in", "fade-in": "fade-in", fadein: "fade-in",
      rebond: "bounce", bounce: "bounce", rotation: "spin", rotate: "spin", spin: "spin", zoom: "zoom",
      "glisser-gauche": "slide-left", "slide-left": "slide-left", "glisser-droite": "slide-right", "slide-right": "slide-right",
      "glisser-haut": "slide-up", "slide-up": "slide-up", "glisser-bas": "slide-down", "slide-down": "slide-down"
    };
    if (!map[kind]) c.fail("Animation inconnue (secousse, secousse-verticale, pulsation, fondu, fondu-entree, rebond, rotation, zoom, glisser-gauche, glisser-droite, glisser-haut, glisser-bas).");
    const t = c.target(0); if (!c.host.animate) return c.fail("Animation non prise en charge ici."); c.host.animate(t, map[kind]);
  }),

  // ───── Système (7) ─────
  def("clipboardcopy", ["copier-presse-papiers", "clipboard"], "Système", 'copier-presse-papiers "Source"', "Copie une valeur dans le presse-papiers.", (c) => { c.need(1); if (!c.host.clipboard) return c.fail("Presse-papiers non pris en charge ici."); return c.host.clipboard(c.value(0)); }),
  def("battery-level", ["niveau-batterie", "batterie-niveau", "battery-level"], "Appareil natif", 'niveau-batterie "$niveau"', "Lit le niveau de batterie (0–100 %) dans une application Flutter générée ; non disponible dans l’aperçu Web du Studio.", (c) => { c.need(1); c.fail("La lecture native de batterie est disponible dans l’application Flutter générée, pas dans l’aperçu du Studio."); }),
  def("battery-state", ["etat-batterie", "état-batterie", "batterie-etat", "battery-state"], "Appareil natif", 'etat-batterie "$etat"', "Lit l’état de batterie (charge, décharge, pleine ou branchée) dans une application Flutter générée.", (c) => { c.need(1); c.fail("La lecture native de batterie est disponible dans l’application Flutter générée, pas dans l’aperçu du Studio."); }),
  def("download", ["telecharger", "télécharger", "download"], "Système", 'telecharger "nom.txt" "Source"', "Enregistre une valeur dans un fichier texte (.txt, .csv, .json…).", (c) => {
    c.need(2); const name = c.text(0).trim(); if (!/^[\p{L}\p{N}_. -]{1,80}\.[A-Za-z0-9]{1,6}$/u.test(name) || name.includes("..")) c.fail("Nom de fichier invalide (ex. rapport.txt)."); if (!c.host.download) return c.fail("Téléchargement non pris en charge ici."); c.host.download(name, c.value(1));
  }),
  def("authorize-external-folder", ["ouvrir-dossier-autorise", "authorize-external-folder-native"], "Fichiers sur disque", 'ouvrir-dossier-autorise "$chemin"', "Ouvre un sélecteur natif pour autoriser un dossier externe. Les chemins absolus situés dans ce dossier seront accessibles jusqu'à la fermeture de l'application.", (c) => {
    c.need(1); if (!c.host.authorizeExternalFolder) return c.fail("L'autorisation de dossiers externes nécessite l'application de bureau native. Sur le Web, utilisez le sélecteur de fichiers.");
    const dest = c.target(0); return c.host.authorizeExternalFolder().then((path) => { if (path) c.host.set(dest, path); });
  }),
  def("read-url", ["lire-url-texte", "read-url-native"], "Fichiers sur disque", 'lire-url-texte "https://exemple.org/rapport.txt" "$contenu"', "Lit le contenu texte d'une URL HTTP/HTTPS publique (limite de 10 Mio, délai de 15 secondes, dépend des règles CORS du serveur).", (c) => {
    c.need(2); if (!c.host.readUrl) return c.fail("Lecture de liens non prise en charge dans cet environnement.");
    const url = c.text(0); const dest = c.target(1); return c.host.readUrl(url).then((content) => { c.host.set(dest, content); });
  }),
  def("workspace-read", ["disque-lire", "workspace-read"], "Fichiers sur disque", 'disque-lire "chemin/relatif.txt" "$resultat"', "Lit un fichier texte existant dans le répertoire de travail autorisé de BERKIOS. Le chemin est relatif au répertoire de travail.", (c) => {
    c.need(2); if (!c.host.workspaceReadFile) return c.fail("Lecture de fichiers sur disque disponible uniquement dans l'application de bureau native. Sur le Web, utilisez le sélecteur de fichier.");
    const path = c.text(0).trim(); const dest = c.target(1);
    return c.host.workspaceReadFile(path).then((content) => { c.host.set(dest, content); }, (e) => { throw new Error(e instanceof Error ? e.message : String(e)); });
  }),
  def("workspace-write", ["disque-ecrire", "workspace-write"], "Fichiers sur disque", 'disque-ecrire "chemin/relatif.txt" "contenu"', "Écrit un fichier UTF-8 dans le répertoire de travail autorisé. Crée les dossiers parents si nécessaire.", (c) => {
    c.need(2); if (!c.host.workspaceWriteFile) return c.fail("Écriture sur disque disponible uniquement dans l'application de bureau native.");
    return c.host.workspaceWriteFile(c.text(0).trim(), c.value(1));
  }),
  def("workspace-list", ["disque-lister", "workspace-list"], "Fichiers sur disque", 'disque-lister "dossier" "$resultat"', "Liste les fichiers et sous-dossiers du répertoire de travail, un élément par ligne.", (c) => {
    c.need(2); if (!c.host.workspaceListFolder) return c.fail("Liste des dossiers sur disque disponible uniquement dans l'application de bureau native.");
    const path = c.text(0).trim(); const dest = c.target(1);
    return c.host.workspaceListFolder(path).then((items) => { c.host.set(dest, items); });
  }),
  def("workspace-mkdir", ["disque-dossier-creer", "workspace-mkdir"], "Fichiers sur disque", 'disque-dossier-creer "dossier/sous-dossier"', "Crée un dossier dans le répertoire de travail autorisé.", (c) => {
    c.need(1); if (!c.host.workspaceCreateFolder) return c.fail("Création de dossiers sur disque disponible uniquement dans l'application de bureau native.");
    return c.host.workspaceCreateFolder(c.text(0).trim());
  }),
  def("workspace-rmdir", ["disque-dossier-supprimer", "workspace-rmdir"], "Fichiers sur disque", 'disque-dossier-supprimer "dossier/sous-dossier"', "Supprime récursivement un dossier du répertoire de travail. Le répertoire de travail lui-même ne peut jamais être supprimé.", (c) => {
    c.need(1); if (!c.host.workspaceDeleteFolder) return c.fail("Suppression de dossiers sur disque disponible uniquement dans l'application de bureau native.");
    const path = c.text(0).trim();
    if (!path || path === "." || path === "/") return c.fail("Refus de supprimer le répertoire de travail racine.");
    return c.host.workspaceDeleteFolder(path);
  }),
  def("virtual-delete-folder", ["dossier-supprimer-virtuel", "delete-virtual-folder"], "Système", 'dossier-supprimer-virtuel "Dossier"', "Supprime récursivement un dossier et son contenu dans l'espace virtuel de l'application. Ne touche jamais au disque.", (c) => {
    c.need(1);
    if (!c.host.recall || !c.host.store || !c.host.forget) return c.fail("Suppression virtuelle non prise en charge ici.");
    const input = c.text(0).trim().replace(/\\/g, "/");
    const segments = input.split("/");
    if (!input || input.startsWith("/") || segments.some((part) => !part || part === "." || part === ".." || !/^[\p{L}\p{N}_. -]+$/u.test(part))) c.fail("Chemin virtuel invalide.");
    let visited = 0;
    const removeFolder = (folder: string, depth: number): void => {
      if (depth > 64 || ++visited > 5000) c.fail("Suppression interrompue : limite de sécurité atteinte (64 niveaux / 5000 éléments).");
      const key = folder.toLocaleLowerCase();
      if (c.host.recall!(`fs:e:${key}`) !== "!d") c.fail(`Dossier introuvable : « ${folder} »`);
      const children = (c.host.recall!(`fs:i:${key}`) ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      for (const child of children) {
        if (++visited > 5000) c.fail("Suppression interrompue : limite de sécurité atteinte (64 niveaux / 5000 éléments).");
        const isFolder = child.endsWith("/");
        const childName = isFolder ? child.slice(0, -1) : child;
        const childPath = `${folder}/${childName}`;
        const childKey = childPath.toLocaleLowerCase();
        if (isFolder) removeFolder(childPath, depth + 1);
        else {
          c.host.forget!(`fs:e:${childKey}`);
          c.host.forget!(`fs:c:${childKey}`);
          const current = (c.host.recall!(`fs:i:${key}`) ?? "").split(",").map((x) => x.trim()).filter((x) => x && x !== child);
          c.host.store!(`fs:i:${key}`, current.join(","));
        }
      }
      c.host.forget!(`fs:e:${key}`);
      c.host.forget!(`fs:i:${key}`);
      const splitAt = folder.lastIndexOf("/");
      const parent = splitAt < 0 ? "" : folder.slice(0, splitAt);
      const name = folder.slice(splitAt + 1) + "/";
      const parentKey = parent.toLocaleLowerCase();
      const siblings = (c.host.recall!(`fs:i:${parentKey}`) ?? "").split(",").map((x) => x.trim()).filter((x) => x && x !== name);
      c.host.store!(`fs:i:${parentKey}`, siblings.join(","));
    };
    removeFolder(input, 0);
  }),
  // ───── Canevas de jeu (7) — v0.7.115, utilisés par la bibliothèque MyGame ─────
  def("canvas-clear", ["canevas-effacer", "canvas-clear"], "Canevas de jeu", 'canevas-effacer "Canevas" ["#ffffff"]', "Commence une nouvelle image : vide le tampon de dessin et le remplit avec la couleur de fond (transparent par défaut).", (c) => {
    c.need(1); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici."); c.host.canvas(t, { op: "clear", color: c.args[1] === undefined ? "" : canvasColor(c, 1) });
  }),
  def("canvas-rect", ["canevas-rect", "canevas-rectangle", "canvas-rect"], "Canevas de jeu", 'canevas-rect "Canevas" x y largeur hauteur "#535353" [contour [épaisseur]]', "Dessine un rectangle plein (ou son contour avec « contour »).", (c) => {
    c.need(6); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici.");
    c.host.canvas(t, { op: "rect", x: c.number(1, "x"), y: c.number(2, "y"), w: c.number(3, "largeur"), h: c.number(4, "hauteur"), color: canvasColor(c, 5), stroke: canvasStroke(c, 6) });
  }),
  def("canvas-line", ["canevas-ligne", "canvas-line"], "Canevas de jeu", 'canevas-ligne "Canevas" x1 y1 x2 y2 "#535353" [épaisseur]', "Trace une ligne.", (c) => {
    c.need(6); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici.");
    c.host.canvas(t, { op: "line", x1: c.number(1, "x1"), y1: c.number(2, "y1"), x2: c.number(3, "x2"), y2: c.number(4, "y2"), color: canvasColor(c, 5), width: c.args[6] === undefined ? 1 : Math.max(0.5, c.number(6, "épaisseur")) });
  }),
  def("canvas-circle", ["canevas-cercle", "canvas-circle"], "Canevas de jeu", 'canevas-cercle "Canevas" x y rayon "#535353" [contour [épaisseur]]', "Dessine un disque (ou un cercle avec « contour »).", (c) => {
    c.need(5); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici.");
    c.host.canvas(t, { op: "circle", x: c.number(1, "x"), y: c.number(2, "y"), r: Math.max(0, c.number(3, "rayon")), color: canvasColor(c, 4), stroke: canvasStroke(c, 5) });
  }),
  def("canvas-text", ["canevas-texte", "canvas-text"], "Canevas de jeu", 'canevas-texte "Canevas" x y "Texte" [taille] ["#535353"] [gauche|centre|droite]', "Écrit un texte à chasse fixe ({Composant} et {$variable} sont remplacés).", (c) => {
    c.need(4); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici.");
    const alignWord = (c.args[6] === undefined ? "gauche" : c.value(6)).toLowerCase();
    const align = ({ gauche: "left", left: "left", centre: "center", center: "center", droite: "right", right: "right" } as Record<string, "left" | "center" | "right">)[alignWord];
    if (!align) c.fail("Alignement inconnu (gauche, centre, droite).");
    c.host.canvas(t, { op: "text", x: c.number(1, "x"), y: c.number(2, "y"), text: c.value(3), size: c.args[4] === undefined ? 14 : Math.max(4, c.number(4, "taille")), color: c.args[5] === undefined ? "#535353" : canvasColor(c, 5), align: align! });
  }),
  def("canvas-sprite", ["canevas-sprite", "canvas-sprite"], "Canevas de jeu", 'canevas-sprite "Canevas" x y "..##/.####/..##." [échelle] ["#535353"]', "Dessine une image en pixels : lignes séparées par « / », « . » ou espace = transparent, tout autre caractère = pixel plein.", (c) => {
    c.need(4); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici.");
    const rows = c.value(3).split(/[\/|\n]/).map((r) => r.replace(/\r/g, "")).filter((r) => r.length > 0);
    if (!rows.length) c.fail("Le motif du sprite est vide.");
    if (rows.length > 256 || rows.some((r) => r.length > 1024)) c.fail("Sprite trop grand (1024 colonnes × 256 lignes maximum).");
    c.host.canvas(t, { op: "sprite", x: c.number(1, "x"), y: c.number(2, "y"), rows, scale: c.args[4] === undefined ? 1 : Math.max(0.25, c.number(4, "échelle")), color: c.args[5] === undefined ? "#535353" : canvasColor(c, 5) });
  }),
  def("canvas-present", ["canevas-afficher", "canvas-present"], "Canevas de jeu", 'canevas-afficher "Canevas"', "Affiche l'image dessinée depuis le dernier « canevas-effacer » (double tampon : pas de scintillement).", (c) => {
    c.need(1); const t = canvasTarget(c); if (!c.host.canvas) return c.fail("Dessin non pris en charge ici."); c.host.canvas(t, { op: "present" });
  }),

  // Solitaire Klondike : moteur exécuté directement dans l’aperçu du Studio.
  def("solitaire-new", ["solitaire-nouvelle-native", "solitaire-new"], "Canevas de jeu", 'solitaire-new "Canevas" [1|3]', "Initialise et dessine une partie Klondike.", (c) => { c.need(1); const t=canvasTarget(c); if(!c.host.canvas)return c.fail("Dessin non pris en charge ici."); const n=c.args[1]===undefined?1:c.number(1,"nombre de cartes"); if(n!==1&&n!==3)return c.fail("Choisissez 1 ou 3 cartes à piocher."); const st=solNewState(n); solStore(c,t,st); solDraw(c,t,st); }),
  def("solitaire-draw", ["solitaire-piocher-native", "solitaire-draw"], "Canevas de jeu", 'solitaire-draw "Canevas"', "Pioche ou recycle la défausse.", (c) => { c.need(1); const t=canvasTarget(c),st=solLoad(c,t); if(!st)return c.fail("Commencez par jeu-solitaire-nouvelle."); const next=solTapAt(st,30,60); solStore(c,t,next); solDraw(c,t,next); }),
  def("solitaire-move", ["solitaire-deplacer-native", "solitaire-move"], "Canevas de jeu", 'solitaire-move "Canevas" source index offset destination index', "Utilisez les interactions par coordonnées pour déplacer les cartes.", (c) => { c.need(6); const t=canvasTarget(c),st=solLoad(c,t); if(!st)return c.fail("Commencez par jeu-solitaire-nouvelle."); c.fail("Dans l’aperçu, sélectionnez la carte puis touchez la destination avec jeu-solitaire-toucher."); }),
  def("solitaire-undo", ["solitaire-annuler-native", "solitaire-undo"], "Canevas de jeu", 'solitaire-undo "Canevas"', "Annule le dernier coup.", (c) => { c.need(1); const t=canvasTarget(c),st=solLoad(c,t); if(!st)return c.fail("Aucune partie à annuler."); const next=solUndoState(st); solStore(c,t,next); solDraw(c,t,next); }),
  def("solitaire-render", ["solitaire-dessiner-native", "solitaire-render"], "Canevas de jeu", 'solitaire-render "Canevas"', "Redessine le plateau Klondike.", (c) => { c.need(1); const t=canvasTarget(c),st=solLoad(c,t); if(!st)return c.fail("Commencez par jeu-solitaire-nouvelle."); solDraw(c,t,st); }),
  def("solitaire-tap", ["solitaire-toucher-native", "solitaire-tap"], "Canevas de jeu", 'solitaire-tap "Canevas" x y', "Traite les clics sur la pioche, les cartes et les fondations.", (c) => { c.need(3); const t=canvasTarget(c),st=solLoad(c,t); if(!st)return c.fail("Commencez par jeu-solitaire-nouvelle."); const next=solTapAt(st,c.number(1,"x"),c.number(2,"y")); solStore(c,t,next); solDraw(c,t,next); }),

  def("print", ["imprimer", "print"], "Système", "imprimer", "Ouvre la boîte d'impression.", (c) => { if (!c.host.print) return c.fail("Impression non prise en charge ici."); c.host.print(); }),
  def("beep", ["bip", "beep"], "Audio", "bip [fréquence] [durée_ms]", "Émet un court signal sonore.", (c) => { const f = c.args[0] === undefined ? 880 : c.number(0, "fréquence"); const ms = c.args[1] === undefined ? 150 : c.number(1, "durée"); if (!(f >= 50 && f <= 5000 && ms >= 20 && ms <= 2000)) c.fail("Fréquence 50–5000 Hz, durée 20–2000 ms."); if (!c.host.beep) return c.fail("Son non pris en charge ici."); c.host.beep(f, ms); }),
  def("confirm", ["confirmer", "confirm"], "Système", 'confirmer "Question ?" "Résultat"', "Pose une question Oui/Non ; le résultat vaut true ou false.", (c) => { c.need(2); c.target(1); if (!c.host.confirm) return c.fail("Confirmation non prise en charge ici."); const q = c.text(0); return c.host.confirm(q).then((ok) => { c.write(1, bool(ok)); }); }),
  def("ask", ["demander", "ask"], "Système", 'demander "Question" "Résultat" ["valeur par défaut"]', "Demande une saisie à l'utilisateur (vide si annulé).", (c) => { c.need(2); c.target(1); if (!c.host.ask) return c.fail("Saisie non prise en charge ici."); const q = c.text(0), d = c.args[2] === undefined ? "" : c.text(2); return c.host.ask(q, d).then((v) => { c.write(1, v ?? ""); }); }),
  def("forget", ["oublier", "forget"], "Système", 'oublier "clé"', "Supprime une valeur mémorisée avec « stocker ».", (c) => { c.need(1); if (!c.host.forget) return c.fail("Mémorisation non prise en charge ici."); c.host.forget(c.text(0)); }),
  // ───── 100 commandes supplémentaires (v0.7.122) ─────
  // Texte (22)
  def("padend", ["remplir-droite", "padend"], "Texte", 'remplir-droite "Cible" largeur ["0"]', "Complète à droite jusqu'à la largeur voulue (ex. 7 → 700).", (c) => {
    c.need(2); const t = c.target(0); const width = Math.trunc(c.number(1, "largeur")); const fill = c.args[2] === undefined ? "0" : c.text(2);
    if (!fill) c.fail("Le caractère de remplissage est vide."); c.write(0, c.host.get(t).padEnd(width, fill));
  }),
  def("center", ["centrer-texte", "center"], "Texte", 'centrer-texte "Cible" largeur [" "]', "Centre le texte dans la largeur voulue.", (c) => {
    c.need(2); const t = c.target(0); const width = Math.trunc(c.number(1, "largeur")); const fill = c.args[2] === undefined ? " " : c.text(2);
    if (!fill) c.fail("Le caractère de remplissage est vide.");
    const current = c.host.get(t); const missing = width - current.length; if (missing <= 0) return;
    const left = Math.floor(missing / 2); const make = (n: number) => fill.repeat(n).slice(0, n);
    c.write(0, make(left) + current + make(missing - left));
  }),
  def("strrepeat", ["repeter-texte", "repeat-text"], "Texte", 'repeter-texte "Cible" n', "Répète le texte n fois (0 à 1000).", (c) => {
    c.need(2); const t = c.target(0); const n = Math.trunc(c.number(1, "n")); if (n < 0 || n > 1000) c.fail("Le nombre de répétitions doit être compris entre 0 et 1000.");
    const result = c.host.get(t).repeat(n); if (result.length > 100000) c.fail("Résultat trop long (100 000 caractères maximum)."); c.write(0, result);
  }),
  def("sentence", ["phrase", "sentence-case"], "Texte", 'phrase "Cible"', "Minuscules, sauf la première lettre en majuscule.", (c) => {
    c.need(1); const t = c.target(0); const chars = Array.from(c.host.get(t).toLocaleLowerCase()); const i = chars.findIndex((ch) => /\p{L}/u.test(ch));
    if (i >= 0) chars[i] = chars[i].toLocaleUpperCase(); c.write(0, chars.join(""));
  }),
  def("swapcase", ["inverser-casse", "swap-case"], "Texte", 'inverser-casse "Cible"', "Échange majuscules et minuscules.", (c) => {
    c.need(1); const t = c.target(0); c.write(0, Array.from(c.host.get(t), (ch) => (ch === ch.toLocaleUpperCase() ? ch.toLocaleLowerCase() : ch.toLocaleUpperCase())).join(""));
  }),
  def("trimstart", ["nettoyer-debut", "trim-start"], "Texte", 'nettoyer-debut "Cible"', "Supprime les espaces au début du texte.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).replace(/^\s+/, "")); }),
  def("trimend", ["nettoyer-fin", "trim-end"], "Texte", 'nettoyer-fin "Cible"', "Supprime les espaces à la fin du texte.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).replace(/\s+$/, "")); }),
  def("nospaces", ["retirer-espaces", "remove-spaces"], "Texte", 'retirer-espaces "Cible"', "Supprime toutes les espaces du texte.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).replace(/\s+/g, "")); }),
  def("removeaccents", ["sans-accents", "remove-accents"], "Texte", 'sans-accents "Cible"', "Remplace les lettres accentuées par leur forme simple (é → e).", (c) => { c.need(1); const t = c.target(0); c.write(0, stripAccents(c.host.get(t))); }),
  def("slugify", ["slug", "slugify"], "Texte", 'slug "Cible"', "Transforme le texte en identifiant d'adresse (Café de Paris → cafe-de-paris).", (c) => {
    c.need(1); const t = c.target(0); c.write(0, stripAccents(c.host.get(t)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
  }),
  def("wordcount", ["compter-mots", "wordcount"], "Texte", 'compter-mots "Source" "Résultat"', "Nombre de mots du texte.", (c) => { c.need(2); const t = c.value(0).trim(); c.write(1, String(t === "" ? 0 : t.split(/\s+/).length)); }),
  def("linecount", ["compter-lignes", "linecount"], "Texte", 'compter-lignes "Source" "Résultat"', "Nombre de lignes du texte (0 si vide).", (c) => { c.need(2); const t = c.value(0); c.write(1, String(t.trim() === "" ? 0 : t.split(/\r\n|\r|\n/).length)); }),
  def("lastindexof", ["derniere-position", "last-indexof"], "Texte", 'derniere-position "Source" "texte" "Résultat"', "Position (à partir de 1) de la dernière occurrence ; 0 si absent.", (c) => { c.need(3); c.write(2, String(c.value(0).toLocaleLowerCase().lastIndexOf(c.text(1).toLocaleLowerCase()) + 1)); }),
  def("before", ["avant-texte", "text-before"], "Texte", 'avant-texte "Source" "séparateur" "Résultat"', "Texte situé avant la première occurrence du séparateur (vide si absent).", (c) => {
    c.need(3); const sep = c.text(1); if (!sep) c.fail("Le séparateur est vide."); const s = c.value(0); const i = s.indexOf(sep); c.write(2, i < 0 ? "" : s.slice(0, i));
  }),
  def("after", ["apres-texte", "text-after"], "Texte", 'apres-texte "Source" "séparateur" "Résultat"', "Texte situé après la première occurrence du séparateur (vide si absent).", (c) => {
    c.need(3); const sep = c.text(1); if (!sep) c.fail("Le séparateur est vide."); const s = c.value(0); const i = s.indexOf(sep); c.write(2, i < 0 ? "" : s.slice(i + sep.length));
  }),
  def("between", ["entre-textes", "text-between"], "Texte", 'entre-textes "Source" "début" "fin" "Résultat"', "Texte compris entre deux repères (vide si l'un manque).", (c) => {
    c.need(4); const a = c.text(1), b = c.text(2); if (!a || !b) c.fail("Les repères ne peuvent pas être vides."); const s = c.value(0); const i = s.indexOf(a);
    if (i < 0) { c.write(3, ""); return; } const j = s.indexOf(b, i + a.length); c.write(3, j < 0 ? "" : s.slice(i + a.length, j));
  }),
  def("removetext", ["supprimer-texte", "remove-text"], "Texte", 'supprimer-texte "Cible" "motif"', "Supprime toutes les occurrences d'un texte.", (c) => { c.need(2); const t = c.target(0); const p = c.text(1); if (!p) c.fail("Le texte à supprimer est vide."); c.write(0, c.host.get(t).split(p).join("")); }),
  def("insertat", ["inserer-texte", "insert-text"], "Texte", 'inserer-texte "Cible" position "texte"', "Insère un texte à une position (à partir de 1).", (c) => {
    c.need(3); const t = c.target(0); const pos = Math.trunc(c.number(1, "position")); const chars = Array.from(c.host.get(t)); const at = Math.max(0, Math.min(chars.length, pos - 1));
    c.write(0, chars.slice(0, at).join("") + c.text(2) + chars.slice(at).join(""));
  }),
  def("charat", ["caractere-de", "char-at"], "Texte", 'caractere-de "Source" n "Résultat"', "Nième caractère du texte (à partir de 1 ; vide si hors texte).", (c) => { c.need(3); const n = Math.trunc(c.number(1, "n")); const chars = Array.from(c.value(0)); c.write(2, n >= 1 && n <= chars.length ? chars[n - 1] : ""); }),
  def("charcode", ["code-caractere", "char-code"], "Texte", 'code-caractere "Source" "Résultat"', "Code Unicode du premier caractère.", (c) => { c.need(2); const s = c.value(0); if (!s) c.fail("Le texte est vide."); c.write(1, String(s.codePointAt(0))); }),
  def("fromcharcode", ["caractere-code", "from-char-code"], "Texte", 'caractere-code "Résultat" code', "Caractère correspondant à un code Unicode.", (c) => {
    c.need(2); const code = Math.trunc(c.number(1, "code")); if (code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) c.fail("Code Unicode invalide."); c.write(0, String.fromCodePoint(code));
  }),
  def("initials", ["initiales", "initials"], "Texte", 'initiales "Source" "Résultat"', "Initiales des mots (Jean-Pierre Dupont → JPD).", (c) => {
    c.need(2); c.write(1, c.value(0).split(/[\s'’-]+/).filter((w) => w !== "").map((w) => Array.from(w)[0].toLocaleUpperCase()).join(""));
  }),

  // Nombres et calculs (24 commandes existantes) + 50 commandes avancées
  def("sign", ["signe-nombre", "sign"], "Nombres", 'signe-nombre "Cible"', "Signe du nombre : −1, 0 ou 1.", (c) => { c.need(1); const x = c.number(0); c.write(0, x > 0 ? "1" : x < 0 ? "-1" : "0"); }),
  def("cbrt", ["racine-cubique", "cube-root"], "Nombres", 'racine-cubique "Cible"', "Racine cubique (négatifs acceptés).", (c) => {
    c.need(1); const x = c.number(0); const a = Math.abs(x); const guess = Math.pow(a, 1 / 3); const near = Math.round(guess);
    c.write(0, c.format((x < 0 ? -1 : 1) * (near * near * near === a ? near : guess)));
  }),
  def("exp", ["exponentielle", "exp"], "Nombres", 'exponentielle "Cible"', "e puissance la valeur.", (c) => { c.need(1); const r = Math.exp(c.number(0)); if (!Number.isFinite(r)) c.fail("Résultat non défini."); c.write(0, c.format(r)); }),
  def("ln", ["logarithme-neperien", "ln"], "Nombres", 'logarithme-neperien "Cible"', "Logarithme népérien (valeur strictement positive).", (c) => { c.need(1); const x = c.number(0); if (x <= 0) c.fail("Le logarithme exige un nombre strictement positif."); c.write(0, c.format(Math.log(x))); }),
  def("log10", ["logarithme", "log10"], "Nombres", 'logarithme "Cible"', "Logarithme décimal (valeur strictement positive).", (c) => { c.need(1); const x = c.number(0); if (x <= 0) c.fail("Le logarithme exige un nombre strictement positif."); c.write(0, c.format(Math.log(x) / Math.LN10)); }),
  def("sin", ["sinus", "sin"], "Nombres", 'sinus "Cible"', "Sinus d'un angle en degrés.", (c) => { c.need(1); c.write(0, c.format(Math.sin(c.number(0) * Math.PI / 180))); }),
  def("cos", ["cosinus", "cos"], "Nombres", 'cosinus "Cible"', "Cosinus d'un angle en degrés.", (c) => { c.need(1); c.write(0, c.format(Math.cos(c.number(0) * Math.PI / 180))); }),
  def("tan", ["tangente", "tan"], "Nombres", 'tangente "Cible"', "Tangente d'un angle en degrés.", (c) => {
    c.need(1); const a = c.number(0) * Math.PI / 180; if (Math.abs(Math.cos(a)) < 1e-12) c.fail("Tangente non définie pour cet angle."); c.write(0, c.format(Math.tan(a)));
  }),
  def("hypot", ["hypotenuse", "hypot"], "Nombres", 'hypotenuse "Résultat" "A" "B"', "Longueur de l'hypoténuse : √(A² + B²).", (c) => { c.need(3); const a = c.number(1, "A"), b = c.number(2, "B"); c.write(0, c.format(Math.sqrt(a * a + b * b))); }),
  def("lcm", ["ppcm", "lcm"], "Nombres", 'ppcm "Résultat" "A" "B" …', "Plus petit commun multiple d'entiers non nuls.", (c) => {
    c.need(3); const v = numbersOf(c, c.values(1), "ppcm"); let r = 1;
    for (const x of v) { if (!isIntegerValue(x) || x === 0) c.fail("Le PPCM exige des entiers non nuls."); r = r / gcd(r, Math.abs(x)) * Math.abs(x); if (r > 9e15) c.fail("Résultat trop grand."); }
    c.write(0, String(r));
  }),
  def("fibonacci", ["fibonacci", "fibo"], "Nombres", 'fibonacci "Résultat" n', "Nième terme de la suite de Fibonacci (n de 0 à 78).", (c) => {
    c.need(2); const n = Math.trunc(c.number(1, "n")); if (n < 0 || n > 78) c.fail("n doit être compris entre 0 et 78."); let a = 0, b = 1; for (let i = 0; i < n; i++) [a, b] = [b, a + b]; c.write(0, String(a));
  }),
  def("median", ["mediane", "median"], "Nombres", 'mediane "Résultat" "A" "B" …', "Médiane des valeurs.", (c) => { c.need(2); c.write(0, c.format(medianOf(numbersOf(c, c.values(1), "médiane")))); }),
  def("stddev", ["ecart-type", "stddev"], "Nombres", 'ecart-type "Résultat" "A" "B" …', "Écart type (population) des valeurs.", (c) => { c.need(2); c.write(0, c.format(Math.sqrt(varianceOf(numbersOf(c, c.values(1), "écart type"))))); }),
  def("variance", ["variance", "variance-values"], "Nombres", 'variance "Résultat" "A" "B" …', "Variance (population) des valeurs.", (c) => { c.need(2); c.write(0, c.format(varianceOf(numbersOf(c, c.values(1), "variance")))); }),
  def("roundto", ["arrondir-a", "round-to"], "Nombres", 'arrondir-a "Cible" pas', "Arrondit au multiple le plus proche (ex. pas 0,05).", (c) => { c.need(2); const step = c.number(1, "pas"); if (step <= 0) c.fail("Le pas doit être strictement positif."); c.write(0, c.format(rnd(c.number(0) / step) * step)); }),
  def("lerp", ["interpoler", "lerp"], "Nombres", 'interpoler "Résultat" "A" "B" t', "Valeur entre A et B : A + (B − A) × t (t de 0 à 1).", (c) => { c.need(4); const a = c.number(1, "A"), b = c.number(2, "B"), t = c.number(3, "t"); c.write(0, c.format(a + (b - a) * t)); }),
  def("pctchange", ["variation", "percent-change"], "Nombres", 'variation "Résultat" "Ancien" "Nouveau" [décimales]', "Variation en % entre deux valeurs.", (c) => {
    c.need(3); const old = c.number(1, "ancienne valeur"); if (old === 0) c.fail("Division par zéro"); const d = c.args[3] === undefined ? 2 : Math.trunc(c.number(3));
    c.write(0, c.format(rndTo((c.number(2, "nouvelle valeur") - old) / Math.abs(old) * 100, d)));
  }),
  def("discount", ["remise", "discount"], "Nombres", 'remise "Résultat" "Prix" pourcentage', "Prix après une remise en % (2 décimales).", (c) => {
    c.need(3); const p = c.number(2, "pourcentage"); if (p < 0 || p > 100) c.fail("Le pourcentage doit être compris entre 0 et 100."); c.write(0, c.format(rndTo(c.number(1, "prix") * (1 - p / 100), 2)));
  }),
  def("addtax", ["ajouter-taxe", "add-tax"], "Nombres", 'ajouter-taxe "Résultat" "HT" taux', "Prix toutes taxes comprises à partir du prix hors taxe (2 décimales).", (c) => { c.need(3); c.write(0, c.format(rndTo(c.number(1, "prix HT") * (1 + c.number(2, "taux") / 100), 2))); }),
  def("removetax", ["retirer-taxe", "remove-tax"], "Nombres", 'retirer-taxe "Résultat" "TTC" taux', "Prix hors taxe à partir du prix TTC (2 décimales).", (c) => { c.need(3); const rate = c.number(2, "taux"); if (rate <= -100) c.fail("Taux invalide."); c.write(0, c.format(rndTo(c.number(1, "prix TTC") / (1 + rate / 100), 2))); }),
  def("compound", ["interets-composes", "compound-interest"], "Nombres", 'interets-composes "Résultat" "Capital" taux annees [periodes]', "Capital final avec intérêts composés (taux annuel en %, 2 décimales).", (c) => {
    c.need(4); const m = c.args[4] === undefined ? 1 : Math.trunc(c.number(4, "périodes")); if (m < 1) c.fail("Le nombre de périodes par an doit être au moins 1.");
    const r = c.number(2, "taux"); c.write(0, c.format(rndTo(c.number(1, "capital") * Math.pow(1 + r / 100 / m, m * c.number(3, "années")), 2)));
  }),
  def("payment", ["mensualite", "loan-payment"], "Nombres", 'mensualite "Résultat" "Capital" taux_annuel mois', "Mensualité d'un prêt à taux fixe (2 décimales).", (c) => {
    c.need(4); const principal = c.number(1, "capital"); const r = c.number(2, "taux") / 100 / 12; const n = Math.trunc(c.number(3, "mois")); if (n < 1) c.fail("La durée doit être d'au moins 1 mois.");
    c.write(0, c.format(rndTo(r === 0 ? principal / n : principal * r / (1 - Math.pow(1 + r, -n)), 2)));
  }),
  def("changebase", ["changer-base", "change-base"], "Nombres", 'changer-base "Résultat" "Valeur" base_source base_cible', "Convertit un entier d'une base (2 à 36) à une autre.", (c) => {
    c.need(4); const from = Math.trunc(c.number(2, "base source")), to = Math.trunc(c.number(3, "base cible")); if (from < 2 || from > 36 || to < 2 || to > 36) c.fail("Les bases doivent être comprises entre 2 et 36.");
    const text = c.value(1); const n = parseInBase(text, from); if (n === null) c.fail(`« ${text} » n'est pas un entier valide en base ${from}.`); c.write(0, n!.toString(to));
  }),
  def("toroman", ["en-romain", "to-roman"], "Nombres", 'en-romain "Résultat" n', "Écrit un entier de 1 à 3999 en chiffres romains.", (c) => { c.need(2); const n = Math.trunc(c.number(1, "n")); if (n < 1 || n > 3999) c.fail("Le nombre doit être compris entre 1 et 3999."); c.write(0, toRoman(n)); }),

  def("trunc", ["tronquer-nombre", "trunc"], "Nombres", 'tronquer-nombre "Cible" [décimales]', "Supprime les décimales sans arrondir.", (c) => { c.need(1); const d=c.args[1]===undefined?0:Math.trunc(c.number(1)); if(d<0||d>12)c.fail("Décimales entre 0 et 12."); const f=10**d; c.write(0,c.format(Math.trunc(c.number(0)*f)/f)); }),
  def("roundup", ["arrondir-superieur", "round-up"], "Nombres", 'arrondir-superieur "Cible" [décimales]', "Arrondit en s'éloignant de zéro.", (c) => { c.need(1); const d=c.args[1]===undefined?0:Math.trunc(c.number(1)); if(d<0||d>12)c.fail("Décimales entre 0 et 12."); const f=10**d,x=c.number(0); c.write(0,c.format(Math.sign(x)*Math.ceil(Math.abs(x)*f)/f)); }),
  def("rounddown", ["arrondir-inferieur", "round-down"], "Nombres", 'arrondir-inferieur "Cible" [décimales]', "Arrondit vers zéro.", (c) => { c.need(1); const d=c.args[1]===undefined?0:Math.trunc(c.number(1)); if(d<0||d>12)c.fail("Décimales entre 0 et 12."); const f=10**d,x=c.number(0); c.write(0,c.format(Math.sign(x)*Math.floor(Math.abs(x)*f)/f)); }),
  def("isint", ["entier-valide", "is-integer-value"], "Nombres", 'entier-valide "Résultat" "Valeur"', "Retourne vrai si la valeur est un entier.", (c) => { c.need(2); c.write(0,bool(Number.isInteger(c.number(1)))); }),
  def("isevenextra", ["est-pair-nombre", "is-even-number"], "Nombres", 'est-pair-nombre "Résultat" "Valeur"', "Teste si un entier est pair.", (c) => { c.need(2); const x=c.number(1); if(!Number.isInteger(x))c.fail("Un entier est requis."); c.write(0,bool(x%2===0)); }),
  def("isoddextra", ["est-impair-nombre", "is-odd-number"], "Nombres", 'est-impair-nombre "Résultat" "Valeur"', "Teste si un entier est impair.", (c) => { c.need(2); const x=c.number(1); if(!Number.isInteger(x))c.fail("Un entier est requis."); c.write(0,bool(Math.abs(x%2)===1)); }),
  def("isprimeextra", ["est-premier-nombre", "is-prime-number"], "Nombres", 'est-premier-nombre "Résultat" "Valeur"', "Teste si un entier est premier.", (c) => { c.need(2); const n=c.number(1); if(!Number.isSafeInteger(n))c.fail("Entier sûr requis."); let ok=n>=2; for(let d=2;ok&&d*d<=n;d++)if(n%d===0)ok=false; c.write(0,bool(ok)); }),
  def("gcd", ["pgcd", "gcd"], "Nombres", 'pgcd "Résultat" "A" "B" …', "Plus grand commun diviseur des entiers.", (c) => { c.need(3); const v=numbersOf(c,c.values(1),"pgcd"); let r=0; for(const x of v){if(!Number.isSafeInteger(x))c.fail("deux entiers sûrs sont requis.");r=gcd(r,Math.abs(x));} c.write(0,String(r)); }),
  def("factorialextra", ["factorielle-avancee", "factorial-extra"], "Nombres", 'factorielle-avancee "Résultat" n', "Calcule n! pour 0 ≤ n ≤ 170.", (c) => { c.need(2); const n=c.number(1); if(!Number.isInteger(n)||n<0||n>170)c.fail("n doit être un entier de 0 à 170."); let r=1;for(let i=2;i<=n;i++)r*=i;c.write(0,c.format(r)); }),
  def("combination", ["combinaison", "n-choose-k"], "Nombres", 'combinaison "Résultat" n k', "Calcule le nombre de combinaisons C(n,k).", (c) => { c.need(3);let n=c.number(1),k=c.number(2);if(!Number.isInteger(n)||!Number.isInteger(k)||n<0||k<0||k>n||n>170)c.fail("Paramètres invalides.");k=Math.min(k,n-k);let r=1;for(let i=1;i<=k;i++)r=r*(n-k+i)/i;c.write(0,c.format(r)); }),
  def("permutation", ["arrangements", "n-permute-k"], "Nombres", 'arrangements "Résultat" n k', "Calcule le nombre d'arrangements P(n,k).", (c) => { c.need(3);const n=c.number(1),k=c.number(2);if(!Number.isInteger(n)||!Number.isInteger(k)||n<0||k<0||k>n||n>170)c.fail("Paramètres invalides.");let r=1;for(let i=n-k+1;i<=n;i++)r*=i;c.write(0,c.format(r)); }),
  def("randomint", ["aleatoire-intervalle", "random-int-extra"], "Nombres", 'aleatoire-intervalle "Résultat" minimum maximum', "Entier aléatoire inclusif entre minimum et maximum.", (c) => { c.need(3);const a=Math.ceil(c.number(1)),b=Math.floor(c.number(2));if(b<a||b-a>1e9)c.fail("Intervalle invalide.");c.write(0,String(a+Math.floor(Math.random()*(b-a+1)))); }),
  def("randomfloat", ["aleatoire-reel", "random-real-extra"], "Nombres", 'aleatoire-reel "Résultat" minimum maximum', "Nombre réel aléatoire dans [minimum, maximum).", (c) => { c.need(3);const a=c.number(1),b=c.number(2);if(b<a)c.fail("Intervalle invalide.");c.write(0,c.format(a+Math.random()*(b-a))); }),
  def("clampmin", ["minimum-borne", "clamp-min"], "Nombres", 'minimum-borne "Cible" minimum', "Impose une valeur minimale.", (c) => { c.need(2);c.write(0,c.format(Math.max(c.number(0),c.number(1)))); }),
  def("clampmax", ["maximum-borne", "clamp-max"], "Nombres", 'maximum-borne "Cible" maximum', "Impose une valeur maximale.", (c) => { c.need(2);c.write(0,c.format(Math.min(c.number(0),c.number(1)))); }),
  def("maprange", ["changer-echelle", "map-range"], "Nombres", 'changer-echelle "Résultat" valeur min1 max1 min2 max2', "Transpose linéairement une valeur d'un intervalle vers un autre.", (c) => { c.need(6);const x=c.number(1),a=c.number(2),b=c.number(3),d=c.number(4),e=c.number(5);if(a===b)c.fail("Intervalle source nul.");c.write(0,c.format(d+(x-a)*(e-d)/(b-a))); }),
  def("deg2rad", ["degres-en-radians-nombre", "degrees-to-radians-number"], "Nombres", 'degres-en-radians-nombre "Cible"', "Convertit les degrés en radians.", (c) => { c.need(1);c.write(0,c.format(c.number(0)*Math.PI/180)); }),
  def("rad2deg", ["radians-en-degres-nombre", "radians-to-degrees-number"], "Nombres", 'radians-en-degres-nombre "Cible"', "Convertit les radians en degrés.", (c) => { c.need(1);c.write(0,c.format(c.number(0)*180/Math.PI)); }),
  def("asin", ["arcsinus", "asin"], "Nombres", 'arcsinus "Cible"', "Arcsinus en degrés.", (c) => { c.need(1);const x=c.number(0);if(Math.abs(x)>1)c.fail("Valeur hors de [-1,1].");c.write(0,c.format(Math.asin(x)*180/Math.PI)); }),
  def("acos", ["arccosinus", "acos"], "Nombres", 'arccosinus "Cible"', "Arccosinus en degrés.", (c) => { c.need(1);const x=c.number(0);if(Math.abs(x)>1)c.fail("Valeur hors de [-1,1].");c.write(0,c.format(Math.acos(x)*180/Math.PI)); }),
  def("atan", ["arctangente", "atan"], "Nombres", 'arctangente "Cible"', "Arctangente en degrés.", (c) => { c.need(1);c.write(0,c.format(Math.atan(c.number(0))*180/Math.PI)); }),
  def("sinh", ["sinus-hyperbolique", "sinh"], "Nombres", 'sinus-hyperbolique "Cible"', "Sinus hyperbolique.", (c) => { c.need(1);c.write(0,c.format(Math.sinh(c.number(0)))); }),
  def("cosh", ["cosinus-hyperbolique", "cosh"], "Nombres", 'cosinus-hyperbolique "Cible"', "Cosinus hyperbolique.", (c) => { c.need(1);c.write(0,c.format(Math.cosh(c.number(0)))); }),
  def("tanh", ["tangente-hyperbolique", "tanh"], "Nombres", 'tangente-hyperbolique "Cible"', "Tangente hyperbolique.", (c) => { c.need(1);c.write(0,c.format(Math.tanh(c.number(0)))); }),
  def("log2", ["logarithme-binaire", "log2"], "Nombres", 'logarithme-binaire "Cible"', "Logarithme en base 2.", (c) => { c.need(1);const x=c.number(0);if(x<=0)c.fail("Valeur strictement positive requise.");c.write(0,c.format(Math.log2(x))); }),
  def("logbase", ["logarithme-base", "log-base"], "Nombres", 'logarithme-base "Résultat" valeur base', "Logarithme dans une base quelconque.", (c) => { c.need(3);const x=c.number(1),b=c.number(2);if(x<=0||b<=0||b===1)c.fail("Valeur/base invalide.");c.write(0,c.format(Math.log(x)/Math.log(b))); }),
  def("expm1", ["exponentielle-moins-un", "expm1"], "Nombres", 'exponentielle-moins-un "Cible"', "Calcule e^x − 1 avec précision près de zéro.", (c) => { c.need(1);c.write(0,c.format(Math.expm1(c.number(0)))); }),
  def("log1p", ["logarithme-plus-un", "log1p"], "Nombres", 'logarithme-plus-un "Cible"', "Calcule ln(1+x) avec précision près de zéro.", (c) => { c.need(1);const x=c.number(0);if(x<=-1)c.fail("Valeur supérieure à -1 requise.");c.write(0,c.format(Math.log1p(x))); }),
  def("hypot3", ["distance-3d", "hypot3"], "Nombres", 'distance-3d "Résultat" x y z', "Norme euclidienne en trois dimensions.", (c) => { c.need(4);c.write(0,c.format(Math.hypot(c.number(1),c.number(2),c.number(3)))); }),
  def("distance", ["distance-nombres", "numeric-distance"], "Nombres", 'distance-nombres "Résultat" A B', "Distance absolue entre deux nombres.", (c) => { c.need(3);c.write(0,c.format(Math.abs(c.number(1)-c.number(2)))); }),
  def("meanweighted", ["moyenne-ponderee", "weighted-mean"], "Nombres", 'moyenne-ponderee "Résultat" valeur poids valeur poids …', "Moyenne pondérée à partir de paires valeur/poids.", (c) => { c.need(3);if((c.args.length-1)%2!==0)c.fail("Fournir des paires valeur/poids.");let sum=0,w=0;for(let i=1;i<c.args.length;i+=2){const a=c.number(i),b=c.number(i+1);if(b<0)c.fail("Poids négatif interdit.");sum+=a*b;w+=b;}if(w===0)c.fail("Somme des poids nulle.");c.write(0,c.format(sum/w)); }),
  def("percentile", ["percentile", "percentile-value"], "Nombres", 'percentile "Résultat" taux "A" "B" …', "Percentile par interpolation linéaire (taux 0 à 100).", (c) => { c.need(3);const p=c.number(1);if(p<0||p>100)c.fail("Taux entre 0 et 100.");const a=numbersOf(c,c.values(2),"percentile").sort((x,y)=>x-y);const q=(a.length-1)*p/100,l=Math.floor(q);c.write(0,c.format(a[l]+(a[Math.min(l+1,a.length-1)]-a[l])*(q-l))); }),
  def("quartile", ["quartile", "quartile-value"], "Nombres", 'quartile "Résultat" rang "A" "B" …', "Quartile 0, 1, 2 ou 3.", (c) => { c.need(3);const q=c.number(1);if(!Number.isInteger(q)||q<0||q>3)c.fail("Quartile 0 à 3.");const a=numbersOf(c,c.values(2),"quartile").sort((x,y)=>x-y);const p=q*25,pos=(a.length-1)*p/100,l=Math.floor(pos);c.write(0,c.format(a[l]+(a[Math.min(l+1,a.length-1)]-a[l])*(pos-l))); }),
  def("range", ["etendue", "range"], "Nombres", 'etendue "Résultat" "A" "B" …', "Écart entre la plus grande et la plus petite valeur.", (c) => { c.need(2);const a=numbersOf(c,c.values(1),"étendue");c.write(0,c.format(Math.max(...a)-Math.min(...a))); }),
  def("countnumbers", ["compter-nombres", "count-numbers"], "Nombres", 'compter-nombres "Résultat" "A" "B" …', "Compte les arguments numériques valides.", (c) => { c.need(2);let n=0;for(const v of c.values(1))if(String(v).trim()!==""&&Number.isFinite(Number(String(v).replace(",","."))))n++;c.write(0,String(n)); }),
  def("sumif", ["somme-si", "sum-if"], "Nombres", 'somme-si "Résultat" seuil "A" "B" …', "Additionne les valeurs supérieures ou égales au seuil.", (c) => { c.need(3);const t=c.number(1);const a=numbersOf(c,c.values(2),"somme-si");c.write(0,c.format(a.filter(x=>x>=t).reduce((x,y)=>x+y,0))); }),
  def("countif", ["compter-si", "count-if"], "Nombres", 'compter-si "Résultat" seuil "A" "B" …', "Compte les valeurs supérieures ou égales au seuil.", (c) => { c.need(3);const t=c.number(1);const a=numbersOf(c,c.values(2),"compter-si");c.write(0,String(a.filter(x=>x>=t).length)); }),
  def("productif", ["produit-si", "product-if"], "Nombres", 'produit-si "Résultat" seuil "A" "B" …', "Multiplie les valeurs supérieures ou égales au seuil.", (c) => { c.need(3);const t=c.number(1);const a=numbersOf(c,c.values(2),"produit-si").filter(x=>x>=t);c.write(0,c.format(a.reduce((x,y)=>x*y,1))); }),
  def("sumsquares", ["somme-carres", "sum-squares"], "Nombres", 'somme-carres "Résultat" "A" "B" …', "Somme les carrés des valeurs.", (c) => { c.need(2);c.write(0,c.format(numbersOf(c,c.values(1),"somme-carres").reduce((a,b)=>a+b*b,0))); }),
  def("sumsqdiff", ["somme-carres-ecarts", "sum-squared-diffs"], "Nombres", 'somme-carres-ecarts "Résultat" "A" "B" …', "Somme les carrés des écarts à la moyenne.", (c) => { c.need(2);const a=numbersOf(c,c.values(1),"somme-carres-ecarts"),m=a.reduce((x,y)=>x+y,0)/a.length;c.write(0,c.format(a.reduce((x,y)=>x+(y-m)**2,0))); }),
  def("geomean", ["moyenne-geometrique", "geometric-mean"], "Nombres", 'moyenne-geometrique "Résultat" "A" "B" …', "Moyenne géométrique des valeurs positives.", (c) => { c.need(2);const a=numbersOf(c,c.values(1),"moyenne géométrique");if(a.some(x=>x<=0))c.fail("Valeurs strictement positives requises.");c.write(0,c.format(Math.exp(a.reduce((x,y)=>x+Math.log(y),0)/a.length))); }),
  def("harmonicmean", ["moyenne-harmonique", "harmonic-mean"], "Nombres", 'moyenne-harmonique "Résultat" "A" "B" …', "Moyenne harmonique des valeurs positives.", (c) => { c.need(2);const a=numbersOf(c,c.values(1),"moyenne harmonique");if(a.some(x=>x<=0))c.fail("Valeurs strictement positives requises.");c.write(0,c.format(a.length/a.reduce((x,y)=>x+1/y,0))); }),
  def("variance_sample", ["variance-echantillon", "sample-variance"], "Nombres", 'variance-echantillon "Résultat" "A" "B" …', "Variance d'échantillon (division par n−1).", (c) => { c.need(3);const a=numbersOf(c,c.values(1),"variance échantillon");if(a.length<2)c.fail("Au moins deux valeurs.");const m=a.reduce((x,y)=>x+y,0)/a.length;c.write(0,c.format(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1))); }),
  def("stddevsample", ["ecart-type-echantillon", "sample-stddev"], "Nombres", 'ecart-type-echantillon "Résultat" "A" "B" …', "Écart type d'échantillon.", (c) => { c.need(3);const a=numbersOf(c,c.values(1),"écart type échantillon");if(a.length<2)c.fail("Au moins deux valeurs.");const m=a.reduce((x,y)=>x+y,0)/a.length;c.write(0,c.format(Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/(a.length-1)))); }),
  def("covariance", ["covariance", "covariance-value"], "Nombres", 'covariance "Résultat" "A1" "A2" … "B1" "B2" …', "Covariance population de deux séries de même taille.", (c) => { c.need(5);const n=(c.args.length-1)/2;if(!Number.isInteger(n))c.fail("Deux séries de même taille requises.");const a=numbersOf(c,c.args.slice(1,1+n),"covariance"),b=numbersOf(c,c.args.slice(1+n),"covariance");if(a.length!==b.length)c.fail("Tailles différentes.");const ma=a.reduce((x,y)=>x+y,0)/n,mb=b.reduce((x,y)=>x+y,0)/n;c.write(0,c.format(a.reduce((x,y,i)=>x+(y-ma)*(b[i]-mb),0)/n)); }),
  def("correlation", ["correlation", "correlation-value"], "Nombres", 'correlation "Résultat" "A1" "A2" … "B1" "B2" …', "Coefficient de corrélation de Pearson.", (c) => { c.need(5);const n=(c.args.length-1)/2;if(!Number.isInteger(n))c.fail("Deux séries de même taille requises.");const a=numbersOf(c,c.args.slice(1,1+n),"corrélation"),b=numbersOf(c,c.args.slice(1+n),"corrélation");if(a.length!==b.length)c.fail("Tailles différentes.");const ma=a.reduce((x,y)=>x+y,0)/n,mb=b.reduce((x,y)=>x+y,0)/n;const cov=a.reduce((x,y,i)=>x+(y-ma)*(b[i]-mb),0),sa=a.reduce((x,y)=>x+(y-ma)**2,0),sb=b.reduce((x,y)=>x+(y-mb)**2,0);if(sa===0||sb===0)c.fail("Variance nulle.");c.write(0,c.format(cov/Math.sqrt(sa*sb))); }),
  def("normalpdf", ["loi-normale-densite", "normal-pdf"], "Nombres", 'loi-normale-densite "Résultat" x moyenne ecart-type', "Densité de probabilité normale.", (c) => { c.need(4);const x=c.number(1),m=c.number(2),s=c.number(3);if(s<=0)c.fail("Écart-type positif requis.");c.write(0,c.format(Math.exp(-0.5*((x-m)/s)**2)/(s*Math.sqrt(2*Math.PI)))); }),
  def("normalcdf", ["loi-normale-cdf", "normal-cdf"], "Nombres", 'loi-normale-cdf "Résultat" x moyenne ecart-type', "Fonction de répartition normale (approximation).", (c) => { c.need(4);const x=c.number(1),m=c.number(2),s=c.number(3);if(s<=0)c.fail("Écart-type positif requis.");const z=(x-m)/(s*Math.sqrt(2));const t=1/(1+0.3275911*Math.abs(z));const erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z);c.write(0,c.format(0.5*(1+Math.sign(z)*erf))); }),
  def("degrees", ["partie-entiere", "integer-part"], "Nombres", 'partie-entiere "Cible"', "Extrait la partie entière vers zéro.", (c) => { c.need(1);c.write(0,String(Math.trunc(c.number(0)))); }),
  def("frac", ["partie-decimale", "fractional-part"], "Nombres", 'partie-decimale "Cible"', "Extrait la partie décimale signée.", (c) => { c.need(1);const x=c.number(0);c.write(0,c.format(x-Math.trunc(x))); }),

  // Listes (16)
  def("listindex", ["liste-position", "list-indexof"], "Listes", 'liste-position "Liste" "élément" "Résultat"', "Position (à partir de 1) d'un élément ; 0 si absent.", (c) => { c.need(3); c.write(2, String(itemIndex(splitList(c.value(0)), listItem(c.text(1))) + 1)); }),
  def("listinsert", ["liste-inserer", "list-insert"], "Listes", 'liste-inserer "Liste" n "élément"', "Insère un élément à la position n (à partir de 1).", (c) => {
    c.need(3); const t = c.target(0); const items = splitList(c.host.get(t)); const item = listItem(c.text(2)); if (!item) c.fail("L'élément est vide.");
    items.splice(Math.max(0, Math.min(items.length, Math.trunc(c.number(1, "n")) - 1)), 0, item); c.write(0, joinList(items));
  }),
  def("listset", ["liste-modifier", "list-set"], "Listes", 'liste-modifier "Liste" n "élément"', "Remplace le Nième élément de la liste.", (c) => {
    c.need(3); const t = c.target(0); const items = splitList(c.host.get(t)); const n = Math.trunc(c.number(1, "n")); const item = listItem(c.text(2));
    if (!item) c.fail("L'élément est vide."); if (n < 1 || n > items.length) c.fail("Position hors de la liste."); items[n - 1] = item; c.write(0, joinList(items));
  }),
  def("listremoveat", ["liste-retirer-position", "list-removeat"], "Listes", 'liste-retirer-position "Liste" n', "Retire le Nième élément de la liste.", (c) => {
    c.need(2); const t = c.target(0); const items = splitList(c.host.get(t)); const n = Math.trunc(c.number(1, "n")); if (n < 1 || n > items.length) c.fail("Position hors de la liste."); items.splice(n - 1, 1); c.write(0, joinList(items));
  }),
  def("listfirst", ["liste-premier", "list-first"], "Listes", 'liste-premier "Liste" "Résultat"', "Premier élément de la liste (vide si elle est vide).", (c) => { c.need(2); c.write(1, splitList(c.value(0))[0] ?? ""); }),
  def("listlast", ["liste-dernier", "list-last"], "Listes", 'liste-dernier "Liste" "Résultat"', "Dernier élément de la liste (vide si elle est vide).", (c) => { c.need(2); const items = splitList(c.value(0)); c.write(1, items[items.length - 1] ?? ""); }),
  def("listslice", ["liste-extraire", "list-slice"], "Listes", 'liste-extraire "Liste" début nombre', "Ne garde que « nombre » éléments à partir de la position « début ».", (c) => {
    c.need(3); const t = c.target(0); const start = Math.max(0, Math.trunc(c.number(1, "début")) - 1); const count = Math.max(0, Math.trunc(c.number(2, "nombre"))); c.write(0, joinList(splitList(c.host.get(t)).slice(start, start + count)));
  }),
  def("listtake", ["liste-prendre", "list-take"], "Listes", 'liste-prendre "Liste" n', "Garde les n premiers éléments.", (c) => { c.need(2); const t = c.target(0); c.write(0, joinList(splitList(c.host.get(t)).slice(0, Math.max(0, Math.trunc(c.number(1, "n")))))); }),
  def("listskip", ["liste-sauter", "list-skip"], "Listes", 'liste-sauter "Liste" n', "Retire les n premiers éléments.", (c) => { c.need(2); const t = c.target(0); c.write(0, joinList(splitList(c.host.get(t)).slice(Math.max(0, Math.trunc(c.number(1, "n")))))); }),
  def("listavg", ["liste-moyenne", "list-average"], "Listes", 'liste-moyenne "Liste" "Résultat"', "Moyenne des nombres de la liste.", (c) => {
    c.need(2); const v = numbersOf(c, splitList(c.value(0)), "liste-moyenne"); if (!v.length) c.fail("La liste est vide."); c.write(1, c.format(v.reduce((a, b) => a + b, 0) / v.length));
  }),
  def("listkeep", ["liste-garder", "list-keep"], "Listes", 'liste-garder "Liste" "texte"', "Ne garde que les éléments contenant le texte.", (c) => { c.need(2); const t = c.target(0); const needle = c.text(1).toLocaleLowerCase(); c.write(0, joinList(splitList(c.host.get(t)).filter((x) => x.toLocaleLowerCase().includes(needle)))); }),
  def("listdrop", ["liste-ecarter", "list-drop"], "Listes", 'liste-ecarter "Liste" "texte"', "Retire les éléments contenant le texte.", (c) => { c.need(2); const t = c.target(0); const needle = c.text(1).toLocaleLowerCase(); c.write(0, joinList(splitList(c.host.get(t)).filter((x) => !x.toLocaleLowerCase().includes(needle)))); }),
  def("listmerge", ["liste-fusionner", "list-merge"], "Listes", 'liste-fusionner "Liste" "Autre"', "Ajoute à la liste les éléments d'une autre liste.", (c) => { c.need(2); const t = c.target(0); c.write(0, joinList([...splitList(c.host.get(t)), ...splitList(c.value(1))])); }),
  def("listcommon", ["liste-commun", "list-common"], "Listes", 'liste-commun "Liste" "Autre"', "Ne garde que les éléments présents aussi dans l'autre liste.", (c) => {
    c.need(2); const t = c.target(0); const other = splitList(c.value(1)); c.write(0, joinList(splitList(c.host.get(t)).filter((x) => itemIndex(other, x) >= 0)));
  }),
  def("listdiff", ["liste-difference", "list-diff"], "Listes", 'liste-difference "Liste" "Autre"', "Retire les éléments présents dans l'autre liste.", (c) => {
    c.need(2); const t = c.target(0); const other = splitList(c.value(1)); c.write(0, joinList(splitList(c.host.get(t)).filter((x) => itemIndex(other, x) < 0)));
  }),
  def("listcountof", ["liste-compter", "list-countof"], "Listes", 'liste-compter "Liste" "élément" "Résultat"', "Nombre d'occurrences d'un élément.", (c) => {
    c.need(3); const wanted = listItem(c.text(1)).toLocaleLowerCase(); c.write(2, String(splitList(c.value(0)).filter((x) => x.toLocaleLowerCase() === wanted).length));
  }),

  // Dates et heure (12)
  def("addyears", ["ajouter-annees", "add-years"], "Dates", 'ajouter-annees "Date" n', "Ajoute (ou retire) des années à une date ; le 29 février devient le 28 si besoin.", (c) => {
    c.need(2); const t = c.target(0); const p = dateOf(c, c.host.get(t)); const y = p.y + Math.trunc(c.number(1, "années")); c.write(0, isoDate(y, p.m, Math.min(p.d, daysInMonthOf(y, p.m))));
  }),
  def("startofmonth", ["debut-mois", "start-of-month"], "Dates", 'debut-mois "Date"', "Premier jour du mois de la date.", (c) => { c.need(1); const t = c.target(0); const p = dateOf(c, c.host.get(t)); c.write(0, isoDate(p.y, p.m, 1)); }),
  def("endofmonth", ["fin-mois", "end-of-month"], "Dates", 'fin-mois "Date"', "Dernier jour du mois de la date.", (c) => { c.need(1); const t = c.target(0); const p = dateOf(c, c.host.get(t)); c.write(0, isoDate(p.y, p.m, daysInMonthOf(p.y, p.m))); }),
  def("startofweek", ["debut-semaine", "start-of-week"], "Dates", 'debut-semaine "Date"', "Lundi de la semaine de la date.", (c) => { c.need(1); const t = c.target(0); const day = utcDay(dateOf(c, c.host.get(t))); c.write(0, dateFromDay(day - (isoWeekday(day) - 1))); }),
  def("daysinmonth", ["jours-dans-mois", "days-in-month"], "Dates", 'jours-dans-mois "Date" "Résultat"', "Nombre de jours du mois de la date.", (c) => { c.need(2); const p = dateOf(c, c.value(0)); c.write(1, String(daysInMonthOf(p.y, p.m))); }),
  def("weeknumber", ["numero-semaine", "week-number"], "Dates", 'numero-semaine "Date" "Résultat"', "Numéro de semaine ISO (1 à 53).", (c) => { c.need(2); c.write(1, String(isoWeek(utcDay(dateOf(c, c.value(0)))))); }),
  def("dayofyear", ["jour-annee", "day-of-year"], "Dates", 'jour-annee "Date" "Résultat"', "Rang du jour dans l'année (1 à 366).", (c) => { c.need(2); const p = dateOf(c, c.value(0)); c.write(1, String(utcDay(p) - Date.UTC(p.y, 0, 1) / 86400000 + 1)); }),
  def("quarter", ["trimestre", "quarter"], "Dates", 'trimestre "Date" "Résultat"', "Trimestre de la date (1 à 4).", (c) => { c.need(2); c.write(1, String(Math.ceil(dateOf(c, c.value(0)).m / 3))); }),
  def("monthname", ["nom-mois", "month-name"], "Dates", 'nom-mois "Date" "Résultat" [en]', "Nom du mois (français, ou anglais avec « en »).", (c) => {
    c.need(2); const p = dateOf(c, c.value(0)); c.write(1, flagWord(c.args[2], "en", "english", "anglais") ? MONTHS_EN[p.m - 1] : MONTHS_FR[p.m - 1]);
  }),
  def("diffmonths", ["ecart-mois", "diff-months"], "Dates", 'ecart-mois "Début" "Fin" "Résultat"', "Nombre de mois entiers entre deux dates (négatif si la fin précède le début).", (c) => {
    c.need(3); const a = dateOf(c, c.value(0)), b = dateOf(c, c.value(1)); let n = (b.y - a.y) * 12 + (b.m - a.m);
    if (n > 0 && b.d < a.d) n--; else if (n < 0 && b.d > a.d) n++; c.write(2, String(n));
  }),
  def("addbusinessdays", ["ajouter-jours-ouvres", "add-business-days"], "Dates", 'ajouter-jours-ouvres "Date" n', "Ajoute (ou retire) des jours ouvrés, week-ends exclus.", (c) => {
    c.need(2); const t = c.target(0); const p = dateOf(c, c.host.get(t)); const n = Math.trunc(c.number(1, "jours")); if (Math.abs(n) > 10000) c.fail("Au plus 10 000 jours ouvrés."); c.write(0, dateFromDay(addBusinessDays(utcDay(p), n)));
  }),
  def("nextweekday", ["prochain-jour", "next-weekday"], "Dates", 'prochain-jour "Date" "lundi"', "Date du prochain jour de la semaine demandé (strictement après la date).", (c) => {
    c.need(2); const t = c.target(0); const p = dateOf(c, c.host.get(t)); const name = c.text(1).trim().toLowerCase(); let want = DAYS_FR.indexOf(name); if (want < 0) want = DAYS_EN.indexOf(name);
    if (want < 0) c.fail(`Jour inconnu « ${name} » (lundi … dimanche).`); const day = utcDay(p); c.write(0, dateFromDay(day + ((want - (isoWeekday(day) % 7) + 6) % 7) + 1));
  }),

  // Validation (10)
  def("isinteger", ["est-entier", "is-integer"], "Validation", 'est-entier "Source" "Résultat"', "true si la valeur est un nombre entier.", (c) => { c.need(2); c.write(1, bool(/^[+-]?\d+$/.test(c.value(0).trim()))); }),
  def("iseven", ["est-pair", "is-even"], "Validation", 'est-pair "Source" "Résultat"', "true si la valeur est un entier pair.", (c) => { c.need(2); const n = parseNumber(c.value(0)); c.write(1, bool(isIntegerValue(n) && n % 2 === 0)); }),
  def("isodd", ["est-impair", "is-odd"], "Validation", 'est-impair "Source" "Résultat"', "true si la valeur est un entier impair.", (c) => { c.need(2); const n = parseNumber(c.value(0)); c.write(1, bool(isIntegerValue(n) && Math.abs(n % 2) === 1)); }),
  def("isprime", ["est-premier", "is-prime"], "Validation", 'est-premier "Source" "Résultat"', "true si la valeur est un nombre premier (jusqu'à 10¹²).", (c) => {
    c.need(2); const n = parseNumber(c.value(0)); if (isIntegerValue(n) && n > 1e12) c.fail("Nombre trop grand (10¹² maximum)."); c.write(1, bool(isIntegerValue(n) && isPrimeNumber(n)));
  }),
  def("isalpha", ["est-alphabetique", "is-alpha"], "Validation", 'est-alphabetique "Source" "Résultat"', "true si la valeur ne contient que des lettres.", (c) => { c.need(2); c.write(1, bool(/^\p{L}+$/u.test(c.value(0)))); }),
  def("isphone", ["est-telephone", "is-phone"], "Validation", 'est-telephone "Source" "Résultat"', "true si la valeur ressemble à un numéro de téléphone (8 à 15 chiffres, + facultatif).", (c) => { c.need(2); c.write(1, bool(/^\+?\d{8,15}$/.test(c.value(0).replace(/[\s.\-()]/g, "")))); }),
  def("isip", ["est-ip", "is-ip"], "Validation", 'est-ip "Source" "Résultat"', "true si la valeur est une adresse IPv4.", (c) => { c.need(2); c.write(1, bool(IPV4_RE.test(c.value(0).trim()))); }),
  def("ishexcolor", ["est-couleur-hexa", "is-hex-color"], "Validation", 'est-couleur-hexa "Source" "Résultat"', "true si la valeur est une couleur #RGB ou #RRGGBB.", (c) => { c.need(2); c.write(1, bool(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.value(0).trim()))); }),
  def("isleap", ["est-bissextile", "is-leap-year"], "Validation", 'est-bissextile "Source" "Résultat"', "true si l'année (ou la date) est bissextile.", (c) => {
    c.need(2); const s = c.value(0).trim(); const p = /^\d{1,4}$/.test(s) ? null : parseDateParts(s); const y = p ? p.y : /^\d{1,4}$/.test(s) ? Number(s) : NaN;
    if (!Number.isFinite(y)) c.fail("Année ou date invalide."); c.write(1, bool(isLeapYear(y)));
  }),
  def("isweekend", ["est-week-end", "is-weekend"], "Validation", 'est-week-end "Date" "Résultat"', "true si la date tombe un samedi ou un dimanche.", (c) => { c.need(2); c.write(1, bool(isoWeekday(utcDay(dateOf(c, c.value(0)))) >= 6)); }),

  // Couleurs (6)
  def("rgb2hex", ["rgb-en-hexa", "rgb-to-hex"], "Couleurs", 'rgb-en-hexa "Résultat" rouge vert bleu', "Couleur #rrggbb à partir de trois composantes de 0 à 255.", (c) => {
    c.need(4); const v = [1, 2, 3].map((i) => Math.trunc(rnd(c.number(i, "composante")))); if (v.some((x) => x < 0 || x > 255)) c.fail("Les composantes doivent être comprises entre 0 et 255."); c.write(0, toHexColor(v[0], v[1], v[2]));
  }),
  def("hex2rgb", ["hexa-en-rgb", "hex-to-rgb"], "Couleurs", 'hexa-en-rgb "Source" "Résultat"', "Composantes « r, g, b » d'une couleur #RGB ou #RRGGBB.", (c) => { c.need(2); const [r, g, b] = colorOf(c, c.value(0)); c.write(1, `${r}, ${g}, ${b}`); }),
  def("lighten", ["eclaircir-couleur", "lighten"], "Couleurs", 'eclaircir-couleur "Cible" pourcent', "Éclaircit une couleur en la mélangeant avec du blanc.", (c) => {
    c.need(2); const t = c.target(0); const [r, g, b] = colorOf(c, c.host.get(t)); const p = Math.max(0, Math.min(100, c.number(1, "pourcentage"))); const f = (x: number) => rnd(x + (255 - x) * p / 100); c.write(0, toHexColor(f(r), f(g), f(b)));
  }),
  def("darken", ["assombrir-couleur", "darken"], "Couleurs", 'assombrir-couleur "Cible" pourcent', "Assombrit une couleur en la mélangeant avec du noir.", (c) => {
    c.need(2); const t = c.target(0); const [r, g, b] = colorOf(c, c.host.get(t)); const p = Math.max(0, Math.min(100, c.number(1, "pourcentage"))); const f = (x: number) => rnd(x * (1 - p / 100)); c.write(0, toHexColor(f(r), f(g), f(b)));
  }),
  def("mixcolors", ["melanger-couleurs", "mix-colors"], "Couleurs", 'melanger-couleurs "Résultat" "Couleur1" "Couleur2" [pourcent]', "Mélange deux couleurs (pourcent = part de la seconde, 50 par défaut).", (c) => {
    c.need(3); const a = colorOf(c, c.value(1)), b = colorOf(c, c.value(2)); const w = (c.args[3] === undefined ? 50 : Math.max(0, Math.min(100, c.number(3, "pourcentage")))) / 100;
    const f = (i: number) => rnd(a[i] * (1 - w) + b[i] * w); c.write(0, toHexColor(f(0), f(1), f(2)));
  }),
  def("contrasttext", ["couleur-lisible", "readable-text-color"], "Couleurs", 'couleur-lisible "Source" "Résultat"', "Noir ou blanc, selon ce qui se lit le mieux sur la couleur de fond.", (c) => {
    c.need(2); const [r, g, b] = colorOf(c, c.value(0)); c.write(1, 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#000000" : "#ffffff");
  }),

  // Logique (5)
  def("negate", ["inverser-booleen", "negate"], "Logique", 'inverser-booleen "Cible"', "Inverse true / false (accepte aussi vrai, faux, oui, non, 1, 0).", (c) => {
    c.need(1); const t = c.target(0); const flipped = flipBoolean(c.host.get(t).trim()); if (flipped === null) c.fail("Valeur booléenne attendue (true ou false)."); c.write(0, flipped!);
  }),
  def("coalesce", ["premier-non-vide", "coalesce"], "Logique", 'premier-non-vide "Résultat" "A" "B" …', "Première valeur non vide parmi celles indiquées.", (c) => { c.need(2); c.write(0, c.values(1).find((v) => v.trim() !== "") ?? ""); }),
  def("compare", ["comparer", "compare"], "Logique", 'comparer "A" "B" "Résultat"', "−1, 0 ou 1 selon que A est inférieur, égal ou supérieur à B (nombres ou texte).", (c) => {
    c.need(3); const a = c.value(0), b = c.value(1); let r: number;
    if (isNum(a) && isNum(b)) r = Math.sign(parseNumber(a) - parseNumber(b)); else { const x = a.toLowerCase(), y = b.toLowerCase(); r = x < y ? -1 : x > y ? 1 : 0; } c.write(2, String(r));
  }),
  def("lookup", ["chercher-cle", "lookup"], "Logique", 'chercher-cle "Résultat" "Source" "a=1, b=2" ["défaut"]', "Cherche la valeur associée à une clé dans une table « clé=valeur ».", (c) => {
    c.need(3); const key = c.value(1).trim().toLocaleLowerCase(); let found: string | undefined;
    for (const pair of c.text(2).split(",")) { const at = pair.indexOf("="); if (at >= 0 && pair.slice(0, at).trim().toLocaleLowerCase() === key) { found = pair.slice(at + 1).trim(); break; } }
    c.write(0, found ?? (c.args[3] === undefined ? "" : c.text(3)));
  }),
  def("incrementmod", ["incrementer-modulo", "increment-mod"], "Logique", 'incrementer-modulo "Cible" pas modulo', "Ajoute un pas puis revient à 0 au bout du modulo (compteur circulaire).", (c) => {
    c.need(3); const m = c.number(2, "modulo"); if (!isIntegerValue(m) || m < 1) c.fail("Le modulo doit être un entier positif."); c.write(0, c.format((((c.number(0) + c.number(1, "pas")) % m) + m) % m));
  }),

  // Encodage (5)
  def("htmlenc", ["encoder-html", "html-encode"], "Encodage", 'encoder-html "Cible"', "Remplace & < > \" ' par leurs entités HTML.", (c) => { c.need(1); const t = c.target(0); c.write(0, c.host.get(t).replace(/[&<>"']/g, (ch) => HTML_ENCODE[ch])); }),
  def("htmldec", ["decoder-html", "html-decode"], "Encodage", 'decoder-html "Cible"', "Transforme les entités HTML courantes en caractères.", (c) => {
    c.need(1); const t = c.target(0);
    c.write(0, c.host.get(t).replace(/&(amp|lt|gt|quot|apos|#39|#([0-9]{1,7}));/g, (all, name: string, num?: string) => {
      if (num !== undefined) { const code = Number(num); return code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : all; }
      return HTML_DECODE[name];
    }));
  }),
  def("rot13", ["rot13", "rot-13"], "Encodage", 'rot13 "Cible"', "Chiffrement ROT13 des lettres A–Z (appliquer deux fois redonne le texte).", (c) => { c.need(1); const t = c.target(0); c.write(0, shiftLetters(c.host.get(t), 13)); }),
  def("crc32", ["somme-controle", "crc-32"], "Encodage", 'somme-controle "Source" "Résultat"', "Somme de contrôle CRC-32 du texte (8 chiffres hexadécimaux).", (c) => { c.need(2); c.write(1, crc32Hex(c.value(0))); }),
  def("caesar", ["cesar", "caesar"], "Encodage", 'cesar "Cible" decalage', "Chiffrement de César : décale les lettres A–Z de n rangs (négatif accepté).", (c) => { c.need(2); const t = c.target(0); c.write(0, shiftLetters(c.host.get(t), Math.trunc(c.number(1, "décalage")))); }),


  // ── v0.7.288 : 50 commandes de génération aléatoire (moteur compatible random de Python, voir random-engine.ts) ──
  def("rnd-seed", ["graine-aleatoire", "random-seed"], "Génération aléatoire", "graine-aleatoire [\"valeur\"]", "Fixe la graine du générateur (entier ou texte, comme random.seed) : la suite de tirages devient reproductible. Sans valeur, graine du système.", (c) => runRandomCommand(c, "seed")),
  def("rnd-getstate", ["etat-aleatoire", "random-getstate"], "Génération aléatoire", "etat-aleatoire \"Résultat\"", "Écrit l'état complet du générateur (équivalent de random.getstate) pour le restaurer plus tard.", (c) => runRandomCommand(c, "getstate")),
  def("rnd-setstate", ["restaurer-etat-aleatoire", "random-setstate"], "Génération aléatoire", "restaurer-etat-aleatoire \"Etat\"", "Restaure un état produit par etat-aleatoire (random.setstate) : les tirages suivants sont rejoués à l'identique.", (c) => runRandomCommand(c, "setstate")),
  def("rnd-float", ["flottant-aleatoire", "random-float"], "Génération aléatoire", "flottant-aleatoire \"Résultat\"", "Nombre décimal dans [0, 1[ sur 53 bits (random.random).", (c) => runRandomCommand(c, "float")),
  def("rnd-bits", ["bits-aleatoires", "random-bits"], "Génération aléatoire", "bits-aleatoires \"Résultat\" nombre-de-bits", "Entier de k bits aléatoires, de 1 à 8192 bits (random.getrandbits).", (c) => runRandomCommand(c, "bits")),
  def("rnd-bytes", ["octets-aleatoires", "random-bytes"], "Génération aléatoire", "octets-aleatoires \"Résultat\" nombre-d-octets", "Octets aléatoires écrits en hexadécimal, de 0 à 4096 octets (random.randbytes).", (c) => runRandomCommand(c, "bytes")),
  def("rnd-coin", ["pile-ou-face", "coin-flip"], "Génération aléatoire", "pile-ou-face \"Résultat\"", "Écrit « pile » ou « face ».", (c) => runRandomCommand(c, "coin")),
  def("rnd-int", ["entier-aleatoire", "random-int"], "Génération aléatoire", "entier-aleatoire \"Résultat\" minimum maximum", "Entier de minimum à maximum, bornes incluses (random.randint) ; erreur si l'intervalle est vide.", (c) => runRandomCommand(c, "int")),
  def("rnd-range", ["intervalle-aleatoire", "random-range"], "Génération aléatoire", "intervalle-aleatoire \"Résultat\" fin  |  \"Résultat\" début fin [pas]", "Entier pris dans range(début, fin, pas), fin exclue (random.randrange).", (c) => runRandomCommand(c, "range")),
  def("rnd-below", ["entier-sous", "random-below"], "Génération aléatoire", "entier-sous \"Résultat\" borne", "Entier de 0 à borne − 1 (borne ≥ 1).", (c) => runRandomCommand(c, "below")),
  def("rnd-binomial", ["binomiale-aleatoire", "random-binomial"], "Génération aléatoire", "binomiale-aleatoire \"Résultat\" [n] [p]", "Nombre de succès sur n essais de probabilité p (random.binomialvariate ; n = 1 et p = 0,5 par défaut).", (c) => runRandomCommand(c, "binomial")),
  def("rnd-bool", ["booleen-aleatoire", "random-bool"], "Génération aléatoire", "booleen-aleatoire \"Résultat\" [probabilité]", "true avec la probabilité donnée (0 à 1, 0,5 par défaut), sinon false.", (c) => runRandomCommand(c, "bool")),
  def("rnd-uniform", ["reel-aleatoire", "random-uniform"], "Génération aléatoire", "reel-aleatoire \"Résultat\" a b", "Nombre décimal uniforme entre a et b (random.uniform).", (c) => runRandomCommand(c, "uniform")),
  def("rnd-triangular", ["triangulaire-aleatoire", "random-triangular"], "Génération aléatoire", "triangulaire-aleatoire \"Résultat\" [minimum] [maximum] [mode]", "Loi triangulaire (random.triangular ; 0, 1 et milieu par défaut).", (c) => runRandomCommand(c, "triangular")),
  def("rnd-gauss", ["gauss-aleatoire", "random-gauss"], "Génération aléatoire", "gauss-aleatoire \"Résultat\" [mu] [sigma]", "Loi normale, méthode de Box-Muller (random.gauss ; mu = 0, sigma = 1 par défaut).", (c) => runRandomCommand(c, "gauss")),
  def("rnd-normal", ["normale-aleatoire", "random-normalvariate"], "Génération aléatoire", "normale-aleatoire \"Résultat\" [mu] [sigma]", "Loi normale, méthode de Kinderman-Monahan (random.normalvariate).", (c) => runRandomCommand(c, "normal")),
  def("rnd-lognormal", ["lognormale-aleatoire", "random-lognormvariate"], "Génération aléatoire", "lognormale-aleatoire \"Résultat\" mu sigma", "Loi log-normale (random.lognormvariate).", (c) => runRandomCommand(c, "lognormal")),
  def("rnd-expo", ["exponentielle-aleatoire", "random-expovariate"], "Génération aléatoire", "exponentielle-aleatoire \"Résultat\" [lambda]", "Loi exponentielle de taux lambda, non nul (random.expovariate ; 1 par défaut).", (c) => runRandomCommand(c, "expo")),
  def("rnd-gamma", ["gamma-aleatoire", "random-gammavariate"], "Génération aléatoire", "gamma-aleatoire \"Résultat\" alpha beta", "Loi gamma, alpha et beta > 0 (random.gammavariate).", (c) => runRandomCommand(c, "gamma")),
  def("rnd-beta", ["beta-aleatoire", "random-betavariate"], "Génération aléatoire", "beta-aleatoire \"Résultat\" alpha beta", "Loi bêta sur [0, 1], alpha et beta > 0 (random.betavariate).", (c) => runRandomCommand(c, "beta")),
  def("rnd-pareto", ["pareto-aleatoire", "random-paretovariate"], "Génération aléatoire", "pareto-aleatoire \"Résultat\" alpha", "Loi de Pareto (random.paretovariate).", (c) => runRandomCommand(c, "pareto")),
  def("rnd-weibull", ["weibull-aleatoire", "random-weibullvariate"], "Génération aléatoire", "weibull-aleatoire \"Résultat\" alpha beta", "Loi de Weibull : échelle alpha, forme beta (random.weibullvariate).", (c) => runRandomCommand(c, "weibull")),
  def("rnd-vonmises", ["vonmises-aleatoire", "random-vonmisesvariate"], "Génération aléatoire", "vonmises-aleatoire \"Résultat\" mu kappa", "Loi de von Mises, angle en radians entre 0 et 2π (random.vonmisesvariate).", (c) => runRandomCommand(c, "vonmises")),
  def("rnd-choice", ["choix-aleatoire", "random-choice"], "Génération aléatoire", "choix-aleatoire \"Résultat\" \"a, b, c\"", "Un élément pris au hasard dans la liste (random.choice).", (c) => runRandomCommand(c, "choice")),
  def("rnd-choices", ["choix-multiples-aleatoires", "random-choices"], "Génération aléatoire", "choix-multiples-aleatoires \"Résultat\" \"a, b, c\" k [\"poids\"]", "k éléments tirés avec remise, poids facultatifs séparés par des virgules (random.choices).", (c) => runRandomCommand(c, "choices")),
  def("rnd-sample", ["echantillon-aleatoire", "random-sample"], "Génération aléatoire", "echantillon-aleatoire \"Résultat\" \"a, b, c\" k", "k éléments distincts tirés sans remise (random.sample).", (c) => runRandomCommand(c, "sample")),
  def("rnd-shuffle", ["melanger-aleatoire", "random-shuffle"], "Génération aléatoire", "melanger-aleatoire \"Liste\"", "Mélange la liste en place avec la graine courante (random.shuffle) ; contrairement à liste-melanger, le résultat est reproductible.", (c) => runRandomCommand(c, "shuffle")),
  def("rnd-sample-range", ["echantillon-intervalle", "random-sample-range"], "Génération aléatoire", "echantillon-intervalle \"Résultat\" début fin k", "k entiers distincts de début à fin (bornes incluses), dans l'ordre du tirage.", (c) => runRandomCommand(c, "sampleRange")),
  def("rnd-permutation", ["permutation-aleatoire", "random-permutation"], "Génération aléatoire", "permutation-aleatoire \"Résultat\" n", "Les entiers de 1 à n dans un ordre aléatoire (n ≤ 10 000).", (c) => runRandomCommand(c, "permutation")),
  def("rnd-draw", ["tirer-element", "draw-item"], "Génération aléatoire", "tirer-element \"Liste\" \"Résultat\"", "Retire un élément au hasard de la liste et l'écrit dans le résultat (tirage sans remise, ex. tombola).", (c) => runRandomCommand(c, "draw")),
  def("rnd-shuffle-text", ["melanger-texte", "shuffle-text"], "Génération aléatoire", "melanger-texte \"Cible\"", "Mélange les caractères du texte.", (c) => runRandomCommand(c, "shuffleText")),
  def("rnd-int-list", ["liste-entiers-aleatoires", "random-int-list"], "Génération aléatoire", "liste-entiers-aleatoires \"Résultat\" n minimum maximum", "Liste de n entiers tirés avec remise entre minimum et maximum.", (c) => runRandomCommand(c, "intList")),
  def("rnd-die", ["lancer-de", "roll-die"], "Génération aléatoire", "lancer-de \"Résultat\" [faces]", "Lance un dé (6 faces par défaut).", (c) => runRandomCommand(c, "die")),
  def("rnd-dice", ["lancer-des", "roll-dice"], "Génération aléatoire", "lancer-des \"Résultat\" \"2d6+3\"", "Lance des dés en notation NdF±M et écrit le total (1 à 100 dés).", (c) => runRandomCommand(c, "dice")),
  def("rnd-card", ["tirer-carte", "draw-card"], "Génération aléatoire", "tirer-carte \"Résultat\"", "Tire une carte d'un jeu de 52 cartes (ex. « Dame de cœur »).", (c) => runRandomCommand(c, "card")),
  def("rnd-lottery", ["tirage-loto", "lottery-draw"], "Génération aléatoire", "tirage-loto \"Résultat\" k maximum", "k numéros distincts de 1 à maximum, triés (ex. 6 parmi 49).", (c) => runRandomCommand(c, "lottery")),
  def("rnd-weighted", ["choix-pondere", "weighted-choice"], "Génération aléatoire", "choix-pondere \"Résultat\" \"a, b, c\" \"1, 2, 7\"", "Un élément choisi selon des poids (un poids par élément).", (c) => runRandomCommand(c, "weighted")),
  def("rnd-letters", ["lettres-aleatoires", "random-letters"], "Génération aléatoire", "lettres-aleatoires \"Résultat\" n [minuscules|majuscules|mixtes]", "Suite de n lettres sans accent.", (c) => runRandomCommand(c, "letters")),
  def("rnd-digits", ["chiffres-aleatoires", "random-digits"], "Génération aléatoire", "chiffres-aleatoires \"Résultat\" n", "Suite de n chiffres, zéros initiaux conservés.", (c) => runRandomCommand(c, "digits")),
  def("rnd-string", ["chaine-aleatoire", "random-string"], "Génération aléatoire", "chaine-aleatoire \"Résultat\" n [\"alphabet\"]", "Texte de n caractères tirés dans l'alphabet donné (lettres et chiffres par défaut).", (c) => runRandomCommand(c, "string")),
  def("rnd-hex", ["hexa-aleatoire", "random-hex"], "Génération aléatoire", "hexa-aleatoire \"Résultat\" n", "Suite de n chiffres hexadécimaux.", (c) => runRandomCommand(c, "hex")),
  def("rnd-name", ["nom-aleatoire", "random-name"], "Génération aléatoire", "nom-aleatoire \"Résultat\"", "Prénom et nom fictifs, pour des données de démonstration.", (c) => runRandomCommand(c, "name")),
  def("rnd-uuid", ["uuid-reproductible", "seeded-uuid"], "Génération aléatoire", "uuid-reproductible \"Résultat\"", "UUID v4 tiré avec la graine courante (reproductible ; pour un identifiant imprévisible, utiliser generer-identifiant).", (c) => runRandomCommand(c, "uuid")),
  def("rnd-color", ["couleur-aleatoire", "random-color"], "Génération aléatoire", "couleur-aleatoire \"Résultat\"", "Couleur hexadécimale #rrggbb.", (c) => runRandomCommand(c, "color")),
  def("rnd-ip", ["ip-aleatoire", "random-ipv4"], "Génération aléatoire", "ip-aleatoire \"Résultat\"", "Adresse IPv4 d'allure publique (réseaux privés, loopback et multicast exclus), pour des données de test.", (c) => runRandomCommand(c, "ip")),
  def("rnd-date", ["date-aleatoire", "random-date"], "Génération aléatoire", "date-aleatoire \"Résultat\" \"début\" \"fin\"", "Date entre deux dates incluses (AAAA-MM-JJ).", (c) => runRandomCommand(c, "date")),
  def("rnd-time", ["heure-aleatoire", "random-time"], "Génération aléatoire", "heure-aleatoire \"Résultat\" [\"HH:mm\" \"HH:mm\"]", "Heure HH:mm, éventuellement entre deux heures données (toute la journée par défaut).", (c) => runRandomCommand(c, "time")),
  def("rnd-secure-int", ["entier-securise", "secure-int"], "Génération aléatoire", "entier-securise \"Résultat\" minimum maximum", "Entier tiré avec le générateur cryptographique du système : non reproductible, insensible à la graine.", (c) => runRandomCommand(c, "secureInt")),
  def("rnd-token", ["jeton-aleatoire", "secure-token"], "Génération aléatoire", "jeton-aleatoire \"Résultat\" [octets]", "Jeton hexadécimal cryptographique (16 octets par défaut), non reproductible.", (c) => runRandomCommand(c, "token")),
  def("rnd-password", ["mot-de-passe-aleatoire", "random-password"], "Génération aléatoire", "mot-de-passe-aleatoire \"Résultat\" [longueur]", "Mot de passe cryptographique de 8 à 128 caractères (16 par défaut) avec minuscule, majuscule, chiffre et symbole.", (c) => runRandomCommand(c, "password")),

  // ── v0.7.296 : 37 commandes « Chemins » (golib : clone de pathlib / os.path de Python, voir path-engine.ts) ──
  def("pth-name", ["chemin-element", "pathlib-name"], "Chemins", "chemin-element \"Résultat\" \"Chemin\"", "Dernier élément du chemin (Path.name) : « c.txt » pour a/b/c.txt ; vide pour « / » ou « C:\\ ».", (c) => runPathCommand(c, "name")),
  def("pth-stem", ["chemin-radical", "pathlib-stem"], "Chemins", "chemin-radical \"Résultat\" \"Chemin\"", "Nom sans son dernier suffixe (Path.stem) : « archive.tar » pour archive.tar.gz.", (c) => runPathCommand(c, "stem")),
  def("pth-suffix", ["chemin-suffixe", "pathlib-suffix"], "Chemins", "chemin-suffixe \"Résultat\" \"Chemin\"", "Dernier suffixe avec son point (Path.suffix) : « .gz » pour archive.tar.gz ; vide pour .bashrc ou « a. ».", (c) => runPathCommand(c, "suffix")),
  def("pth-suffixes", ["chemin-suffixes", "pathlib-suffixes"], "Chemins", "chemin-suffixes \"Résultat\" \"Chemin\"", "Tous les suffixes, séparés par des virgules (Path.suffixes) : « .tar, .gz ».", (c) => runPathCommand(c, "suffixes")),
  def("pth-parent", ["chemin-parent", "pathlib-parent"], "Chemins", "chemin-parent \"Résultat\" \"Chemin\"", "Chemin du dossier parent (Path.parent) : a/b pour a/b/c ; « . » pour un nom seul ; la racine reste la racine.", (c) => runPathCommand(c, "parent")),
  def("pth-parents", ["chemin-parents", "pathlib-parents"], "Chemins", "chemin-parents \"Résultat\" \"Chemin\"", "Tous les ancêtres, du plus proche au plus lointain, séparés par des virgules (Path.parents).", (c) => runPathCommand(c, "parents")),
  def("pth-parts", ["chemin-parties", "pathlib-parts"], "Chemins", "chemin-parties \"Résultat\" \"Chemin\"", "Parties du chemin séparées par des virgules (Path.parts) ; l'ancre (« / » ou « C:\\ ») vient en premier.", (c) => runPathCommand(c, "parts")),
  def("pth-drive", ["chemin-lecteur", "pathlib-drive"], "Chemins", "chemin-lecteur \"Résultat\" \"Chemin\"", "Lecteur Windows (« C: » ou \\\\serveur\\partage) ; vide pour un chemin POSIX.", (c) => runPathCommand(c, "drive")),
  def("pth-root", ["chemin-racine", "pathlib-root"], "Chemins", "chemin-racine \"Résultat\" \"Chemin\"", "Racine du chemin (« / » ou \\) ; vide pour un chemin relatif.", (c) => runPathCommand(c, "root")),
  def("pth-anchor", ["chemin-ancre", "pathlib-anchor"], "Chemins", "chemin-ancre \"Résultat\" \"Chemin\"", "Lecteur et racine ensemble (Path.anchor) : « C:\\ », « / ».", (c) => runPathCommand(c, "anchor")),
  def("pth-isabsolute", ["chemin-est-absolu", "pathlib-is-absolute"], "Chemins", "chemin-est-absolu \"Résultat\" \"Chemin\"", "true si le chemin est absolu (Path.is_absolute) ; sous Windows, le lecteur ET la racine sont requis.", (c) => runPathCommand(c, "isAbsolute")),
  def("pth-isreserved", ["chemin-est-reserve", "pathlib-is-reserved"], "Chemins", "chemin-est-reserve \"Résultat\" \"Chemin\"", "true si le dernier élément est un nom réservé de Windows (NUL, CON, COM1, LPT1…) ; toujours false en POSIX.", (c) => runPathCommand(c, "isReserved")),
  def("pth-asposix", ["chemin-en-posix", "pathlib-as-posix"], "Chemins", "chemin-en-posix \"Résultat\" \"Chemin\"", "Chemin avec des / (Path.as_posix) : C:\\a\\b devient C:/a/b.", (c) => runPathCommand(c, "asPosix")),
  def("pth-aswindows", ["chemin-en-windows", "pathlib-as-windows"], "Chemins", "chemin-en-windows \"Résultat\" \"Chemin\"", "Chemin au format Windows (str(PureWindowsPath(p))) : a/b devient a\\b.", (c) => runPathCommand(c, "asWindows")),
  def("pth-asuri", ["chemin-uri", "pathlib-as-uri"], "Chemins", "chemin-uri \"Résultat\" \"Chemin\"", "Adresse file:// d'un chemin absolu, caractères spéciaux encodés en UTF-8 (Path.as_uri).", (c) => runPathCommand(c, "asUri")),
  def("pth-depth", ["chemin-profondeur", "pathlib-depth"], "Chemins", "chemin-profondeur \"Résultat\" \"Chemin\"", "Nombre d'éléments du chemin sans l'ancre (a/b/c donne 3).", (c) => runPathCommand(c, "depth")),
  def("pth-part", ["chemin-partie", "pathlib-part"], "Chemins", "chemin-partie \"Résultat\" \"Chemin\" position", "Une partie du chemin : 1 = la première (l'ancre s'il y en a une), -1 = la dernière (Path.parts[i]).", (c) => runPathCommand(c, "part")),
  def("pth-joinpath", ["chemin-assembler", "pathlib-joinpath"], "Chemins", "chemin-assembler \"Résultat\" \"a\" \"b\" [\"c\" …]", "Assemble des morceaux (Path.joinpath, opérateur /) : un morceau absolu remplace ce qui précède ; séparateurs réduits.", (c) => runPathCommand(c, "joinpath")),
  def("pth-withname", ["chemin-avec-nom", "pathlib-with-name"], "Chemins", "chemin-avec-nom \"Résultat\" \"Chemin\" \"nouveau.ext\"", "Remplace le dernier élément (Path.with_name) ; erreur si le chemin n'a pas de nom ou si le nom contient un séparateur.", (c) => runPathCommand(c, "withName")),
  def("pth-withstem", ["chemin-avec-radical", "pathlib-with-stem"], "Chemins", "chemin-avec-radical \"Résultat\" \"Chemin\" \"radical\"", "Remplace le nom sans suffixe et garde l'extension (Path.with_stem).", (c) => runPathCommand(c, "withStem")),
  def("pth-withsuffix", ["chemin-avec-suffixe", "pathlib-with-suffix"], "Chemins", "chemin-avec-suffixe \"Résultat\" \"Chemin\" \".ext\"", "Remplace (ou ajoute) le suffixe (Path.with_suffix) ; un texte vide le retire ; il doit commencer par un point.", (c) => runPathCommand(c, "withSuffix")),
  def("pth-relativeto", ["chemin-relatif-a", "pathlib-relative-to"], "Chemins", "chemin-relatif-a \"Résultat\" \"Chemin\" \"Base\" [remonter]", "Chemin relatif à Base (Path.relative_to) ; erreur s'il n'est pas dessous, sauf avec « remonter » (walk_up) qui produit des « .. ».", (c) => runPathCommand(c, "relativeTo")),
  def("pth-isrelativeto", ["chemin-est-sous", "pathlib-is-relative-to"], "Chemins", "chemin-est-sous \"Résultat\" \"Chemin\" \"Base\"", "true si le chemin est Base ou se trouve dessous (Path.is_relative_to) ; comparaison lexicale.", (c) => runPathCommand(c, "isRelativeTo")),
  def("pth-match", ["chemin-correspond", "pathlib-match"], "Chemins", "chemin-correspond \"Résultat\" \"Chemin\" \"*.txt\"", "Motif comparé depuis la droite (Path.match) : * ? [abc] [!abc] ; un motif absolu doit couvrir tout le chemin. Insensible à la casse sous Windows.", (c) => runPathCommand(c, "match")),
  def("pth-fullmatch", ["chemin-correspond-tout", "pathlib-full-match"], "Chemins", "chemin-correspond-tout \"Résultat\" \"Chemin\" \"**/*.py\"", "Motif sur le chemin entier (Path.full_match de Python 3.13) ; ** remplace zéro, un ou plusieurs éléments.", (c) => runPathCommand(c, "fullMatch")),
  def("pth-same", ["chemin-egaux", "pathlib-equals"], "Chemins", "chemin-egaux \"Résultat\" \"A\" \"B\"", "true si les deux chemins sont identiques une fois lus comme chemins (séparateurs répétés et « ./ » ignorés ; sans casse sous Windows).", (c) => runPathCommand(c, "same")),
  def("pth-normpath", ["chemin-normaliser", "pathlib-normpath"], "Chemins", "chemin-normaliser \"Résultat\" \"Chemin\"", "Réduit « . », « .. » et les séparateurs répétés (os.path.normpath) : a/b/../c devient a/c. Sans toucher au disque.", (c) => runPathCommand(c, "normpath")),
  def("pth-abspath", ["chemin-absolu", "pathlib-absolute"], "Chemins", "chemin-absolu \"Résultat\" \"Chemin\" [\"Base\"]", "Chemin absolu normalisé (os.path.abspath) ; Base vaut le répertoire courant réglé par chemin-aller (« / » au départ).", (c) => runPathCommand(c, "abspath")),
  def("pth-relpath", ["chemin-relatif-de", "pathlib-relpath"], "Chemins", "chemin-relatif-de \"Résultat\" \"Chemin\" [\"Début\"]", "Chemin relatif depuis Début, avec des « .. » si besoin (os.path.relpath) ; Début vaut le répertoire courant.", (c) => runPathCommand(c, "relpath")),
  def("pth-commonpath", ["chemin-commun", "pathlib-commonpath"], "Chemins", "chemin-commun \"Résultat\" \"a\" \"b\" [\"c\" …]", "Plus long dossier commun (os.path.commonpath) ; erreur si l'on mélange absolus et relatifs, ou des lecteurs différents.", (c) => runPathCommand(c, "commonpath")),
  def("pth-splitext", ["chemin-scinder-ext", "pathlib-splitext"], "Chemins", "chemin-scinder-ext \"$racine\" \"$extension\" \"Chemin\"", "Sépare l'extension (os.path.splitext) : a/b.tar.gz donne a/b.tar et .gz ; .bashrc n'a pas d'extension.", (c) => runPathCommand(c, "splitext")),
  def("pth-split", ["chemin-scinder", "pathlib-split"], "Chemins", "chemin-scinder \"$tete\" \"$queue\" \"Chemin\"", "Sépare en dossier et dernier élément (os.path.split) ; la queue est vide si le chemin finit par un séparateur.", (c) => runPathCommand(c, "split")),
  def("pth-basename", ["chemin-queue", "pathlib-basename"], "Chemins", "chemin-queue \"Résultat\" \"Chemin\"", "Dernier élément (os.path.basename) ; vide si le chemin finit par un séparateur (contrairement à chemin-element).", (c) => runPathCommand(c, "basename")),
  def("pth-dirname", ["chemin-tete", "pathlib-dirname"], "Chemins", "chemin-tete \"Résultat\" \"Chemin\"", "Tout sauf le dernier élément (os.path.dirname) ; contrairement à chemin-parent, ne produit jamais « . ».", (c) => runPathCommand(c, "dirname")),
  def("pth-style", ["chemin-style", "pathlib-style"], "Chemins", "chemin-style auto/posix/windows", "Choisit la lecture des chemins : auto (par défaut) reconnaît Windows à un lecteur, un chemin UNC ou des \\ sans /, sinon POSIX.", (c) => runPathCommand(c, "style")),
  def("pth-cwd", ["chemin-courant", "pathlib-cwd"], "Chemins", "chemin-courant \"Résultat\"", "Répertoire courant virtuel utilisé par chemin-absolu et chemin-relatif-de (« / » au départ ; Path.cwd).", (c) => runPathCommand(c, "cwd")),
  def("pth-chdir", ["chemin-aller", "pathlib-chdir"], "Chemins", "chemin-aller \"Chemin\"", "Change le répertoire courant virtuel (os.chdir sans disque) : un chemin relatif s'ajoute à l'ancien ; le résultat est normalisé.", (c) => runPathCommand(c, "chdir")),

  // ── numLib 1.0.0 : commandes « Tableaux numériques » (équivalent de NumPy, voir numlib-commands.ts) ──
  ...NUMLIB_COMMANDS,
  ...SQL_COMMANDS,
  // ── v0.7.297 : 31 commandes « Matrices & vecteurs » (calcul matriciel et vectoriel, voir matrix-engine.ts) ──
  def("mx-identity", ["matrice-identite", "matrix-identity"], "Matrices & vecteurs", "matrice-identite \"Résultat\" n", "Matrice identité n × n (1 sur la diagonale, 0 ailleurs). Une matrice s'écrit « 1, 2; 3, 4 » : valeurs séparées par des virgules, lignes par des points-virgules.", (c) => runMatrixCommand(c, "identity")),
  def("mx-zeros", ["matrice-nulle", "matrix-zeros"], "Matrices & vecteurs", "matrice-nulle \"Résultat\" lignes colonnes [valeur]", "Matrice de lignes × colonnes remplie de zéros (ou de la valeur donnée), au plus 200 × 200.", (c) => runMatrixCommand(c, "zeros")),
  def("mx-diag", ["matrice-diagonale", "matrix-diagonal"], "Matrices & vecteurs", "matrice-diagonale \"Résultat\" \"1, 2, 3\"", "Matrice carrée dont la diagonale est le vecteur donné.", (c) => runMatrixCommand(c, "diag")),
  def("mx-size", ["matrice-dimensions", "matrix-size"], "Matrices & vecteurs", "matrice-dimensions \"Résultat\" \"Matrice\"", "Dimensions au format « lignesxcolonnes » (ex. 2x3).", (c) => runMatrixCommand(c, "size")),
  def("mx-transpose", ["matrice-transposee", "matrix-transpose"], "Matrices & vecteurs", "matrice-transposee \"Résultat\" \"Matrice\"", "Transposée : les lignes deviennent des colonnes.", (c) => runMatrixCommand(c, "transpose")),
  def("mx-add", ["matrice-somme", "matrix-add"], "Matrices & vecteurs", "matrice-somme \"Résultat\" \"A\" \"B\"", "Somme de deux matrices de mêmes dimensions.", (c) => runMatrixCommand(c, "add")),
  def("mx-sub", ["matrice-difference", "matrix-subtract"], "Matrices & vecteurs", "matrice-difference \"Résultat\" \"A\" \"B\"", "Différence A − B de deux matrices de mêmes dimensions.", (c) => runMatrixCommand(c, "sub")),
  def("mx-mul", ["matrice-produit", "matrix-multiply"], "Matrices & vecteurs", "matrice-produit \"Résultat\" \"A\" \"B\"", "Produit matriciel A × B (colonnes de A = lignes de B). Un vecteur colonne « 1; 2 » s'utilise comme une matrice.", (c) => runMatrixCommand(c, "mul")),
  def("mx-scale", ["matrice-echelle", "matrix-scale"], "Matrices & vecteurs", "matrice-echelle \"Résultat\" \"Matrice\" facteur", "Multiplie chaque valeur de la matrice par le facteur.", (c) => runMatrixCommand(c, "scale")),
  def("mx-pow", ["matrice-puissance", "matrix-power"], "Matrices & vecteurs", "matrice-puissance \"Résultat\" \"Matrice\" n", "Puissance entière d'une matrice carrée (de −1024 à 1024 ; négatif = puissance de l'inverse ; 0 = identité).", (c) => runMatrixCommand(c, "pow")),
  def("mx-det", ["matrice-determinant", "matrix-determinant"], "Matrices & vecteurs", "matrice-determinant \"Résultat\" \"Matrice\"", "Déterminant d'une matrice carrée (élimination de Gauss à pivot partiel).", (c) => runMatrixCommand(c, "det")),
  def("mx-inv", ["matrice-inverse", "matrix-inverse"], "Matrices & vecteurs", "matrice-inverse \"Résultat\" \"Matrice\"", "Inverse d'une matrice carrée ; erreur si elle n'est pas inversible.", (c) => runMatrixCommand(c, "inv")),
  def("mx-trace", ["matrice-trace", "matrix-trace"], "Matrices & vecteurs", "matrice-trace \"Résultat\" \"Matrice\"", "Trace : somme de la diagonale d'une matrice carrée.", (c) => runMatrixCommand(c, "trace")),
  def("mx-rank", ["matrice-rang", "matrix-rank"], "Matrices & vecteurs", "matrice-rang \"Résultat\" \"Matrice\"", "Rang : nombre de lignes linéairement indépendantes.", (c) => runMatrixCommand(c, "rank")),
  def("mx-rref", ["matrice-echelonnee", "matrix-rref"], "Matrices & vecteurs", "matrice-echelonnee \"Résultat\" \"Matrice\"", "Forme échelonnée réduite (Gauss-Jordan) : pivots égaux à 1, zéros au-dessus et en dessous.", (c) => runMatrixCommand(c, "rref")),
  def("mx-solve", ["matrice-resoudre", "matrix-solve"], "Matrices & vecteurs", "matrice-resoudre \"Résultat\" \"A\" \"B\"", "Résout le système A·x = B (A carrée, B un vecteur) et écrit x ; erreur si la solution n'est pas unique.", (c) => runMatrixCommand(c, "solve")),
  def("mx-row", ["matrice-ligne", "matrix-row"], "Matrices & vecteurs", "matrice-ligne \"Résultat\" \"Matrice\" numéro", "Une ligne de la matrice (la première porte le numéro 1).", (c) => runMatrixCommand(c, "row")),
  def("mx-col", ["matrice-colonne", "matrix-column"], "Matrices & vecteurs", "matrice-colonne \"Résultat\" \"Matrice\" numéro", "Une colonne de la matrice, écrite comme un vecteur (la première porte le numéro 1).", (c) => runMatrixCommand(c, "col")),
  def("mx-get", ["matrice-element", "matrix-get"], "Matrices & vecteurs", "matrice-element \"Résultat\" \"Matrice\" ligne colonne", "Valeur située à la ligne et à la colonne indiquées (numérotées à partir de 1).", (c) => runMatrixCommand(c, "get")),
  def("mx-set", ["matrice-definir-element", "matrix-set"], "Matrices & vecteurs", "matrice-definir-element \"Matrice\" ligne colonne valeur", "Remplace une valeur de la matrice contenue dans la cible (composant ou variable), en place.", (c) => runMatrixCommand(c, "set")),
  def("mx-is", ["matrice-est", "matrix-is"], "Matrices & vecteurs", "matrice-est \"Résultat\" \"Matrice\" carree|symetrique|diagonale|identite|orthogonale|inversible|nulle", "Écrit true ou false selon que la matrice possède la propriété demandée (tolérance 1e-9).", (c) => runMatrixCommand(c, "is")),
  def("vec-add", ["vecteur-somme", "vector-add"], "Matrices & vecteurs", "vecteur-somme \"Résultat\" \"u\" \"v\"", "Somme de deux vecteurs de même taille. Un vecteur s'écrit « 1, 2, 3 ».", (c) => runMatrixCommand(c, "vadd")),
  def("vec-sub", ["vecteur-difference", "vector-subtract"], "Matrices & vecteurs", "vecteur-difference \"Résultat\" \"u\" \"v\"", "Différence u − v de deux vecteurs de même taille.", (c) => runMatrixCommand(c, "vsub")),
  def("vec-scale", ["vecteur-echelle", "vector-scale"], "Matrices & vecteurs", "vecteur-echelle \"Résultat\" \"u\" facteur", "Multiplie chaque composante du vecteur par le facteur.", (c) => runMatrixCommand(c, "vscale")),
  def("vec-dot", ["vecteur-produit-scalaire", "vector-dot"], "Matrices & vecteurs", "vecteur-produit-scalaire \"Résultat\" \"u\" \"v\"", "Produit scalaire u · v (vecteurs de même taille).", (c) => runMatrixCommand(c, "dot")),
  def("vec-cross", ["vecteur-produit-vectoriel", "vector-cross"], "Matrices & vecteurs", "vecteur-produit-vectoriel \"Résultat\" \"u\" \"v\"", "Produit vectoriel u × v de deux vecteurs à 3 composantes.", (c) => runMatrixCommand(c, "cross")),
  def("vec-norm", ["vecteur-norme", "vector-norm"], "Matrices & vecteurs", "vecteur-norme \"Résultat\" \"u\" [p|inf]", "Norme du vecteur : euclidienne par défaut (p = 2), p = 1 pour la somme des valeurs absolues, « inf » pour la plus grande.", (c) => runMatrixCommand(c, "norm")),
  def("vec-normalize", ["vecteur-normaliser", "vector-normalize"], "Matrices & vecteurs", "vecteur-normaliser \"Résultat\" \"u\"", "Vecteur de même direction et de norme 1 ; erreur pour le vecteur nul.", (c) => runMatrixCommand(c, "normalize")),
  def("vec-angle", ["vecteur-angle", "vector-angle"], "Matrices & vecteurs", "vecteur-angle \"Résultat\" \"u\" \"v\" [degres|radians]", "Angle entre deux vecteurs non nuls, de 0 à 180° (degrés par défaut).", (c) => runMatrixCommand(c, "angle")),
  def("vec-project", ["vecteur-projection", "vector-project"], "Matrices & vecteurs", "vecteur-projection \"Résultat\" \"u\" \"v\"", "Projection orthogonale de u sur v ; erreur si v est nul.", (c) => runMatrixCommand(c, "project")),
  def("vec-distance", ["vecteur-distance", "vector-distance"], "Matrices & vecteurs", "vecteur-distance \"Résultat\" \"u\" \"v\"", "Distance euclidienne entre deux points donnés par leurs coordonnées.", (c) => runMatrixCommand(c, "distance")),
  // ── v0.7.298 : 20 commandes « Audio » (parole, tons, mélodies, lecture de sons ; voir audio-engine.ts). `dire` et `bip` y sont regroupés. ──
  def("aud-speak", ["dire", "speak"], "Audio", "dire \"Texte\" [\"fr-FR\"] [vitesse]", "Lit le texte à voix haute (synthèse vocale), dans la langue et à la vitesse indiquées (0,25 à 4 ; 1 par défaut). Sans son de l'hôte, agit sur le classeur Excel importé (VBA : Application.Speech.Speak).", (c) => runAudioCommand(c, "speak")),
  def("aud-speak-stop", ["dire-arreter", "speak-stop"], "Audio", "dire-arreter", "Interrompt la lecture vocale en cours et vide la file d'attente.", (c) => runAudioCommand(c, "speakStop")),
  def("aud-speaking", ["dire-en-cours", "speaking"], "Audio", "dire-en-cours \"Résultat\"", "true si une lecture vocale est en cours, sinon false.", (c) => runAudioCommand(c, "speaking")),
  def("aud-voices", ["voix-liste", "voice-list"], "Audio", "voix-liste \"Résultat\"", "Liste les voix de synthèse disponibles, séparées par des virgules.", (c) => runAudioCommand(c, "voices")),
  def("aud-voice", ["voix-choisir", "voice-set"], "Audio", "voix-choisir \"nom\"", "Choisit la voix de dire : un nom (ou un morceau de nom) de voix-liste. Texte vide : voix par défaut.", (c) => runAudioCommand(c, "voice")),
  def("aud-volume", ["volume-son", "audio-volume"], "Audio", "volume-son 0 à 100", "Règle le volume général : bip, notes, mélodies, voix et lecteur de sons (comme audio volume).", (c) => runAudioCommand(c, "volume")),
  def("aud-note", ["note-jouer", "note-play"], "Audio", "note-jouer \"La4\" [durée_ms] [sinus|carre|triangle|dent-de-scie]", "Joue une note (La4, do#3, Sib5, C, ou une fréquence en Hz) pendant 10 à 10 000 ms (250 par défaut).", (c) => runAudioCommand(c, "note")),
  def("aud-melody", ["melodie-jouer", "melody-play"], "Audio", "melodie-jouer \"do4:200, re4:200, silence:100, mi4:400\" [forme]", "Joue une suite de notes note:durée (silence:durée pour une pause) : 256 notes et 60 secondes au plus.", (c) => runAudioCommand(c, "melody")),
  def("aud-frequency", ["note-frequence", "note-frequency"], "Audio", "note-frequence \"Résultat\" \"La4\"", "Écrit la fréquence en hertz d'une note : La4 = 440, do4 = 261.6256 (do central, La4 = 440 Hz).", (c) => runAudioCommand(c, "frequency")),
  def("aud-stop-all", ["sons-arreter", "audio-stop-all"], "Audio", "sons-arreter", "Coupe tout : parole, notes, mélodies et sons en lecture.", (c) => runAudioCommand(c, "stopAll")),
  def("aud-play", ["son-jouer", "sound-play"], "Audio", "son-jouer \"adresse ou data:\" [boucle]", "Joue un fichier son (mp3, wav, ogg…) : adresse web, data:, ou composant sélecteur de fichier. Remplace le son en cours ; « boucle » vrai le répète. Partage le lecteur de la commande audio (audio.temps, audio.etat…).", (c) => runAudioCommand(c, "play")),
  def("aud-pause", ["son-pause", "sound-pause"], "Audio", "son-pause", "Met le son en cours en pause (reprise avec son-reprendre).", (c) => runAudioCommand(c, "pause")),
  def("aud-resume", ["son-reprendre", "sound-resume"], "Audio", "son-reprendre", "Reprend le son mis en pause là où il s'était arrêté.", (c) => runAudioCommand(c, "resume")),
  def("aud-stop", ["son-arreter", "sound-stop"], "Audio", "son-arreter", "Arrête le son et revient au début.", (c) => runAudioCommand(c, "stop")),
  def("aud-seek", ["son-aller-a", "sound-seek"], "Audio", "son-aller-a secondes", "Place la lecture à la position indiquée, en secondes.", (c) => runAudioCommand(c, "seek")),
  def("aud-position", ["son-position", "sound-position"], "Audio", "son-position \"Résultat\"", "Position de lecture en secondes, nombre exploitable dans un calcul (audio.temps donne mm:ss).", (c) => runAudioCommand(c, "position")),
  def("aud-duration", ["son-duree", "sound-duration"], "Audio", "son-duree \"Résultat\"", "Durée du son en secondes, nombre exploitable dans un calcul (audio.duree donne mm:ss ; 0 si inconnue).", (c) => runAudioCommand(c, "duration")),
  def("aud-loop", ["son-boucle", "sound-loop"], "Audio", "son-boucle vrai|faux", "Active ou coupe la répétition du son en cours.", (c) => runAudioCommand(c, "loop")),
  def("aud-state", ["son-etat", "sound-state"], "Audio", "son-etat \"Résultat\"", "État de la lecture, comme audio.etat : « En lecture », « En pause », « Arrêté » ou « Aucun fichier ».", (c) => runAudioCommand(c, "state")),
  // ── v0.7.283 : 100 commandes métier supplémentaires ──
  // ── v0.7.294 : 19 commandes « API REST » (moteur EasyAPI : routes, CRUD validé, clés, OpenAPI, serveur Node exportable) ──
  def("rest-create", ["api-creer", "api-create"], "API REST", "api-creer \"Nom\" [\"/prefixe\"] [\"1.0.0\"]", "Commence la définition d'une API REST (efface la précédente et ses données d'essai) ; préfixe /api et version 1.0.0 par défaut.", (c) => runApiCommand(c, "create")),
  def("rest-resource", ["api-ressource", "api-resource"], "API REST", "api-ressource \"produits\" \"nom:texte*, prix:nombre, sku:texte*!\"", "Déclare une ressource et ses 6 routes (liste, lecture, création, remplacement, modification, suppression) avec validation. Types : texte, nombre, entier, booleen, date, email ; * = obligatoire, ! = unique.", (c) => runApiCommand(c, "resource")),
  def("rest-route", ["api-route", "api-add-route"], "API REST", "api-route \"GET\" \"/salut/:nom\" \"Bonjour {nom}\" [statut] [public]", "Ajoute une route personnalisée. La réponse est du JSON si elle commence par { ou [, sinon du texte ; {param}, {query.x}, {body.x}, {method}, {path} et {date} sont remplacés à chaque requête.", (c) => runApiCommand(c, "route")),
  def("rest-base", ["api-serveur", "api-base"], "API REST", "api-serveur [\"https://api.monsite.com\"]", "Désigne un serveur d'API distant : api-appeler envoie alors ses requêtes (HTTP) à ce serveur au lieu d'appeler l'API d'essai du Studio. Sans argument : retour à l'API locale. Le même script sert ainsi à l'essai et à la production.", (c) => runApiCommand(c, "base")),
  def("rest-seed", ["api-donnees", "api-seed"], "API REST", "api-donnees \"produits\" '[{\"nom\":\"Stylo\",\"sku\":\"A1\"}]'", "Insère des enregistrements de démonstration (tableau JSON) dans une ressource, validés comme par POST ; tout ou rien.", (c) => runApiCommand(c, "seed")),
  def("rest-secure", ["api-securiser", "api-secure"], "API REST", "api-securiser [oui|non]", "Exige une clé d'API (en-tête X-API-Key ou Authorization: Bearer) pour toute requête, sauf /health, /openapi.json et les routes « public ».", (c) => runApiCommand(c, "secure")),
  def("rest-key", ["api-cle", "api-key"], "API REST", "api-cle \"nom\" \"lecture|ecriture|admin\" \"Résultat\"", "Crée une clé d'API et écrit son secret (affiché une seule fois ; jamais exporté). lecture = GET, ecriture = + POST/PUT/PATCH/DELETE.", (c) => runApiCommand(c, "key")),
  def("rest-cors", ["api-cors", "api-set-cors"], "API REST", "api-cors \"https://monsite.com, https://app.monsite.com\"", "Autorise des origines navigateur précises (jamais de joker implicite ; « * » doit être écrit). Sans argument : aucune origine.", (c) => runApiCommand(c, "cors")),
  def("rest-limit", ["api-limite", "api-rate-limit"], "API REST", "api-limite 120", "Limite le nombre de requêtes par minute et par client (0 = aucune) ; au-delà : 429 avec Retry-After.", (c) => runApiCommand(c, "limit")),
  def("rest-call", ["api-appeler", "api-call"], "API REST", "api-appeler \"Résultat\" \"GET\" \"/api/produits\" [\"corps JSON\"] [\"cle\"]", "Appelle l'API et écrit le corps de la réponse : sans réseau (même routeur que le serveur exporté) ou, après api-serveur, par HTTP vers ce serveur. Lisez le code HTTP avec api-statut.", (c) => runApiCommand(c, "call")),
  def("rest-status", ["api-statut", "api-status"], "API REST", "api-statut \"Résultat\"", "Écrit le code HTTP de la dernière réponse d'api-appeler (200, 201, 404, 422…).", (c) => runApiCommand(c, "status")),
  def("rest-header", ["api-entete", "api-header"], "API REST", "api-entete \"Résultat\" \"Location\"", "Écrit un en-tête de la dernière réponse d'api-appeler (texte vide s'il est absent).", (c) => runApiCommand(c, "header")),
  def("rest-routes", ["api-routes", "api-list-routes"], "API REST", "api-routes \"Résultat\"", "Liste toutes les routes de l'API (« METHODE /chemin »), séparées par des virgules.", (c) => runApiCommand(c, "routes")),
  def("rest-openapi", ["api-openapi", "api-export-openapi"], "API REST", "api-openapi \"Résultat\"", "Écrit la description OpenAPI 3.1 de l'API (JSON), prête pour Swagger UI, Postman ou la génération de clients.", (c) => runApiCommand(c, "openapi")),
  def("rest-export-server", ["api-exporter-serveur", "api-export-server"], "API REST", "api-exporter-serveur \"Résultat\"", "Écrit le code d'un serveur Node.js autonome (un fichier, aucune dépendance, données en JSON sur disque, clés lues dans EASYAPI_KEYS). Enregistrez-le avec telecharger.", (c) => runApiCommand(c, "exportServer")),
  def("rest-export-spec", ["api-exporter-spec", "api-export-spec"], "API REST", "api-exporter-spec \"Résultat\"", "Écrit la définition de l'API en JSON (sans données ni secrets), pour la sauvegarder ou la partager.", (c) => runApiCommand(c, "exportSpec")),
  def("rest-import-spec", ["api-importer-spec", "api-import-spec"], "API REST", "api-importer-spec \"Source\"", "Recharge une définition produite par api-exporter-spec (les données d'essai repartent à zéro ; les clés sont à recréer).", (c) => runApiCommand(c, "importSpec")),
  def("rest-count", ["api-compter", "api-count"], "API REST", "api-compter \"Résultat\" \"produits\"", "Nombre d'enregistrements d'une ressource dans les données d'essai.", (c) => runApiCommand(c, "count")),
  def("rest-clear", ["api-vider", "api-clear"], "API REST", "api-vider [\"produits\"]", "Vide les données d'essai d'une ressource (ou de toutes), sans toucher à la définition de l'API.", (c) => runApiCommand(c, "clear")),
  // ── v0.7.307 : 32 commandes « Tableau de données » (composant DataTable : colonnes typées, remplissage par code, tri, recherche, filtres, pages, sélection, totaux, export ; voir datatable.ts) ──
  def("dt-columns", ["dt-colonnes", "datatable-columns"], "Tableau de données", "dt-colonnes \"Table\" \"ref:Référence, produit:Produit, prix:>Prix:monnaie:EUR, stock:Stock:nombre, etat:Statut:badge, dispo:Dispo:booleen\"", "Définit les colonnes du tableau : « clé:Libellé:type[:option] » séparées par des virgules (ou un tableau JSON). Types : texte, nombre, monnaie (option : devise ISO, ex. EUR, USD, CDF), pourcentage, date, booleen, badge, progression. « > » devant le libellé aligne à droite. Efface le tri et les filtres.", (c) => runDataTableCommand(c, "columns", { min: 2 })),
  def("dt-fill", ["dt-remplir", "datatable-fill"], "Tableau de données", "dt-remplir \"Table\" '[{\"produit\":\"Stylo\",\"prix\":1.5},{\"produit\":\"Cahier\",\"prix\":3}]'", "Remplace toutes les données par un tableau JSON d'objets (clé = colonne) ou de listes (dans l'ordre des colonnes). Sans colonnes définies, elles sont déduites. Les nombres « 12,5 », dates JJ/MM/AAAA et oui/non sont convertis. Une variable ou un composant contenant le JSON peut remplacer le texte.", (c) => runDataTableCommand(c, "fill", { min: 2, literal: [1] })),
  def("dt-csv", ["dt-importer-csv", "datatable-import-csv"], "Tableau de données", "dt-importer-csv \"Table\" \"Nom;Prix\\nStylo;1,5\" [oui|non]", "Remplace les données par un texte CSV (séparateur « ; » « , » tabulation ou « | » détecté, guillemets acceptés). Sans colonnes définies, la première ligne les nomme et les types sont déduits. Écrire « non » en dernier argument si le texte n'a pas de ligne d'entête.", (c) => runDataTableCommand(c, "csv", { min: 2, literal: [1] })),
  def("dt-add", ["dt-ajouter", "datatable-add"], "Tableau de données", "dt-ajouter \"Table\" valeur1 valeur2 …", "Ajoute une ligne : une valeur par colonne, dans l'ordre (les {Composant} et {$variable} sont remplacés). Identifiant automatique r1, r2… (voir dt-derniere-ligne).", (c) => runDataTableCommand(c, "add", { min: 2 })),
  def("dt-add-object", ["dt-ajouter-objet", "datatable-add-object"], "Tableau de données", "dt-ajouter-objet \"Table\" '{\"id\":\"A1\",\"produit\":\"Stylo\"}' [\"Résultat\"]", "Ajoute une ligne depuis un objet JSON (clé = colonne ; « id » facultatif). Le résultat reçoit l'identifiant de la ligne.", (c) => runDataTableCommand(c, "add-object", { min: 2, result: 2, optionalResult: true, literal: [1] })),
  def("dt-set", ["dt-modifier", "datatable-set"], "Tableau de données", "dt-modifier \"Table\" \"id\" colonne valeur", "Modifie une cellule : ligne par identifiant (« r3 ») ou position (« #3 »), colonne par clé, libellé ou numéro. La valeur est convertie selon le type de la colonne.", (c) => runDataTableCommand(c, "set", { min: 4, col: [2], row: [1] })),
  def("dt-remove", ["dt-supprimer", "datatable-remove"], "Tableau de données", "dt-supprimer \"Table\" \"id\"", "Supprime une ligne (identifiant « r3 » ou position « #3 »).", (c) => runDataTableCommand(c, "remove", { min: 2, row: [1] })),
  def("dt-remove-selected", ["dt-supprimer-selection", "datatable-remove-selected"], "Tableau de données", "dt-supprimer-selection \"Table\" [\"Résultat\"]", "Supprime les lignes sélectionnées ; le résultat reçoit leur nombre.", (c) => runDataTableCommand(c, "remove-selected", { min: 1, result: 1, optionalResult: true })),
  def("dt-clear", ["dt-vider", "datatable-clear"], "Tableau de données", "dt-vider \"Table\"", "Supprime toutes les lignes (les colonnes sont conservées).", (c) => runDataTableCommand(c, "clear", { min: 1 })),
  def("dt-sort", ["dt-trier", "datatable-sort"], "Tableau de données", "dt-trier \"Table\" colonne [croissant|decroissant]", "Trie sur une colonne (croissant par défaut) ; les valeurs vides restent en bas, les nombres et dates se trient par valeur.", (c) => runDataTableCommand(c, "sort", { min: 2, col: [1] })),
  def("dt-sort-clear", ["dt-tri-effacer", "datatable-sort-clear"], "Tableau de données", "dt-tri-effacer \"Table\"", "Retire le tri : retour à l'ordre d'ajout.", (c) => runDataTableCommand(c, "sort-clear", { min: 1 })),
  def("dt-search", ["dt-chercher", "datatable-search"], "Tableau de données", "dt-chercher \"Table\" \"texte\"", "Recherche dans toutes les colonnes visibles, sans tenir compte des accents ni de la casse ; tous les mots doivent être présents. Texte vide : efface la recherche.", (c) => runDataTableCommand(c, "search", { min: 1 })),
  def("dt-filter", ["dt-filtrer", "datatable-filter"], "Tableau de données", "dt-filtrer \"Table\" colonne \"valeur\"", "Filtre une colonne : texte contenu, ou comparaison pour les nombres (« >20 », « <=5 », « !=0 »), ou oui/non pour un booléen. Valeur vide : retire le filtre de la colonne.", (c) => runDataTableCommand(c, "filter", { min: 3, col: [1] })),
  def("dt-filter-clear", ["dt-filtres-effacer", "datatable-filter-clear"], "Tableau de données", "dt-filtres-effacer \"Table\"", "Efface la recherche et tous les filtres.", (c) => runDataTableCommand(c, "filter-clear", { min: 1 })),
  def("dt-page", ["dt-page", "datatable-page"], "Tableau de données", "dt-page \"Table\" numero|suivante|precedente|premiere|derniere", "Change de page (les numéros commencent à 1).", (c) => runDataTableCommand(c, "page", { min: 2 })),
  def("dt-page-info", ["dt-page-info", "datatable-page-info"], "Tableau de données", "dt-page-info \"Table\" \"Résultat\"", "Écrit la page courante et le nombre de pages : « 2/5 ».", (c) => runDataTableCommand(c, "page-info", { min: 2, result: 1 })),
  def("dt-page-size", ["dt-taille-page", "datatable-page-size"], "Tableau de données", "dt-taille-page \"Table\" 25", "Nombre de lignes par page (0 = tout afficher).", (c) => runDataTableCommand(c, "page-size", { min: 2 })),
  def("dt-select", ["dt-selectionner", "datatable-select"], "Tableau de données", "dt-selectionner \"Table\" \"id\"|tout|aucun [vrai|faux]", "Sélectionne (ou désélectionne avec faux) une ligne, toutes les lignes filtrées (« tout ») ou aucune. Demande dt-option \"Table\" selection simple|multiple.", (c) => runDataTableCommand(c, "select", { min: 2, row: [1] })),
  def("dt-selection", ["dt-selection", "datatable-selection"], "Tableau de données", "dt-selection \"Table\" \"Résultat\"", "Écrit les identifiants des lignes sélectionnées, séparés par des virgules (vide si aucune).", (c) => runDataTableCommand(c, "selection", { min: 2, result: 1 })),
  def("dt-selection-value", ["dt-selection-valeur", "datatable-selection-value"], "Tableau de données", "dt-selection-valeur \"Table\" colonne \"Résultat\"", "Écrit la valeur d'une colonne pour la première ligne sélectionnée (vide si aucune) — idéal dans « quand clic » ou « quand changement » du tableau.", (c) => runDataTableCommand(c, "selection-value", { min: 3, result: 2, col: [1] })),
  def("dt-row", ["dt-ligne", "datatable-row"], "Tableau de données", "dt-ligne \"Table\" \"id\" \"Résultat\"", "Écrit une ligne sous forme d'objet JSON { \"id\": …, colonne: valeur }.", (c) => runDataTableCommand(c, "row", { min: 3, result: 2, row: [1] })),
  def("dt-value", ["dt-valeur", "datatable-value"], "Tableau de données", "dt-valeur \"Table\" \"id\" colonne \"Résultat\"", "Écrit la valeur d'une cellule (vide si la cellule est vide).", (c) => runDataTableCommand(c, "value", { min: 4, result: 3, row: [1], col: [2] })),
  def("dt-last-id", ["dt-derniere-ligne", "datatable-last-id"], "Tableau de données", "dt-derniere-ligne \"Table\" \"Résultat\"", "Écrit l'identifiant de la dernière ligne ajoutée ou chargée.", (c) => runDataTableCommand(c, "last-id", { min: 2, result: 1 })),
  def("dt-count", ["dt-compter", "datatable-count"], "Tableau de données", "dt-compter \"Table\" \"Résultat\" [filtre|total|selection]", "Nombre de lignes : visibles après recherche et filtres (par défaut), au total ou sélectionnées.", (c) => runDataTableCommand(c, "count", { min: 2, result: 1 })),
  def("dt-calc", ["dt-calculer", "datatable-calc"], "Tableau de données", "dt-calculer \"Table\" \"Résultat\" colonne somme|moyenne|min|max|compter [total]", "Calcule sur une colonne numérique les lignes visibles (recherche et filtres appliqués) ; « total » prend toutes les lignes. Le résultat est un nombre exploitable dans un calcul.", (c) => runDataTableCommand(c, "calc", { min: 4, result: 1, col: [2] })),
  def("dt-export", ["dt-exporter", "datatable-export"], "Tableau de données", "dt-exporter \"Table\" \"Résultat\" [csv|json] [total]", "Écrit les lignes visibles (ordre de tri, filtres appliqués) en CSV (séparateur « ; ») ou en JSON ; « total » exporte toutes les lignes. Combiner avec fichier-ecrire pour enregistrer.", (c) => runDataTableCommand(c, "export", { min: 2, result: 1 })),
  def("dt-option", ["dt-option", "datatable-option"], "Tableau de données", "dt-option \"Table\" rayures|survol|recherche|entete-fixe|numeros|edition|redimensionnement|densite|selection|message-vide|langue valeur", "Règle l'apparence et le comportement : rayures, survol, recherche, entete-fixe, numeros, edition (cellules modifiables à la souris), redimensionnement (vrai/faux) ; densite (compacte, normale, confortable) ; selection (aucune, simple, multiple) ; message-vide (texte) ; langue (fr-FR, en-US…).", (c) => runDataTableCommand(c, "option", { min: 3 })),
  def("dt-loading", ["dt-chargement", "datatable-loading"], "Tableau de données", "dt-chargement \"Table\" [vrai|faux]", "Affiche (ou retire) des lignes de chargement animées ; le remplissage par dt-remplir les retire aussi.", (c) => runDataTableCommand(c, "loading", { min: 1 })),
  def("dt-footer", ["dt-pied", "datatable-footer"], "Tableau de données", "dt-pied \"Table\" colonne somme|moyenne|min|max|compter|aucun", "Affiche un total sous une colonne (calculé sur les lignes visibles).", (c) => runDataTableCommand(c, "footer", { min: 3, col: [1] })),
  def("dt-column-visible", ["dt-colonne-visible", "datatable-column-visible"], "Tableau de données", "dt-colonne-visible \"Table\" colonne vrai|faux", "Affiche ou masque une colonne (ses données restent dans le tableau et dans les exports de dt-ligne).", (c) => runDataTableCommand(c, "column-visible", { min: 3, col: [1] })),
  def("dt-column-width", ["dt-largeur", "datatable-column-width"], "Tableau de données", "dt-largeur \"Table\" colonne 180|auto", "Fixe la largeur d'une colonne en pixels (48 à 1200) ou la remet en automatique (« auto »). L'utilisateur peut aussi la glisser à la souris si le redimensionnement est actif (dt-option \"Table\" redimensionnement vrai).", (c) => runDataTableCommand(c, "column-width", { min: 3, col: [1] })),
  def("dt-last-edit", ["dt-derniere-modification", "datatable-last-edit"], "Tableau de données", "dt-derniere-modification \"Table\" \"Résultat\" [valeur|avant|ligne|colonne|json]", "Après une modification faite par l'utilisateur (double-clic sur une cellule, case cochée), lit la nouvelle valeur (par défaut), l'ancienne (« avant »), l'identifiant de la ligne, la colonne, ou l'ensemble en JSON. Vide si aucune modification. À utiliser dans « quand changement ».", (c) => runDataTableCommand(c, "last-edit-value", { min: 2, result: 1 })),
  // ── v0.7.309 : 23 commandes « Sélecteur de date » (composant DatePicker : 5 styles, plage, limites, jours désactivés, repères ; voir datepicker.ts) ──
  def("dp-style", ["dp-style", "datepicker-style"], "Sélecteur de date", "dp-style \"Date\" deroulant|calendrier|bande|molette|listes", "Change le style d'affichage : déroulant (champ + calendrier flottant), calendrier intégré, bande de semaine, molettes ou listes jour/mois/année. La date choisie est conservée.", (c) => runDatePickerCommand(c, "style", { min: 2 })),
  def("dp-mode", ["dp-mode", "datepicker-mode"], "Sélecteur de date", "dp-mode \"Date\" simple|plage", "Choisit une date seule ou une plage (début + fin). La plage existe pour les styles déroulant, calendrier et bande.", (c) => runDatePickerCommand(c, "mode", { min: 2 })),
  def("dp-option", ["dp-option", "datepicker-option"], "Sélecteur de date", "dp-option \"Date\" format|langue|premier-jour|semaines|aujourdhui|effacer|raccourcis|lecture-seule|indice|accent|densite|annee-min|annee-max|jours-bande valeur", "Règle l'apparence et le comportement : format (JJ/MM/AAAA, yyyy-MM-dd, d MMMM yyyy, long, iso), langue (fr-FR, en-US), premier-jour (lundi, dimanche…), semaines (numéros ISO), aujourdhui / effacer / raccourcis / lecture-seule (vrai/faux), indice (texte), accent (#2563eb ou bleu), densite (compacte, normale, aérée), annee-min / annee-max (molettes et listes), jours-bande (3 à 14).", (c) => runDatePickerCommand(c, "option", { min: 3 })),
  def("dp-limits", ["dp-limites", "datepicker-limits"], "Sélecteur de date", "dp-limites \"Date\" \"2026-01-01\" \"2026-12-31\"", "Fixe la date minimale et la date maximale (aujourd'hui, demain, +30 acceptés ; \"\" retire une limite). Les jours hors limites ne sont plus choisissables ; une date déjà choisie qui devient indisponible est effacée.", (c) => runDatePickerCommand(c, "limits", { min: 3 })),
  def("dp-weekdays-off", ["dp-jours-desactives", "datepicker-weekdays-off"], "Sélecteur de date", "dp-jours-desactives \"Date\" \"samedi, dimanche\"", "Désactive des jours de la semaine (noms, numéros 0 = dimanche à 6 = samedi, ou weekend). \"aucun\" les réactive tous. Une date déjà choisie qui devient indisponible est effacée.", (c) => runDatePickerCommand(c, "weekdays-off", { min: 2 })),
  def("dp-dates-off", ["dp-dates-desactivees", "datepicker-dates-off"], "Sélecteur de date", "dp-dates-desactivees \"Date\" \"2026-12-25, 2026-12-30..2027-01-02\"", "Désactive des dates précises (séparées par des virgules) ou des périodes « début..fin » (jours fériés, congés). Un texte vide les réactive. Une date déjà choisie qui devient indisponible est effacée.", (c) => runDatePickerCommand(c, "dates-off", { min: 2 })),
  def("dp-mark", ["dp-marquer", "datepicker-mark"], "Sélecteur de date", "dp-marquer \"Date\" \"2026-12-25\" \"Noël\" rouge", "Ajoute un repère coloré (pastille + infobulle) sur une ou plusieurs dates : événements, rendez-vous, échéances. Couleurs : vert, rouge, bleu, orange, violet, gris, jaune, rose ou #rrggbb.", (c) => runDatePickerCommand(c, "mark", { min: 2 })),
  def("dp-marks-clear", ["dp-marques-effacer", "datepicker-marks-clear"], "Sélecteur de date", "dp-marques-effacer \"Date\"", "Retire tous les repères du sélecteur.", (c) => runDatePickerCommand(c, "marks-clear", { min: 1 })),
  def("dp-set", ["dp-definir", "datepicker-set"], "Sélecteur de date", "dp-definir \"Date\" \"25/12/2026\"", "Choisit une date : 2026-12-25, 25/12/2026, « 25 décembre 2026 », aujourd'hui, demain, hier, +7 (jours), +2 semaines… Refuse une date hors limites ou désactivée sans rien modifier. En mode plage, \"début / fin\" règle les deux dates.", (c) => runDatePickerCommand(c, "set", { min: 2 })),
  def("dp-clear", ["dp-effacer", "datepicker-clear"], "Sélecteur de date", "dp-effacer \"Date\"", "Efface la date (ou la plage) choisie.", (c) => runDatePickerCommand(c, "clear", { min: 1 })),
  def("dp-get", ["dp-lire", "datepicker-get"], "Sélecteur de date", "dp-lire \"Date\" \"$d\" [format]", "Écrit la date choisie (vide si aucune) : AAAA-MM-JJ par défaut, « affiche » pour le format du composant, ou un format (JJ/MM/AAAA, d MMMM yyyy, long). En mode plage : « début / fin ».", (c) => runDatePickerCommand(c, "get", { min: 2, result: 1 })),
  def("dp-range-set", ["dp-plage", "datepicker-range"], "Sélecteur de date", "dp-plage \"Date\" \"2026-12-01\" \"2026-12-10\"", "Règle une plage de dates (début et fin ; la fin ne peut pas précéder le début). Le sélecteur doit être en mode plage (dp-mode).", (c) => runDatePickerCommand(c, "range-set", { min: 3 })),
  def("dp-start", ["dp-debut", "datepicker-start"], "Sélecteur de date", "dp-debut \"Date\" \"$d\" [format]", "Écrit la date de début (la date choisie en mode simple).", (c) => runDatePickerCommand(c, "start", { min: 2, result: 1 })),
  def("dp-end", ["dp-fin", "datepicker-end"], "Sélecteur de date", "dp-fin \"Date\" \"$f\" [format]", "Écrit la date de fin (vide tant que la fin n'est pas choisie ; la date choisie en mode simple).", (c) => runDatePickerCommand(c, "end", { min: 2, result: 1 })),
  def("dp-duration", ["dp-duree", "datepicker-duration"], "Sélecteur de date", "dp-duree \"Date\" \"$n\" [jours|nuits|semaines|mois]", "Écrit la durée de la plage : jours (début et fin compris, par défaut), nuits (fin − début), semaines ou mois entiers. 0 si la plage est incomplète.", (c) => runDatePickerCommand(c, "duration", { min: 2, result: 1 })),
  def("dp-today", ["dp-aujourdhui", "datepicker-today"], "Sélecteur de date", "dp-aujourdhui \"Date\"", "Choisit la date du jour (refusée si elle est indisponible).", (c) => runDatePickerCommand(c, "today", { min: 1 })),
  def("dp-shift", ["dp-deplacer", "datepicker-shift"], "Sélecteur de date", "dp-deplacer \"Date\" nombre jour|semaine|mois|annee", "Décale la date (ou toute la plage) de N unités, négatif pour reculer : dp-deplacer \"Date\" 1 mois. Les fins de mois sont bornées (31 janvier + 1 mois = 28 février).", (c) => runDatePickerCommand(c, "shift", { min: 2 })),
  def("dp-goto", ["dp-afficher", "datepicker-goto"], "Sélecteur de date", "dp-afficher \"Date\" \"2027-03-01\"", "Affiche le mois d'une date sans la choisir (le choix reste inchangé).", (c) => runDatePickerCommand(c, "goto", { min: 2 })),
  def("dp-open", ["dp-ouvrir", "datepicker-open"], "Sélecteur de date", "dp-ouvrir \"Date\"", "Ouvre le calendrier du style déroulant.", (c) => runDatePickerCommand(c, "open", { min: 1 })),
  def("dp-close", ["dp-fermer", "datepicker-close"], "Sélecteur de date", "dp-fermer \"Date\"", "Ferme le calendrier du style déroulant.", (c) => runDatePickerCommand(c, "close", { min: 1 })),
  def("dp-filled", ["dp-rempli", "datepicker-filled"], "Sélecteur de date", "dp-rempli \"Date\" \"$ok\"", "Écrit « oui » si une date est choisie, « non » sinon : pratique pour valider un formulaire.", (c) => runDatePickerCommand(c, "filled", { min: 2, result: 1 })),
  def("dp-weekday", ["dp-jour-semaine", "datepicker-weekday"], "Sélecteur de date", "dp-jour-semaine \"Date\" \"$j\" [long|court|numero|iso]", "Écrit le jour de la semaine de la date choisie : vendredi (long), ven. (court), 0 = dimanche à 6 (numero) ou 1 = lundi à 7 (iso).", (c) => runDatePickerCommand(c, "weekday", { min: 2, result: 1 })),
  def("dp-state", ["dp-etat", "datepicker-state"], "Sélecteur de date", "dp-etat \"Date\" \"$e\"", "Écrit l'état : vide, date (mode simple), debut (plage commencée, fin à choisir) ou plage (complète).", (c) => runDatePickerCommand(c, "state", { min: 2, result: 1 })),
  def("security-mask", ["masquer-identifiant", "mask-identifier"], "Sécurité & identité", "masquer-identifiant \"Source\" \"Résultat\"", "Masque une partie d’un identifiant.", (c) => runDomainCommand(c, "mask")),
  def("security-email", ["valider-email-strict", "validate-email-strict"], "Sécurité & identité", "valider-email-strict \"Source\" \"Résultat\"", "Vérifie la structure d’une adresse e-mail.", (c) => runDomainCommand(c, "email")),
  def("security-phone", ["normaliser-telephone", "normalize-phone"], "Sécurité & identité", "normaliser-telephone \"Source\" \"Résultat\"", "Conserve les chiffres et un éventuel + initial.", (c) => runDomainCommand(c, "phone")),
  def("security-password", ["force-mot-de-passe", "password-strength"], "Sécurité & identité", "force-mot-de-passe \"Source\" \"Résultat\"", "Évalue la robustesse indicative d’un mot de passe.", (c) => runDomainCommand(c, "password")),
  def("security-token", ["generer-code", "generate-code"], "Sécurité & identité", "generer-code \"Résultat\" [longueur]", "Génère un code alphanumérique aléatoire.", (c) => runDomainCommand(c, "code")),
  def("security-redact", ["anonymiser-texte", "redact-text"], "Sécurité & identité", "anonymiser-texte \"Source\" \"Résultat\"", "Remplace les séquences numériques longues par des astérisques.", (c) => runDomainCommand(c, "redact")),
  def("security-url", ["valider-url", "validate-url"], "Sécurité & identité", "valider-url \"Source\" \"Résultat\"", "Vérifie une URL HTTP ou HTTPS.", (c) => runDomainCommand(c, "url")),
  def("security-domain", ["extraire-domaine", "extract-domain"], "Sécurité & identité", "extraire-domaine \"Source\" \"Résultat\"", "Extrait le domaine d’une adresse URL ou e-mail.", (c) => runDomainCommand(c, "domain")),
  def("security-uuid", ["generer-identifiant", "generate-uuid"], "Sécurité & identité", "generer-identifiant \"Résultat\"", "Génère un identifiant UUID v4.", (c) => runDomainCommand(c, "uuid")),
  def("security-compare", ["egalite-securisee", "secure-equal"], "Sécurité & identité", "egalite-securisee \"A\" \"B\" \"Résultat\"", "Compare deux chaînes sans arrêt au premier caractère différent.", (c) => runDomainCommand(c, "secureEqual")),
  def("geo-lat", ["valider-latitude", "validate-latitude"], "Géographie & cartographie", "valider-latitude \"Source\" \"Résultat\"", "Vérifie une latitude entre -90 et 90.", (c) => runDomainCommand(c, "latitude")),
  def("geo-lon", ["valider-longitude", "validate-longitude"], "Géographie & cartographie", "valider-longitude \"Source\" \"Résultat\"", "Vérifie une longitude entre -180 et 180.", (c) => runDomainCommand(c, "longitude")),
  def("geo-distance", ["distance-haversine", "haversine-distance"], "Géographie & cartographie", "distance-haversine \"Lat1\" \"Lon1\" \"Lat2\" \"Lon2\" \"Résultat\"", "Calcule une distance approximative en kilomètres.", (c) => runDomainCommand(c, "distance")),
  def("geo-deg-rad", ["degres-en-radians", "degrees-to-radians"], "Géographie & cartographie", "degres-en-radians \"Source\" \"Résultat\"", "Convertit les degrés en radians.", (c) => runDomainCommand(c, "degRad")),
  def("geo-rad-deg", ["radians-en-degres", "radians-to-degrees"], "Géographie & cartographie", "radians-en-degres \"Source\" \"Résultat\"", "Convertit les radians en degrés.", (c) => runDomainCommand(c, "radDeg")),
  def("geo-direction", ["direction-cardinale", "cardinal-direction"], "Géographie & cartographie", "direction-cardinale \"Azimut\" \"Résultat\"", "Convertit un azimut en direction cardinale.", (c) => runDomainCommand(c, "direction")),
  def("geo-dms", ["formater-coordonnees", "format-coordinates"], "Géographie & cartographie", "formater-coordonnees \"Latitude\" \"Longitude\" \"Résultat\"", "Formate une paire de coordonnées.", (c) => runDomainCommand(c, "coordinates")),
  def("geo-geohash", ["quadrant-coordonnees", "coordinate-quadrant"], "Géographie & cartographie", "quadrant-coordonnees \"Latitude\" \"Longitude\" \"Résultat\"", "Indique les hémisphères Nord/Sud et Est/Ouest.", (c) => runDomainCommand(c, "quadrant")),
  def("geo-area", ["aire-rectangle", "rectangle-area"], "Géographie & cartographie", "aire-rectangle \"Largeur\" \"Hauteur\" \"Résultat\"", "Calcule l’aire d’un rectangle.", (c) => runDomainCommand(c, "area")),
  def("geo-perimeter", ["perimetre-rectangle", "rectangle-perimeter"], "Géographie & cartographie", "perimetre-rectangle \"Largeur\" \"Hauteur\" \"Résultat\"", "Calcule le périmètre d’un rectangle.", (c) => runDomainCommand(c, "perimeter")),
  def("health-bmi", ["indice-masse-corporelle", "body-mass-index"], "Santé & laboratoire", "indice-masse-corporelle \"PoidsKg\" \"TailleM\" \"Résultat\"", "Calcule l’IMC sans produire de diagnostic.", (c) => runDomainCommand(c, "bmi")),
  def("health-bsa", ["surface-corporelle", "body-surface-area"], "Santé & laboratoire", "surface-corporelle \"PoidsKg\" \"TailleCm\" \"Résultat\"", "Estime la surface corporelle avec Mosteller.", (c) => runDomainCommand(c, "bsa")),
  def("health-temp", ["temperature-fahrenheit", "convert-celsius-fahrenheit"], "Santé & laboratoire", "temperature-fahrenheit \"Celsius\" \"Résultat\"", "Convertit Celsius en Fahrenheit.", (c) => runDomainCommand(c, "fahrenheit")),
  def("health-temp-c", ["temperature-celsius", "convert-fahrenheit-celsius"], "Santé & laboratoire", "temperature-celsius \"Fahrenheit\" \"Résultat\"", "Convertit Fahrenheit en Celsius.", (c) => runDomainCommand(c, "celsius")),
  def("health-dose", ["calculer-debit", "calculate-flow-rate"], "Santé & laboratoire", "calculer-debit \"VolumeMl\" \"DureeHeures\" \"Résultat\"", "Calcule un débit ml/h ; vérifier par un professionnel.", (c) => runDomainCommand(c, "flow")),
  def("health-lab", ["convertir-mg-g", "mg-to-g"], "Santé & laboratoire", "convertir-mg-g \"SourceMg\" \"Résultat\"", "Convertit les milligrammes en grammes.", (c) => runDomainCommand(c, "mgG")),
  def("health-lab2", ["convertir-g-mg", "g-to-mg"], "Santé & laboratoire", "convertir-g-mg \"SourceG\" \"Résultat\"", "Convertit les grammes en milligrammes.", (c) => runDomainCommand(c, "gMg")),
  def("health-range", ["dans-intervalle", "in-reference-range"], "Santé & laboratoire", "dans-intervalle \"Valeur\" \"Min\" \"Max\" \"Résultat\"", "Teste l’appartenance à un intervalle fourni.", (c) => runDomainCommand(c, "range")),
  def("health-age", ["age-en-annees", "age-in-years"], "Santé & laboratoire", "age-en-annees \"DateNaissance\" \"Résultat\"", "Calcule l’âge révolu depuis AAAA-MM-JJ.", (c) => runDomainCommand(c, "age")),
  def("health-blood", ["pression-format", "format-blood-pressure"], "Santé & laboratoire", "pression-format \"Systolique\" \"Diastolique\" \"Résultat\"", "Formate une valeur systolique/diastolique sans interprétation clinique.", (c) => runDomainCommand(c, "pressure")),
  def("fin-vat", ["calculer-tva", "calculate-vat"], "Finance & comptabilité", "calculer-tva \"Base\" \"Taux\" \"Résultat\"", "Calcule le montant de TVA.", (c) => runDomainCommand(c, "vat")),
  def("fin-net", ["prix-hors-taxe", "price-before-tax"], "Finance & comptabilité", "prix-hors-taxe \"TTC\" \"Taux\" \"Résultat\"", "Retrouve le montant HT depuis TTC et un taux.", (c) => runDomainCommand(c, "beforeTax")),
  def("fin-gross", ["prix-ttc", "price-with-tax"], "Finance & comptabilité", "prix-ttc \"HT\" \"Taux\" \"Résultat\"", "Calcule un prix toutes taxes comprises.", (c) => runDomainCommand(c, "withTax")),
  def("fin-discount", ["appliquer-remise", "apply-discount"], "Finance & comptabilité", "appliquer-remise \"Prix\" \"Taux\" \"Résultat\"", "Applique une remise en pourcentage.", (c) => runDomainCommand(c, "discount")),
  def("fin-margin", ["taux-marge", "margin-rate"], "Finance & comptabilité", "taux-marge \"Cout\" \"Vente\" \"Résultat\"", "Calcule le taux de marge sur coût.", (c) => runDomainCommand(c, "margin")),
  def("fin-markup", ["coefficient-multiplicateur", "markup-factor"], "Finance & comptabilité", "coefficient-multiplicateur \"Cout\" \"Vente\" \"Résultat\"", "Calcule le coefficient de vente.", (c) => runDomainCommand(c, "markup")),
  def("fin-interest", ["interet-simple", "simple-interest"], "Finance & comptabilité", "interet-simple \"Capital\" \"Taux\" \"Annees\" \"Résultat\"", "Calcule un intérêt simple.", (c) => runDomainCommand(c, "interest")),
  def("fin-compound", ["capitalise", "annual-compound"], "Finance & comptabilité", "capitalise \"Capital\" \"Taux\" \"Periodes\" \"Résultat\"", "Calcule un capital avec intérêts composés annuels.", (c) => runDomainCommand(c, "compound")),
  def("fin-installment", ["mensualite-simple", "monthly-installment"], "Finance & comptabilité", "mensualite-simple \"Capital\" \"Mois\" \"Résultat\"", "Estime une mensualité sans intérêts.", (c) => runDomainCommand(c, "installment")),
  def("fin-balance", ["solde-debit-credit", "debit-credit-balance"], "Finance & comptabilité", "solde-debit-credit \"Debit\" \"Credit\" \"Résultat\"", "Calcule débit moins crédit.", (c) => runDomainCommand(c, "balance")),
  def("sci-median", ["stat-mediane", "stat-median"], "Sciences & statistiques", "stat-mediane \"Résultat\" valeur1 valeur2 …", "Calcule la médiane des valeurs.", (c) => runDomainCommand(c, "median")),
  def("sci-variance", ["variance-population", "population-variance"], "Sciences & statistiques", "variance-population \"Résultat\" valeur1 valeur2 …", "Calcule la variance de population.", (c) => runDomainCommand(c, "variance")),
  def("sci-std", ["ecart-type-population", "population-standard-deviation"], "Sciences & statistiques", "ecart-type-population \"Résultat\" valeur1 valeur2 …", "Calcule l’écart-type de population.", (c) => runDomainCommand(c, "std")),
  def("sci-range", ["etendue-statistique", "statistical-range"], "Sciences & statistiques", "etendue-statistique \"Résultat\" valeur1 valeur2 …", "Calcule max moins min.", (c) => runDomainCommand(c, "statRange")),
  def("sci-zscore", ["score-z", "z-score"], "Sciences & statistiques", "score-z \"Valeur\" \"Moyenne\" \"EcartType\" \"Résultat\"", "Calcule un score z.", (c) => runDomainCommand(c, "zscore")),
  def("sci-linear", ["interpolation-lineaire", "linear-interpolation"], "Sciences & statistiques", "interpolation-lineaire \"X\" \"X1\" \"Y1\" \"X2\" \"Y2\" \"Résultat\"", "Interpole linéairement entre deux points.", (c) => runDomainCommand(c, "interpolation")),
  def("sci-sin", ["sinus-degres", "sine-degrees"], "Sciences & statistiques", "sinus-degres \"Angle\" \"Résultat\"", "Sinus d’un angle exprimé en degrés.", (c) => runDomainCommand(c, "sin")),
  def("sci-cos", ["cosinus-degres", "cosine-degrees"], "Sciences & statistiques", "cosinus-degres \"Angle\" \"Résultat\"", "Cosinus d’un angle exprimé en degrés.", (c) => runDomainCommand(c, "cos")),
  def("sci-log", ["logarithme-naturel", "natural-log"], "Sciences & statistiques", "logarithme-naturel \"Source\" \"Résultat\"", "Calcule le logarithme naturel.", (c) => runDomainCommand(c, "log")),
  def("sci-exp", ["exponentielle-naturelle", "natural-exponential"], "Sciences & statistiques", "exponentielle-naturelle \"Source\" \"Résultat\"", "Calcule l’exponentielle.", (c) => runDomainCommand(c, "exp")),
  def("net-query", ["encoder-parametre-url", "url-encode"], "Réseau & API", "encoder-parametre-url \"Source\" \"Résultat\"", "Encode une valeur pour un paramètre URL.", (c) => runDomainCommand(c, "urlEncode")),
  def("net-decode", ["decoder-parametre-url", "url-decode"], "Réseau & API", "decoder-parametre-url \"Source\" \"Résultat\"", "Décode une valeur URL.", (c) => runDomainCommand(c, "urlDecode")),
  def("net-base64", ["encoder-base64-texte", "base64-text-encode"], "Réseau & API", "encoder-base64-texte \"Cible\"", "Encode du texte en Base64 UTF-8.", (c) => runDomainCommand(c, "base64")),
  def("net-base64d", ["decoder-base64-texte", "base64-text-decode"], "Réseau & API", "decoder-base64-texte \"Cible\"", "Décode du Base64 UTF-8.", (c) => runDomainCommand(c, "base64d")),
  def("net-query-param", ["extraire-parametre-url", "url-query-param"], "Réseau & API", "extraire-parametre-url \"URL\" \"Nom\" \"Résultat\"", "Lit un paramètre de query string.", (c) => runDomainCommand(c, "queryParam")),
  def("net-host", ["extraire-hote-url", "url-host"], "Réseau & API", "extraire-hote-url \"URL\" \"Résultat\"", "Extrait l’hôte d’une URL.", (c) => runDomainCommand(c, "host")),
  def("net-path", ["extraire-chemin-url", "url-path"], "Réseau & API", "extraire-chemin-url \"URL\" \"Résultat\"", "Extrait le chemin d’une URL.", (c) => runDomainCommand(c, "path")),
  def("net-join", ["joindre-url", "join-url"], "Réseau & API", "joindre-url \"Base\" \"Chemin\" \"Résultat\"", "Assemble une URL sans double slash intermédiaire.", (c) => runDomainCommand(c, "joinUrl")),
  def("net-json-valid", ["valider-json", "validate-json"], "Réseau & API", "valider-json \"Source\" \"Résultat\"", "Vérifie qu’un texte est un JSON valide.", (c) => runDomainCommand(c, "jsonValid")),
  def("net-json-pretty", ["formater-json", "pretty-json"], "Réseau & API", "formater-json \"Source\" \"Résultat\"", "Formate un JSON avec indentation.", (c) => runDomainCommand(c, "jsonPretty")),
  def("doc-words", ["document-compter-mots", "document-word-count"], "Documents & publication", "document-compter-mots \"Source\" \"Résultat\"", "Compte les mots d’un texte.", (c) => runDomainCommand(c, "words")),
  def("doc-lines", ["document-compter-lignes", "document-line-count"], "Documents & publication", "document-compter-lignes \"Source\" \"Résultat\"", "Compte les lignes d’un texte.", (c) => runDomainCommand(c, "lines")),
  def("doc-sentences", ["compter-phrases", "sentence-count"], "Documents & publication", "compter-phrases \"Source\" \"Résultat\"", "Compte les phrases selon la ponctuation usuelle.", (c) => runDomainCommand(c, "sentences")),
  def("doc-slug", ["creer-slug", "create-slug"], "Documents & publication", "creer-slug \"Source\" \"Résultat\"", "Transforme un titre en slug URL.", (c) => runDomainCommand(c, "slug")),
  def("doc-csv", ["echapper-csv", "escape-csv"], "Documents & publication", "echapper-csv \"Source\" \"Résultat\"", "Échappe un champ CSV entre guillemets.", (c) => runDomainCommand(c, "csv")),
  def("doc-md", ["echapper-markdown", "escape-markdown"], "Documents & publication", "echapper-markdown \"Source\" \"Résultat\"", "Échappe les caractères Markdown principaux.", (c) => runDomainCommand(c, "markdown")),
  def("doc-html-strip", ["retirer-html", "strip-html"], "Documents & publication", "retirer-html \"Source\" \"Résultat\"", "Retire les balises HTML et décode les espaces usuels.", (c) => runDomainCommand(c, "stripHtml")),
  def("doc-paragraph", ["normaliser-paragraphes", "normalize-paragraphs"], "Documents & publication", "normaliser-paragraphes \"Source\" \"Résultat\"", "Uniformise les retours à la ligne et espaces.", (c) => runDomainCommand(c, "paragraphs")),
  def("doc-initials", ["document-initiales", "document-initials"], "Documents & publication", "document-initiales \"Source\" \"Résultat\"", "Extrait les initiales des mots.", (c) => runDomainCommand(c, "initials")),
  def("doc-reading", ["temps-lecture", "reading-time"], "Documents & publication", "temps-lecture \"Source\" \"Résultat\"", "Estime le temps de lecture à 200 mots/minute.", (c) => runDomainCommand(c, "reading")),
  def("commerce-sku", ["generer-reference-produit", "generate-sku"], "Commerce & logistique", "generer-reference-produit \"Nom\" \"Résultat\"", "Construit une référence produit courte à partir du nom.", (c) => runDomainCommand(c, "sku")),
  def("commerce-barcode", ["valider-ean13", "validate-ean13"], "Commerce & logistique", "valider-ean13 \"Source\" \"Résultat\"", "Vérifie la clé de contrôle EAN-13.", (c) => runDomainCommand(c, "ean")),
  def("commerce-qty", ["valider-quantite", "validate-quantity"], "Commerce & logistique", "valider-quantite \"Source\" \"Résultat\"", "Vérifie une quantité non négative.", (c) => runDomainCommand(c, "quantity")),
  def("commerce-stock", ["stock-apres-mouvement", "stock-after-movement"], "Commerce & logistique", "stock-apres-mouvement \"Stock\" \"Entree\" \"Sortie\" \"Résultat\"", "Calcule le stock après entrées et sorties.", (c) => runDomainCommand(c, "stock")),
  def("commerce-order", ["total-commande", "order-total"], "Commerce & logistique", "total-commande \"Resultat\" prix1 quantite1 prix2 quantite2 …", "Calcule le total de paires prix/quantité.", (c) => runDomainCommand(c, "order")),
  def("commerce-pack", ["nombre-colis", "package-count"], "Commerce & logistique", "nombre-colis \"Quantite\" \"ParColis\" \"Résultat\"", "Calcule le nombre de colis nécessaires.", (c) => runDomainCommand(c, "packages")),
  def("commerce-weight", ["poids-total", "total-weight"], "Commerce & logistique", "poids-total \"PoidsUnitaire\" \"Quantite\" \"Résultat\"", "Calcule le poids total.", (c) => runDomainCommand(c, "weight")),
  def("commerce-volume", ["volume-colis", "package-volume"], "Commerce & logistique", "volume-colis \"Longueur\" \"Largeur\" \"Hauteur\" \"Résultat\"", "Calcule le volume cubique.", (c) => runDomainCommand(c, "volume")),
  def("commerce-reorder", ["seuil-reapprovisionnement", "reorder-threshold"], "Commerce & logistique", "seuil-reapprovisionnement \"VenteJour\" \"DelaiJours\" \"StockSecurite\" \"Résultat\"", "Calcule un seuil de réapprovisionnement.", (c) => runDomainCommand(c, "reorder")),
  def("commerce-profit", ["benefice-brut", "gross-profit"], "Commerce & logistique", "benefice-brut \"Ventes\" \"Cout\" \"Résultat\"", "Calcule le bénéfice brut.", (c) => runDomainCommand(c, "profit")),
  def("edu-grade", ["convertir-note", "convert-grade"], "Éducation & pédagogie", "convertir-note \"Note\" \"Sur\" \"Bareme\" \"Résultat\"", "Convertit une note vers un autre barème.", (c) => runDomainCommand(c, "grade")),
  def("edu-average", ["moyenne-notes", "grade-average"], "Éducation & pédagogie", "moyenne-notes \"Résultat\" note1 note2 …", "Calcule une moyenne de notes.", (c) => runDomainCommand(c, "gradeAvg")),
  def("edu-mention", ["mention-note", "grade-mention"], "Éducation & pédagogie", "mention-note \"NoteSur20\" \"Résultat\"", "Attribue une mention indicative sur 20.", (c) => runDomainCommand(c, "mention")),
  def("edu-pass", ["admis-ou-echec", "pass-or-fail"], "Éducation & pédagogie", "admis-ou-echec \"Note\" \"Seuil\" \"Résultat\"", "Teste si une note atteint le seuil.", (c) => runDomainCommand(c, "pass")),
  def("edu-rank", ["rang-simple", "simple-rank"], "Éducation & pédagogie", "rang-simple \"Note\" \"ListeNotes\" \"Résultat\"", "Calcule le rang d’une note dans une liste séparée par virgules.", (c) => runDomainCommand(c, "rank")),
  def("edu-percent", ["progression-pedagogique", "learning-progress"], "Éducation & pédagogie", "progression-pedagogique \"Faits\" \"Total\" \"Résultat\"", "Calcule un taux de progression.", (c) => runDomainCommand(c, "progress")),
  def("edu-trimester", ["trimestre-date", "date-trimester"], "Éducation & pédagogie", "trimestre-date \"Date\" \"Résultat\"", "Détermine le trimestre civil d’une date.", (c) => runDomainCommand(c, "trimester")),
  def("edu-week", ["semaine-annee", "week-of-year"], "Éducation & pédagogie", "semaine-annee \"Date\" \"Résultat\"", "Retourne le numéro ISO de semaine.", (c) => runDomainCommand(c, "week")),
  def("edu-days", ["jours-entre-dates", "days-between-dates"], "Éducation & pédagogie", "jours-entre-dates \"Date1\" \"Date2\" \"Résultat\"", "Nombre de jours entre deux dates ISO.", (c) => runDomainCommand(c, "days")),
  def("edu-letter", ["note-lettre", "letter-grade"], "Éducation & pédagogie", "note-lettre \"NoteSur100\" \"Résultat\"", "Convertit une note sur 100 en lettre A-F.", (c) => runDomainCommand(c, "letter")),
  def("agri-yield", ["rendement-hectare", "yield-per-hectare"], "Agriculture & environnement", "rendement-hectare \"RecolteKg\" \"SurfaceHa\" \"Résultat\"", "Calcule le rendement en kg/ha.", (c) => runDomainCommand(c, "yield")),
  def("agri-seed", ["densite-semis", "seeding-density"], "Agriculture & environnement", "densite-semis \"Graines\" \"SurfaceM2\" \"Résultat\"", "Calcule le nombre de graines par m².", (c) => runDomainCommand(c, "seed")),
  def("agri-moisture", ["taux-humidite", "moisture-rate"], "Agriculture & environnement", "taux-humidite \"MasseHumide\" \"MasseSeche\" \"Résultat\"", "Calcule l’humidité sur base humide en pourcentage.", (c) => runDomainCommand(c, "moisture")),
  def("agri-rain", ["pluie-millimetres", "rainfall-volume"], "Agriculture & environnement", "pluie-millimetres \"SurfaceM2\" \"HauteurMm\" \"Résultat\"", "Estime le volume de pluie en litres.", (c) => runDomainCommand(c, "rain")),
  def("agri-fertilizer", ["dose-engrais", "fertilizer-dose"], "Agriculture & environnement", "dose-engrais \"DoseKgHa\" \"SurfaceHa\" \"Résultat\"", "Calcule la masse totale d’engrais.", (c) => runDomainCommand(c, "fertilizer")),
  def("agri-spacing", ["plants-par-rang", "plants-per-row"], "Agriculture & environnement", "plants-par-rang \"LongueurM\" \"EspacementCm\" \"Résultat\"", "Estime le nombre de plants par rang.", (c) => runDomainCommand(c, "plants")),
  def("agri-ph", ["classer-ph", "classify-ph"], "Agriculture & environnement", "classer-ph \"ValeurPH\" \"Résultat\"", "Classe un pH en acide, neutre ou basique.", (c) => runDomainCommand(c, "ph")),
  def("agri-co2", ["co2-facteur-emission", "co2-emission-factor"], "Agriculture & environnement", "co2-facteur-emission \"MasseKg\" \"Facteur\" \"Résultat\"", "Multiplie une masse par un facteur d’émission fourni.", (c) => runDomainCommand(c, "co2")),
  def("agri-water", ["besoin-eau-plante", "plant-water-need"], "Agriculture & environnement", "besoin-eau-plante \"LitresParM2\" \"SurfaceM2\" \"Résultat\"", "Calcule un besoin d’eau total.", (c) => runDomainCommand(c, "water")),
  def("agri-loss", ["taux-perte-recolte", "harvest-loss-rate"], "Agriculture & environnement", "taux-perte-recolte \"RecolteInitiale\" \"RecoltePerdue\" \"Résultat\"", "Calcule le taux de perte en pourcentage.", (c) => runDomainCommand(c, "loss")),

];

/** Index alias → définition (alias en minuscules). */
export const EXTRA_COMMAND_INDEX: ReadonlyMap<string, CommandDef> = new Map(EXTRA_COMMANDS.flatMap((d) => d.names.map((n) => [n, d] as const)));
/** Identifiant → définition. */
export const EXTRA_COMMAND_BY_ID: ReadonlyMap<string, CommandDef> = new Map(EXTRA_COMMANDS.map((d) => [d.id, d]));
