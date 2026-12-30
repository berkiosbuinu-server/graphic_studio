// Icônes SVG des rubans (grille 24 × 24, trait `currentColor`, style outline cohérent).
// Elles héritent de la couleur du bouton (survol, actif, thème sombre) et se dimensionnent via la taille de police du .rb-ico.

const P = (d: string) => `<path d="${d}"/>`;
const R = (x: number, y: number, w: number, h: number, r = 2) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const C = (cx: number, cy: number, r: number) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
/** Pleine (sans trait) : petites barres des icônes d'alignement. */
const F = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="currentColor" stroke="none"/>`;

const FOLDER = "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z";

const SHAPES: Record<string, string> = {
  // ── Accueil ──
  undo: P("M9 14 4 9l5-5") + P("M4 9h10a6 6 0 0 1 0 12h-3"),
  redo: P("m15 14 5-5-5-5") + P("M20 9H10a6 6 0 0 0 0 12h3"),
  duplicate: R(9, 9, 12, 12) + P("M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"),
  trash: P("M4 7h16") + P("M10 11v6M14 11v6") + P("M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12") + P("M9 7V4h6v3"),
  arrowUp: P("M12 19V5") + P("m5 12 7-7 7 7"),
  arrowDown: P("M12 5v14") + P("m19 12-7 7-7-7"),
  lock: R(5, 11, 14, 10) + P("M8 11V7a4 4 0 0 1 8 0v4"),
  unlock: R(5, 11, 14, 10) + P("M8 11V7a4 4 0 0 1 7.5-2"),
  group: R(3, 3, 7, 7) + R(14, 14, 7, 7) + P("M14 6h4a3 3 0 0 1 3 3v1M10 18H6a3 3 0 0 1-3-3v-1"),
  ungroup: R(3, 3, 7, 7) + R(14, 14, 7, 7) + `<path d="M14 6h3M18 9v1M10 18H7M6 15v-1" stroke-dasharray="1.5 2.5"/>`,
  save: P("M5 3h11l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z") + P("M7 3v6h8V3") + R(7, 14, 10, 7, 1),
  download: P("M12 4v11") + P("m7 11 5 5 5-5") + P("M5 20h14"),
  folderOpen: P("M3 18V6a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v2") + P("M3 18l2.6-7.2A2 2 0 0 1 7.5 9.5H21a1 1 0 0 1 .95 1.3L19.6 18a2 2 0 0 1-1.9 1.4H5a2 2 0 0 1-2-1.4z"),
  refresh: P("M20 11a8 8 0 0 0-14.5-4.5L3 9") + P("M3 4v5h5") + P("M4 13a8 8 0 0 0 14.5 4.5L21 15") + P("M21 20v-5h-5"),
  folderSave: P(FOLDER) + P("M12 10v6") + P("m9.5 13.5 2.5 2.5 2.5-2.5"),
  folderZip: P(FOLDER) + P("M12 9v1M12 12v1M12 15v2"),
  archiveBox: R(3, 4, 18, 5, 1) + P("M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9") + P("M10 13h4"),
  // ── Interfaces / catalogue / module ──
  newWindow: R(3, 4, 18, 16, 2) + P("M3 9h18") + P("M12 12v5M9.5 14.5h5"),
  dupWindow: R(8, 8, 13, 12, 2) + P("M5 16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2") + P("M8 12h13"),
  func: P("M15 4h-1.5a3 3 0 0 0-3 3v10a3 3 0 0 1-3 3H6") + P("M7 11h7"),
  star: P("m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
  trashFile: P("M13 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4") + P("M13 3l5 5v2") + P("M13 3v5h5") + P("M14 15h7M16 15v5a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-5"),
  library: P("M4 5a2 2 0 0 1 2-2h4v18H6a2 2 0 0 1-2-2z") + P("M10 3h4v18h-4") + P("m17.5 4.2 3.7 1-4.2 15.8-3.7-1z"),
  // ── Disposition : aligner ──
  alignLeft: F(3, 3, 2, 18) + R(7, 6, 13, 4, 1) + R(7, 14, 8, 4, 1),
  alignCenterH: F(11, 3, 2, 18) + R(5, 6, 14, 4, 1) + R(8, 14, 8, 4, 1),
  alignRight: F(19, 3, 2, 18) + R(4, 6, 13, 4, 1) + R(9, 14, 8, 4, 1),
  alignTop: F(3, 3, 18, 2) + R(6, 7, 4, 13, 1) + R(14, 7, 4, 8, 1),
  alignMiddleV: F(3, 11, 18, 2) + R(6, 5, 4, 14, 1) + R(14, 8, 4, 8, 1),
  alignBottom: F(3, 19, 18, 2) + R(6, 4, 4, 13, 1) + R(14, 9, 4, 8, 1),
  // ── Disposition : répartir ──
  distH: F(3, 3, 2, 18) + F(19, 3, 2, 18) + R(9.5, 7, 5, 10, 1),
  distV: F(3, 3, 18, 2) + F(3, 19, 18, 2) + R(7, 9.5, 10, 5, 1),
  // ── Disposition : centrer sur l'écran ──
  centerH: R(3, 3, 18, 18, 2) + P("M12 7v10") + P("m9 10-2 2 2 2M15 10l2 2-2 2"),
  centerV: R(3, 3, 18, 18, 2) + P("M7 12h10") + P("m10 9 2-2 2 2M10 15l2 2 2-2"),
  centerBoth: R(3, 3, 18, 18, 2) + P("M12 7v10M7 12h10") + C(12, 12, 2),
  // ── Disposition : dimensions ──
  sameWidth: P("M3 6v12M21 6v12") + P("M7 12h10") + P("m9.5 9.5-2.5 2.5 2.5 2.5M14.5 9.5 17 12l-2.5 2.5"),
  sameHeight: P("M6 3h12M6 21h12") + P("M12 7v10") + P("m9.5 9.5 2.5-2.5 2.5 2.5M9.5 14.5l2.5 2.5 2.5-2.5"),
  sameSize: R(4, 4, 16, 16, 2) + P("m9 9 6 6M15 10v5h-5"),
  // ── Disposition : empilement ──
  toFront: R(8, 8, 13, 13, 2) + P("M16 4H6a2 2 0 0 0-2 2v10") + `<rect x="8" y="8" width="13" height="13" rx="2" fill="currentColor" fill-opacity=".18"/>`,
  toBack: R(3, 3, 13, 13, 2) + `<rect x="3" y="3" width="13" height="13" rx="2" fill="currentColor" fill-opacity=".18"/>` + P("M8 20h10a2 2 0 0 0 2-2V8"),
  forwardLayer: P("m12 3 9 5-9 5-9-5z") + P("m3 13 9 5 9-5") + P("M12 21v-3"),
  backwardLayer: P("m12 21-9-5 9-5 9 5z") + P("m3 11 9-5 9 5") + P("M12 3v3"),
  // ── Données ──
  table: R(3, 4, 18, 16, 2) + P("M3 10h18M3 15h18M9 4v16"),
  exchange: P("M4 8h14") + P("m14 4 4 4-4 4") + P("M20 16H6") + P("m10 12-4 4 4 4"),
  plus: P("M12 5v14M5 12h14"),
  sliders: P("M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1") + C(15, 6, 2) + C(9, 12, 2) + C(17, 18, 2),
  link: P("M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1") + P("M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"),
  sparkle: P("M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z") + P("M19 16v4M17 18h4"),
  // ── Déploiements ──
  upload: P("M12 16V4") + P("m7 9 5-5 5 5") + P("M5 20h14"),
  windows: P("M3 5.5 10.5 4.5v7H3z") + P("M12 4.3 21 3v8.5h-9z") + P("M3 12.5h7.5v7L3 18.5z") + P("M12 12.5h9V21l-9-1.3z"),
  android: P("M5 17V11a7 7 0 0 1 14 0v6a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z") + P("m8 4 1.5 2.5M16 4l-1.5 2.5") + C(9.5, 11, .6) + C(14.5, 11, .6),
  box: P("m12 3 8.5 4.5v9L12 21l-8.5-4.5v-9z") + P("m3.5 7.5 8.5 4.5 8.5-4.5") + P("M12 12v9"),
  globe: C(12, 12, 9) + P("M3 12h18") + P("M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"),
  cloud: P("M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9a4.5 4.5 0 0 1 0 9z"),
  rocket: P("M5 15c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9s-2.1-.8-2.9-.1z") + P("M12 15 9 12a22 22 0 0 1 2-4 12 12 0 0 1 11-5c0 3-1 8-5 11a22 22 0 0 1-4 2z") + P("M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5") + C(16, 8, 1),
  database: `<ellipse cx="12" cy="5.5" rx="8" ry="3"/>` + P("M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13") + P("M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"),
  server: R(3, 4, 18, 7, 2) + R(3, 13, 18, 7, 2) + P("M7 7.5h.01M7 16.5h.01"),
  // ── Code ──
  keyboard: R(2.5, 6, 19, 12, 2) + P("M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"),
  check: P("m4 12.5 5 5L20 6.5"),
  puzzle: P("M10 4.5a2 2 0 1 1 4 0V6h4a1 1 0 0 1 1 1v3.5h-1.5a2 2 0 1 0 0 4H19V18a1 1 0 0 1-1 1h-3.5v-1.5a2 2 0 1 0-4 0V19H7a1 1 0 0 1-1-1v-4H4.5a2 2 0 1 1 0-4H6V7a1 1 0 0 1 1-1h3z"),
  // ── Design ──
  palette: P("M12 3a9 9 0 1 0 0 18 2 2 0 0 0 1.5-3.3 2 2 0 0 1 1.5-3.2H17a4 4 0 0 0 4-4C21 6.4 17 3 12 3z") + P("M7.5 11h.01M10 7.5h.01M14.5 7.5h.01"),
  phone: R(7, 2.5, 10, 19, 2.5) + P("M11 18.5h2"),
  tablet: R(4, 3, 16, 18, 2.5) + P("M11 18h2"),
  monitor: R(2.5, 4, 19, 12.5, 2) + P("M8 20.5h8M12 16.5v4"),
  expand: P("M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"),
  styles: R(3.5, 3.5, 17, 17, 3) + `<path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/>`,
  // ── Affichage ──
  panelLeft: R(3, 4, 18, 16, 2) + P("M9 4v16") + F(4.2, 5.2, 3.6, 13.6),
  panelRight: R(3, 4, 18, 16, 2) + P("M15 4v16") + F(16.2, 5.2, 3.6, 13.6),
  layers: P("m12 3 9 5-9 5-9-5z") + P("m3 12.5 9 5 9-5") + P("m3 16.5 9 5 9-5"),
  list: P("M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"),
  cursorSelect: P("M5 3.5 18 10l-5.6 1.9L10.5 18z") + P("m13 13 5.5 5.5"),
  magnet: P("M5 3v8a7 7 0 0 0 14 0V3h-4.5v8a2.5 2.5 0 0 1-5 0V3z") + P("M5 7h4.5M14.5 7H19"),
  grid: R(3, 3, 18, 18, 2) + P("M3 9h18M3 15h18M9 3v18M15 3v18"),
  resetLayout: P("M3 12a9 9 0 1 0 3-6.7L3 8") + P("M3 3v5h5"),
  // ── Aide ──
  book: P("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z") + P("M4 19V5") + P("M8 7h7M8 11h5") + P("M6 21h13"),
  reload: P("M20 12a8 8 0 1 1-2.3-5.7L20 8") + P("M20 3v5h-5"),
  externalLink: P("M14 4h6v6") + P("M20 4 11 13") + P("M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"),
  edit: P("M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z") + P("m13.5 6.5 4 4"),
  // ── Composants de base ──
  tText: P("M5 6V4h14v2M12 4v16M9 20h6"),
  image: R(3, 4, 18, 16, 2) + C(9, 10, 1.8) + P("m21 16-5-5-8 9"),
  kpi: R(3, 4, 18, 16, 2) + P("M7 15l3-3 3 2 4-5") + P("M7 8h4"),
  chart: P("M4 20V4") + P("M4 20h16") + R(7.5, 12, 3, 6, .5) + R(12, 8, 3, 10, .5) + R(16.5, 5, 3, 13, .5),
  input: R(3, 7, 18, 10, 2) + P("M7 10.5v3"),
  checkbox: R(4, 4, 16, 16, 3) + P("m8 12.5 3 3 5-6"),
  switch: R(2.5, 7.5, 19, 9, 4.5) + C(16.5, 12, 2.6),
  slider: P("M3 12h18") + C(14, 12, 3),
  dropdown: R(3, 6, 18, 12, 2) + P("m9 11 3 3 3-3"),
  select: P("M8 6h13M8 12h13M8 18h13") + P("m3 5.5 1.2 1.2L6 4.8M3 11.5l1.2 1.2L6 10.8M3 17.5l1.2 1.2L6 16.8"),
  radio: C(12, 12, 9) + `<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>`,
  button: R(3, 7, 18, 10, 5) + P("M8.5 12h7"),
  panel: R(3, 4, 18, 16, 2) + P("M3 9h18"),
  pdf: P("M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z") + P("M14 3v5h5") + P("M8.5 16.5v-4h1.2a1.2 1.2 0 0 1 0 2.4H8.5"),
  wifi: P("M2.5 9a15 15 0 0 1 19 0") + P("M5.5 12.5a10.5 10.5 0 0 1 13 0") + P("M8.7 16a6 6 0 0 1 6.6 0") + P("M12 19.5h.01"),
  qr: R(3, 3, 7, 7, 1) + R(14, 3, 7, 7, 1) + R(3, 14, 7, 7, 1) + P("M14 14h3v3M21 14v.01M14 21h3M21 17v4M17.5 17.5h.01"),
  camera: P("M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z") + C(12, 13, 3.5),
  mic: R(9, 3, 6, 11, 3) + P("M5 11a7 7 0 0 0 14 0M12 18v3"),
  gamepad: P("M6 8h12a4 4 0 0 1 4 4.2l-.6 4A2.6 2.6 0 0 1 16.8 17L15 15H9l-1.8 2a2.6 2.6 0 0 1-4.6-.8l-.6-4A4 4 0 0 1 6 8z") + P("M7.5 10.5v3M6 12h3M16 11.5h.01M18 13.5h.01"),
  video: R(3, 5, 18, 14, 2) + P("m10.5 9.5 4.5 2.5-4.5 2.5z"),
  pencil: P("M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z") + P("m14.5 6.5 3 3"),
  datatable: R(3, 4, 18, 16, 2) + P("M3 9h18M3 14h18M9 9v11M15 9v11") + F(3.8, 4.8, 16.4, 3.4),
  datepicker: R(3, 5, 18, 16, 2) + P("M3 10h18M8 3v4M16 3v4") + P("M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"),
  // ── Dessin & cartographie ──
  whiteboard: R(3, 4, 18, 13, 2) + P("M8 21l1.5-4M16 21l-1.5-4") + P("M7 12l3-3 3 2 3-3"),
  annotate: R(3, 4, 18, 12, 2) + P("m8 16-2 4 5-4") + P("M7 8.5h10M7 11.5h6"),
  labels: P("M4 4h8l8 8-8 8-8-8z") + P("M8 8h.01"),
  axes: P("M12 3v18M3 12h18") + P("m10 5 2-2 2 2M19 10l2 2-2 2"),
  curve: P("M3 18c3 0 4-12 8-12s4 12 10 12") + P("M3 21h18"),
  map: P("m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2z") + P("M9 4v14M15 6v14"),
  quadrille: R(3, 3, 18, 18, 1) + P("M3 7.5h18M3 12h18M3 16.5h18M7.5 3v18M12 3v18M16.5 3v18"),
  numberLine: P("M3 12h18") + P("m18 9 3 3-3 3") + P("M6 10v4M10 10v4M14 10v4"),
  timeline: P("M3 12h18") + C(6, 12, 1.8) + C(12, 12, 1.8) + C(18, 12, 1.8) + P("M6 10V6M12 14v4M18 10V6"),
  flow: R(9, 3, 6, 5, 1.5) + R(3, 16, 6, 5, 1.5) + R(15, 16, 6, 5, 1.5) + P("M12 8v3M6 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2"),
  mindmap: C(12, 12, 3) + C(4.5, 5.5, 1.8) + C(19.5, 5.5, 1.8) + C(4.5, 18.5, 1.8) + C(19.5, 18.5, 1.8) + P("m10 10-4-3M14 10l4-3M10 14l-4 3M14 14l4 3"),
  rect: R(3.5, 6, 17, 12, 2),
  ellipse: `<ellipse cx="12" cy="12" rx="9" ry="6.5"/>`,
  line: P("M4 20 20 4"),
  arrow: P("M4 20 19 5") + P("M10 5h9v9"),
  triangle: P("M12 4 21 19H3z"),
  starShape: P("m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"),
  // ── Barres d'outils hors ruban (éditeur de dessin, panneaux latéraux) ──
  polygon: P("M12 3.5 20.5 9.8 17.3 20H6.7L3.5 9.8z"),
  polyline: P("M3.5 17 9 8l6 8 5.5-10") + C(3.5, 17, 1.2) + C(9, 8, 1.2) + C(15, 16, 1.2) + C(20.5, 6, 1.2),
  pin: P("M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z") + C(12, 10, 2.3),
  zoomIn: C(10.5, 10.5, 6.5) + P("m20 20-4.9-4.9M10.5 7.5v6M7.5 10.5h6"),
  zoomOut: C(10.5, 10.5, 6.5) + P("m20 20-4.9-4.9M7.5 10.5h6"),
  eye: P("M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z") + C(12, 12, 3),
  eyeOff: P("M3 3l18 18") + P("M10.6 6a9 9 0 0 1 1.4-.1c6 0 9.5 6.1 9.5 6.1a16 16 0 0 1-3 3.8M6.5 7.6A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 3.5-.7") + P("M9.9 9.9a3 3 0 0 0 4.2 4.2"),
  close: P("m6 6 12 12M18 6 6 18"),
  chevronDown: P("m6 9 6 6 6-6"),
  settings: C(12, 12, 3) + P("M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"),
  // ── Menu Fichier (backstage) et barre de titre ──
  home: P("m3 11 9-7.5 9 7.5") + P("M5.5 9.5V20a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1V9.5"),
  filePlus: P("M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z") + P("M14 3v5h5") + P("M12 12v5M9.5 14.5h5"),
  folders: P("M3 8a2 2 0 0 1 2-2h3.5l1.7 1.8H15a2 2 0 0 1 2 2V10") + P("M7 12a2 2 0 0 1 2-2h3.5l1.7 1.8H19a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"),
  saveAs: P("M5 3h11l4 4v5") + P("M5 3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6") + P("M7 3v6h8V3") + P("m13.5 20.5.5-2.5 6-6a1.4 1.4 0 0 1 2 2l-6 6z"),
  folderImport: P(FOLDER) + P("M12 17v-6") + P("m9.5 13.5 2.5-2.5 2.5 2.5"),
  factory: P("M3 21V10l6 3.5V10l6 3.5V6h3l1 0v15z") + P("M3 21h18") + P("M8 17h.01M12 17h.01M16 17h.01"),
  tableImport: R(3, 4, 18, 16, 2) + P("M3 9h18M9 9v11") + P("M14 13.5h5M17 11.5l2 2-2 2"),
  bolt: P("M13 2.5 5 13.5h6l-1 8 8-11h-6z"),
  arrowLeft: P("M20 12H5") + P("m11 6-6 6 6 6"),
  maximize: R(5, 5, 14, 14, 1.5),
  restore: R(4, 8, 12, 12, 1.5) + P("M8 8V5.5A1.5 1.5 0 0 1 9.5 4H18.5A1.5 1.5 0 0 1 20 5.5V14.5A1.5 1.5 0 0 1 18.5 16H16"),
  page: R(3, 4, 18, 16, 2) + P("M3 9h18M7 6.5h.01M10 6.5h.01"),
  modal: R(3, 4, 18, 16, 2) + R(7, 8, 10, 8, 1.5),
  drawer: R(3, 4, 18, 16, 2) + P("M14 4v16") + F(15.2, 5.2, 4.6, 13.6),
  warning: P("M12 3.5 22 20H2z") + P("M12 10v4.5M12 17.5h.01"),
  minus: P("M5 12h14"),
  shapes: R(3, 3, 9, 9, 1.5) + C(16.5, 16.5, 4.5) + P("M3 21l4-7 4 7z"),
};

const ICON_TO_WIDGET: Record<string, string> = {
  label: "tText", image: "image", kpi: "kpi", chart: "chart", table: "table", input: "input", checkbox: "checkbox",
  switch: "switch", slider: "slider", dropdown: "dropdown", select: "select", radio: "radio", button: "button", panel: "panel",
  pdfreader: "pdf", networkstatus: "wifi", qrscanner: "qr", camera: "camera", audiorecorder: "mic", gamecanvas: "gamepad",
  video: "video", drawing: "pencil", datatable: "datatable", datepicker: "datepicker",
};

const ICON_TO_DRAW: Record<string, string> = {
  "draw.zone.dessin": "pencil", "draw.tableau.blanc": "whiteboard", "draw.schema.annote": "annotate", "draw.legendes.placer": "labels",
  "draw.repere.cartesien": "axes", "draw.traceur.fonctions": "curve", "draw.carte.reperes": "map", "draw.papier.quadrille": "quadrille",
  "draw.droite.numerique": "numberLine", "draw.frise.chronologique": "timeline", "draw.diagramme.flux": "flow", "draw.carte.mentale": "mindmap",
  "draw.forme.rectangle": "rect", "draw.forme.ellipse": "ellipse", "draw.forme.ligne": "line", "draw.forme.fleche": "arrow",
  "draw.forme.triangle": "triangle", "draw.forme.etoile": "starShape",
};

/** SVG inline d'une icône de ruban. Nom inconnu → forme générique (jamais de glyphe texte). */
export function rbIcon(name: string): string {
  const body = SHAPES[name] ?? SHAPES.shapes;
  return `<svg class="rb-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;
}
/** Icône d'un composant de base (onglet Insertion). */
export function widgetRibbonIcon(type: string): string { return rbIcon(ICON_TO_WIDGET[type] ?? "shapes"); }
/** Icône d'un composant du catalogue Dessin (onglet Insertion). */
export function drawRibbonIcon(id: string): string { return rbIcon(ICON_TO_DRAW[id] ?? "shapes"); }
/** Icône d'un type d'interface (liste des interfaces). */
export function interfaceKindIcon(kind: string): string { return rbIcon(kind === "modal" ? "modal" : kind === "drawer" ? "drawer" : "page"); }
export const RIBBON_ICON_NAMES = Object.keys(SHAPES);
/** Corps SVG brut d'une icône de ruban (undefined si le nom est inconnu) — réutilisé par component-icons.ts. */
export function rbShape(name: string): string | undefined { return SHAPES[name]; }
