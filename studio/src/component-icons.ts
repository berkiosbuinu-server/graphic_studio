// Icônes SVG de la boîte à outils (palette flottante) et de la Bibliothèque de composants.
// Même grammaire que ribbon-icons.ts : grille 24 × 24, trait `currentColor`, aucun emoji ni glyphe texte.
// Chaque composant du catalogue (COMPONENT_CATALOG) a son pictogramme ; un composant inconnu (extension
// externe, futur ajout) retombe sur son type natif, puis sur des mots-clés, puis sur l'icône de sa catégorie.

import { rbShape } from "./ribbon-icons.ts";

const P = (d: string, extra = "") => `<path d="${d}"${extra ? " " + extra : ""}/>`;
const R = (x: number, y: number, w: number, h: number, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const C = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const E = (cx: number, cy: number, rx: number, ry: number) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`;
/** Plein (sans trait). */
const F = (x: number, y: number, w: number, h: number, r = 1) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="currentColor" stroke="none"/>`;
/** Aplat léger (zone mise en évidence). */
const S = (x: number, y: number, w: number, h: number, op = 0.22, r = 0.8) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="currentColor" fill-opacity="${op}" stroke="none"/>`;
/** Point plein. */
const D = (cx: number, cy: number, r = 1.2) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`;
/** Pointillés. */
const DASH = (shape: string, dash = "3 2.5") => shape.replace("/>", ` stroke-dasharray="${dash}"/>`);
/** Petits points (trait rond, taille fixée par le stroke-width). */
const DOTS = (d: string, w = 2.6) => `<path d="${d}" stroke-width="${w}"/>`;

const FRAME = (r = 2) => R(3, 4, 18, 16, r);
const AXES = P("M3 3v18h18");
const CORNERS = P("M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2");
const BUBBLE = P("M4 5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-4 4v-4H6a2 2 0 0 1-2-2z");
const CLOUD = P("M17.5 19a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.5 9.7 4.6 4.6 0 0 0 7 19z");
const CALENDAR = R(3, 5, 18, 16, 2) + P("M3 10h18M8 3v4M16 3v4");

const SHAPES: Record<string, string> = {
  // ───────────────────────── Entrées & formulaires ─────────────────────────
  textArea: R(3, 4, 18, 16, 2) + P("M7 9h10M7 13h10M7 17h5"),
  counter: R(3, 6, 18, 12, 2) + P("M7 12h3M14 12h3M15.5 10.5v3"),
  currency: C(12, 12, 9) + P("M14.8 9.4A3 3 0 0 0 12 8.3c-1.6 0-2.7.8-2.7 2 0 1.1.9 1.6 2.7 2 1.8.4 2.7.9 2.7 2 0 1.2-1.1 2-2.7 2a3 3 0 0 1-2.8-1.1M12 6.5v1.8M12 15.7v1.8"),
  percent: P("M19 5 5 19") + C(7.2, 7.2, 2.2) + C(16.8, 16.8, 2.2),
  postal: R(3, 6, 18, 13, 2) + R(14.5, 8.5, 4, 4, 0.6) + P("M6 15.5h6M6 12.5h4"),
  phoneHandset: P("M21.5 16.9v2.6a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.5 4.7 2 2 0 0 1 4.5 2.5h2.6a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 10.4a16 16 0 0 0 5.5 5.5l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"),
  mail: R(3, 5, 18, 14, 2) + P("m3 7.5 9 6 9-6"),
  passwordField: R(3, 7, 18, 10, 2) + DOTS("M7.5 12h.01M12 12h.01M16.5 12h.01", 2.4),
  searchField: R(3, 6, 18, 12, 2) + C(9.5, 11.5, 2.6) + P("m11.5 13.5 2 2M16 10.5h2"),
  checkGroup: R(3.5, 3.5, 5.5, 5.5, 1.2) + P("m4.9 6.3 1.2 1.2 2-2.2") + R(3.5, 14.5, 5.5, 5.5, 1.2) + P("M12 6.5h8.5M12 17.5h8.5"),
  selectSearch: R(3, 3, 18, 8, 2) + P("m15.5 6.2 1.5 1.5 1.5-1.5M6.5 7h5") + P("M5 15h14M5 19h9"),
  chips: R(3, 4.5, 8, 5, 2.5) + R(13, 4.5, 8, 5, 2.5) + R(3, 13.5, 11, 5, 2.5) + P("M6.5 7h1.5M16.5 7h1.5M6.5 16h4.5") + P("M16.5 16h4.5"),
  clock: C(12, 12, 9) + P("M12 7v5l3 2"),
  calendarRange: CALENDAR + P("M7.5 15.5h9") + D(7.5, 15.5, 1.3) + D(16.5, 15.5, 1.3),
  rangeSlider: P("M3 12h2.4M18.6 12H21") + P("M10.6 12h2.8", 'stroke-width="3.2"') + C(8, 12, 2.6) + C(16, 12, 2.6),
  paperclip: P("m20.5 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"),
  signature: P("M3 16c2.2-5.5 4.2-9 6-9 2.5 0 .4 8 3 8 1.7 0 2.1-4 4.1-4 1 0 1 2 1.9 2") + P("M3 20.5h18"),
  calendarPopup: R(3, 3.5, 18, 5.5, 1.8) + P("m16.2 5.2 1.3 1.4 1.3-1.4M6.5 6.3h5") + R(3, 11, 18, 10, 2) + DOTS("M7 14.8h.01M12 14.8h.01M17 14.8h.01M7 18h.01M12 18h.01", 2.2),
  calendarMonth: R(3, 4.5, 18, 16.5, 2) + P("M3 9.5h18M3 13.7h18M3 17.5h18M9 9.5V21M15 9.5V21M8 2.5v3.5M16 2.5v3.5"),
  tablePage: R(3, 3, 18, 13, 2) + P("M3 7.5h18M9 7.5V16") + P("m7.5 18.3-1.6 1.7 1.6 1.7M16.5 18.3l1.6 1.7-1.6 1.7") + DOTS("M11 20h.01M13 20h.01", 1.8),
  amountWords: C(7.5, 12, 4.5) + P("M5.7 12h3.6M7.5 10.2v3.6") + P("M14.5 9.5H21M14.5 14.5H19"),
  tagPercent: P("M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9z") + P("M8.5 12 12 8.5") + DOTS("M8.4 8.4h.01M12 12h.01", 2.2),
  calendarGrid: R(3, 4, 18, 17, 2) + P("M3 9h18") + DOTS("M7 12.5h.01M11 12.5h.01M15 12.5h.01M19 12.5h.01M7 16h.01M11 16h.01M19 16h.01M7 19h.01M11 19h.01", 2) + S(13.4, 14.4, 3.2, 3.2, 0.9, 1),
  calendarStrip: R(2.5, 7, 19, 10, 2) + P("M8.8 7v10M15.2 7v10") + S(8.8, 7.6, 6.4, 8.8, 0.25, 0),
  pickerWheel: P("M8 4.5h8M9.5 7h5") + R(3, 9.5, 18, 5, 1.5) + P("M9.5 17h5M8 19.5h8") + P("M7 12h3M14 12h3"),
  dateFields: R(2.5, 8, 5.2, 8, 1.5) + R(9.4, 8, 5.2, 8, 1.5) + R(16.3, 8, 5.2, 8, 1.5) + DOTS("M5.1 12h.01M12 12h.01M18.9 12h.01", 2),
  dropzone: DASH(R(3, 4, 18, 16, 2.5)) + P("M12 16v-7M9 12l3-3 3 3"),
  ratingStar: P("m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z") + `<path d="m12 3-2.7 5.6-6.1.9 4.4 4.3-1 6.1L12 17z" fill="currentColor" fill-opacity=".28" stroke="none"/>`,
  rangeTicks: P("M3 12h6.4M14.6 12H21") + P("M4.5 9.5v5M19.5 9.5v5") + C(12, 12, 2.6) + P("M7 10.8v2.4M17 10.8v2.4"),
  otp: R(2, 7.5, 4.2, 9, 1.2) + R(7.4, 7.5, 4.2, 9, 1.2) + R(12.8, 7.5, 4.2, 9, 1.2) + R(18.2, 7.5, 3.8, 9, 1.2) + DOTS("M4.1 12h.01M9.5 12h.01M14.9 12h.01", 2),

  // ───────────────────────── Données & tableaux ─────────────────────────
  sheet: FRAME() + P("M3 9.5h18M3 14.5h18M9.5 4v16M15.5 4v16") + S(9.5, 9.5, 6, 5, 0.3, 0),
  tableSort: FRAME() + P("M3 9.5h18M9.5 9.5V20") + P("m14 7.2 1.7-1.7 1.7 1.7") + P("m14 14.5 2 2 2-2M16 12.5v4"),
  tableFilter: FRAME() + P("M3 9.5h18M9.5 9.5V20") + P("M13.5 12.5h7l-2.7 3v3.2l-1.6-.9v-2.3z"),
  cellEdit: R(3, 3.5, 13, 11, 1.8) + P("M3 8h13M9.5 3.5v11") + P("m11.5 20.5.8-3 7.4-7.4a1.5 1.5 0 0 1 2.1 2.1l-7.4 7.4z"),
  tableGroup: FRAME() + P("M3 9.5h18") + P("m6 12.3 1.8 1.2L6 14.7M10 13.5h8M9.5 17h8.5"),
  pivot: FRAME() + P("M3 9.5h18M9.5 4v16") + S(3.6, 4.6, 5.3, 4.3, 0.5, 0) + P("M13.5 14.5h4M16 12.5l2 2-2 2"),
  tree: R(3, 3, 8, 4, 1) + R(11, 10, 10, 4, 1) + R(11, 17, 10, 4, 1) + P("M6 7v9.5a2 2 0 0 0 2 2h3M6 12h5"),
  dashboard: R(3, 3, 8, 10, 1.5) + R(13, 3, 8, 6, 1.5) + R(13, 11, 8, 10, 1.5) + R(3, 15, 8, 6, 1.5),
  listTile: C(6, 7.5, 2.2) + P("M11 6.2h10M11 9.2h6") + C(6, 16.5, 2.2) + P("M11 15.2h10M11 18.2h6"),
  expandTile: R(3, 3.5, 18, 6.5, 1.8) + P("m15.6 5.8 1.7 1.7 1.7-1.7M6.5 6.8h5") + P("M7 14h11M7 18h7"),
  reorderList: P("M10 6h11M10 12h11M10 18h11") + P("M5 9.5v-5M3 6.5l2-2 2 2M5 14.5v5M3 17.5l2 2 2-2"),
  cardGrid: R(3, 3, 8, 8, 1.5) + R(13, 3, 8, 8, 1.5) + R(3, 13, 8, 8, 1.5) + R(13, 13, 8, 8, 1.5),
  breadcrumb: R(2.5, 9, 6, 6, 1.6) + P("m11.2 9 3 3-3 3") + R(16.5, 9, 5, 6, 1.6),
  pagination: P("m7 7-5 5 5 5M17 7l5 5-5 5") + DOTS("M10 12h.01M12 12h.01M14 12h.01", 2),
  tooltip: R(3, 4, 18, 11, 2) + P("m9.5 15 2.5 3.5 2.5-3.5") + P("M7 9.5h10"),
  badgeCount: R(3, 7, 14, 14, 3) + `<circle cx="18" cy="6" r="3.4" fill="currentColor" stroke="none"/>`,
  chipX: R(2.5, 7.5, 19, 9, 4.5) + P("M7 12h5.5M16.2 10.2l3 3M19.2 10.2l-3 3"),
  progressBar: R(3, 8.5, 18, 7, 3.5) + F(5.2, 10.7, 8, 2.6, 1.3),
  progressRing: `<circle cx="12" cy="12" r="8.5" opacity=".3"/>` + P("M12 3.5a8.5 8.5 0 0 1 8.5 8.5", 'stroke-width="3"'),
  gauge: P("M4 17a8 8 0 1 1 16 0") + P("m12 17 3.8-4.6") + D(12, 17, 1.4),
  timelineEvents: P("M6 3v18") + C(6, 7, 2) + C(6, 12, 2) + C(6, 17, 2) + P("M11 7h9M11 12h6M11 17h9"),
  riskMatrix: R(3, 3, 18, 18, 2) + P("M3 9h18M3 15h18M9 3v18M15 3v18") + S(15.4, 3.4, 5.2, 5.2, 0.55, 0.5) + S(9.4, 9.4, 5.2, 5.2, 0.35, 0) + S(3.4, 15.4, 5.2, 5.2, 0.15, 0.5),
  agenda: R(4, 3, 16, 18, 2) + P("M8.5 3v18") + P("M12 8h5M12 12h5M12 16h3"),
  gantt: R(3, 4.5, 9, 3.6, 1.8) + R(8, 10.2, 9, 3.6, 1.8) + R(13, 16, 8, 3.6, 1.8),
  columnsDrag: R(3, 4, 7, 16, 1.5) + R(14, 4, 7, 16, 1.5) + P("m11.6 10.5-1.6 1.5 1.6 1.5M12.4 10.5l1.6 1.5-1.6 1.5"),
  correlation: R(3, 3, 18, 18, 2) + D(8, 8, 2.1) + D(16, 16, 2.1) + D(12, 12, 1.2) + D(16, 8, 1.3) + D(8, 16, 1.3),
  commentBubble: BUBBLE + P("M8 8.5h8M8 11.5h5"),
  feedCards: R(3, 3, 18, 8, 2) + R(3, 13, 18, 8, 2) + P("M7 7h6M7 17h8"),
  trendUp: P("m3 17 6-6 4 4 8-8") + P("M15 7h6v6"),
  compare: FRAME() + P("M12 4v16") + P("M6 9h3M6 13h3M15 9h3M15 13h3"),
  totals: FRAME() + P("M3 9h18M3 14.5h18") + S(3.6, 15.2, 16.8, 4.2, 0.28, 0) + P("M7 11.8h4"),
  cellSelect: R(3, 3, 18, 18, 2) + P("M3 9h18M3 15h18M9 3v18M15 3v18") + S(9, 9, 12, 12, 0.28, 0),
  miniBars: P("M5 20v-5M10 20v-10M15 20v-7M20 20V6", 'stroke-width="3"'),
  sparkline: P("M3 15l4-5 3.2 3 4.3-7 3 4.2 3.5-3") + P("M3 20h18"),
  trafficLight: R(8, 2.5, 8, 19, 3.5) + C(12, 7, 1.5) + D(12, 12, 1.7) + C(12, 17, 1.5),
  wallet: P("M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2V6") + D(16.5, 14, 1.2),
  tableHeader: FRAME() + S(3.6, 4.6, 16.8, 4.4, 0.35, 1.2) + P("M3 9.5h18M7 13h10M7 16.5h10"),
  tableFooter: FRAME() + P("M7 8h10M7 11.5h10M3 14.5h18") + S(3.6, 15.2, 16.8, 4.2, 0.35, 1.2),
  gallery: R(2.5, 3.5, 14, 11, 1.8) + P("m2.5 12 4.2-3.6L11 12l2-1.6 3.5 2.6") + C(7, 6.8, 1.1) + R(7.5, 9.5, 14, 11, 1.8) + P("m7.5 18 4.5-3.6 3.5 2.8 2-1.6 4 2.4"),

  // ───────────────────────── Graphiques & visualisation ─────────────────────────
  lineChart: AXES + P("m7 15.5 3.5-4.5 3 2.5L19 7"),
  compareLines: AXES + P("m7 16.5 4-5 3 3 5-6.5") + P("m7 12 4-3 3 3 5-3", 'stroke-dasharray="2 2.2"'),
  areaChart: AXES + `<path d="m6.5 18 4-6 3 3 5-6.5V18z" fill="currentColor" fill-opacity=".22" stroke="none"/>` + P("m6.5 18 4-6 3 3 5-6.5"),
  barH: P("M3 3v18") + R(3.8, 5, 10, 3.6, 0.8) + R(3.8, 10.2, 15.5, 3.6, 0.8) + R(3.8, 15.4, 7, 3.6, 0.8),
  stackedCols: P("M3 21h18") + R(4.5, 10, 4, 11, 0.6) + R(10, 4, 4, 17, 0.6) + R(15.5, 13, 4, 8, 0.6) + P("M4.5 15.5h4M10 9.5h4M15.5 17h4"),
  histogram: P("M3 21h18") + R(4, 14, 3.2, 7, 0.4) + R(7.2, 8, 3.2, 13, 0.4) + R(10.4, 4, 3.2, 17, 0.4) + R(13.6, 9, 3.2, 12, 0.4) + R(16.8, 15, 3.2, 6, 0.4),
  pie: P("M12 3a9 9 0 1 0 9 9h-9z") + P("M15 2.8A9 9 0 0 1 21.2 9H15z"),
  donut: C(12, 12, 9) + C(12, 12, 4) + P("M12 3v5M20 15.5l-4.2-2.2"),
  radar: P("m12 3 8.6 6.3-3.3 10.1H6.7L3.4 9.3z") + P("m12 8 4.3 3.1-1.6 5H9.3l-1.6-5z") + P("M12 3v5M20.6 9.3 16.3 11M17.3 19.4l-2.6-3.3M6.7 19.4l2.6-3.3M3.4 9.3 7.7 11"),
  scatter: AXES + D(7.5, 15.5) + D(11, 10) + D(14.5, 14.5) + D(18, 7) + D(9, 7.5, 1) + D(16.5, 11, 1),
  bubble: AXES + C(9, 14.5, 3.6) + C(16.5, 9, 2.6) + C(16, 17, 1.5),
  waterfall: P("M3 21h18") + R(3.5, 7, 3.4, 14, 0.5) + R(8.3, 7, 3.4, 5, 0.5) + R(13.1, 12, 3.4, 4, 0.5) + R(17.9, 16, 3, 5, 0.5) + P("M6.9 7h1.4M11.7 12h1.4M16.5 16h1.4"),
  funnelChart: P("M3 4.5h18l-2 4.5H5z") + P("M6.2 11h11.6l-1.6 4.5H7.8z") + P("M9.5 17.5h5l-.7 3.5h-3.6z"),
  radialBar: P("M12 3a9 9 0 1 1-9 9") + P("M12 7.5a4.5 4.5 0 1 1-4.5 4.5") + P("M12 12h.01", 'stroke-width="2.4"'),
  heatmap: R(3, 3, 18, 18, 2) + S(4, 4, 5, 5, 0.85, 1) + S(9.5, 4, 5, 5, 0.3, 1) + S(15, 4, 5, 5, 0.55, 1) + S(4, 9.5, 5, 5, 0.4, 1) + S(9.5, 9.5, 5, 5, 0.9, 1) + S(15, 9.5, 5, 5, 0.2, 1) + S(4, 15, 5, 5, 0.2, 1) + S(9.5, 15, 5, 5, 0.6, 1) + S(15, 15, 5, 5, 0.8, 1),
  candlestick: P("M7 3v3M7 15v4M12 5v3M12 16v4M17 3v4M17 14v3") + R(5, 6, 4, 9, 0.8) + R(10, 8, 4, 8, 0.8) + R(15, 7, 4, 7, 0.8),
  boxplot: R(7, 8, 10, 8, 1) + P("M7 12h10M12 3v5M12 16v5M9.5 3h5M9.5 21h5"),
  comboChart: P("M3 21h18") + R(4, 13, 3.4, 8, 0.5) + R(10.3, 9.5, 3.4, 11.5, 0.5) + R(16.6, 15, 3.4, 6, 0.5) + P("m4.5 8.5 6-3.5 5 3.5 4.5-3.5"),
  speedometer: P("M5.6 18.4a9 9 0 1 1 12.8 0") + P("m12 13.5 3.4-4") + D(12, 13.5, 1.3) + P("M12 5v1.6M5 9l1.3 1M19 9l-1.3 1M3.6 14H5M19 14h1.4"),
  mapDots: P("m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z") + D(8.5, 11, 1.4) + D(14, 9, 1.4) + D(15.5, 15, 1.4),
  orgChart: R(9, 3, 6, 4.5, 1) + R(2.5, 16.5, 5.5, 4.5, 1) + R(9.25, 16.5, 5.5, 4.5, 1) + R(16, 16.5, 5.5, 4.5, 1) + P("M12 7.5v9M5.25 16.5v-3a1 1 0 0 1 1-1h11.5a1 1 0 0 1 1 1v3"),
  decisionTree: P("M12 2.5 17 7l-5 4.5L7 7z") + R(3, 16, 6.5, 5, 1) + R(14.5, 16, 6.5, 5, 1) + P("M9.2 10 6.2 16M14.8 10l3 6"),
  pareto: P("M3 21h18") + R(4, 9, 3.4, 12, 0.4) + R(9.3, 13, 3.4, 8, 0.4) + R(14.6, 17, 3.4, 4, 0.4) + P("m5.7 6 5.6-2 5.6.8 3.4-.8"),
  projection: AXES + P("m6.5 17 4-4 3.2 2") + P("m13.7 15 3-4 4-3", 'stroke-dasharray="2 2.4"'),
  plusMinus: P("M12 4.5v8M8 8.5h8M8 18.5h8"),
  wordcloud: P("M3 7h9", 'stroke-width="3"') + P("M14.5 5h6.5", 'stroke-width="2"') + P("M4.5 13h6", 'stroke-width="2"') + P("M13 12h8", 'stroke-width="3"') + P("M3 18.5h5", 'stroke-width="1.6"') + P("M10.5 18.5h10", 'stroke-width="2.2"'),
  milestones: P("M3 19h18") + P("M7 19V5l6 2.5L7 10") + D(17, 19, 1.5) + P("M17 19v-5"),
  bcg: R(3, 3, 18, 18, 2) + P("M12 3v18M3 12h18") + C(7.5, 7.5, 2.2) + C(16.5, 7.5, 1.4) + C(7.5, 16.5, 1.4) + C(16.5, 16.5, 2.2),
  venn: C(9, 12, 6) + C(15, 12, 6),
  polarArea: C(12, 12, 9) + C(12, 12, 4.5) + P("M12 3v18M3 12h18") + `<path d="M12 12V4.5A7.5 7.5 0 0 1 19.5 12z" fill="currentColor" fill-opacity=".28" stroke="none"/>`,
  legend: F(4, 4.5, 3.5, 3.5, 0.8) + P("M10 6.2h10") + S(4, 10.2, 3.5, 3.5, 0.55, 0.8) + P("M10 12h8") + R(4, 16, 3.5, 3.5, 0.8) + P("M10 17.8h9"),
  filter: P("M3 5h18l-7 8.5V20l-4-2v-4.5z"),
  zoomPlus: rbShape("zoomIn") ?? "",

  // ───────────────────────── Mise en page & conteneurs ─────────────────────────
  frame: R(3, 3, 18, 18, 3) + R(7.5, 7.5, 9, 9, 1.5),
  accordion: FRAME() + P("M3 9.5h18") + P("m15.6 6.2 1.7 1.7 1.7-1.7M6.5 7h5") + P("M7 13.5h10M7 17h6"),
  tabs: R(3, 9.5, 18, 11, 2) + P("M3 9.5V7a2 2 0 0 1 2-2h3.5a2 2 0 0 1 2 2v2.5") + P("M13 9.5V7.5M13 7.5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2", 'stroke-opacity=".45"'),
  dialogConfirm: R(3, 5, 18, 14, 2) + P("M7 9h8") + R(10.5, 13.2, 4, 3.2, 1) + F(16, 13.2, 3.5, 3.2, 1),
  dividerH: P("M3 12h18") + P("M7 6.5h10M7 17.5h10", 'stroke-opacity=".45"'),
  dividerV: P("M12 3v18") + P("M6.5 7v10M17.5 7v10", 'stroke-opacity=".45"'),
  layoutGrid: R(3, 3, 11, 8, 1.5) + R(16, 3, 5, 8, 1.5) + R(3, 13, 5, 8, 1.5) + R(10, 13, 11, 8, 1.5),
  scroll: R(3.5, 3, 14, 18, 2) + P("M21 7v10") + P("M7.5 8h6M7.5 12h6M7.5 16h4"),
  card: R(3, 3, 18, 18, 2.5) + P("M3 12h18") + P("M7 16h7M7 18.5h4") + P("M3 12 8.2 7l3.6 3.4 3-2.6L21 12"),
  dashedFrame: DASH(R(3, 3, 18, 18, 3), "3.2 2.4"),
  headerBar: R(3, 3, 18, 18, 2) + S(3.6, 3.6, 16.8, 5.4, 0.35, 1.2) + P("M3 9h18M7 13.5h10M7 17h6"),
  footerBar: R(3, 3, 18, 18, 2) + S(3.6, 15, 16.8, 5.4, 0.35, 1.2) + P("M3 15h18M7 7.5h10M7 11h6"),
  toolbar: R(3, 6, 18, 12, 2) + R(6, 9.5, 4, 5, 1) + R(11.5, 9.5, 2.5, 5, 1) + P("M17 12h1.5"),
  floatBar: P("M5 5h14M5 8.5h9") + R(4, 13.5, 16, 7, 3.5) + DOTS("M9 17h.01M12 17h.01M15 17h.01", 2.2),
  branch: C(7, 5, 2) + C(7, 19, 2) + C(17, 7, 2) + P("M7 7v10M17 9v1a4 4 0 0 1-4 4H9.5"),
  splitter: FRAME() + P("M12 4v5.5M12 14.5V20") + R(9.5, 9.5, 5, 5, 1.2) + P("M11 12h2"),
  sectionFold: P("M4 5h16M4 19h16") + P("m8.5 10.5 3.5 3.5 3.5-3.5"),
  wrap: R(3, 4, 6, 5, 1) + R(11, 4, 5, 5, 1) + R(18, 4, 3, 5, 1) + R(3, 11.5, 4, 5, 1) + R(9, 11.5, 7, 5, 1) + R(18, 11.5, 3, 5, 1) + R(3, 19, 7, 2, 0.8),
  verticalTabs: R(3, 4, 7, 4.5, 1.2) + R(3, 10, 7, 4.5, 1.2) + R(3, 16, 7, 4, 1.2) + R(12.5, 4, 8.5, 16, 1.5),
  stepper: D(5, 12, 2.4) + C(12, 12, 2.4) + C(19, 12, 2.4) + P("M7.8 12h1.8M14.4 12h2.2"),
  glass: R(3, 4, 18, 16, 3.5) + S(3.6, 4.6, 16.8, 14.8, 0.1, 3) + P("m7.5 15 6-6M11.5 17l5-5"),
  dashHeader: R(3, 3, 18, 18, 2) + P("M3 9h18M12 9v12") + P("M6.5 6h5"),
  webview: FRAME() + P("M3 9h18") + C(12, 14.5, 3.5) + P("M8.5 14.5h7M12 11a5 5 0 0 1 0 7"),
  blur: C(12, 12, 3) + DASH(C(12, 12, 6.5), "2 2") + P("M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z", 'opacity=".3"'),
  help: C(12, 12, 9) + P("M9.6 9.6a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1.1.9-1.1 1.7M12 17h.01"),
  gradientBox: R(3, 3, 18, 18, 2) + P("M3 7.5h18", 'opacity=".2"') + P("M3 12h18", 'opacity=".5"') + P("M3 16.5h18"),
  toast: R(3, 13, 18, 7, 2.5) + P("M7 16.5h8") + D(18, 16.5, 0.9),
  crumbHeader: FRAME() + P("M3 10h18") + P("M6.5 7h2.5M11 5.7 12.3 7 11 8.3M14.5 7h3") + P("M7 14h10M7 17h6"),
  carousel: R(5, 4, 14, 12, 2) + P("M2.5 7.5v5M21.5 7.5v5") + D(9.5, 19.5, 0.9) + C(12, 19.5, 0.9) + C(14.5, 19.5, 0.9),

  // ───────────────────────── Actions & navigation ─────────────────────────
  iconButton: R(3, 3, 18, 18, 5) + P("M12 8v8M8 12h8"),
  buttonIcon: R(2.5, 7, 19, 10, 3) + C(7.5, 12, 1.8) + P("M12 12h6"),
  underline: P("M8 5v7a4 4 0 0 0 8 0V5M6 20h12"),
  print: P("M6 9V3h12v6") + P("M6 18H4a1 1 0 0 1-1-1v-6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v6a1 1 0 0 1-1 1h-2") + R(6, 14, 12, 7, 1) + P("M17.5 12h.01"),
  ctxMenu: R(3, 3, 13, 15, 2) + P("M7 7h5M7 10.5h5M7 14h3") + P("m14.5 13.5 1.8 7.5 2-3.2 3.2-2z"),
  splitButton: R(3, 7, 18, 10, 2) + P("M14 7v10") + P("m16 11 1.5 1.5L19 11"),
  navbar: R(3, 4, 18, 5, 1.8) + DOTS("M6.5 6.5h.01M17.5 6.5h.01", 2) + P("M10 6.5h4") + R(3, 11, 18, 9, 1.8),
  moon: P("M20 14.2A8 8 0 1 1 9.8 4 6.5 6.5 0 0 0 20 14.2z"),
  validateCancel: P("m3 12.5 4 4 6-8") + P("m15.5 9 5.5 5.5M21 9l-5.5 5.5"),
  share: C(18, 5.5, 2.8) + C(6, 12, 2.8) + C(18, 18.5, 2.8) + P("m8.5 10.7 7-3.9M8.5 13.3l7 3.9"),
  minimizeWin: P("M6 18h12"),
  sortArrows: P("M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"),
  rowAdd: R(3, 3, 18, 12, 2) + P("M3 8h18M9 3v12") + P("M17 16.5v5M14.5 19h5"),
  rowRemove: R(3, 3, 18, 12, 2) + P("M3 8h18M9 3v12") + P("M14.5 19h5"),
  rowCopy: R(3, 3, 18, 10, 2) + P("M3 8h18M9 3v10") + R(10.5, 15, 10, 6, 1.2) + P("M13 18h5"),
  terminal: R(3, 4, 18, 16, 2) + P("m7 9 3 3-3 3M12.5 15H17"),
  signal: P("M4 20v-3M9 20v-7M14 20V9M19 20V4"),
  cloudSync: CLOUD + P("M9.5 13.5h5l-1.4-1.4M14.5 16.5h-5l1.4 1.4"),
  logout: P("M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4") + P("m16 17 5-5-5-5M21 12H9"),
  arrowRight: P("M5 12h14") + P("m13 6 6 6-6 6"),
  tabBar: R(3, 3, 18, 18, 2) + P("M3 15.5h18") + DOTS("M7 18.3h.01M12 18.3h.01M17 18.3h.01", 2.2),
  menu: P("M4 6h16M4 12h16M4 18h16"),

  // ───────────────────────── Métier & Excel ─────────────────────────
  fx: P("M8.5 21c2.3 0 3.3-1.2 3.3-3.4V7.4c0-2.2 1-3.4 3.3-3.4") + P("M7 11h7.5") + P("m14.5 14.5 6 6M20.5 14.5l-6 6"),
  shieldCheck: P("M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z") + P("m8.8 12.2 2.4 2.4 4-4.6"),
  propertyPanel: FRAME() + P("M14 4v16") + P("M6.5 8h4M6.5 12h4M6.5 16h2") + D(17, 8, 0.9),
  bold: P("M7 4h6a3.5 3.5 0 0 1 0 7H7zM7 11h7.5a3.5 3.5 0 0 1 0 7H7z"),
  scanBarcode: CORNERS + P("M7.5 8v8M10.5 8v8M14 8v8M16.5 8v8"),
  barcode: P("M4 5v14M11 5v14M17 5v14", 'stroke-width="2.4"') + P("M7.5 5v14M14 5v14M20 5v14", 'stroke-width="1"'),
  keypad: R(4, 2.5, 16, 19, 3) + DOTS("M8.5 7h.01M12 7h.01M15.5 7h.01M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 16h.01M12 16h.01M15.5 16h.01", 2.4),
  receipt: P("M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21z") + P("M9 8h6M9 12h6M9 16h3"),
  receiptPrint: P("M7 3h10v7") + P("M7 3v7") + R(3, 10, 18, 7, 2) + P("M7 14h10v7l-1.7-1.2L13.6 21l-1.6-1.2L10.4 21l-1.7-1.2L7 21z") + D(18, 12.5, 0.8),
  coins: E(12, 6, 7, 3) + P("M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6") + P("M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"),
  banknote: R(2.5, 6, 19, 12, 2) + C(12, 12, 2.8) + P("M6 12h.01M18 12h.01", 'stroke-width="2.2"'),
  clipboard: R(5, 4.5, 14, 17, 2) + R(9, 2.5, 6, 3.5, 1.2) + P("M8.5 11h7M8.5 14.5h7M8.5 18h4"),
  swapCircle: C(12, 12, 9) + P("M8 10h8l-2.3-2.3M16 14H8l2.3 2.3"),
  network: C(6, 6, 2.5) + C(18, 6, 2.5) + C(12, 18, 2.5) + P("M8.5 6h7M7.3 8.2l3.5 7.6M16.7 8.2l-3.5 7.6"),
  logLines: FRAME() + P("M7 9h.01M10 9h7M7 13h.01M10 13h7M7 17h.01M10 17h4"),
  plug: P("M9 2.5v4.5M15 2.5v4.5M6.5 7h11v3.5a5.5 5.5 0 0 1-11 0z") + P("M12 16v5.5"),
  sheetRules: FRAME() + P("M3 9.5h18M3 14.5h18M9.5 9.5V20") + S(9.9, 9.9, 10.7, 4.2, 0.35, 0) + S(3.4, 15, 5.7, 4.6, 0.2, 0),
  userCheck: C(9, 8, 3.5) + P("M2.5 20a6.5 6.5 0 0 1 13 0") + P("m16.5 11 2 2 4-4.5"),
  calculator: R(5, 2.5, 14, 19, 2.2) + R(8, 5.5, 8, 3.5, 0.6) + DOTS("M8.5 13h.01M12 13h.01M15.5 13h.01M8.5 17h.01M12 17h.01M15.5 17h.01", 2.2),

  // ───────────────────────── Capture, IA, cloud & composants modernes ─────────────────────────
  scanQr: CORNERS + R(8, 8, 3, 3, 0.4) + R(13, 8, 3, 3, 0.4) + R(8, 13, 3, 3, 0.4) + P("M13.5 14h2.5v2"),
  nfc: P("M5 8.5a5 5 0 0 1 0 7M9 6a9 9 0 0 1 0 12M13 3.5a13 13 0 0 1 0 17") + D(17.5, 12, 1.6),
  fingerprint: P("M12 10.5a2 2 0 0 0-2 2c0 1-.1 2.5-.3 4M14 13.5c0 2.4 0 6.2-1 8.5M17.3 21c.1-.6.4-2.3.5-3M3 12.5A9 9 0 0 1 19.5 7.2M21.5 15.5c.2-2 .1-5.3 0-6M5.5 19c.5-1.5 1-4.5 1-7.5a5.5 5.5 0 0 1 .4-2M9 6.8a5.5 5.5 0 0 1 8.5 4.7v2.2"),
  locate: C(12, 12, 3) + C(12, 12, 7.5) + P("M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"),
  compass: C(12, 12, 9) + P("m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"),
  bluetooth: P("m7 7.5 10 9-5 4.5V3l5 4.5-10 9"),
  chatAI: BUBBLE + P("M12 6.2l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9z"),
  summaryAI: P("M3.5 6h9M3.5 11h6.5M3.5 16h9") + P("M17.5 9.5l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1z"),
  translate: P("M3 5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H8l-3 2.7v-2.7a2 2 0 0 1-2-2z") + P("M10 15.5v1.5a2 2 0 0 0 2 2h3.5l3.2 2.5v-2.5h.3a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2H17") + P("M6 6.5h5M8.5 5.5v1M7 9c1.4-.5 2.4-1.5 3.2-2.5"),
  waveform: P("M3.5 10v4M7.5 7v10M12 4v16M16.5 8v8M20.5 10.5v3"),
  speaker: P("M11 5 6.5 9H3.5v6h3L11 19z") + P("M15 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"),
  scanText: CORNERS + P("M8 9h8M8 12h8M8 15h5"),
  target: C(12, 12, 9) + C(12, 12, 5) + D(12, 12, 1.6),
  tag: P("M3 12V4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9z") + D(7.8, 7.8, 1.2),
  smile: C(12, 12, 9) + P("M8 14.2a5 5 0 0 0 8 0") + DOTS("M9 9.6h.01M15 9.6h.01", 2.2),
  broadcast: D(12, 12, 2) + P("M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8"),
  commentsTwo: P("M3 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8l-3 3v-3a2 2 0 0 1-2-2z") + P("M17.5 9H19a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2v3l-3-3h-5a2 2 0 0 1-2-2v-.5"),
  history: P("M3 12a9 9 0 1 0 3-6.7L3 8") + P("M3 3v5h5") + P("M12 7.5V12l3 2"),
  bell: P("M18 8.5a6 6 0 0 0-12 0c0 6.5-3 8.5-3 8.5h18s-3-2-3-8.5") + P("M13.7 21a2 2 0 0 1-3.4 0"),
  rewind: P("M11 6.5v11L3.5 12zM20.5 6.5v11L13 12z"),
  merge: C(6, 5, 2.2) + C(6, 19, 2.2) + C(18, 12, 2.2) + P("M6 7.2v9.6M6 8.5c0 3.5 4 3.5 9.8 3.5"),
  inbox: P("M22 12h-6l-2 3h-4l-2-3H2") + P("M5.5 5.1 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"),
  activity: P("M3 12h4l3-8 4 16 3-8h4"),
  wand: P("m4 20 9-9") + P("m12 6.5 5.5 5.5 2.5-2.5L14.5 4z") + P("M19 15v3M17.5 16.5h3M5 4v2.5M3.8 5.2h2.4"),
  playCircle: C(12, 12, 9) + P("m10 8.5 5.5 3.5-5.5 3.5z"),
  floatTabs: R(4, 3.5, 7, 4, 2) + R(13, 3.5, 7, 4, 2) + R(3, 10, 18, 11, 2.5),
  plusCircle: C(12, 12, 9) + P("M12 8v8M8 12h8"),
  creditCard: R(2.5, 5, 19, 14, 2.2) + P("M2.5 10h19M6 15h4"),
  payPhone: R(7, 2.5, 10, 19, 2.5) + P("m9.7 12.3 1.8 1.8 3-3.4M11 19h2"),
  cart: P("M3 4h2.5l2.2 11h10.6l2-8H6.6") + C(9.3, 19.2, 1.4) + C(17, 19.2, 1.4),
  truck: P("M2.5 6a1 1 0 0 1 1-1H14v11H2.5z") + P("M14 9h4.2l3.3 3.5V16H14") + C(7, 17.5, 2) + C(17.5, 17.5, 2),
  boxCheck: P("M21 11.5V7.5L12 3 3 7.5v9L12 21") + P("m3 7.5 9 4.5 9-4.5M12 12v9") + P("m15.5 18.5 2 2 3.8-4"),
  award: C(12, 9, 6) + P("m8.7 14.3-1.7 7 5-2.7 5 2.7-1.7-7") + P("m10 9 1.4 1.4 2.8-3"),
  route: C(5, 18, 2) + C(19, 6, 2) + P("M7 18h6.5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6H17"),
  skeleton: S(3, 4, 7, 7, 0.28, 3.5) + S(12, 5, 9, 2.2, 0.28, 1.1) + S(12, 9, 6, 2.2, 0.28, 1.1) + S(3, 14, 18, 2.2, 0.28, 1.1) + S(3, 18.2, 12, 2.2, 0.28, 1.1),
  swipeDrawer: FRAME() + P("M15 4v16") + P("M11 12H6.5M8.8 9.8 6.5 12l2.3 2.2"),
  pullDown: P("M12 3.5v10M8 10l4 4 4-4") + P("M4.5 18.5c3 2.6 12 2.6 15 0"),

  // ───────────────────────── Navigation, affichage, retours ─────────────────────────
  user: C(12, 8, 4) + P("M4 21a8 8 0 0 1 16 0"),
  statusBadge: R(3, 7, 18, 10, 5) + D(8, 12, 2) + P("M13 12h5"),
  spinner: P("M21 12a9 9 0 1 1-6.2-8.55"),
  alertBox: R(3, 5, 18, 14, 2) + P("M12 9v4M12 16.2h.01"),
  emptyState: DASH(P("M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z")) + P("M14 3v5h5"),

  // ───────────────────────── Excel & feuilles de calcul ─────────────────────────
  formulaBar: R(2.5, 6.5, 19, 11, 2) + P("M10.5 6.5v11") + P("M5 14.2v-2.4a1.4 1.4 0 0 1 1.4-1.4h.6M4.4 12.2h2.8") + P("M13.5 12h5"),
  nameBox: R(2.5, 7, 10, 10, 2) + P("M5.5 12h4") + P("m15 11 2.2 2.2L19.4 11"),
  sheetTabs: R(3, 3.5, 18, 12.5, 1.8) + P("M3 9h18M9.5 3.5V16") + P("M4.5 16.5 6 20.5h6l1.5-4"),
  validationList: R(3, 3.5, 18, 6, 2) + P("m15.6 5.7 1.7 1.7 1.7-1.7M6.5 6.5h5") + R(3, 11.5, 18, 9, 1.5) + P("M6.5 15h6M6.5 18h4"),
  slicer: R(4, 3, 16, 18, 2) + P("M4 8h16") + P("M13.5 5.5h3") + S(6.5, 10.5, 11, 3.2, 0.3, 1) + R(6.5, 15.5, 11, 3.2, 1),
  timelineSlider: P("M3 12h18") + R(8, 8, 8, 8, 1.5) + P("M4.5 9.5v5M19.5 9.5v5"),
  codeButton: R(2.5, 6.5, 19, 11, 3) + P("m8.5 10.3-2 1.7 2 1.7M15.5 10.3l2 1.7-2 1.7M13 9.5l-2 5"),
  scrollbarV: R(8.5, 2.5, 7, 19, 3.5) + F(9.8, 8, 4.4, 7, 2.2),
  noteSticky: P("M4 5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v9l-6 6H5a1 1 0 0 1-1-1z") + P("M14 20v-5a1 1 0 0 1 1-1h5"),

  // ───────────────────────── Site web ─────────────────────────
  hero: FRAME() + P("M7 9.5h10M7 12.5h6") + R(7, 15.2, 4.5, 2.4, 1.2),
  cta: R(3, 8, 18, 8, 4) + P("M9 12h6M12.5 9.5 15 12l-2.5 2.5"),
  features: C(6, 7.5, 2) + C(12, 7.5, 2) + C(18, 7.5, 2) + P("M4 13.5h4M10 13.5h4M16 13.5h4M4.5 17h3M10.5 17h3M16.5 17h3"),
  statsBars: P("M5 20V11M12 20V4M19 20v-6"),
  quote: P("M10 17H5.5a1 1 0 0 1-1-1v-4.5a4 4 0 0 1 4-4M19.5 17H15a1 1 0 0 1-1-1v-4.5a4 4 0 0 1 4-4"),
  pricing: R(2.5, 8, 5.5, 11, 1.2) + R(9.25, 4, 5.5, 15, 1.2) + R(16, 8, 5.5, 11, 1.2) + P("M11 9h2"),
  faq: BUBBLE + P("M9.8 8.4a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .7-1 1.4M12 13.8h.01"),
  whatsapp: P("M3.5 20.5 5 16a8.5 8.5 0 1 1 3.3 3.2z") + P("M9 9.2c.2 2.2 2.6 4.6 4.8 4.8l1.1-1.1-1.9-.9-.8.7c-.9-.4-1.7-1.2-2.1-2.1l.7-.8-.9-1.9z"),
  social: C(12, 12, 2.4) + C(5.5, 6, 2) + C(18.5, 6, 2) + C(5.5, 18, 2) + C(18.5, 18, 2) + P("m10 10.4-3-3M14 10.4l3-3M10 13.6l-3 3M14 13.6l3 3"),

  // ───────────────────────── Interface de la boîte à outils ─────────────────────────
  toolbox: P("M3 9.5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z") + P("M8.5 7.5V6a1.6 1.6 0 0 1 1.6-1.6h3.8A1.6 1.6 0 0 1 15.5 6v1.5") + P("M3 13.5h18") + R(10.2, 11.7, 3.6, 3.6, 0.8),
  grip: DOTS("M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01", 2.6),
  search: C(10.5, 10.5, 6.5) + P("m20 20-4.9-4.9"),
  puzzleBlock: rbShape("puzzle") ?? "",
};

// ───────────────────────── Table composant → icône ─────────────────────────
// Les noms sans définition locale se résolvent dans ribbon-icons.ts (table, list, chart, kpi, input…).
const ICON_BY_ID: Record<string, string> = {
  // Entrées & formulaires
  "input.textfield": "input", "input.textarea": "textArea", "input.numberinput": "counter", "input.champ.monetaire": "currency",
  "input.champ.pourcentage": "percent", "input.champ.code.postal": "postal", "input.champ.numero.telephone": "phoneHandset",
  "input.champ.email": "mail", "input.passwordinput": "passwordField", "input.searchinput": "searchField", "input.switch": "switch",
  "input.checkbox": "checkbox", "input.checkboxgroup": "checkGroup", "input.radio": "radio", "input.dropdown": "dropdown",
  "input.searchable.select": "selectSearch", "input.tags.chips": "chips", "input.date": "datepicker", "input.timepicker": "clock",
  "input.daterangepicker": "calendarRange", "input.colorpicker": "palette", "input.slider": "slider", "input.rangeslider": "rangeSlider",
  "input.filepicker": "paperclip", "input.signaturepad": "signature",
  // Formulaires avancés
  "input.datepicker.popup": "calendarPopup", "input.datepicker.inline": "calendarGrid", "input.datepicker.strip": "calendarStrip",
  "input.datepicker.wheel": "pickerWheel", "input.datepicker.fields": "dateFields", "input.file.dropzone": "dropzone",
  "input.signature": "signature", "input.rating.stars": "ratingStar", "input.range.numeric": "rangeTicks", "input.otp.code": "otp",
  // Données & tableaux
  "data.datagrid": "table", "data.excel.tableau.cellules": "sheet", "data.tableau.pagine.tri": "tablePage",
  "data.tableau.filtres.colonne": "tableFilter", "data.cellules.modifiables": "cellEdit", "data.tableau.regroupement.lignes": "tableGroup",
  "data.tableau.croise.dynamique": "pivot", "layout.arbre.treegrid": "tree", "data.tableau.bord.kpi": "dashboard",
  "layout.carte.donnees.unique": "kpi", "layout.listview": "list", "layout.listtile": "listTile", "layout.expansiontile": "expandTile",
  "layout.reorderablelist": "reorderList", "layout.cardgrid": "cardGrid", "layout.breadcrumb": "breadcrumb",
  "layout.pagination.numerique.simple": "pagination", "layout.tooltip": "tooltip", "layout.badge.notification.numerique": "badgeCount",
  "layout.chip.tag": "chipX", "layout.linearprogress": "progressBar", "layout.circularprogress": "progressRing", "layout.gaugechart": "gauge",
  "layout.timeline.chronologie.evenements": "timelineEvents", "layout.matrice.risques.scoring": "riskMatrix",
  "layout.calendrier.mensuel.interactif": "calendarMonth", "layout.vue.planning.agenda": "agenda", "data.tableau.suivi.projet": "gantt",
  "data.colonnes.glisser": "columnsDrag", "layout.matrice.correlation": "correlation", "layout.section.notes.commentaires": "commentBubble",
  "layout.fil.actualites.activites": "feedCards", "layout.indicateur.tendance": "trendUp", "layout.panneau.comparaison.cote": "compare",
  "data.tableau.recapitulatif.lignes": "totals", "layout.grille.selection.cellules": "cellSelect", "chart.sparkline": "sparkline",
  "layout.indicateur.feu.tricolore": "trafficLight", "layout.panneau.resume.financier": "wallet", "data.sticky.header": "tableHeader",
  "data.pied.page.tableau": "tableFooter", "data.table.sortable": "tableSort", "data.list.filterable": "tableFilter",
  "data.timeline.events": "timelineEvents", "data.calendar.view": "calendarGrid", "media.image.gallery": "gallery", "data.datatable.moderne": "datatable",
  // Graphiques & visualisation
  "chart.linechart": "lineChart", "chart.comparaison": "compareLines", "chart.areachart": "areaChart", "chart.barchart": "chart",
  "chart.graphique.barres.horizontales": "barH", "chart.graphique.colonnes.empilees": "stackedCols", "layout.histogramme.distribution": "histogram",
  "chart.piechart": "pie", "chart.donutchart": "donut", "chart.radarchart": "radar", "chart.scatterplot": "scatter", "chart.bubblechart": "bubble",
  "chart.graphique.cascade": "waterfall", "chart.graphique.entonnoir": "funnelChart", "chart.radialbar": "radialBar", "layout.heatmap": "heatmap",
  "chart.graphique.boursier": "candlestick", "layout.boxplot.statistiques": "boxplot", "chart.barres.lignes": "comboChart",
  "chart.speedometer": "speedometer", "chart.carte.geographique.interactive": "map", "layout.carte.repartition.points": "mapDots",
  "layout.orgchart": "orgChart", "layout.arbre.decision.visuel": "decisionTree", "layout.flowchart": "flow", "chart.graphique.pareto": "pareto",
  "chart.graphique.projection.financiere": "projection", "layout.indicateur.delta.budgetaire": "plusMinus", "chart.mini.graphique.performance": "miniBars",
  "chart.graphique.radar.financier": "radar", "layout.wordcloud": "wordcloud", "chart.chronologie.graphique.jalons": "milestones",
  "layout.matrice.bcg": "bcg", "layout.ensembles": "venn", "chart.graphique.polaire": "polarArea", "layout.arborescence": "tree",
  "chart.panneau.legende.graphique": "legend", "chart.selecteur.periode.graphiques": "calendarRange", "chart.filtre.serie.donnees": "filter",
  "chart.bouton.zoom.graphique": "zoomPlus",
  // Dessin & cartographie
  "draw.zone.dessin": "pencil", "draw.tableau.blanc": "whiteboard", "draw.schema.annote": "annotate", "draw.legendes.placer": "labels",
  "draw.repere.cartesien": "axes", "draw.traceur.fonctions": "curve", "draw.carte.reperes": "map", "draw.papier.quadrille": "quadrille",
  "draw.droite.numerique": "numberLine", "draw.frise.chronologique": "timeline", "draw.diagramme.flux": "flow", "draw.carte.mentale": "mindmap",
  "draw.forme.rectangle": "rect", "draw.forme.ellipse": "ellipse", "draw.forme.ligne": "line", "draw.forme.fleche": "arrow",
  "draw.forme.triangle": "triangle", "draw.forme.etoile": "starShape",
  // Mise en page & conteneurs
  "layout.container": "frame", "layout.expansionpanel": "accordion", "layout.tabscontainer": "tabs", "layout.drawer.sidebar": "drawer",
  "layout.modaldialog": "modal", "layout.boite.dialogue.confirmation": "dialogConfirm", "layout.divider": "dividerH", "layout.diviseur.vertical": "dividerV",
  "layout.grille.mise.page": "layoutGrid", "layout.scrollview": "scroll", "layout.cardcontainer": "card", "layout.conteneur.bordure.personnalisee": "dashedFrame",
  "layout.pageheader": "headerBar", "layout.footer": "footerBar", "layout.toolbar": "toolbar", "layout.barre.actions.flottante": "floatBar",
  "layout.panneau.affichage.conditionnel": "branch", "layout.splitter": "splitter", "layout.tete.section.repliable": "sectionFold",
  "layout.wrapgrid": "wrap", "layout.panneau.onglets.verticaux": "verticalTabs", "layout.stepper": "stepper", "layout.glassmorphism.card": "glass",
  "layout.dropzone": "dropzone", "layout.panneau.filtres.avances": "sliders", "data.tete.tableau.bord": "dashHeader", "layout.iframe.webview": "webview",
  "layout.flou": "blur", "layout.panneau.aide.contextuelle": "help", "layout.spacer.sizedbox": "sameWidth", "layout.conteneur.fond.degrade": "gradientBox",
  "layout.snackbar.toast": "toast", "layout.tete.page.fil": "crumbHeader", "layout.carousel.slideshow": "carousel", "layout.grille.disposition.fixe": "grid",
  // Actions & navigation
  "layout.button": "button", "layout.bouton.icone.integree": "buttonIcon", "layout.textbutton": "underline", "layout.bouton.exportation.donnees": "upload",
  "layout.bouton.impression.directe": "print", "layout.refreshbutton": "refresh", "layout.contextmenu": "ctxMenu", "layout.dropdownbutton": "splitButton",
  "layout.navbar": "navbar", "layout.sidebarmenu": "panelLeft", "layout.clair.sombre": "moon", "layout.selecteur.langue.internationalisation": "globe",
  "layout.valider.annuler": "validateCancel", "layout.bouton.reinitialisation.formulaire": "resetLayout", "layout.undo": "undo", "layout.redo": "redo",
  "layout.bouton.verrouillage.deverrouillage": "lock", "layout.bouton.copie.rapide": "duplicate", "layout.bouton.partage.rapport": "share",
  "layout.bouton.aide.documentation": "book", "layout.lien.hypertexte.cliquable": "link", "layout.closebutton": "close", "layout.minimize": "minimizeWin",
  "layout.maximize": "maximize", "layout.selecteur.mode.affichage": "monitor", "layout.bouton.tri.rapide": "sortArrows", "data.bouton.ajout.ligne": "rowAdd",
  "layout.bouton.suppression.ligne": "rowRemove", "layout.bouton.duplication.element": "rowCopy", "layout.bouton.execution.script": "terminal",
  "layout.selecteur.periode.rapide": "calendarRange", "layout.bouton.bascule.mode": "switch", "layout.indicateur.statut.connexion": "signal",
  "layout.bouton.synchronisation.cloud": "cloudSync", "layout.bouton.deconnexion.verrouillage": "logout",
  // Composants métier & Excel
  "layout.calculateur.formule.dynamique": "fx", "layout.validateur.coherence.donnees": "shieldCheck", "layout.inspecteur": "eye",
  "layout.richtexteditor": "bold", "layout.visionneuse.documents.pdf": "pdf", "layout.lecteur.codes.barres": "scanBarcode",
  "layout.generateur.codes.barres": "barcode", "layout.pave.numerique.tactile": "keypad", "layout.pour.factures": "amountWords",
  "data.tableau.amortissement.pret": "coins", "layout.grille.calcul.paie": "banknote", "layout.formulaire.saisie.notes": "clipboard",
  "layout.matrice.conversion.unites": "exchange", "layout.selecteur.taux.change": "swapCircle", "data.tableau.suivi.stock": "box",
  "layout.matrice.validation.hierarchique": "network", "layout.pos": "tagPercent", "data.tableau.bord.ventes": "chart", "layout.visionneuse.journaux.erreurs": "logLines",
  "layout.panneau.configuration.connexions": "plug", "layout.editeur.regles.mise": "sheetRules", "layout.generateur.recus.caisse": "receiptPrint",
  "data.tableau.suivi.presences": "userCheck", "layout.grille.planification.ressources": "gantt", "data.tableau.bord.executif": "dashboard",
  // Capture, IA, cloud & composants modernes
  "layout.lecteur.code.qr": "scanQr", "layout.scanner.code.barres": "scanBarcode", "layout.generateur.dynamique.qr": "qr", "layout.composant.camera.prise": "camera",
  "data.enregistreur.audio.notes": "mic", "layout.lecteur.nfc.rfid": "nfc", "layout.lecteur.empreintes.digitales": "fingerprint",
  "layout.geolocalisation.gps.temps": "locate", "layout.boussole.capteur.orientation": "compass", "layout.ble": "bluetooth",
  "data.boite.chat.assistant": "chatAI", "layout.champ.resume.automatique": "summaryAI", "layout.traducteur.texte.instantane": "translate",
  "layout.saisie.vocale.vers": "waveform", "layout.synthese.vocale": "speaker", "layout.reconnaissance.optique.caracteres": "scanText",
  "layout.indicateur.score.predictif": "target", "layout.recommandateur.intelligent.articles": "sparkle", "layout.analyseur.sentiment": "smile",
  "layout.generateur.tags.automatiques": "tag", "layout.indicateur.presence.direct": "broadcast", "layout.fil.commentaires.collaboratif": "commentsTwo",
  "layout.historique.modifications.curseur": "history", "layout.bouton.synchronisation.cloud.2": "cloudSync", "layout.gestionnaire.partage.lien": "link",
  "data.tableau.bord.notifications": "bell", "layout.rollback.restauration": "rewind", "layout.indicateur.conflit.fusion": "merge",
  "layout.boite.messagerie.interne": "inbox", "layout.flux.activites.temps": "activity", "layout.design.futuriste": "wand", "layout.glassmorphism": "glass",
  "layout.selecteur.theme.dynamique": "palette", "layout.carrousel.images.bannieres": "carousel", "layout.composant.tirage.vers": "pullDown",
  "data.skeleton.loader": "skeleton", "layout.swipe.drawer": "swipeDrawer", "layout.lottie.animations": "playCircle", "layout.onglets.flottants.effet": "floatTabs",
  "layout.bouton.action.flottant": "plusCircle", "layout.widget.saisie.carte": "creditCard", "layout.bouton.paiement.mobile": "payPhone",
  "layout.calculateur.pourboire.interactif": "calculator", "layout.generateur.facture.format": "receipt", "chart.affichage.convertisseur.devises": "swapCircle",
  "layout.panneau.resume.panier": "cart", "layout.selecteur.mode.livraison": "truck", "layout.indicateur.progression.commande": "boxCheck",
  "layout.badges.certification.securite": "award", "data.tableau.suivi.flux": "waterfall",
  // Navigation & menus
  "navigation.back": "arrowLeft", "navigation.forward": "arrowRight", "navigation.breadcrumb.trail": "breadcrumb", "layout.sidebar.navigation": "panelLeft",
  "navigation.tabbar": "tabBar", "navigation.contextmenu": "ctxMenu", "navigation.pagination": "pagination",
  // Affichage & contenu
  "display.user.avatar": "user", "display.status.badge": "statusBadge", "display.tooltip": "tooltip", "display.accordion": "accordion",
  "display.content.card": "card", "display.divider.horizontal": "dividerH", "display.loading.spinner": "spinner", "display.progress.bar": "progressBar",
  "display.alert.banner": "alertBox", "overlay.modal.dialog": "modal", "overlay.side.drawer": "drawer", "content.pdf.reader": "pdf",
  "media.video.player": "video", "content.game.canvas": "gamepad",
  // Actions & retours, appareil
  "action.menu": "menu", "action.icon.button": "iconButton", "feedback.toast.notification": "toast", "feedback.empty.state": "emptyState",
  "system.network.status": "wifi",
  // Excel & feuilles de calcul
  "excel.formula.bar": "formulaBar", "excel.name.box": "nameBox", "excel.worksheet.tab": "sheetTabs", "excel.cell.grid": "sheet",
  "excel.data.validation.list": "validationList", "excel.slicer": "slicer", "excel.timeline.filter": "timelineSlider", "excel.vba.command.button": "codeButton",
  "excel.form.checkbox": "checkbox", "excel.form.option.button": "radio", "excel.form.listbox": "select", "excel.form.scrollbar": "scrollbarV",
  "excel.pivot.table": "pivot", "excel.chart": "chart", "excel.cell.note": "noteSticky",
  // Site web
  "site.hero": "hero", "site.cta": "cta", "site.features": "features", "site.stats": "statsBars", "site.testimonial": "quote", "site.pricing": "pricing",
  "site.faq": "faq", "site.whatsapp": "whatsapp", "site.call": "phoneHandset", "site.contact.whatsapp": "whatsapp", "site.social": "social",
  "site.map": "pin", "site.footer": "footerBar",
};

/** Types natifs (champ `native` du catalogue) → icône. */
const ICON_BY_NATIVE: Record<string, string> = {
  label: "tText", image: "image", kpi: "kpi", chart: "chart", table: "table", input: "input", checkbox: "checkbox", switch: "switch", slider: "slider",
  dropdown: "dropdown", select: "select", radio: "radio", button: "button", panel: "panel", pdfreader: "pdf", networkstatus: "wifi", qrscanner: "scanQr",
  camera: "camera", audiorecorder: "mic", gamecanvas: "gamepad", video: "video", drawing: "pencil", datatable: "datatable", datepicker: "datepicker",
};

/** Mots-clés de secours (composants d'extensions ou ajoutés plus tard, absents de la table ci-dessus). */
const KEYWORD_RULES: Array<[RegExp, string]> = [
  [/search|recherch/, "searchField"], [/date|calendar|calendrier/, "datepicker"], [/time|heure|clock/, "clock"], [/mail/, "mail"], [/phone|tel/, "phoneHandset"],
  [/password|motdepasse/, "passwordField"], [/switch|toggle|bascule/, "switch"], [/checkbox|case/, "checkbox"], [/radio/, "radio"], [/slider|curseur/, "slider"],
  [/dropdown|select|liste.deroul/, "dropdown"], [/input|textfield|champ|saisie/, "input"],
  [/pie|camembert/, "pie"], [/donut/, "donut"], [/line.?chart|courbe/, "lineChart"], [/area/, "areaChart"], [/radar/, "radar"], [/scatter|nuage/, "scatter"],
  [/gauge|jauge|speedo/, "gauge"], [/heatmap|chaleur/, "heatmap"], [/chart|graph|bar/, "chart"], [/kpi|metric|indicateur/, "kpi"],
  [/pivot|croise/, "pivot"], [/datagrid|table|tableau|grid|grille/, "table"], [/tree|arbre/, "tree"], [/list|liste/, "list"],
  [/navbar|nav|menu|sidebar|tabbar/, "navbar"], [/breadcrumb|fil.ariane/, "breadcrumb"], [/pagination/, "pagination"], [/stepper|etape/, "stepper"],
  [/modal|dialog|dialogue/, "modal"], [/drawer|tiroir/, "drawer"], [/toast|snackbar|notification/, "toast"], [/alert|alerte/, "alertBox"], [/badge/, "badgeCount"],
  [/avatar|user|utilisateur/, "user"], [/card|carte/, "card"], [/accordion|expansion/, "accordion"], [/tabs|onglet/, "tabs"], [/divider|separat/, "dividerH"],
  [/progress|progression/, "progressBar"], [/spinner|loader|chargement/, "spinner"], [/skeleton/, "skeleton"],
  [/pdf/, "pdf"], [/video/, "video"], [/audio|micro/, "mic"], [/image|photo|picture/, "image"], [/camera/, "camera"], [/qr/, "qr"], [/barcode|code.?barre/, "barcode"],
  [/map|carte.geo|gps|locali/, "map"], [/chat|message/, "commentBubble"], [/mail|inbox/, "inbox"], [/share|partage/, "share"], [/cloud|sync/, "cloudSync"],
  [/print|impri/, "print"], [/export|upload/, "upload"], [/import|download|telecharg/, "download"], [/delete|supprim|trash/, "trash"], [/copy|duplic/, "duplicate"],
  [/undo|annuler/, "undo"], [/redo|r[ée]tablir/, "redo"], [/refresh|actualis/, "refresh"], [/lock|verrou/, "lock"], [/link|lien/, "link"], [/help|aide|faq/, "help"],
  [/button|bouton|action|cta/, "button"], [/text|label|titre|paragraph/, "tText"], [/web|site|iframe/, "webview"], [/game|jeu/, "gamepad"], [/sensor|capteur/, "locate"],
];

/** Icône (nom) de chaque catégorie de la Bibliothèque. */
const ICON_BY_CATEGORY: Record<string, string> = {
  "Entrées & formulaires": "input", "Formulaires avancés": "clipboard", "Données & tableaux": "table", "Graphiques & visualisation": "chart",
  "Graphiques & KPI": "chart", "Dessin & cartographie": "pencil", "Mise en page & conteneurs": "frame", "Mise en page": "frame", "Conteneurs": "frame",
  "Actions": "button", "Actions & boutons": "button", "Actions & navigation": "button", "Actions & retours": "button", "Navigation": "navbar",
  "Navigation & menus": "navbar", "Composants métier & Excel": "calculator", "Capture, IA, cloud & composants modernes": "sparkle",
  "Affichage & contenu": "card", "Texte & contenu": "tText", "Médias": "image", "Retours & notifications": "bell", "Appareil & système": "phone",
  "Excel & feuilles de calcul": "sheet", "Site web": "globe", "Autres composants": "puzzle",
};

export interface IconSubject { id?: string; name?: string; native?: string; category?: string; base?: string }

/** Table id → nom d'icône (exposée pour les tests de couverture). */
export const COMPONENT_ICON_BY_ID: Readonly<Record<string, string>> = ICON_BY_ID;

/** Vrai quand le nom désigne un pictogramme existant (local ou ruban). */
export function hasComponentIcon(name: string): boolean { return name in SHAPES || rbShape(name) !== undefined; }
/** Noms d'icônes locaux (hors ruban). */
export const COMPONENT_ICON_NAMES = Object.keys(SHAPES);

/** Résout le nom de l'icône d'un composant : id exact → type natif → mots-clés → catégorie. */
export function componentIconName(item: IconSubject): string {
  const id = (item.id ?? "").toLowerCase();
  const exact = ICON_BY_ID[id];
  if (exact && hasComponentIcon(exact)) return exact;
  if (item.native && ICON_BY_NATIVE[item.native]) return ICON_BY_NATIVE[item.native];
  const text = `${id} ${item.name ?? ""}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  for (const [rule, icon] of KEYWORD_RULES) if (rule.test(text)) return icon;
  return categoryIconName(item.category ?? "");
}
export function categoryIconName(category: string): string { return ICON_BY_CATEGORY[category] ?? "puzzle"; }

/** SVG inline d'une icône par son nom (jamais de glyphe texte ; nom inconnu → pièce de puzzle). */
export function ciIcon(name: string, size = 22, cls = "ci-svg"): string {
  const body = SHAPES[name] ?? rbShape(name) ?? SHAPES.puzzleBlock ?? "";
  return `<svg class="${cls}" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}
/** Icône d'un composant du catalogue (Bibliothèque, palette flottante, panneau Propriétés). */
export function componentIcon(item: IconSubject, size = 22): string { return ciIcon(componentIconName(item), size); }
/** Icône d'une catégorie de la Bibliothèque. */
export function categoryIcon(category: string, size = 16): string { return ciIcon(categoryIconName(category), size); }
