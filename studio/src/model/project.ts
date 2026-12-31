import { migratePyCode } from "./python-scopes.ts";
import { normalizeRichText, isImagePath, resolveImage, type RichText } from "./rich-text.ts";
import { normalizeTextAreaConfig, type TextAreaConfig } from "./textarea.ts";
import { normalizeTextFieldConfig, type TextFieldConfig } from "./textfield.ts";
import { normalizeThemeToggleConfig, type ThemeToggleConfig } from "./theme-toggle.ts";
import { resolveComponentId } from "./component-legacy-ids.ts";
import { clamp, MIN_SIZE } from "./geometry.ts";
import { normalizeProgressStyle } from "./progress-styles.ts";
import { isValidIconDataUrl } from "./icon.ts";
import { sanitizeLibraries } from "./libraries.ts";
import type { LibraryDef } from "./library-registry.ts";
import { sanitizeAppModules, sanitizeApplication, type AppModule, type ApplicationFile } from "./app-modules.ts";
import { sanitizeDrawingScene, type DrawingScene } from "./drawing.ts";
import { DEFAULT_DESIGN_THEME, normalizeDesignTheme, type DesignTheme } from "./design-tokens.ts";

export const SCHEMA_VERSION = "1.3" as const;
export const WIDGET_TYPES = ["label", "button", "input", "checkbox", "table", "panel", "switch", "dropdown", "select", "slider", "radio", "chart", "kpi", "pdfreader", "networkstatus", "qrscanner", "camera", "audiorecorder", "gamecanvas", "image", "video", "drawing", "datatable", "datepicker"] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];
/** Ajustement de l'image dans son cadre : « contain » entière, « cover » remplit en rognant, « fill » étirée. */
export const IMAGE_FITS = ["contain", "cover", "fill"] as const;
export type ImageFit = (typeof IMAGE_FITS)[number];
/** Formats d'image acceptés dans un composant (pas de SVG : il peut contenir du script). */
export const WIDGET_IMAGE_MAX_CHARS = 8_000_000;
export function isWidgetImageSource(v: unknown): v is string {
  return typeof v === "string" && v.length <= WIDGET_IMAGE_MAX_CHARS && /^data:image\/(png|jpeg|gif|webp|bmp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(v);
}
/** Composant « video » : sources acceptées (data URI vidéo intégrée ou URL http(s)) — voir model/video.ts. */
export { isWidgetVideoSource, WIDGET_VIDEO_MAX_CHARS } from "./video.ts";
import { isWidgetVideoSource as _isWidgetVideoSource } from "./video.ts";
export const PLATFORMS = ["excel", "windows", "macos", "linux", "android", "ios", "web"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PROJECT_MODES = ["excel", "standalone"] as const;
export type ProjectMode = (typeof PROJECT_MODES)[number];

/**
 * Comment le classeur de liaison est utilisé :
 *  - "auto"  : complément Office si Excel est ouvert, sinon fichier direct (arrière-plan, hors ligne) ;
 *  - "addin" : complément Office uniquement (Excel ouvert) ;
 *  - "file"  : fichier direct uniquement — Excel n'est pas lancé, aucune connexion Internet requise.
 */
export const EXCEL_LINK_TRANSPORTS = ["auto", "addin", "file"] as const;
export type ExcelLinkTransport = (typeof EXCEL_LINK_TRANSPORTS)[number];
export interface ExcelLink {
  /** Chemin absolu du classeur (.xlsx, .xlsm, .xls). */
  path: string;
  transport: ExcelLinkTransport;
  /** Écriture en arrière-plan dans le fichier (désactivée par défaut : la mise en forme n'est pas conservée). */
  allowWrite: boolean;
  /** Dernière vérification réussie (ISO 8601). */
  verifiedAt?: string;
}
export function sanitizeExcelLink(value: unknown): ExcelLink | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v.path !== "string" || !v.path.trim() || v.path.length > 1024 || v.path.includes("\0")) return undefined;
  const transport = (EXCEL_LINK_TRANSPORTS as readonly string[]).includes(v.transport as string) ? (v.transport as ExcelLinkTransport) : "auto";
  return {
    path: v.path.trim(), transport, allowWrite: v.allowWrite === true,
    ...(typeof v.verifiedAt === "string" && v.verifiedAt.length <= 40 ? { verifiedAt: v.verifiedAt } : {}),
  };
}
export const EDITIONS = ["free", "starter", "pro", "premium"] as const;
export type Edition = (typeof EDITIONS)[number];
export const CODE_LANGUAGES = ["fr", "en", "es", "sw"] as const;
export type CodeLanguage = (typeof CODE_LANGUAGES)[number];
export type TextAlign = "left" | "center" | "right";
export type FontWeight = "normal" | "bold";

export const CANVAS_MIN = 200;
export const CANVAS_MAX = 4000;

export interface WidgetStyle {
  color: string;
  background: string; // "#rrggbb" ou "transparent"
  fontSize: number;
  fontWeight: FontWeight;
  align: TextAlign;
  radius: number;
  borderColor: string;
  borderWidth: number;
  /** Import Excel : trait de bordure (pointillés…), côtés dessinés (lettres t/r/b/l), police et alignement d'origine. */
  borderStyle?: "solid" | "dashed" | "dotted" | "double";
  borderSides?: string;
  fontFamily?: string;
  fontStyle?: "italic";
  textDecoration?: "underline";
  verticalAlign?: "top" | "center" | "bottom";
  paddingLeft?: number;
}

/** CSS des propriétés facultatives d'un style (bordures par côté, police, alignement vertical, retrait). */
export function widgetStyleExtrasCss(s: Partial<WidgetStyle>): string {
  let css = "";
  const width = Number(s.borderWidth) || 0;
  if (s.borderSides && width > 0 && /^[trbl]{1,4}$/.test(s.borderSides)) {
    const line = `${width}px ${s.borderStyle || "solid"} ${s.borderColor || "#000000"}`;
    css += "border:0;";
    for (const [letter, side] of [["t", "top"], ["r", "right"], ["b", "bottom"], ["l", "left"]] as const) if (s.borderSides.includes(letter)) css += `border-${side}:${line};`;
  } else if (s.borderStyle && width > 0) css += `border-style:${s.borderStyle};`;
  if (s.fontFamily) css += `font-family:${JSON.stringify(s.fontFamily)},Calibri,"Segoe UI",sans-serif;`;
  if (s.fontStyle === "italic") css += "font-style:italic;";
  if (s.textDecoration === "underline") css += "text-decoration:underline;";
  if (s.verticalAlign) css += `align-items:${s.verticalAlign === "top" ? "flex-start" : s.verticalAlign === "bottom" ? "flex-end" : "center"};`;
  if (s.paddingLeft) css += `padding-left:${Math.max(0, Math.min(200, Number(s.paddingLeft) || 0))}px;`;
  return css;
}

/** Style facultatif appliqué au survol des boutons en aperçu. */
export interface WidgetHoverStyle { background?: string; color?: string; scale?: number; shadow?: boolean }
/** Style nommé et réutilisable, enregistré dans le projet. */
export interface ComponentStyleLibraryEntry {
  id: string;
  name: string;
  style: WidgetStyle;
  hoverStyle?: WidgetHoverStyle;
}

/** Modèle de composant réutilisable : copie complète d'un composant, sans son placement d'instance. */
export type ReusableComponentPropertyField = "text" | "name" | "icon" | "style.color" | "style.background";
export interface ReusableComponentProperty {
  /** Clé stable utilisée pour identifier la propriété exposée. */
  key: string;
  label: string;
  defaultValue: string;
  childIndex: number;
  field: ReusableComponentPropertyField;
}
export interface ReusableComponentEntry {
  id: string;
  name: string;
  /** Premier élément du modèle, conservé pour compatibilité avec les bibliothèques historiques. */
  template: BerkiosWidget;
  /** Éléments du composant composite, positionnés relativement à son origine. Absent = composant simple. */
  children?: BerkiosWidget[];
  /** Propriétés configurables exposées par le composant composite. */
  properties?: ReusableComponentProperty[];
}

export interface ExcelBinding { address: string; worksheet?: string }
export interface InputValidation { required?: boolean; minLength?: number; maxLength?: number; min?: number; max?: number; pattern?: string; mask?: string; message?: string }
export type InputKind = "text" | "email" | "number" | "date" | "time" | "tel" | "url" | "password";
export const BUTTON_ACTION_TYPES = ["none", "message", "show-widget", "hide-widget", "toggle-widget", "set-value", "excel-read", "excel-write", "submit-form", "reset-form", "open-interface", "navigate-content", "toggle-sidebar", "open-link", "close-interface", "api-request", "read-file", "write-file", "save-form-local", "restore-form-local", "refresh-data", "print-page", "increment-value", "decrement-value", "calculate", "calculator-key"] as const;
export type ButtonActionType = typeof BUTTON_ACTION_TYPES[number];
export interface ButtonAction {
  type: ButtonActionType;
  /** Arguments transmises au module cible lors d’une navigation. */
  args?: Record<string, unknown>;
  message?: string;
  messages?: Partial<Record<"fr" | "en" | "es" | "sw" | "ar", string>>;
  step?: number;
  /** Touche envoyée à la calculatrice interactive de l’exemple. */
  key?: string;
  resultWidgetId?: string;
  leftWidgetId?: string;
  rightWidgetId?: string;
  operator?: string;
  /** Valeur assignée par l’action événementielle « set-value ». */
  value?: string;
  targetWidgetId?: string;
  /** Pour « open-interface » : identifiant de l'interface à ouvrir. */
  targetInterfaceId?: string;
  /** URL externe http(s), mailto ou tel pour « open-link ». */
  linkUrl?: string;
  /** Requête HTTP sans secrets ; les clés API ne doivent pas être intégrées au projet. */
  apiMethod?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  apiUrl?: string;
  apiBody?: string;
  /** Source de données (connexion API) utilisée pour l'appel ; l'URL devient un chemin relatif. Jamais de secret ici. */
  apiSourceId?: string;
  responseTargetWidgetId?: string;
  /** Composant recevant le contenu du fichier lu. */
  fileTargetWidgetId?: string;
  /** Nom du fichier téléchargé lors de l’export. */
  fileName?: string;
  /** Format de sortie des données du formulaire. */
  fileFormat?: "json" | "csv" | "txt";
  /** Type de « message » : bandeau (info, success, warning, error) ou fenêtre (confirm = Oui / Non, ask = saisie). Absent : bandeau d'information. */
  messageKind?: MessageActionKind;
  /** « modal » : fenêtre de dialogue ; « toast » : bandeau. Par défaut : fenêtre pour confirm et ask, bandeau sinon. */
  messageDisplay?: "modal" | "toast";
  messageTitle?: string;
  okLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Action exécutée après « Oui » / saisie validée (confirm, ask) ou après la fermeture d'un message en fenêtre. */
  onYes?: ButtonAction;
  /** Action exécutée après « Non » / saisie annulée (confirm, ask). */
  onNo?: ButtonAction;
}

export type LayoutMode = "absolute" | "flex" | "grid";
export interface InterfaceLayout {
  mode: LayoutMode;
  direction?: "row" | "column";
  gap?: number;
  columns?: number;
  rows?: number;
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between" | "around";
  breakpoints?: { mobile?: number; tablet?: number; desktop?: number };
}
export type DataModelFieldType =
  | "TEXT" | "INTEGER" | "DECIMAL" | "CURRENCY" | "DATE" | "TIME" | "DATETIME"
  | "BOOLEAN" | "PERCENTAGE" | "FORMULA" | "HYPERLINK" | "EMAIL" | "PHONE"
  | "IMAGE" | "FILE" | "DROPDOWN" | "AUTONUMBER" | "JSON"
  // Alias historiques conservés pour la compatibilité avec les anciens projets.
  | "string" | "number" | "boolean" | "date";
export interface DataModelField {
  name: string;
  type: DataModelFieldType;
  required?: boolean;
  defaultValue?: string | number | boolean | null;
  currency?: string;
  displayFormat?: string;
  customFormat?: string;
  formula?: string;
  /** Liste de valeurs autorisées (tout type texte ou numérique, pas seulement « Liste de choix ») : devient un CHECK … IN (…) en base. */
  options?: string[];
  /** Bornes d'un champ numérique : CHECK colonne >= minValue / <= maxValue. */
  minValue?: number;
  maxValue?: number;
  /** Anciens noms du champ (renommages) : la migration SQL reprend l'ancienne colonne au lieu d'en créer une nouvelle. */
  renamedFrom?: string[];
  /** Expression CHECK libre, limitée (champs du modèle, nombres, textes, AND/OR/NOT, IN, LIKE, BETWEEN, IS NULL, length/lower/upper/abs/trim). Ex. : length(code) = 4 */
  check?: string;
  /** Description libre du champ (colonne « Description » de la vue Création). */
  description?: string;
  /** Clé primaire : valeur obligatoire et unique ; côté « 1 » privilégié dans les relations. */
  primaryKey?: boolean;
  /** Valeur sans doublon (casse et espaces ignorés). Absent = automatique (clés primaires et identifiants de comptes d'un modèle importé d'Excel) ; `false` désactive la règle. */
  unique?: boolean;
}
export type SeedValue = string | number | boolean | null;
/** Données initiales : insérées une seule fois, à la première création de la base locale (modèles « sqlite »). */
export interface DataModel { id: string; name: string; fields: DataModelField[]; persistence?: "memory" | "sqlite"; seed?: Record<string, SeedValue>[] }
/** Type de relation, comme dans Microsoft Access. */
export type DataRelationType = "one-to-many" | "one-to-one";
/** Type de jointure Access : 1 = égalité, 2 = tout le parent + correspondances enfant, 3 = tout l'enfant + correspondances parent. */
export type DataRelationJoin = 1 | 2 | 3;
/**
 * Relation entre deux modèles : le champ `parentField` du modèle parent (côté « 1 ») est relié
 * au champ `childField` du modèle enfant (côté « ∞ » ou « 1 »).
 */
export interface DataRelation {
  id: string;
  name: string;
  parentModelId: string;
  parentField: string;
  childModelId: string;
  childField: string;
  type: DataRelationType;
  /** Appliquer l'intégrité référentielle. */
  enforceIntegrity: boolean;
  /** Mettre à jour en cascade les champs correspondants (n'a d'effet qu'avec l'intégrité). */
  cascadeUpdate: boolean;
  /** Effacer en cascade les enregistrements correspondants (n'a d'effet qu'avec l'intégrité). */
  cascadeDelete: boolean;
  joinType: DataRelationJoin;
}
/** Position d'un modèle dans la fenêtre Relations (coordonnées en pixels). */
export interface RelationLayoutEntry { modelId: string; x: number; y: number }
export interface WidgetDataBinding { modelId: string; field: string; direction?: "two-way" | "read" | "write" }
export interface WidgetAction {
  type: string;
  /** Message événementiel localisé par langue (fr, en, es, sw, ar). */
  messages?: Partial<Record<"fr" | "en" | "es" | "sw" | "ar", string>>;
  [key: string]: unknown;
}
export interface WidgetEvent { event: "click" | "change" | "submit" | "load" | "focus" | "blur"; actions: WidgetAction[] }
export interface WidgetVisualScenario { id: string; name: string; trigger: WidgetEvent["event"]; steps: unknown[] }
/** Ancrages d'un composant en disposition absolue (v0.7.71). Par défaut : haut + gauche. */
export interface WidgetAnchors { left?: boolean; right?: boolean; top?: boolean; bottom?: boolean }
export interface WidgetLayout { grow?: number; basis?: string; alignSelf?: "auto" | "start" | "center" | "end" | "stretch"; gridColumn?: string; gridRow?: string }

export interface BerkiosWidget {
  id: string;
  type: WidgetType;
  name: string; // identifiant interne unique (réservé aux liaisons/événements des versions futures)
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  locked: boolean;
  style: WidgetStyle;
  excelBinding?: ExcelBinding;
  /** Cellule Excel reproduite telle quelle (import en mode manuel) : feuille, adresse, formule d'origine. */
  excelCell?: { sheet: string; address: string; formula?: string; wrapText?: boolean };
  /** Plage Excel couverte par un tableau importé en mode manuel. */
  excelRange?: { sheet: string; range: string; headerRow?: number };
  /** Couche graphique interne d'un groupe Excel, positionnée dans le repère du groupe. */
  excelDrawing?: {
    kind: string; name?: string | null; macro?: string | null; drawing?: string | null; macroBinding?: Record<string, unknown>;
    mediaPart?: string | null; assetId?: string | null; groupName?: string | null; imageData?: string | null;
    zOrder?: number; rotation?: number; flipH?: boolean; flipV?: boolean;
    sourceAnchor?: { type?: string | null; from?: unknown; to?: unknown; position?: unknown; extent?: unknown };
    composite?: Array<{
      kind: string; name?: string | null; text?: string; x: number; y: number; width: number; height: number;
      zOrder?: number; rotation?: number; flipH?: boolean; flipV?: boolean; macro?: string | null;
      mediaPart?: string | null; assetId?: string | null; imageData?: string | null; preset?: string | null; textStyle?: Record<string, unknown>;
      children?: Array<{
        kind: string; name?: string | null; text?: string; x: number; y: number; width: number; height: number;
        zOrder?: number; rotation?: number; flipH?: boolean; flipV?: boolean; macro?: string | null;
        mediaPart?: string | null; assetId?: string | null; imageData?: string | null; preset?: string | null;
      }>;
    }>;
  };
  /** Scénarios visuels conditionnels ; structure interne générée par l’éditeur sans saisie JSON. */
  scenarios?: WidgetVisualScenario[];
  /** Règles de validation pour les champs de saisie. */
  validation?: InputValidation;
  /** Type natif du champ en aperçu ; les types date/heure du catalogue restent détectés par défaut. */
  inputKind?: InputKind;
  groupName?: string;
  /** v0.7.307 — composant créé par code (boucle « cartes », commandes panneau/label/bouton…) : temporaire, présent seulement pendant l'aperçu, jamais enregistré. Valeur : nom de la boucle (vide hors boucle). */
  dynamicGroup?: string;
  /** Identifiant de groupe utilisé par les outils de composition visuelle. */
  stageGroupId?: string;
  /** Groupe parent pour représenter des groupes imbriqués dans l’éditeur composite. */
  stageParentGroupId?: string;
  /** Libellé affiché pour le groupe visuel. */
  stageGroupName?: string;
  /** Type de bibliothèque d’origine ; permet au runtime de spécialiser le rendu. */
  catalogType?: string;
  /** Zone de texte multiligne (TextArea) : saisie enrichie, alignement, orientation, bordures, effets. Voir model/textarea.ts. */
  textArea?: TextAreaConfig;
  /** Champ de texte simple (TextField) : présentation, libellé flottant, décoration, saisie, suggestions. Voir model/textfield.ts. */
  textField?: TextFieldConfig;
  /** Bouton de bascule de thème (Clair / Sombre) : présentation, thème initial, textes, icônes… (v0.7.345). */
  themeToggle?: ThemeToggleConfig;
  /** Identifiant stable du registre de composants ; catalogType est conservé pour compatibilité. */
  componentId?: string;
  options?: string[];
  /** Colonnes explicites du tableau ; vide = détection automatique. */
  tableColumns?: string[];
  /** DataTable (v0.7.307) : colonnes « clé:Libellé:type, … » ou tableau JSON (voir model/datatable.ts). */
  dtColumns?: string;
  /** DataTable : lignes initiales (tableau JSON ou texte CSV). Le code (dt-remplir, dt-ajouter…) les remplace ensuite. */
  dtData?: string;
  dtSelection?: "none" | "single" | "multiple";
  dtDensity?: "compact" | "normal" | "comfortable";
  dtStriped?: boolean;
  dtSearchable?: boolean;
  dtPageSize?: number;
  dtStickyHeader?: boolean;
  dtRowNumbers?: boolean;
  dtEditable?: boolean;
  dtResizable?: boolean;
  dtEmptyText?: string;
  /** DatePicker (v0.7.309) : style (popup, inline, strip, wheel, fields), mode (single, range), valeur de départ (« 2026-12-25 », « aujourd'hui »…), fin de plage, limites. Voir model/datepicker.ts. */
  dpStyle?: "popup" | "inline" | "strip" | "wheel" | "fields";
  dpMode?: "single" | "range";
  dpValue?: string;
  dpEnd?: string;
  dpMin?: string;
  dpMax?: string;
  dpFormat?: string;
  dpLocale?: string;
  dpFirstDay?: number;
  dpWeekNumbers?: boolean;
  dpTodayButton?: boolean;
  dpClearButton?: boolean;
  dpShortcuts?: boolean;
  dpReadOnly?: boolean;
  dpPlaceholder?: string;
  dpAccent?: string;
  dpDensity?: "compact" | "normal" | "comfortable";
  /** Jours de la semaine désactivés (« samedi, dimanche »), dates désactivées (« 2026-12-25, 2026-12-30..2027-01-02 »), repères (lignes « date|libellé|couleur »). */
  dpDisabledDays?: string;
  dpDisabledDates?: string;
  dpMarks?: string;
  dpYearMin?: number;
  dpYearMax?: number;
  dpStripDays?: number;
  tableSearchable?: boolean;
  tableSortable?: boolean;
  /** Active la pagination uniquement si true ; false/absent = toutes les lignes. */
  tablePagination?: boolean;
  /** Affiche le bouton Modifier dans les tableaux liés à un modèle ; désactivé par défaut. */
  tableShowEditButton?: boolean;
  /** Affiche le bouton Supprimer dans les tableaux liés à un modèle ; désactivé par défaut. */
  tableShowDeleteButton?: boolean;
  tableEditLabel?: string;
  tableDeleteLabel?: string;
  /** Commande BERKIOS CODE personnalisée exécutée pour chaque action de ligne. */
  tableEditCommand?: string;
  tableDeleteCommand?: string;
  tableEditIcon?: string;
  tableDeleteIcon?: string;
  tableEditColor?: string;
  tableDeleteColor?: string;
  tableActionPosition?: "left" | "right";
  /** Présentation Excel : grille simple sans barre de recherche ni actions de gestion. */
  tableDisplayMode?: "standard" | "excel";
  /** Données saisies à la main (une ligne par ligne, cellules séparées par « ; ») quand le tableau n’est lié à aucun modèle. */
  tableRowsText?: string;
  /** Cellules modifiables directement dans le tableau (aperçu et application générée). */
  tableEditable?: boolean;
  /** Présentation tabulaire importée : treeview conserve la sélection par ligne et l'édition cellule par cellule. */
  tablePresentation?: "grid" | "treeview";
  tableSelection?: "cell" | "row";
  tableCellEditing?: boolean;
  /** Ajoute automatiquement une ligne avec Tab depuis la dernière cellule. */
  tableAddRowOnTab?: boolean;
  /** Transformation visuelle du texte des cellules. */
  tableTextTransform?: "none" | "uppercase" | "lowercase" | "sentence";
  /** Largeurs personnalisées des colonnes Excel, en pixels. */
  tableColumnWidths?: number[];
  /** Dimensionnement des colonnes : mesure du contenu, remplissage responsive ou manuel. */
  tableColumnSizing?: "auto" | "responsive" | "manual";
  /** Affichage sur petit écran : défilement horizontal (DataTable) ou cartes empilées. */
  tableResponsiveMode?: "scroll" | "stack";
  tableMinColumnWidth?: number;
  tableMaxColumnWidth?: number;
  tableAutoFitRows?: boolean;
  tableTextWrap?: boolean;
  /** Hauteur des lignes Excel en pixels. */
  tableRowHeight?: number;
  /** Interligne du texte dans les cellules, en pixels. */
  tableLineHeight?: number;
  /** Bordures du tableau, configurables comme dans Microsoft Word. */
  tableBorderStyle?: "none" | "solid" | "dashed" | "dotted" | "double";
  tableBorderColor?: string;
  tableBorderWidth?: number;
  tableBorderOuter?: boolean;
  tableBorderHorizontal?: boolean;
  tableBorderVertical?: boolean;
  /** Hauteurs personnalisées des lignes Excel, indexées sur les lignes de données visibles. */
  tableRowHeights?: number[];
  /** Hauteur de l’en-tête Excel en pixels. */
  tableHeaderHeight?: number;
  /** Figer l’en-tête lors du défilement vertical. */
  tableStickyHeader?: boolean;
  /** Barre de progression : valeur initiale (0-100), mode indéterminé, affichage du pourcentage. */
  progressValue?: number;
  progressIndeterminate?: boolean;
  progressShowLabel?: boolean;
  /** Style visuel (voir model/progress-styles.ts), couleur imposée (#rrggbb) et nombre de segments / points / étapes. */
  progressStyle?: string;
  progressColor?: string;
  progressCount?: number;
  /** Pagination : nombre total de pages (1-9999), page initiale (1-based) et tableau piloté (id d'un tableau paginé). */
  pageCount?: number;
  pageCurrent?: number;
  pageTargetId?: string;
  /** Infobulle : composant survolé qui déclenche l’aide ; vide = bulle attachée à son propre repère. */
  tooltipTargetId?: string;
  tooltipPlacement?: "top" | "bottom";
  /** Onglet affiché par défaut (conteneurs à onglets). */
  /** Composants de capture (QR, caméra, notes vocales) : composant recevant le résultat et options. */
  captureTargetId?: string;
  captureModelId?: string;
  captureFacing?: "back" | "front";
  captureContinuous?: boolean;
  activeTab?: number;
  /** Fenêtre modale / confirmation : ouverte au démarrage de l’aperçu. */
  dialogOpen?: boolean;
  /** Composant hôte (onglets ou fenêtre) et numéro d’onglet où ce composant est affiché. */
  hostId?: string;
  /** Défilement propre au panneau (absent = aucun). */
  panelScroll?: "vertical" | "horizontal" | "both";
  hostTab?: number;
  /** Visualisation numérique configurable. */
  chartKind?: "bar" | "line" | "pie";
  chartLabels?: string[];
  chartValues?: number[];
  /** Source optionnelle d’un graphique : modèle local et champs libellé/valeur. */
  chartDataModelId?: string;
  chartLabelField?: string;
  chartValueField?: string;
  /** Composant « image » : image intégrée (data URI png/jpeg/gif/webp), texte alternatif et ajustement. */
  imageSrc?: string;
  imageAlt?: string;
  imageFit?: ImageFit;
  /** Style lettre par lettre et image autour du texte affiché. */
  richText?: RichText;
  /**
   * Composant « video » : source (data URI vidéo intégrée ou URL http(s)), affiche de départ (data URI image), barre de contrôle,
   * boucle, son coupé, lecture automatique (toujours muette : les navigateurs l'exigent) et ajustement dans le cadre.
   */
  videoSrc?: string;
  videoPoster?: string;
  videoControls?: boolean;
  videoLoop?: boolean;
  videoMuted?: boolean;
  videoAutoplay?: boolean;
  videoFit?: ImageFit;
  /** Composant « drawing » (catégorie Dessin & cartographie) : scène vectorielle — formes, grille, repère cartésien, carte. Voir model/drawing.ts. */
  drawing?: DrawingScene;
  /** Indicateur KPI configurable. */
  kpiValue?: number;
  kpiUnit?: string;
  kpiTrend?: number;
  /** Source optionnelle du KPI et agrégation appliquée aux enregistrements. */
  kpiDataModelId?: string;
  kpiField?: string;
  kpiAggregation?: "sum" | "avg" | "count" | "min" | "max";
  min?: number;
  max?: number;
  step?: number;
  /** Code BERKIOS associé au composant, conservé dans le fichier projet. */
  script?: { language: CodeLanguage; source: string; target?: string };
  /** Icône facultative issue de la bibliothèque BERKIOS ou texte/emoji personnalisé. */
  icon?: string;
  /** Effet de survol, principalement utile aux boutons. */
  hoverStyle?: WidgetHoverStyle;
  /** Identifiant du modèle de composant réutilisable dont cette instance est issue. */
  reusableComponentId?: string;
  /** Index de l’élément dans un modèle composite réutilisable. */
  reusableComponentChildIndex?: number;
  /** Action exécutée au clic en mode aperçu. */
  buttonAction?: ButtonAction;
  /** Disposition flex/grille facultative du schéma 1.3. */
  layout?: WidgetLayout;
  /** Ancrages aux bords de la fenêtre (disposition absolue, responsive). */
  anchors?: WidgetAnchors;
  /** Liaison facultative entre un composant et un champ de modèle métier. */
  binding?: WidgetDataBinding;
  /** Plusieurs événements/actions ordonnés (schéma 1.3). */
  events?: WidgetEvent[];
}

export type CanvasBackgroundSize = "clip" | "stretch" | "zoom" | "cover";
export interface CanvasSettings {
  width: number; height: number; background: string;
  /**
   * Image de fond (data URI) et sa mise en page.
   * - `backgroundSize` : « cover » = remplir (recadrée), « zoom » = ajustée entière (proportionnelle), « stretch » = étirée, « clip » = taille réelle.
   * - `backgroundPosition` : alignement « top left », « center », « bottom right »…
   * - `backgroundRepeat` : « repeat » = mosaïque (utile avec la taille réelle).
   * - `backgroundOpacity` : 0 (invisible) à 100 (opaque, défaut) ; la couleur de fond reste visible derrière.
   */
  backgroundImage?: string; backgroundSize?: CanvasBackgroundSize; backgroundPosition?: string; backgroundRepeat?: "repeat" | "no-repeat"; backgroundOpacity?: number;
}
export const CANVAS_BACKGROUND_SIZES: readonly CanvasBackgroundSize[] = ["cover", "zoom", "stretch", "clip"];
/** Alignements de l'image de fond (grille 3 × 3). */
export const CANVAS_BACKGROUND_POSITIONS = ["top left", "top", "top right", "center left", "center", "center right", "bottom left", "bottom", "bottom right"] as const;

/** Opacité de l'image de fond entre 0 et 100 (100 si absente ou invalide). */
export function canvasBackgroundOpacity(c: Partial<CanvasSettings> | undefined | null): number {
  const v = Number(c?.backgroundOpacity);
  return c?.backgroundOpacity === undefined || !Number.isFinite(v) ? 100 : Math.min(100, Math.max(0, Math.round(v)));
}
/** Vrai si l'image de fond doit être dessinée sur un calque à part (opacité < 100) : voir `.canvas[data-bg-layer]` dans style.css. */
export function canvasBackgroundIsLayered(c: Partial<CanvasSettings> | undefined | null): boolean {
  return !!canvasBackgroundCss(c) && canvasBackgroundOpacity(c) < 100;
}

/**
 * CSS de l'image de fond d'une interface. Opacité 100 : propriétés `background-*` de l'élément. Opacité < 100 : variables `--bg-*`
 * lues par le calque `::before` (une image de fond CSS ne peut pas être rendue translucide sans voiler le reste du canevas).
 */
export function canvasBackgroundCss(c: Partial<CanvasSettings> | undefined | null): string {
  const image = c?.backgroundImage ? resolveImage(c.backgroundImage) : "";
  if (!c || !image || !(/^data:image\/(png|jpeg|gif|bmp|webp);base64,/i.test(image) || /^assets\/[\w\-./]+$/.test(image))) return "";
  const size = c.backgroundSize === "stretch" ? "100% 100%" : c.backgroundSize === "zoom" ? "contain" : c.backgroundSize === "cover" ? "cover" : "auto";
  const position = /^(top|bottom|center)( (left|right|center))?$/.test(c.backgroundPosition || "") ? c.backgroundPosition : "center";
  const repeat = c.backgroundRepeat === "repeat" ? "repeat" : "no-repeat";
  const opacity = canvasBackgroundOpacity(c);
  if (opacity < 100) return `--bg-img:url(${image});--bg-size:${size};--bg-pos:${position};--bg-rep:${repeat};--bg-op:${opacity / 100};`;
  return `background-image:url(${image});background-size:${size};background-position:${position};background-repeat:${repeat};`;
}

/** Type d'interface : page (fenêtre principale), fenêtre modale ou panneau latéral. */
export type InterfaceKind = "page" | "modal" | "drawer";
export const INTERFACE_KINDS: readonly InterfaceKind[] = ["page", "modal", "drawer"];
export const INTERFACE_KIND_LABELS: Record<InterfaceKind, string> = { page: "Page", modal: "Fenêtre modale", drawer: "Panneau latéral" };
export const INTERFACE_KIND_ICONS: Record<InterfaceKind, string> = { page: "🗔", modal: "❐", drawer: "◨" };
export const INTERFACE_KIND_HINTS: Record<InterfaceKind, string> = {
  page: "Remplace la page courante quand on l'ouvre.",
  modal: "S'ouvre par-dessus la page courante, qui reste visible et bloquée.",
  drawer: "S'ouvre sur le côté droit, par-dessus la page courante.",
};

/** Dimensions par défaut d'une interface selon son type (null = reprendre celles de la page active). */
export function defaultCanvasForKind(kind: InterfaceKind): CanvasSettings | null {
  if (kind === "modal") return { width: 520, height: 380, background: "#ffffff" };
  if (kind === "drawer") return { width: 380, height: 720, background: "#ffffff" };
  return null;
}

/** Une interface (formulaire / page) du projet. */
export interface InterfaceContractParam { name: string; type: "text" | "number" | "boolean" | "date" | "object" | "array"; required?: boolean; default?: unknown }
export interface InterfaceContractReturn { name: string; type: "text" | "number" | "boolean" | "object" | "array" }
export interface InterfaceContract { params?: InterfaceContractParam[]; returns?: InterfaceContractReturn[]; events?: string[] }
/** @deprecated Vocabulaire d'avant v0.7.297 : une « interface » est un écran ; un « module » est un fichier de code (voir app-modules.ts). */
export type ModuleContract = InterfaceContract;

/** Référencement d'une page quand le projet est publié comme site web (moteur « Site web »). Tout est facultatif. */
export interface InterfaceSeo {
  /** Balise <title> (70 caractères au plus). */
  title?: string;
  /** Meta description (300 caractères au plus ; Google en affiche environ 160). */
  description?: string;
  /** Fin de l'adresse de la page : lettres minuscules, chiffres et tirets. */
  slug?: string;
  /** Demande aux moteurs de recherche de ne pas indexer la page ; elle sort aussi du sitemap. */
  noindex?: boolean;
}

/** Normalise le référencement d'une page ; retourne undefined si rien n'est renseigné. */
export function sanitizeSeo(raw: unknown): InterfaceSeo | undefined {
  if (!isRecord(raw)) return undefined;
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
  const slug = typeof raw.slug === "string"
    ? raw.slug.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60)
    : "";
  const out: InterfaceSeo = {};
  const title = text(raw.title, 70); if (title) out.title = title;
  const description = text(raw.description, 300); if (description) out.description = description;
  if (slug) out.slug = slug;
  if (raw.noindex === true) out.noindex = true;
  return Object.keys(out).length ? out : undefined;
}

export interface BerkiosInterface {
  id: string;
  /** Référencement de la page pour le moteur « Site web ». */
  seo?: InterfaceSeo;
  /** Contrat public de l'interface : paramètres d’entrée, valeurs de sortie et événements. */
  contract?: InterfaceContract;
  name: string;
  kind: InterfaceKind;
  /** Identifiant du composant hôte qui reçoit le contenu des interfaces naviguées, sans remplacer cette interface shell. */
  contentHostWidgetId?: string;
  /** Panneau représentant la barre latérale repliable du shell de navigation. */
  sidebarWidgetId?: string;
  footerWidgetId?: string;
  /** Interface rendue initialement dans la zone hôte du shell. */
  contentDefaultInterfaceId?: string;
  /** Navigation d'une interface importée d'Excel : « auto » (barre latérale générée) ou « manual » (interface telle qu'importée). */
  navigation?: { mode: "auto" | "manual" };
  /** Options visuelles facultatives : null/absent signifie hériter du projet. */
  theme?: "light" | "dark";
  fontFamily?: string;
  windowSettings?: {
    minWidth?: number; maxWidth?: number; minHeight?: number; maxHeight?: number;
    resizable?: boolean; showTitleBar?: boolean; showMaximizeButton?: boolean; showMinimizeButton?: boolean; showCloseButton?: boolean;
    transparent?: boolean; state?: "normal" | "minimized" | "maximized"; icon?: string; tooltip?: string; fitContent?: boolean;
    frameless?: boolean; fullscreen?: boolean; fixedSize?: boolean; positionX?: number; positionY?: number; transition?: "none" | "fade" | "slide" | "scale";
    /** Défilement de l'interface : false/absent = l'interface est ajustée à la fenêtre (comportement historique) ; true = taille naturelle, avec barres de défilement si le contenu dépasse. */
    scrollable?: boolean;
    /** Sens du défilement quand il est activé : « vertical » (par défaut), « horizontal » ou « both ». */
    scrollDirection?: "vertical" | "horizontal" | "both";
    /** Taille minimale de la zone de contenu défilante (px, 0/absent = automatique : jusqu'au dernier composant). La largeur compte pour « horizontal » et « both », la hauteur pour « vertical » et « both ». */
    scrollContentWidth?: number;
    scrollContentHeight?: number;
  };
  canvas: CanvasSettings;
  widgets: BerkiosWidget[];
  layout?: InterfaceLayout;
  /** Code BERKIOS CODE de l'interface : variables globales, fonctions partagées par ses composants, « quand chargement ». */
  script?: { language: CodeLanguage; source: string };
}

/** Propriétés d'un projet « site web » : publication et application web progressive (PWA). */
export interface WebsiteSettings {
  /** Adresse publique du site (https://…), utilisée pour sitemap.xml, liens canoniques et manifeste. */
  siteUrl: string;
  pwa: {
    /** Génère manifest.webmanifest + service worker (site installable, utilisable hors ligne). */
    enabled: boolean;
    /** Nom court affiché sous l'icône (12 caractères conseillés). */
    shortName: string;
    display: "standalone" | "fullscreen" | "minimal-ui" | "browser";
    orientation: "any" | "portrait" | "landscape";
    themeColor: string;
    backgroundColor: string;
    /** Met les pages visitées en cache pour un usage hors ligne. */
    offline: boolean;
  };
}
export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  siteUrl: "",
  pwa: { enabled: false, shortName: "", display: "standalone", orientation: "any", themeColor: "#1f6feb", backgroundColor: "#ffffff", offline: true },
};
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
export function normalizeWebsiteSettings(raw: unknown): WebsiteSettings {
  const r = (isRecord(raw) ? raw : {}) as Record<string, unknown>;
  const p = (isRecord(r.pwa) ? r.pwa : {}) as Record<string, unknown>;
  const d = DEFAULT_WEBSITE_SETTINGS.pwa;
  const oneOf = <T extends string>(v: unknown, list: readonly T[], fb: T): T => (typeof v === "string" && (list as readonly string[]).includes(v) ? v as T : fb);
  return {
    siteUrl: typeof r.siteUrl === "string" && /^https?:\/\/[^\s<>"']{1,500}$/i.test(r.siteUrl.trim()) ? r.siteUrl.trim().replace(/\/+$/, "") : "",
    pwa: {
      enabled: p.enabled === true,
      shortName: typeof p.shortName === "string" ? p.shortName.trim().slice(0, 24) : "",
      display: oneOf(p.display, ["standalone", "fullscreen", "minimal-ui", "browser"] as const, d.display),
      orientation: oneOf(p.orientation, ["any", "portrait", "landscape"] as const, d.orientation),
      themeColor: typeof p.themeColor === "string" && HEX_COLOR.test(p.themeColor) ? p.themeColor : d.themeColor,
      backgroundColor: typeof p.backgroundColor === "string" && HEX_COLOR.test(p.backgroundColor) ? p.backgroundColor : d.backgroundColor,
      offline: p.offline !== false,
    },
  };
}
/** Un projet est un « site web » lorsqu'il a été créé en mode site web. */
/** Serveur AutoBackend d'un projet client-serveur (voir autobackend.ts). */
export interface ProjectBackend {
  id: string; name: string; engine: "postgres"; kind: "team" | "saas"; plan: string;
  mode: "direct" | "offline-first" | "dual";
  connection: { pingIntervalMs: number; timeoutMs: number; failuresBeforeOffline: number; autoSwitch: boolean };
  sync: { intervalMs: number; batchSize: number; retryMs: number; conflict: "server-wins" | "client-wins" | "last-write-wins" };
}
export const DEFAULT_BACKEND_CONNECTION: ProjectBackend["connection"] = { pingIntervalMs: 15000, timeoutMs: 8000, failuresBeforeOffline: 2, autoSwitch: true };
export const DEFAULT_BACKEND_SYNC: ProjectBackend["sync"] = { intervalMs: 30000, batchSize: 200, retryMs: 10000, conflict: "last-write-wins" };
export function normalizeProjectBackend(value: unknown): ProjectBackend | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const v = value as Record<string, unknown>, o = (x: unknown) => (typeof x === "object" && x !== null ? x as Record<string, unknown> : {});
  const id = typeof v.id === "string" && /^[a-z][a-z0-9-]{2,39}$/.test(v.id) ? v.id : "";
  if (!id) return undefined;
  const n = (x: unknown, d: number, lo: number, hi: number) => { const k = Number(x); return Number.isFinite(k) ? Math.max(lo, Math.min(hi, Math.trunc(k))) : d; };
  const c = o(v.connection), sy = o(v.sync);
  return {
    id, name: typeof v.name === "string" ? v.name.trim().slice(0, 80) || id : id, engine: "postgres", kind: v.kind === "saas" ? "saas" : "team", plan: typeof v.plan === "string" ? v.plan.slice(0, 40) : "",
    mode: v.mode === "offline-first" || v.mode === "dual" ? v.mode : "direct",
    connection: { pingIntervalMs: n(c.pingIntervalMs, 15000, 2000, 600000), timeoutMs: n(c.timeoutMs, 8000, 1000, 120000), failuresBeforeOffline: n(c.failuresBeforeOffline, 2, 1, 20), autoSwitch: c.autoSwitch !== false },
    sync: { intervalMs: n(sy.intervalMs, 30000, 2000, 3600000), batchSize: n(sy.batchSize, 200, 10, 1000), retryMs: n(sy.retryMs, 10000, 1000, 600000), conflict: sy.conflict === "server-wins" || sy.conflict === "client-wins" ? sy.conflict : "last-write-wins" },
  };
}
export function isWebsiteProject(p: Pick<BerkiosProject, "architecture">): boolean { return p.architecture === "site-web"; }

/** Catégories « Application mobile » : appareil visé, écran de conception et plateformes autorisées. */
export const MOBILE_FORM_FACTORS = {
  phone: { label: "Téléphone et tablette", width: 390, height: 844, platforms: ["android", "ios"] },
  wear: { label: "Wear OS", width: 227, height: 227, platforms: ["android"] },
  tv: { label: "Télévision", width: 960, height: 540, platforms: ["android"] },
  car: { label: "Car", width: 800, height: 480, platforms: ["android"] },
  xr: { label: "XR", width: 1280, height: 800, platforms: ["android"] },
} as const;
export type MobileFormFactor = keyof typeof MOBILE_FORM_FACTORS;
export const isMobileFormFactor = (v: unknown): v is MobileFormFactor => typeof v === "string" && Object.prototype.hasOwnProperty.call(MOBILE_FORM_FACTORS, v);
/** Plateformes permises : limitées à l'appareil pour un projet mobile, toutes sinon. */
export function allowedPlatforms(p: { mobileFormFactor?: MobileFormFactor }): Platform[] {
  return p.mobileFormFactor ? [...MOBILE_FORM_FACTORS[p.mobileFormFactor].platforms] : [...PLATFORMS];
}
export function createMobileProject(factor: MobileFormFactor): BerkiosProject {
  const { width, height, platforms } = MOBILE_FORM_FACTORS[factor];
  const base = baseProject("standalone");
  return assembleProject({ ...base, mobileFormFactor: factor, targets: [...platforms], canvas: { ...base.canvas, width, height } }, []);
}

export interface BerkiosProject {
  mobileFormFactor?: MobileFormFactor;
  /** Dossier des images « assets/… » choisi dans le Studio. */
  assetsDir?: string;
  /** Registre central des médias importés depuis Excel, dédupliqués par SHA-256. */
  excelMediaRegistry?: Record<string, { id: string; sha256: string; mime: string; extension: string; sizeBytes: number; sourceParts: string[]; data: string }>;

  schemaVersion: typeof SCHEMA_VERSION;
  /** Bibliothèques BERKIOS CODE (extensions) activées dans ce projet ; leur définition est conservée dans le fichier. */
  libraries?: LibraryDef[];
  /** Modules de code Core (réseau, synchronisation, chemins…). Facultatifs ; voir app-modules.ts. */
  appModules?: AppModule[];
  /** Fichier CetteApplication : code partagé par toutes les interfaces. Facultatif. */
  application?: ApplicationFile;
  /** Métadonnées du classeur importé ; conservées dans le projet même après sauvegarde. */
  excelImport?: Record<string, unknown>;
  excelWorkbook?: Record<string, unknown>;
  /** Classeur Excel de liaison (mode Excel) : chemin du fichier, façon de l'utiliser et droit d'écriture. */
  excelLink?: ExcelLink;
  excelPackage?: Record<string, unknown>;
  excelTranslation?: Record<string, unknown>;
  /** Événements Excel/VBA importés (`ui.click`, `ui.change`, `sheet.change`…) : actions déclaratives, jamais du code VBA. Un événement n'est exécuté qu'une fois son statut passé à « enabled ». */
  events?: Array<Record<string, unknown>>;
  /** Procédures VBA traduites en actions déclaratives, appelables par `run-procedure` une fois activées. */
  procedures?: Array<Record<string, unknown>>;
  /** Tables extraites des feuilles Excel, maintenues sans dépendance à Office. */
  excelTables?: Array<Record<string, unknown>>;
  /** Mode de conception : avec Excel ou autonome. */
  mode: ProjectMode;
  /** Architecture choisie à l'accueil : « client-serveur » = client multiplateforme relié à un serveur BERKIOS (données et API REST hébergées). Absent = application autonome ou Excel. */
  architecture?: "client-serveur" | "site-web";
  /** Serveur AutoBackend relié au projet (mode client-serveur) : identifiant du serveur hébergé, type d'application et mode de connexion. Les clés d'API ne sont JAMAIS stockées dans le projet. */
  backend?: ProjectBackend;
  /** Propriétés propres au mode « site web » (adresse publique, PWA). Absentes des autres modes. */
  website?: WebsiteSettings;
  name: string;
  description: string;
  author: string;
  appVersion?: string;
  /** Thème déclaratif de l’application ; absent dans les anciens projets = thème par défaut. */
  designTheme?: DesignTheme;
  /** Bibliothèque de styles nommés réutilisables dans ce projet. */
  styleLibrary?: ComponentStyleLibraryEntry[];
  /** Bibliothèque de modèles de composants réutilisables dans ce projet. */
  reusableComponents?: ReusableComponentEntry[];
  /** Identifiant Android au format domaine inversé, par exemple com.berkios.monapp. */
  androidPackageId?: string;
  primaryLanguage?: string;
  /** Langage de programmation autorisé (absent = BERKIOS et Python). */
  programming?: "both" | "berkios" | "python";
  /** Contenu de pyCode/main.py. */
  pyCode?: string;
  /** Langue de syntaxe du code BERKIOS Core, distincte de la langue de l’interface utilisateur. */
  codeLanguage?: CodeLanguage;
  availableLanguages?: string[];
  splashScreen?: string;
  mainInterfaceId?: string;
  /** Icône de l'application : URL de données (png, jpeg, gif, webp, bmp, svg, ico), optionnelle. */
  icon?: string;
  targets: Platform[];
  edition: Edition;
  /**
   * `canvas` et `widgets` sont la copie de travail de l'interface ACTIVE : c'est elle qui fait foi.
   * L'entrée correspondante de `interfaces` peut être en retard ; elle est resynchronisée avant
   * toute sauvegarde, copie ou changement d'interface (voir `syncActiveInterface`).
   */
  canvas: CanvasSettings;
  widgets: BerkiosWidget[];
  /** Toutes les interfaces du projet, dans l'ordre d'affichage (au moins une). */
  interfaces: BerkiosInterface[];
  activeInterfaceId: string;
  /** Modèles métier déclaratifs du schéma 1.3. */
  dataModels: DataModel[];
  /** Relations entre modèles (fenêtre « Relations » de Sources de données). */
  dataRelations?: DataRelation[];
  /** Disposition des tables dans la fenêtre Relations. */
  relationLayout?: RelationLayoutEntry[];
  /** Disposition de l’interface active. */
  layout: InterfaceLayout;
  createdAt: string;
  updatedAt: string;
}

export type ParseResult =
  | { ok: true; project: BerkiosProject; migratedFrom?: string }
  | { ok: false; error: string };

export const TYPE_LABELS: Record<WidgetType, string> = {
  label: "Label", button: "Bouton", input: "Champ de texte", checkbox: "Case à cocher", table: "Tableau", panel: "Panneau", switch: "Bouton bascule", dropdown: "Menu déroulant", select: "Sélection", slider: "Curseur", radio: "Boutons radio", chart: "Graphique", kpi: "Indicateur KPI", pdfreader: "Lecteur PDF", networkstatus: "État du réseau", qrscanner: "Lecteur de code QR", camera: "Caméra / photo", audiorecorder: "Notes vocales", gamecanvas: "Canevas de jeu", image: "Image", video: "Lecteur vidéo", drawing: "Zone de dessin", datatable: "Tableau de données", datepicker: "Sélecteur de date",
};
const NAME_BASES: Record<WidgetType, string> = {
  label: "label", button: "bouton", input: "champ", checkbox: "case", table: "tableau", panel: "panneau", switch: "bascule", dropdown: "liste", select: "selection", slider: "curseur", radio: "radio", chart: "graphique", kpi: "kpi", pdfreader: "lecteur_pdf", networkstatus: "etat_reseau", qrscanner: "lecteur_qr", camera: "camera", audiorecorder: "notes_vocales", gamecanvas: "canevas", image: "image", video: "lecteur_video", drawing: "dessin", datatable: "donnees", datepicker: "date",
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Types de message d'un bouton : bandeau (info, success, warning, error) ou fenêtre (confirm = Oui / Non, ask = saisie). */
export const MESSAGE_ACTION_KINDS = ["info", "success", "warning", "error", "confirm", "ask"] as const;
export type MessageActionKind = typeof MESSAGE_ACTION_KINDS[number];

/** Nettoie l'action d'un bouton ; `key` = « buttonAction » pour l'action principale, « onYes » / « onNo » pour une branche. */
function sanitizeButtonAction(raw: unknown, depth = 0, key: "buttonAction" | "onYes" | "onNo" = "buttonAction"): Record<string, ButtonAction> {
  if (!(isRecord(raw) && (BUTTON_ACTION_TYPES as readonly string[]).includes(String(raw.type)))) return {};
  const r = { buttonAction: raw };
  return { [key]: {
        type: r.buttonAction.type as ButtonActionType,
        ...(typeof r.buttonAction.message === "string" ? { message: r.buttonAction.message.slice(0, 500) } : {}),
        ...(typeof r.buttonAction.targetWidgetId === "string" ? { targetWidgetId: r.buttonAction.targetWidgetId.slice(0, 100) } : {}),
        ...(typeof r.buttonAction.key === "string" ? { key: r.buttonAction.key.slice(0, 32) } : {}),
        ...(typeof r.buttonAction.resultWidgetId === "string" ? { resultWidgetId: r.buttonAction.resultWidgetId.slice(0, 100) } : {}),
        ...(typeof r.buttonAction.targetInterfaceId === "string" ? { targetInterfaceId: r.buttonAction.targetInterfaceId.slice(0, 100) } : {}),
        ...(isRecord(r.buttonAction.args) ? { args: Object.fromEntries(Object.entries(r.buttonAction.args).filter(([k]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k)).slice(0, 100)) } : {}),
        ...(typeof r.buttonAction.linkUrl === "string" && r.buttonAction.linkUrl.length <= 2000 ? { linkUrl: r.buttonAction.linkUrl.trim() } : {}),
        ...(typeof r.buttonAction.apiMethod === "string" && ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(r.buttonAction.apiMethod) ? { apiMethod: r.buttonAction.apiMethod as "GET" | "POST" | "PUT" | "PATCH" | "DELETE" } : {}),
        ...(typeof r.buttonAction.apiUrl === "string" && r.buttonAction.apiUrl.length <= 2000 ? { apiUrl: r.buttonAction.apiUrl.trim() } : {}),
        ...(typeof r.buttonAction.apiBody === "string" && r.buttonAction.apiBody.length <= 20000 ? { apiBody: r.buttonAction.apiBody } : {}),
        ...(typeof r.buttonAction.apiSourceId === "string" && r.buttonAction.apiSourceId ? { apiSourceId: r.buttonAction.apiSourceId.slice(0, 100) } : {}),
        ...(typeof r.buttonAction.responseTargetWidgetId === "string" ? { responseTargetWidgetId: r.buttonAction.responseTargetWidgetId.slice(0, 100) } : {}),
        ...(typeof r.buttonAction.fileTargetWidgetId === "string" ? { fileTargetWidgetId: r.buttonAction.fileTargetWidgetId.slice(0, 100) } : {}),
        ...(typeof r.buttonAction.fileName === "string" ? { fileName: r.buttonAction.fileName.replace(/[\\\\/:*?"<>|]/g, "-").slice(0, 180) } : {}),
        ...(typeof r.buttonAction.fileFormat === "string" && ["json", "csv", "txt"].includes(r.buttonAction.fileFormat) ? { fileFormat: r.buttonAction.fileFormat as "json" | "csv" | "txt" } : {}),
        ...(typeof r.buttonAction.messageKind === "string" && (MESSAGE_ACTION_KINDS as readonly string[]).includes(r.buttonAction.messageKind) ? { messageKind: r.buttonAction.messageKind as MessageActionKind } : {}),
        ...(r.buttonAction.messageDisplay === "modal" || r.buttonAction.messageDisplay === "toast" ? { messageDisplay: r.buttonAction.messageDisplay } : {}),
        ...(typeof r.buttonAction.messageTitle === "string" ? { messageTitle: r.buttonAction.messageTitle.slice(0, 200) } : {}),
        ...(typeof r.buttonAction.okLabel === "string" ? { okLabel: r.buttonAction.okLabel.slice(0, 60) } : {}),
        ...(typeof r.buttonAction.cancelLabel === "string" ? { cancelLabel: r.buttonAction.cancelLabel.slice(0, 60) } : {}),
        ...(r.buttonAction.danger === true ? { danger: true } : {}),
        // Branches « oui » / « non » d'une confirmation ou d'une saisie : une action, un seul niveau (jamais de branche dans une branche).
        ...(depth < 1 && isRecord(r.buttonAction.onYes) ? sanitizeButtonAction(r.buttonAction.onYes, 1, "onYes") : {}),
        ...(depth < 1 && isRecord(r.buttonAction.onNo) ? sanitizeButtonAction(r.buttonAction.onNo, 1, "onNo") : {}),
  } as ButtonAction };
}

export function newId(): string {
  return `w_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function newInterfaceId(): string {
  return `i_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export const INTERFACE_NAME_MAX = 60;

/** Nom d'interface unique (comparaison insensible à la casse) ; ajoute « 2 », « 3 »… si besoin. */
export function uniqueInterfaceName(base: string, list: readonly { id: string; name: string }[], exceptId?: string): string {
  const key = (v: string) => v.toLocaleLowerCase("fr");
  const taken = new Set(list.filter((i) => i.id !== exceptId).map((i) => key(i.name)));
  const b = base.trim().slice(0, INTERFACE_NAME_MAX) || "Interface";
  if (!taken.has(key(b))) return b;
  let n = 2;
  while (taken.has(key(`${b} ${n}`))) n++;
  return `${b} ${n}`;
}

/** Recopie la copie de travail (canvas + widgets) dans l'entrée de l'interface active. */
export function syncActiveInterface(p: BerkiosProject): void {
  const active = p.interfaces.find((i) => i.id === p.activeInterfaceId);
  if (active) { active.canvas = p.canvas; active.widgets = p.widgets; if (p.layout) active.layout = { ...p.layout }; }
}

/** Copie superficielle du projet dont l'interface active est à jour (sans modifier `p`). */
export function withSyncedInterfaces(p: BerkiosProject): BerkiosProject {
  return { ...p, interfaces: p.interfaces.map((i) => (i.id === p.activeInterfaceId ? { ...i, canvas: p.canvas, widgets: p.widgets, layout: p.layout } : i)) };
}

export function normalizeColor(value: unknown, fallback: string): string {
  if (typeof value !== "string") return fallback;
  const s = value.trim().toLowerCase();
  if (s === "transparent") return "transparent";
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (!m) return fallback;
  return s.length === 4 ? "#" + [...m[1]].map((c) => c + c).join("") : s;
}

export function defaultStyle(type: WidgetType): WidgetStyle {
  const base: WidgetStyle = {
    color: "#182230", background: "transparent", fontSize: 14, fontWeight: "normal", align: "left",
    radius: 0, borderColor: "#cbd5e1", borderWidth: 0,
  };
  switch (type) {
    case "label": return { ...base, fontSize: 20 };
    case "button": return { ...base, color: "#ffffff", background: "#2563eb", fontWeight: "bold", align: "center", radius: 10 };
    case "input": return { ...base, background: "#ffffff", color: "#475467", radius: 8, borderWidth: 1 };
    case "checkbox": case "switch": case "radio": return { ...base };
    case "dropdown": case "select": return { ...base, background: "#ffffff", color: "#475467", radius: 8, borderWidth: 1 };
    case "slider": return { ...base };
    case "table": case "chart": case "kpi": return { ...base, background: "#ffffff", radius: 10, borderWidth: 1 };
    case "datatable": return { ...base, background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#e4e7ec" };
    case "datepicker": return { ...base, background: "#ffffff", radius: 12, borderWidth: 1, borderColor: "#d0d5dd" };
    case "pdfreader": case "networkstatus": case "qrscanner": case "camera": case "audiorecorder": return { ...base, background: "#ffffff", radius: 8, borderWidth: 1, borderColor: "#cbd5e1" };
    case "gamecanvas": return { ...base, background: "#ffffff", radius: 0, borderWidth: 0, borderColor: "#e2e8f0" };
    case "image": return { ...base, background: "transparent", radius: 0, borderWidth: 0 };
    case "video": return { ...base, background: "#000000", color: "#ffffff", radius: 8, borderWidth: 0 };
    case "drawing": return { ...base, background: "transparent", radius: 8, borderWidth: 1, borderColor: "#cbd5e1" };
    case "panel": return { ...base, background: "#f1f5f9", radius: 12, borderWidth: 1, borderColor: "#e2e8f0" };
  }
}

export function normalizeStyle(type: WidgetType, input: Record<string, unknown>): WidgetStyle {
  const d = defaultStyle(type);
  return {
    color: normalizeColor(input.color, d.color),
    background: normalizeColor(input.background, d.background),
    fontSize: clamp(Math.round(isNum(input.fontSize) ? input.fontSize : d.fontSize), 8, 200),
    fontWeight: input.fontWeight === "bold" ? "bold" : input.fontWeight === "normal" ? "normal" : d.fontWeight,
    align: input.align === "center" || input.align === "right" || input.align === "left" ? input.align : d.align,
    radius: clamp(Math.round(isNum(input.radius) ? input.radius : d.radius), 0, 200),
    borderColor: normalizeColor(input.borderColor, d.borderColor),
    borderWidth: clamp(Math.round(isNum(input.borderWidth) ? input.borderWidth : d.borderWidth), 0, 20),
    ...(input.borderStyle === "dashed" || input.borderStyle === "dotted" || input.borderStyle === "double" || input.borderStyle === "solid" ? { borderStyle: input.borderStyle } : {}),
    ...(typeof input.borderSides === "string" && /^[trbl]{1,4}$/.test(input.borderSides) ? { borderSides: input.borderSides } : {}),
    ...(typeof input.fontFamily === "string" && input.fontFamily.trim() ? { fontFamily: input.fontFamily.trim().slice(0, 80) } : {}),
    ...(input.fontStyle === "italic" ? { fontStyle: "italic" as const } : {}),
    ...(input.textDecoration === "underline" ? { textDecoration: "underline" as const } : {}),
    ...(input.verticalAlign === "top" || input.verticalAlign === "center" || input.verticalAlign === "bottom" ? { verticalAlign: input.verticalAlign } : {}),
    ...(isNum(input.paddingLeft) ? { paddingLeft: clamp(Math.round(input.paddingLeft), 0, 200) } : {}),
  };
}

export function defaultSize(type: WidgetType): { width: number; height: number; text: string } {
  switch (type) {
    case "label": return { width: 260, height: 40, text: "Nouveau titre" };
    case "button": return { width: 180, height: 44, text: "Cliquer ici" };
    case "input": return { width: 240, height: 48, text: "Saisir une valeur…" };
    case "checkbox": case "switch": case "radio": return { width: 240, height: 100, text: "Choisir une option" };
    case "dropdown": case "select": return { width: 240, height: 44, text: "Choisir une option" };
    case "slider": return { width: 240, height: 64, text: "Valeur" };
    case "table": return { width: 420, height: 160, text: "Tableau de données" };
    case "chart": return { width: 420, height: 260, text: "Ventes par mois" };
    case "kpi": return { width: 220, height: 120, text: "Chiffre d’affaires" };
    case "pdfreader": return { width: 420, height: 300, text: "Document PDF" };
    case "networkstatus": return { width: 280, height: 100, text: "État de la connexion" };
    case "qrscanner": return { width: 340, height: 360, text: "Scanner un code QR" };
    case "camera": return { width: 340, height: 380, text: "Prendre une photo" };
    case "audiorecorder": return { width: 360, height: 280, text: "Notes vocales" };
    case "gamecanvas": return { width: 600, height: 150, text: "Canevas de jeu" };
    case "image": return { width: 320, height: 220, text: "" };
    case "video": return { width: 480, height: 270, text: "Lecteur vidéo" };
    case "drawing": return { width: 560, height: 380, text: "Zone de dessin" };
    case "datatable": return { width: 760, height: 440, text: "Tableau de données" };
    case "datepicker": return { width: 300, height: 74, text: "Date" };
    case "panel": return { width: 320, height: 200, text: "" };
  }
}

/** Identifiant interne : minuscules, chiffres, underscore. */
export function sanitizeName(value: string): string {
  const s = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_").replace(/_+/g, "_").replace(/^_+|_+$/g, "");
  if (!s) return "composant";
  return /^[0-9]/.test(s) ? `c_${s}` : s;
}

export function uniqueName(base: string, widgets: readonly BerkiosWidget[], exceptId?: string): string {
  return uniqueNameAmong(base, new Set(widgets.filter((w) => w.id !== exceptId).map((w) => w.name)));
}

/**
 * Même résultat que `uniqueName`, à partir d'un ensemble de noms déjà pris. Pour nommer beaucoup de composants à la suite
 * (ouverture d'un projet), l'appelant garde l'ensemble et `resume` : sinon chaque appel reconstruit tout (temps quadratique,
 * 9 s pour 10 000 composants). `resume` mémorise, par radical, un intervalle de numéros déjà pris : valable tant que `taken` ne fait que grandir.
 */
export function uniqueNameAmong(base: string, taken: ReadonlySet<string>, resume?: Map<string, [number, number]>): string {
  const b = sanitizeName(base);
  if (!taken.has(b)) return b;
  const m = /^(.*?)_(\d+)$/.exec(b);
  const stem = m ? m[1] : b;
  const start = m ? Number(m[2]) + 1 : 2;
  let n = start;
  const known = resume?.get(stem); // [début, fin[ : numéros déjà pris pour ce radical
  if (known && n >= known[0] && n < known[1]) n = known[1];
  while (taken.has(`${stem}_${n}`)) n++;
  if (resume) {
    const merged: [number, number] = known && start <= known[1] && n >= known[0] ? [Math.min(start, known[0]), n + 1] : [start, n + 1];
    resume.set(stem, merged);
  }
  return `${stem}_${n}`;
}

export function createWidget(type: WidgetType, widgets: readonly BerkiosWidget[], canvas: { width: number; height: number }): BerkiosWidget {
  const d = defaultSize(type);
  const step = widgets.length % 6;
  return {
    id: newId(), type, name: uniqueName(`${NAME_BASES[type]}_1`, widgets), text: d.text,
    x: clamp(40 + step * 24, 0, canvas.width - d.width), y: clamp(40 + step * 32, 0, canvas.height - d.height),
    width: d.width, height: d.height, visible: true, locked: false, style: defaultStyle(type),
  };
}

type ProjectBase = Omit<BerkiosProject, "widgets" | "interfaces" | "activeInterfaceId">;

/** Assemble un projet à une seule interface à partir de ses réglages et de ses composants. */
function assembleProject(base: ProjectBase, widgets: BerkiosWidget[]): BerkiosProject {
  const iface: BerkiosInterface = { id: newInterfaceId(), name: "Interface 1", kind: "page", canvas: base.canvas, widgets, layout: base.layout };
  return { ...base, widgets, interfaces: [iface], activeInterfaceId: iface.id };
}

function baseProject(mode: ProjectMode = "excel"): ProjectBase {
  const now = new Date().toISOString();
  return {
    schemaVersion: SCHEMA_VERSION, mode, name: "Mon application BERKIOS", designTheme: structuredClone(DEFAULT_DESIGN_THEME), description: "", author: "", appVersion: "1.0.0", primaryLanguage: "fr", codeLanguage: "fr", availableLanguages: ["fr"], dataModels: [], layout: { mode: "absolute" },
    targets: mode === "excel" ? ["excel", "windows", "macos", "linux", "android", "ios"] : ["windows", "macos", "linux", "android", "ios"], edition: "free", canvas: { width: 1280, height: 720, background: "#ffffff" },
    createdAt: now, updatedAt: now,
  };
}

export function createEmptyProject(mode: ProjectMode = "excel"): BerkiosProject {
  return assembleProject(baseProject(mode), []);
}

export function createStarterProject(mode: ProjectMode = "excel"): BerkiosProject {
  const mk = (id: string, type: WidgetType, name: string, text: string, x: number, y: number, width: number, height: number, style: Partial<WidgetStyle> = {}): BerkiosWidget =>
    ({ id, type, name, text, x, y, width, height, visible: true, locked: false, style: { ...defaultStyle(type), ...style } });
  return assembleProject({
    ...baseProject(mode),
    edition: "pro", // le projet de démonstration contient un tableau (réservé à Pro et Premium)
    description: "Projet de démonstration",
  }, [
    mk("label-1", "label", "titre", "Mon tableau de bord", 32, 28, 360, 42, { fontSize: 26, fontWeight: "bold" }),
    mk("button-1", "button", "actualiser", "Actualiser les données", 32, 94, 210, 44),
    mk("input-1", "input", "recherche", "Rechercher…", 32, 158, 280, 42),
    mk("table-1", "table", "tableau", mode === "excel" ? "Aperçu des données Excel" : "Données de démonstration", 32, 222, 560, 180),
  ]);
}

/** Projet « site web » : application autonome dont la seule cible est le Web (génération : Déploiements › Web › moteur « Site web (HTML) »).
 *  Une page de départ est fournie ; chaque interface de type « page » devient une page HTML du site. */
export function createWebsiteProject(): BerkiosProject {
  const mk = (id: string, type: WidgetType, name: string, text: string, x: number, y: number, width: number, height: number, style: Partial<WidgetStyle> = {}): BerkiosWidget =>
    ({ id, type, name, text, x, y, width, height, visible: true, locked: false, style: { ...defaultStyle(type), ...style } });
  const base = baseProject("standalone");
  const project = assembleProject({
    ...base, name: "Mon site web", targets: ["web"],
    description: "Site web statique généré par BERKIOS GRAPHIC",
  }, [
    mk("label-1", "label", "titre", "Bienvenue sur mon site", 80, 60, 720, 56, { fontSize: 36, fontWeight: "bold" }),
    mk("label-2", "label", "presentation", "Présentez ici votre activité, vos services ou votre projet.", 80, 140, 720, 60, { fontSize: 18 }),
  ]);
  if (project.interfaces?.[0]) project.interfaces[0].name = "Accueil";
  project.architecture = "site-web";
  project.website = normalizeWebsiteSettings(undefined);
  return project;
}

export function cloneProject(p: BerkiosProject): BerkiosProject {
  return JSON.parse(JSON.stringify(withSyncedInterfaces(p))) as BerkiosProject;
}

export function serializeProject(p: BerkiosProject): string {
  return JSON.stringify(withSyncedInterfaces(p), null, 2);
}

type WidgetsResult = { ok: true; widgets: BerkiosWidget[] } | { ok: false; error: string };


/** Image incorporée : seules les URL `data:image/…;base64,…` sont conservées (jamais de ressource distante ni de script). */
const isEmbeddedImage = (v: unknown): v is string => typeof v === "string" && /^data:image\/[a-z0-9.+-]+;base64,/i.test(v.slice(0, 80));
function sanitizeExcelLayer(raw: unknown, depth = 0): Record<string, unknown> | null {
  if (!isRecord(raw) || depth > 6) return null;
  const out: Record<string, unknown> = { kind: typeof raw.kind === "string" ? raw.kind.slice(0, 40) : "shape" };
  for (const key of ["name", "macro", "mediaPart", "assetId", "preset", "groupName", "drawing"]) {
    if (typeof raw[key] === "string") out[key] = (raw[key] as string).slice(0, 240); else if (raw[key] === null) out[key] = null;
  }
  if (typeof raw.text === "string") out.text = raw.text.slice(0, 400);
  for (const key of ["x", "y", "width", "height", "zOrder", "rotation"]) if (isNum(raw[key])) out[key] = raw[key];
  for (const key of ["flipH", "flipV"]) if (typeof raw[key] === "boolean") out[key] = raw[key];
  if (isEmbeddedImage(raw.imageData)) out.imageData = raw.imageData; else if (raw.imageData === null) out.imageData = null;
  if (isRecord(raw.textStyle)) {
    const t = raw.textStyle, ts: Record<string, unknown> = {};
    if (isNum(t.fontSize)) ts.fontSize = Math.min(200, Math.max(6, t.fontSize));
    if (t.fontWeight === "bold") ts.fontWeight = "bold";
    if (t.fontStyle === "italic") ts.fontStyle = "italic";
    if (t.textDecoration === "underline") ts.textDecoration = "underline";
    if (typeof t.color === "string" && /^#[0-9a-fA-F]{6}$/.test(t.color)) ts.color = t.color;
    if (typeof t.fontFamily === "string") ts.fontFamily = t.fontFamily.slice(0, 80);
    if (Object.keys(ts).length) out.textStyle = ts;
  }
  if (Array.isArray(raw.children)) out.children = raw.children.slice(0, 200).map((child) => sanitizeExcelLayer(child, depth + 1)).filter((child): child is Record<string, unknown> => child !== null);
  return out;
}
function sanitizeExcelDrawing(raw: unknown): BerkiosWidget["excelDrawing"] | undefined {
  const layer = sanitizeExcelLayer(raw);
  if (!layer || !isRecord(raw)) return undefined;
  const result: Record<string, unknown> = { ...layer };
  if (Array.isArray(raw.composite)) result.composite = raw.composite.slice(0, 200).map((child) => sanitizeExcelLayer(child, 1)).filter((child): child is Record<string, unknown> => child !== null);
  for (const key of ["sourceAnchor", "macroBinding"]) if (isRecord(raw[key]) && JSON.stringify(raw[key]).length <= 4000) result[key] = raw[key];
  return result as unknown as BerkiosWidget["excelDrawing"];
}
function sanitizeExcelCell(raw: unknown): BerkiosWidget["excelCell"] | undefined {
  if (!isRecord(raw) || typeof raw.sheet !== "string" || typeof raw.address !== "string" || !/^[A-Za-z]{1,3}[1-9][0-9]{0,6}$/.test(raw.address)) return undefined;
  return { sheet: raw.sheet.slice(0, 120), address: raw.address.toUpperCase(), ...(typeof raw.formula === "string" ? { formula: raw.formula.slice(0, 1000) } : {}), ...(raw.wrapText === true ? { wrapText: true } : {}) };
}
function sanitizeExcelRange(raw: unknown): BerkiosWidget["excelRange"] | undefined {
  if (!isRecord(raw) || typeof raw.sheet !== "string" || typeof raw.range !== "string" || !/^[A-Za-z]{1,3}[1-9][0-9]{0,6}(:[A-Za-z]{1,3}[1-9][0-9]{0,6})?$/.test(raw.range)) return undefined;
  return { sheet: raw.sheet.slice(0, 120), range: raw.range.toUpperCase(), ...(isNum(raw.headerRow) ? { headerRow: Math.max(1, Math.floor(raw.headerRow)) } : {}) };
}
function sanitizeMediaRegistry(raw: unknown): BerkiosProject["excelMediaRegistry"] | undefined {
  if (!isRecord(raw)) return undefined;
  const out: NonNullable<BerkiosProject["excelMediaRegistry"]> = {};
  for (const [id, entry] of Object.entries(raw).slice(0, 2000)) {
    if (!isRecord(entry) || !isEmbeddedImage(entry.data)) continue;
    out[id.slice(0, 80)] = {
      id: id.slice(0, 80), sha256: typeof entry.sha256 === "string" ? entry.sha256.slice(0, 80) : "", mime: typeof entry.mime === "string" ? entry.mime.slice(0, 80) : "image/png",
      extension: typeof entry.extension === "string" ? entry.extension.slice(0, 12) : "png", sizeBytes: isNum(entry.sizeBytes) ? entry.sizeBytes : 0,
      sourceParts: Array.isArray(entry.sourceParts) ? entry.sourceParts.filter((v): v is string => typeof v === "string").slice(0, 50).map((v) => v.slice(0, 240)) : [], data: entry.data,
    };
  }
  return Object.keys(out).length ? out : undefined;
}

function parseWidgets(list: unknown[], prefix: string): WidgetsResult {
  const bad = (error: string): WidgetsResult => ({ ok: false, error });
  const widgets: BerkiosWidget[] = [];
  const ids = new Set<string>();
  const takenNames = new Set<string>(), resumeNames = new Map<string, [number, number]>();
  for (let i = 0; i < list.length; i++) {
    const r: unknown = list[i];
    const label = `${prefix}Composant n°${i + 1}`;
    if (!isRecord(r)) return bad(`${label} invalide.`);
    if (!WIDGET_TYPES.includes(r.type as WidgetType)) return bad(`${label} : type inconnu « ${String(r.type)} ».`);
    for (const k of ["x", "y", "width", "height"]) {
      if (!isNum(r[k])) return bad(`${label} : « ${k} » doit être un nombre.`);
    }
    const type = r.type as WidgetType;
    let id = typeof r.id === "string" && r.id.trim() ? r.id.trim() : newId();
    while (ids.has(id)) id = newId();
    ids.add(id);
    const name = uniqueNameAmong(typeof r.name === "string" && r.name.trim() ? r.name : `${NAME_BASES[type]}_1`, takenNames, resumeNames);
    takenNames.add(name);
    widgets.push({
      id, type,
      name,
      text: typeof r.text === "string" ? r.text : "",
      x: r.x as number, y: r.y as number,
      width: Math.max(MIN_SIZE, r.width as number), height: Math.max(MIN_SIZE, r.height as number),
      visible: r.visible !== false, locked: r.locked === true,
      style: normalizeStyle(type, isRecord(r.style) ? r.style : {}),
      ...(typeof r.groupName === "string" && r.groupName.trim() ? { groupName: r.groupName.trim().slice(0, 80) } : {}),
      ...(typeof r.stageGroupId === "string" && r.stageGroupId.trim() ? { stageGroupId: r.stageGroupId.trim().slice(0, 120) } : {}),
      ...(typeof r.stageParentGroupId === "string" && r.stageParentGroupId.trim() ? { stageParentGroupId: r.stageParentGroupId.trim().slice(0, 120) } : {}),
      ...(typeof r.stageGroupName === "string" && r.stageGroupName.trim() ? { stageGroupName: r.stageGroupName.trim().slice(0, 80) } : {}),
      ...(typeof r.reusableComponentId === "string" && r.reusableComponentId.trim() ? { reusableComponentId: r.reusableComponentId.trim().slice(0, 100) } : {}),
      ...(Number.isInteger(r.reusableComponentChildIndex) && Number(r.reusableComponentChildIndex) >= 0 && Number(r.reusableComponentChildIndex) < 100 ? { reusableComponentChildIndex: Number(r.reusableComponentChildIndex) } : {}),
      ...(typeof r.catalogType === "string" && r.catalogType.trim() ? { catalogType: r.catalogType.trim().slice(0, 180) } : {}),
      ...(typeof r.componentId === "string" && r.componentId.trim() ? { componentId: resolveComponentId(r.componentId.trim().slice(0, 180)) } : {}),
      ...(isRecord(r.textArea) && (type === "input" || type === "panel") ? { textArea: normalizeTextAreaConfig(r.textArea) } : {}),
      ...(isRecord(r.textField) && type === "input" ? { textField: normalizeTextFieldConfig(r.textField) } : {}),
      ...(isRecord(r.themeToggle) && type === "button" ? { themeToggle: normalizeThemeToggleConfig(r.themeToggle) } : {}),
      ...(Array.isArray(r.options) ? { options: r.options.filter((v): v is string => typeof v === "string").slice(0, 500) } : {}),
      ...(Array.isArray(r.tableColumns) ? { tableColumns: r.tableColumns.filter((v): v is string => typeof v === "string").slice(0, 50) } : {}),
      ...(type === "datatable" ? {
        ...(typeof r.dtColumns === "string" ? { dtColumns: r.dtColumns.slice(0, 20000) } : {}),
        ...(typeof r.dtData === "string" ? { dtData: r.dtData.slice(0, 2_000_000) } : {}),
        ...(r.dtSelection === "none" || r.dtSelection === "single" || r.dtSelection === "multiple" ? { dtSelection: r.dtSelection } : {}),
        ...(r.dtDensity === "compact" || r.dtDensity === "normal" || r.dtDensity === "comfortable" ? { dtDensity: r.dtDensity } : {}),
        ...(typeof r.dtStriped === "boolean" ? { dtStriped: r.dtStriped } : {}),
        ...(typeof r.dtSearchable === "boolean" ? { dtSearchable: r.dtSearchable } : {}),
        ...(Number.isInteger(r.dtPageSize) && Number(r.dtPageSize) >= 0 && Number(r.dtPageSize) <= 1000 ? { dtPageSize: Number(r.dtPageSize) } : {}),
        ...(typeof r.dtStickyHeader === "boolean" ? { dtStickyHeader: r.dtStickyHeader } : {}),
        ...(typeof r.dtRowNumbers === "boolean" ? { dtRowNumbers: r.dtRowNumbers } : {}),
        ...(typeof r.dtEditable === "boolean" ? { dtEditable: r.dtEditable } : {}),
        ...(typeof r.dtResizable === "boolean" ? { dtResizable: r.dtResizable } : {}),
        ...(typeof r.dtEmptyText === "string" ? { dtEmptyText: r.dtEmptyText.slice(0, 200) } : {}),
      } : {}),
      ...(type === "datepicker" ? {
        ...(r.dpStyle === "popup" || r.dpStyle === "inline" || r.dpStyle === "strip" || r.dpStyle === "wheel" || r.dpStyle === "fields" ? { dpStyle: r.dpStyle } : {}),
        ...(r.dpMode === "single" || r.dpMode === "range" ? { dpMode: r.dpMode } : {}),
        ...(typeof r.dpValue === "string" ? { dpValue: r.dpValue.slice(0, 40) } : {}),
        ...(typeof r.dpEnd === "string" ? { dpEnd: r.dpEnd.slice(0, 40) } : {}),
        ...(typeof r.dpMin === "string" ? { dpMin: r.dpMin.slice(0, 40) } : {}),
        ...(typeof r.dpMax === "string" ? { dpMax: r.dpMax.slice(0, 40) } : {}),
        ...(typeof r.dpFormat === "string" ? { dpFormat: r.dpFormat.slice(0, 60) } : {}),
        ...(typeof r.dpLocale === "string" ? { dpLocale: r.dpLocale.slice(0, 12) } : {}),
        ...(Number.isInteger(r.dpFirstDay) && Number(r.dpFirstDay) >= 0 && Number(r.dpFirstDay) <= 6 ? { dpFirstDay: Number(r.dpFirstDay) } : {}),
        ...(typeof r.dpWeekNumbers === "boolean" ? { dpWeekNumbers: r.dpWeekNumbers } : {}),
        ...(typeof r.dpTodayButton === "boolean" ? { dpTodayButton: r.dpTodayButton } : {}),
        ...(typeof r.dpClearButton === "boolean" ? { dpClearButton: r.dpClearButton } : {}),
        ...(typeof r.dpShortcuts === "boolean" ? { dpShortcuts: r.dpShortcuts } : {}),
        ...(typeof r.dpReadOnly === "boolean" ? { dpReadOnly: r.dpReadOnly } : {}),
        ...(typeof r.dpPlaceholder === "string" ? { dpPlaceholder: r.dpPlaceholder.slice(0, 80) } : {}),
        ...(typeof r.dpAccent === "string" && /^#[0-9a-f]{6}$/i.test(r.dpAccent) ? { dpAccent: r.dpAccent } : {}),
        ...(r.dpDensity === "compact" || r.dpDensity === "normal" || r.dpDensity === "comfortable" ? { dpDensity: r.dpDensity } : {}),
        ...(typeof r.dpDisabledDays === "string" ? { dpDisabledDays: r.dpDisabledDays.slice(0, 120) } : {}),
        ...(typeof r.dpDisabledDates === "string" ? { dpDisabledDates: r.dpDisabledDates.slice(0, 20000) } : {}),
        ...(typeof r.dpMarks === "string" ? { dpMarks: r.dpMarks.slice(0, 40000) } : {}),
        ...(Number.isInteger(r.dpYearMin) && Number(r.dpYearMin) >= 1000 && Number(r.dpYearMin) <= 9999 ? { dpYearMin: Number(r.dpYearMin) } : {}),
        ...(Number.isInteger(r.dpYearMax) && Number(r.dpYearMax) >= 1000 && Number(r.dpYearMax) <= 9999 ? { dpYearMax: Number(r.dpYearMax) } : {}),
        ...(Number.isInteger(r.dpStripDays) && Number(r.dpStripDays) >= 3 && Number(r.dpStripDays) <= 14 ? { dpStripDays: Number(r.dpStripDays) } : {}),
      } : {}),
      ...(typeof r.tableSearchable === "boolean" ? { tableSearchable: r.tableSearchable } : {}),
      ...(typeof r.tableSortable === "boolean" ? { tableSortable: r.tableSortable } : {}),
      ...(typeof r.tablePagination === "boolean" ? { tablePagination: r.tablePagination } : {}),
      ...(typeof r.tableShowEditButton === "boolean" ? { tableShowEditButton: r.tableShowEditButton } : {}),
      ...(typeof r.tableShowDeleteButton === "boolean" ? { tableShowDeleteButton: r.tableShowDeleteButton } : {}),
      ...(typeof r.tableEditLabel === "string" ? { tableEditLabel: r.tableEditLabel.slice(0, 40) } : {}),
      ...(typeof r.tableDeleteLabel === "string" ? { tableDeleteLabel: r.tableDeleteLabel.slice(0, 40) } : {}),
      ...(typeof r.tableEditCommand === "string" ? { tableEditCommand: r.tableEditCommand.trim().slice(0, 120) } : {}),
      ...(typeof r.tableDeleteCommand === "string" ? { tableDeleteCommand: r.tableDeleteCommand.trim().slice(0, 120) } : {}),
      ...(typeof r.tableEditIcon === "string" ? { tableEditIcon: r.tableEditIcon.slice(0, 8) } : {}),
      ...(typeof r.tableDeleteIcon === "string" ? { tableDeleteIcon: r.tableDeleteIcon.slice(0, 8) } : {}),
      ...(typeof r.tableEditColor === "string" && /^#[0-9a-fA-F]{6}$/.test(r.tableEditColor) ? { tableEditColor: r.tableEditColor } : {}),
      ...(typeof r.tableDeleteColor === "string" && /^#[0-9a-fA-F]{6}$/.test(r.tableDeleteColor) ? { tableDeleteColor: r.tableDeleteColor } : {}),
      ...(r.tableActionPosition === "left" || r.tableActionPosition === "right" ? { tableActionPosition: r.tableActionPosition } : {}),
      ...(r.tableDisplayMode === "excel" || r.tableDisplayMode === "standard" ? { tableDisplayMode: r.tableDisplayMode } : {}),
      ...(r.tablePresentation === "treeview" || r.tablePresentation === "grid" ? { tablePresentation: r.tablePresentation } : {}),
      ...(r.tableSelection === "cell" || r.tableSelection === "row" ? { tableSelection: r.tableSelection } : {}),
      ...(typeof r.tableCellEditing === "boolean" ? { tableCellEditing: r.tableCellEditing } : {}),
      ...(typeof r.tableAddRowOnTab === "boolean" ? { tableAddRowOnTab: r.tableAddRowOnTab } : {}),
      ...(r.tableTextTransform === "none" || r.tableTextTransform === "uppercase" || r.tableTextTransform === "lowercase" || r.tableTextTransform === "sentence" ? { tableTextTransform: r.tableTextTransform } : {}),
      ...(Array.isArray(r.tableColumnWidths) ? { tableColumnWidths: r.tableColumnWidths.slice(0, 50).map((v) => clamp(Number(v) || 120, 48, 900)) } : {}),
      ...(r.tableResponsiveMode === "scroll" || r.tableResponsiveMode === "stack" ? { tableResponsiveMode: r.tableResponsiveMode } : {}),
      ...(r.tableColumnSizing === "auto" || r.tableColumnSizing === "responsive" || r.tableColumnSizing === "manual" ? { tableColumnSizing: r.tableColumnSizing } : {}),
      ...(isNum(r.tableMinColumnWidth) ? { tableMinColumnWidth: clamp(r.tableMinColumnWidth, 48, 480) } : {}),
      ...(isNum(r.tableMaxColumnWidth) ? { tableMaxColumnWidth: clamp(r.tableMaxColumnWidth, 80, 900) } : {}),
      ...(typeof r.tableAutoFitRows === "boolean" ? { tableAutoFitRows: r.tableAutoFitRows } : {}),
      ...(typeof r.tableTextWrap === "boolean" ? { tableTextWrap: r.tableTextWrap } : {}),
      ...(isNum(r.tableRowHeight) ? { tableRowHeight: clamp(r.tableRowHeight, 18, 120) } : {}),
      ...(Array.isArray(r.tableRowHeights) ? { tableRowHeights: r.tableRowHeights.slice(0, 5000).map((v) => clamp(Number(v) || 28, 18, 240)) } : {}),
      ...(isNum(r.tableHeaderHeight) ? { tableHeaderHeight: clamp(r.tableHeaderHeight, 20, 120) } : {}),
      ...(typeof r.tableStickyHeader === "boolean" ? { tableStickyHeader: r.tableStickyHeader } : {}),
      ...(typeof r.tableRowsText === "string" ? { tableRowsText: r.tableRowsText.slice(0, 50000) } : {}),
      ...(typeof r.tableEditable === "boolean" ? { tableEditable: r.tableEditable } : {}),
      ...(isNum(r.progressValue) ? { progressValue: clamp(r.progressValue, 0, 100) } : {}),
      ...(typeof r.progressIndeterminate === "boolean" ? { progressIndeterminate: r.progressIndeterminate } : {}),
      ...(typeof r.progressShowLabel === "boolean" ? { progressShowLabel: r.progressShowLabel } : {}),
      ...(typeof r.progressStyle === "string" && normalizeProgressStyle(r.progressStyle) !== "linear" ? { progressStyle: normalizeProgressStyle(r.progressStyle) } : {}),
      ...(typeof r.progressColor === "string" && /^#[0-9a-f]{6}$/i.test(r.progressColor) ? { progressColor: r.progressColor } : {}),
      ...(isNum(r.progressCount) ? { progressCount: clamp(Math.round(r.progressCount), 2, 50) } : {}),
      ...(isNum(r.pageCount) ? { pageCount: clamp(Math.round(r.pageCount), 1, 9999) } : {}),
      ...(isNum(r.pageCurrent) ? { pageCurrent: clamp(Math.round(r.pageCurrent), 1, 9999) } : {}),
      ...(typeof r.pageTargetId === "string" && r.pageTargetId.trim() ? { pageTargetId: r.pageTargetId.trim().slice(0, 100) } : {}),
      ...(typeof r.tooltipTargetId === "string" && r.tooltipTargetId.trim() ? { tooltipTargetId: r.tooltipTargetId.trim().slice(0, 100) } : {}),
      ...(r.tooltipPlacement === "top" || r.tooltipPlacement === "bottom" ? { tooltipPlacement: r.tooltipPlacement } : {}),
      ...(isNum(r.activeTab) && r.activeTab >= 0 ? { activeTab: Math.min(Math.floor(r.activeTab), 49) } : {}),
      ...(typeof r.captureTargetId === "string" && r.captureTargetId.trim() ? { captureTargetId: r.captureTargetId.trim().slice(0, 100) } : {}),
      ...(typeof r.captureModelId === "string" && r.captureModelId.trim() ? { captureModelId: r.captureModelId.trim().slice(0, 100) } : {}),
      ...(r.captureFacing === "back" || r.captureFacing === "front" ? { captureFacing: r.captureFacing } : {}),
      ...(typeof r.captureContinuous === "boolean" ? { captureContinuous: r.captureContinuous } : {}),
      ...(type === "panel" && (r.panelScroll === "vertical" || r.panelScroll === "horizontal" || r.panelScroll === "both") ? { panelScroll: r.panelScroll } : {}),
      ...(typeof r.dialogOpen === "boolean" ? { dialogOpen: r.dialogOpen } : {}),
      ...(typeof r.hostId === "string" && r.hostId.trim() ? { hostId: r.hostId.trim().slice(0, 100) } : {}),
      ...(isNum(r.hostTab) && r.hostTab >= 0 ? { hostTab: Math.min(Math.floor(r.hostTab), 49) } : {}),
      ...(r.chartKind === "bar" || r.chartKind === "line" || r.chartKind === "pie" ? { chartKind: r.chartKind } : {}),
      ...(Array.isArray(r.chartLabels) ? { chartLabels: r.chartLabels.filter((v): v is string => typeof v === "string").slice(0, 20) } : {}),
      ...(Array.isArray(r.chartValues) ? { chartValues: r.chartValues.filter((v): v is number => typeof v === "number" && Number.isFinite(v)).slice(0, 20) } : {}),
      ...(typeof r.chartDataModelId === "string" && r.chartDataModelId.trim() ? { chartDataModelId: r.chartDataModelId.trim().slice(0, 100) } : {}),
      ...(typeof r.chartLabelField === "string" && r.chartLabelField.trim() ? { chartLabelField: r.chartLabelField.trim().slice(0, 100) } : {}),
      ...(typeof r.chartValueField === "string" && r.chartValueField.trim() ? { chartValueField: r.chartValueField.trim().slice(0, 100) } : {}),
      ...(normalizeRichText(r.richText) ? { richText: normalizeRichText(r.richText) } : {}),
      ...(type === "image" && isWidgetImageSource(r.imageSrc) ? { imageSrc: r.imageSrc } : {}),
      ...(type === "image" && typeof r.imageAlt === "string" && r.imageAlt.trim() ? { imageAlt: r.imageAlt.replace(/\s+/g, " ").trim().slice(0, 200) } : {}),
      ...(type === "image" && (IMAGE_FITS as readonly unknown[]).includes(r.imageFit) ? { imageFit: r.imageFit as ImageFit } : {}),
      ...(type === "video" && _isWidgetVideoSource(r.videoSrc) ? { videoSrc: r.videoSrc } : {}),
      ...(type === "video" && isWidgetImageSource(r.videoPoster) ? { videoPoster: r.videoPoster } : {}),
      ...(type === "video" && typeof r.videoControls === "boolean" ? { videoControls: r.videoControls } : {}),
      ...(type === "video" && typeof r.videoLoop === "boolean" ? { videoLoop: r.videoLoop } : {}),
      ...(type === "video" && typeof r.videoMuted === "boolean" ? { videoMuted: r.videoMuted } : {}),
      ...(type === "video" && typeof r.videoAutoplay === "boolean" ? { videoAutoplay: r.videoAutoplay } : {}),
      ...(type === "video" && (IMAGE_FITS as readonly unknown[]).includes(r.videoFit) ? { videoFit: r.videoFit as ImageFit } : {}),
      ...(type === "drawing" ? { drawing: sanitizeDrawingScene(r.drawing) } : {}),
      ...(isNum(r.kpiValue) ? { kpiValue: clamp(r.kpiValue, -1e12, 1e12) } : {}),
      ...(typeof r.kpiUnit === "string" ? { kpiUnit: r.kpiUnit.slice(0, 20) } : {}),
      ...(isNum(r.kpiTrend) ? { kpiTrend: clamp(r.kpiTrend, -1000, 1000) } : {}),
      ...(typeof r.kpiDataModelId === "string" && r.kpiDataModelId.trim() ? { kpiDataModelId: r.kpiDataModelId.trim().slice(0, 100) } : {}),
      ...(typeof r.kpiField === "string" && r.kpiField.trim() ? { kpiField: r.kpiField.trim().slice(0, 100) } : {}),
      ...(r.kpiAggregation === "sum" || r.kpiAggregation === "avg" || r.kpiAggregation === "count" || r.kpiAggregation === "min" || r.kpiAggregation === "max" ? { kpiAggregation: r.kpiAggregation } : {}),
      ...(isNum(r.min) ? { min: r.min } : {}), ...(isNum(r.max) ? { max: r.max } : {}), ...(isNum(r.step) && r.step > 0 ? { step: r.step } : {}),
      ...(isRecord(r.script) && typeof r.script.language === "string" && CODE_LANGUAGES.includes(r.script.language as CodeLanguage) && typeof r.script.source === "string" ? { script: { language: r.script.language as CodeLanguage, source: r.script.source.slice(0, 100000), ...(typeof r.script.target === "string" ? { target: r.script.target.slice(0, 180) } : {}) } } : {}),
      ...(typeof r.inputKind === "string" && ["text", "email", "number", "date", "time", "tel", "url", "password"].includes(r.inputKind) ? { inputKind: r.inputKind as InputKind } : {}),
      ...(typeof r.icon === "string" && r.icon.trim() ? { icon: r.icon.trim().slice(0, 64) } : {}),
      ...(isRecord(r.hoverStyle) ? { hoverStyle: {
        ...(typeof r.hoverStyle.background === "string" ? { background: normalizeColor(r.hoverStyle.background, "#1d4ed8") } : {}),
        ...(typeof r.hoverStyle.color === "string" ? { color: normalizeColor(r.hoverStyle.color, "#ffffff") } : {}),
        ...(isNum(r.hoverStyle.scale) ? { scale: clamp(r.hoverStyle.scale, 0.95, 1.08) } : {}),
        ...(typeof r.hoverStyle.shadow === "boolean" ? { shadow: r.hoverStyle.shadow } : {}),
      } } : {}),
      ...(isRecord(r.validation) ? { validation: {
        ...(typeof r.validation.required === "boolean" ? { required: r.validation.required } : {}),
        ...(isNum(r.validation.minLength) ? { minLength: clamp(Math.floor(r.validation.minLength), 0, 10000) } : {}),
        ...(isNum(r.validation.maxLength) ? { maxLength: clamp(Math.floor(r.validation.maxLength), 0, 10000) } : {}),
        ...(isNum(r.validation.min) ? { min: clamp(r.validation.min, -1e12, 1e12) } : {}),
        ...(isNum(r.validation.max) ? { max: clamp(r.validation.max, -1e12, 1e12) } : {}),
        ...(typeof r.validation.pattern === "string" && r.validation.pattern.length <= 200 ? { pattern: r.validation.pattern } : {}),
        ...(typeof r.validation.mask === "string" && r.validation.mask.length <= 100 ? { mask: r.validation.mask } : {}),
        ...(typeof r.validation.message === "string" && r.validation.message.length <= 300 ? { message: r.validation.message } : {}),
      } } : {}),
      ...sanitizeButtonAction(r.buttonAction),
      ...(sanitizeExcelDrawing(r.excelDrawing) ? { excelDrawing: sanitizeExcelDrawing(r.excelDrawing) } : {}),
      ...(sanitizeExcelCell(r.excelCell) ? { excelCell: sanitizeExcelCell(r.excelCell) } : {}),
      ...(sanitizeExcelRange(r.excelRange) ? { excelRange: sanitizeExcelRange(r.excelRange) } : {}),
      ...(isRecord(r.excelBinding) && typeof r.excelBinding.address === "string" && /^[A-Za-z]{1,3}[1-9][0-9]{0,6}(:[A-Za-z]{1,3}[1-9][0-9]{0,6})?$/.test(r.excelBinding.address)
        ? { excelBinding: { address: r.excelBinding.address.toUpperCase(), ...(typeof r.excelBinding.worksheet === "string" ? { worksheet: r.excelBinding.worksheet } : {}) } }
        : {}),
      ...(isRecord(r.layout) ? { layout: {
        ...(isNum(r.layout.grow) && r.layout.grow >= 0 ? { grow: Math.min(r.layout.grow, 100) } : {}),
        ...(typeof r.layout.basis === "string" && r.layout.basis.length <= 32 ? { basis: r.layout.basis } : {}),
        ...(typeof r.layout.alignSelf === "string" && ["auto", "start", "center", "end", "stretch"].includes(r.layout.alignSelf) ? { alignSelf: r.layout.alignSelf as WidgetLayout["alignSelf"] } : {}),
        ...(typeof r.layout.gridColumn === "string" && r.layout.gridColumn.length <= 32 ? { gridColumn: r.layout.gridColumn } : {}),
        ...(typeof r.layout.gridRow === "string" && r.layout.gridRow.length <= 32 ? { gridRow: r.layout.gridRow } : {}),
      } } : {}),
      ...(isRecord(r.anchors) ? { anchors: { left: r.anchors.left === true, right: r.anchors.right === true, top: r.anchors.top === true, bottom: r.anchors.bottom === true } } : {}),
      ...(isRecord(r.binding) && typeof r.binding.modelId === "string" && r.binding.modelId.trim() && typeof r.binding.field === "string" && r.binding.field.trim() ? { binding: { modelId: r.binding.modelId.trim().slice(0, 100), field: r.binding.field.trim().slice(0, 100), ...(r.binding.direction === "read" || r.binding.direction === "write" || r.binding.direction === "two-way" ? { direction: r.binding.direction } : { direction: "two-way" as const }) } } : {}),
      ...(Array.isArray(r.scenarios) ? { scenarios: r.scenarios.filter(isRecord).slice(0, 30).map((scenario) => ({ id: String(scenario.id || `scenario_${Math.random().toString(36).slice(2)}`).slice(0, 100), name: String(scenario.name || "Scénario").slice(0, 120), trigger: (["click", "change", "submit", "load", "focus", "blur"].includes(String(scenario.trigger)) ? scenario.trigger : "click") as WidgetEvent["event"], steps: Array.isArray(scenario.steps) ? scenario.steps.slice(0, 100) : [] })) } : {}),
      ...(Array.isArray(r.events) ? { events: r.events.slice(0, 20).flatMap((event): WidgetEvent[] => {
        if (!isRecord(event) || !["click", "change", "submit", "load", "focus", "blur"].includes(String(event.event)) || !Array.isArray(event.actions)) return [];
        return [{ event: event.event as WidgetEvent["event"], actions: event.actions.slice(0, 20).filter(isRecord).map((action) => {
          const normalized: WidgetAction = { ...action, type: typeof action.type === "string" ? action.type.slice(0, 80) : "noop" };
          if (isRecord(action.messages)) {
            const messages: NonNullable<WidgetAction["messages"]> = {};
            for (const lang of ["fr", "en", "es", "sw", "ar"] as const) if (typeof action.messages[lang] === "string") messages[lang] = (action.messages[lang] as string).slice(0, 2000);
            normalized.messages = messages;
          }
          return normalized;
        }) }];
      }) } : {}),
    });
  }
  return { ok: true, widgets };
}

function normalizeLayout(raw: unknown): InterfaceLayout {
  const r = isRecord(raw) ? raw : {};
  const mode: LayoutMode = ["absolute", "flex", "grid"].includes(String(r.mode)) ? r.mode as LayoutMode : "absolute";
  const num = (v: unknown, min: number, max: number) => isNum(v) ? clamp(v, min, max) : undefined;
  const bp = isRecord(r.breakpoints) ? r.breakpoints : {};
  return { mode, ...(r.direction === "row" || r.direction === "column" ? { direction: r.direction } : {}),
    ...(num(r.gap, 0, 128) !== undefined ? { gap: num(r.gap, 0, 128) } : {}),
    ...(num(r.columns, 1, 24) !== undefined ? { columns: Math.round(num(r.columns, 1, 24)!) } : {}),
    ...(num(r.rows, 1, 100) !== undefined ? { rows: Math.round(num(r.rows, 1, 100)!) } : {}),
    ...(typeof r.align === "string" && ["start", "center", "end", "stretch"].includes(r.align) ? { align: r.align as InterfaceLayout["align"] } : {}),
    ...(typeof r.justify === "string" && ["start", "center", "end", "between", "around"].includes(r.justify) ? { justify: r.justify as InterfaceLayout["justify"] } : {}),
    ...(Object.keys(bp).length ? { breakpoints: { ...(num(bp.mobile, 240, 900) !== undefined ? { mobile: num(bp.mobile, 240, 900) } : {}), ...(num(bp.tablet, 600, 1600) !== undefined ? { tablet: num(bp.tablet, 600, 1600) } : {}), ...(num(bp.desktop, 900, 3000) !== undefined ? { desktop: num(bp.desktop, 900, 3000) } : {}) } } : {}),
  };
}
function normalizeDataModels(raw: unknown): DataModel[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  return raw.slice(0, 100).flatMap((item, index): DataModel[] => {
    if (!isRecord(item)) return [];
    const id = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 100) : `model_${index + 1}`;
    if (ids.has(id)) return [];
    ids.add(id);
    const fields: DataModelField[] = Array.isArray(item.fields) ? item.fields.slice(0, 100).flatMap((field): DataModelField[] => {
      const allowedFieldTypes = ["TEXT", "INTEGER", "DECIMAL", "CURRENCY", "DATE", "TIME", "DATETIME", "BOOLEAN", "PERCENTAGE", "FORMULA", "HYPERLINK", "EMAIL", "PHONE", "IMAGE", "FILE", "DROPDOWN", "AUTONUMBER", "JSON", "string", "number", "boolean", "date"];
      if (!isRecord(field) || typeof field.name !== "string" || !field.name.trim() || !allowedFieldTypes.includes(String(field.type))) return [];
      const f: DataModelField = { name: field.name.trim().slice(0, 100), type: field.type as DataModelField["type"], ...(typeof field.required === "boolean" ? { required: field.required } : {}) };
      if (typeof field.currency === "string" && /^[A-Z]{3}$/.test(field.currency)) f.currency = field.currency;
      if (typeof field.displayFormat === "string") f.displayFormat = field.displayFormat.slice(0, 80);
      if (typeof field.customFormat === "string") f.customFormat = field.customFormat.slice(0, 120);
      if (typeof field.formula === "string") f.formula = field.formula.slice(0, 500);
      if (typeof field.description === "string" && field.description.trim()) f.description = field.description.trim().slice(0, 200);
      if (field.primaryKey === true) f.primaryKey = true;
      if (typeof field.unique === "boolean" && field.primaryKey !== true) f.unique = field.unique;
      if (Array.isArray(field.options)) f.options = field.options.filter((v): v is string => typeof v === "string").slice(0, 100).map(v => v.slice(0, 200));
      if (field.defaultValue === null || typeof field.defaultValue === "string" || typeof field.defaultValue === "number" || typeof field.defaultValue === "boolean") f.defaultValue = field.defaultValue;
      return [f];
    }) : [];
    const declared = new Set(fields.map((f) => f.name));
    const seed: Record<string, SeedValue>[] = Array.isArray(item.seed) ? item.seed.slice(0, 1000).flatMap((record): Record<string, SeedValue>[] => {
      if (!isRecord(record)) return [];
      const clean: Record<string, SeedValue> = {};
      for (const [key, value] of Object.entries(record)) if (declared.has(key) && (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean")) clean[key] = value;
      return Object.keys(clean).length ? [clean] : [];
    }) : [];
    return [{ id, name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 100) : id, fields, persistence: item.persistence === "sqlite" ? "sqlite" : "memory", ...(seed.length ? { seed } : {}) }];
  });
}

const RELATION_TYPES: DataRelationType[] = ["one-to-many", "one-to-one"];
function normalizeDataRelations(raw: unknown, models: DataModel[]): DataRelation[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const byId = new Map(models.map((m) => [m.id, m] as const));
  return raw.slice(0, 500).flatMap((item, index): DataRelation[] => {
    if (!isRecord(item)) return [];
    const parent = typeof item.parentModelId === "string" ? byId.get(item.parentModelId) : undefined;
    const child = typeof item.childModelId === "string" ? byId.get(item.childModelId) : undefined;
    if (!parent || !child) return [];
    const parentField = typeof item.parentField === "string" ? item.parentField : "";
    const childField = typeof item.childField === "string" ? item.childField : "";
    if (!parent.fields.some((f) => f.name === parentField) || !child.fields.some((f) => f.name === childField)) return [];
    let id = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 100) : `relation_${index + 1}`;
    if (ids.has(id)) id = `${id}_${index + 1}`;
    ids.add(id);
    const enforce = item.enforceIntegrity === true;
    const join = item.joinType === 2 || item.joinType === 3 ? item.joinType : 1;
    return [{
      id,
      name: typeof item.name === "string" && item.name.trim() ? item.name.trim().slice(0, 200) : `${parent.name}_${child.name}`,
      parentModelId: parent.id, parentField, childModelId: child.id, childField,
      type: RELATION_TYPES.includes(item.type as DataRelationType) ? (item.type as DataRelationType) : "one-to-many",
      enforceIntegrity: enforce,
      cascadeUpdate: enforce && item.cascadeUpdate === true,
      cascadeDelete: enforce && item.cascadeDelete === true,
      joinType: join,
    }];
  });
}
function normalizeRelationLayout(raw: unknown, models: DataModel[]): RelationLayoutEntry[] {
  if (!Array.isArray(raw)) return [];
  const known = new Set(models.map((m) => m.id));
  const seen = new Set<string>();
  return raw.slice(0, 100).flatMap((item): RelationLayoutEntry[] => {
    if (!isRecord(item) || typeof item.modelId !== "string" || !known.has(item.modelId) || seen.has(item.modelId)) return [];
    if (!isNum(item.x) || !isNum(item.y)) return [];
    seen.add(item.modelId);
    return [{ modelId: item.modelId, x: Math.round(clamp(item.x, -5000, 20000)), y: Math.round(clamp(item.y, -5000, 20000)) }];
  });
}

function parseCanvas(raw: unknown): CanvasSettings {
  const c = isRecord(raw) ? raw : {};
  return {
    width: clamp(Math.round(isNum(c.width) ? c.width : 1280), CANVAS_MIN, CANVAS_MAX),
    height: clamp(Math.round(isNum(c.height) ? c.height : 720), CANVAS_MIN, CANVAS_MAX),
    background: normalizeColor(c.background, "#ffffff"),
    ...(typeof c.backgroundImage === "string" && (isImagePath(c.backgroundImage) || /^data:image\/(png|jpeg|gif|bmp|webp);base64,[A-Za-z0-9+/=]+$/i.test(c.backgroundImage)) && c.backgroundImage.length < 12_000_000 ? {
      backgroundImage: c.backgroundImage,
      ...(c.backgroundSize === "stretch" || c.backgroundSize === "zoom" || c.backgroundSize === "clip" || c.backgroundSize === "cover" ? { backgroundSize: c.backgroundSize } : {}),
      ...(isNum(c.backgroundOpacity) && c.backgroundOpacity >= 0 && c.backgroundOpacity < 100 ? { backgroundOpacity: Math.round(c.backgroundOpacity) } : {}),
      ...(typeof c.backgroundPosition === "string" && /^(top|bottom|center)( (left|right|center))?$/.test(c.backgroundPosition) ? { backgroundPosition: c.backgroundPosition } : {}),
      ...(c.backgroundRepeat === "repeat" ? { backgroundRepeat: "repeat" as const } : {}),
    } : {}),
  };
}

/** Valide et normalise un projet ; accepte les schémas 1.0 à 1.3 (plusieurs interfaces et navigation). */
function sanitizeInterfaceContract(value: unknown): InterfaceContract | undefined {
  if (!isRecord(value)) return undefined;
  const validName = (name: unknown): name is string => typeof name === "string" && /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
  const types = ["text", "number", "boolean", "date", "object", "array"] as const;
  const params = Array.isArray(value.params) ? value.params.filter(isRecord).filter((p) => validName(p.name) && (types as readonly unknown[]).includes(p.type)).map((p) => ({ name: p.name as string, type: p.type as InterfaceContractParam["type"], ...(p.required === true ? { required: true } : {}), ...(Object.hasOwn(p, "default") ? { default: p.default } : {}) })) : undefined;
  const returns = Array.isArray(value.returns) ? value.returns.filter(isRecord).filter((p) => validName(p.name) && (types as readonly unknown[]).includes(p.type)).map((p) => ({ name: p.name as string, type: p.type as InterfaceContractReturn["type"] })) : undefined;
  const events = Array.isArray(value.events) ? value.events.filter((e): e is string => typeof e === "string" && e.trim().length > 0 && e.length <= 80).slice(0, 100) : undefined;
  const contract: InterfaceContract = {};
  if (params) contract.params = params.slice(0, 100);
  if (returns) contract.returns = returns.slice(0, 100);
  if (events) contract.events = events;
  return Object.keys(contract).length ? contract : undefined;
}

export function parseProject(value: unknown): ParseResult {
  const result = parseRawProject(value);
  if (result.ok) migratePyCode(result.project);
  return result;
}

function parseRawProject(value: unknown): ParseResult {
  const fail = (error: string): ParseResult => ({ ok: false, error });
  if (!isRecord(value)) return fail("Le fichier ne contient pas un objet de projet.");
  const version = value.schemaVersion;
  if (version !== "1.0" && version !== "1.1" && version !== "1.2" && version !== "1.3") return fail(`Version de schéma non prise en charge : ${String(version)}.`);
  if (typeof value.name !== "string") return fail("Le nom du projet est manquant.");

  const interfaces: BerkiosInterface[] = [];
  let activeInterfaceId: string;
  if ((version === "1.2" || version === "1.3") && Array.isArray(value.interfaces)) {
    if (value.interfaces.length === 0) return fail("Le projet ne contient aucune interface.");
    const seen = new Set<string>();
    for (let i = 0; i < value.interfaces.length; i++) {
      const r: unknown = value.interfaces[i];
      if (!isRecord(r)) return fail(`Interface n°${i + 1} invalide.`);
      if (!Array.isArray(r.widgets)) return fail(`Interface n°${i + 1} : la liste des composants est manquante.`);
      let id = typeof r.id === "string" && r.id.trim() ? r.id.trim() : newInterfaceId();
      while (seen.has(id)) id = newInterfaceId();
      seen.add(id);
      const name = uniqueInterfaceName(typeof r.name === "string" && r.name.trim() ? r.name : `Interface ${i + 1}`, interfaces);
      const parsed = parseWidgets(r.widgets, `Interface « ${name} » : `);
      if (!parsed.ok) return fail(parsed.error);
      const contract = sanitizeInterfaceContract(r.contract);
      const seo = sanitizeSeo(r.seo);
      interfaces.push({ id, name, ...(contract ? { contract } : {}), ...(seo ? { seo } : {}), kind: INTERFACE_KINDS.includes(r.kind as InterfaceKind) ? (r.kind as InterfaceKind) : "page", ...(typeof r.contentHostWidgetId === "string" && r.contentHostWidgetId.trim() ? { contentHostWidgetId: r.contentHostWidgetId.trim().slice(0, 100) } : {}), ...(typeof r.sidebarWidgetId === "string" && r.sidebarWidgetId.trim() ? { sidebarWidgetId: r.sidebarWidgetId.trim().slice(0, 100) } : {}), ...(typeof r.footerWidgetId === "string" && r.footerWidgetId.trim() ? { footerWidgetId: r.footerWidgetId.trim().slice(0, 100) } : {}), ...(typeof r.contentDefaultInterfaceId === "string" && r.contentDefaultInterfaceId.trim() ? { contentDefaultInterfaceId: r.contentDefaultInterfaceId.trim().slice(0, 100) } : {}), ...(isRecord(r.navigation) && (r.navigation.mode === "auto" || r.navigation.mode === "manual") ? { navigation: { mode: r.navigation.mode as "auto" | "manual" } } : {}), ...(r.theme === "light" || r.theme === "dark" ? { theme: r.theme } : {}), ...(typeof r.fontFamily === "string" && r.fontFamily.trim() ? { fontFamily: r.fontFamily.trim().slice(0, 120) } : {}), ...(isRecord(r.windowSettings) ? { windowSettings: r.windowSettings as BerkiosInterface["windowSettings"] } : {}), canvas: parseCanvas(r.canvas), widgets: parsed.widgets, ...(isRecord(r.layout) ? { layout: normalizeLayout(r.layout) } : {}), ...(isRecord(r.script) && typeof r.script.source === "string" && r.script.source.trim() ? { script: { language: CODE_LANGUAGES.includes(r.script.language as CodeLanguage) ? (r.script.language as CodeLanguage) : "fr", source: r.script.source.slice(0, 100000) } } : {}) });
    }
    activeInterfaceId = interfaces.some((i) => i.id === value.activeInterfaceId) ? (value.activeInterfaceId as string) : interfaces[0].id;
  } else {
    if (!Array.isArray(value.widgets)) return fail("La liste des composants (widgets) est manquante.");
    const parsed = parseWidgets(value.widgets, "");
    if (!parsed.ok) return fail(parsed.error);
    const id = newInterfaceId();
    interfaces.push({ id, name: "Interface 1", kind: "page", canvas: parseCanvas(value.canvas), widgets: parsed.widgets });
    activeInterfaceId = id;
  }
  const active = interfaces.find((i) => i.id === activeInterfaceId)!;

  let targets: Platform[] = [];
  if (Array.isArray(value.targets)) {
    targets = PLATFORMS.filter((p) => (value.targets as unknown[]).includes(p));
  } else if (value.target === "excel") targets = ["excel"];
  else if (value.target === "standalone") targets = ["windows", "macos", "linux", "android"];
  if (targets.length === 0) targets = ["excel"];
  const mobileFormFactor = isMobileFormFactor(value.mobileFormFactor) ? value.mobileFormFactor : undefined;
  if (mobileFormFactor) {
    const allowed = allowedPlatforms({ mobileFormFactor });
    targets = targets.filter((p) => allowed.includes(p));
    if (!targets.length) targets = allowed;
  }

  const now = new Date().toISOString();
  const str = (v: unknown, fb = "") => (typeof v === "string" ? v : fb);
  const inferredMode: ProjectMode = value.mode === "standalone" || (value.mode !== "excel" && !targets.includes("excel")) ? "standalone" : "excel";
  if (inferredMode === "standalone") {
    targets = targets.filter((target) => target !== "excel");
    if (targets.length === 0) targets = ["windows", "macos", "linux", "android"];
  } else if (!targets.includes("excel")) {
    targets = ["excel", ...targets];
  }
  const dataModels = normalizeDataModels(value.dataModels);
  const dataRelations = normalizeDataRelations(value.dataRelations, dataModels);
  const relationLayout = normalizeRelationLayout(value.relationLayout, dataModels);
  const styleLibrary: ComponentStyleLibraryEntry[] = [];
  if (Array.isArray(value.styleLibrary)) {
    const seenStyleIds = new Set<string>();
    for (const raw of value.styleLibrary.slice(0, 100)) {
      if (!isRecord(raw) || !isRecord(raw.style)) continue;
      const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
      if (!name) continue;
      const rawStyle = raw.style;
      const safeStyleColor = (candidate: unknown, fallback: string, allowTransparent = false): string => {
        if (typeof candidate !== "string") return fallback;
        const color = candidate.trim();
        if (/^#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{5})?$/.test(color)) return color;
        if (allowTransparent && color.toLowerCase() === "transparent") return "transparent";
        return fallback;
      };
      const style: WidgetStyle = {
        color: safeStyleColor(rawStyle.color, "#182230"),
        background: safeStyleColor(rawStyle.background, "transparent", true),
        fontSize: isNum(rawStyle.fontSize) ? Math.min(200, Math.max(8, rawStyle.fontSize)) : 14,
        fontWeight: rawStyle.fontWeight === "bold" ? "bold" : "normal",
        align: rawStyle.align === "center" || rawStyle.align === "right" ? rawStyle.align : "left",
        radius: isNum(rawStyle.radius) ? Math.min(200, Math.max(0, rawStyle.radius)) : 0,
        borderColor: safeStyleColor(rawStyle.borderColor, "#cbd5e1"),
        borderWidth: isNum(rawStyle.borderWidth) ? Math.min(20, Math.max(0, rawStyle.borderWidth)) : 0,
      };
      const hoverRaw = isRecord(raw.hoverStyle) ? raw.hoverStyle : null;
      const hoverStyle: WidgetHoverStyle | undefined = hoverRaw ? {
        ...(typeof hoverRaw.background === "string" ? { background: safeStyleColor(hoverRaw.background, "#2563eb", true) } : {}),
        ...(typeof hoverRaw.color === "string" ? { color: safeStyleColor(hoverRaw.color, "#ffffff") } : {}),
        ...(isNum(hoverRaw.scale) ? { scale: Math.min(1.2, Math.max(1, hoverRaw.scale)) } : {}),
        ...(typeof hoverRaw.shadow === "boolean" ? { shadow: hoverRaw.shadow } : {}),
      } : undefined;
      let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 100) : `style-${styleLibrary.length + 1}`;
      while (seenStyleIds.has(id)) id = `${id}-${styleLibrary.length + 1}`;
      seenStyleIds.add(id);
      styleLibrary.push({ id, name, style, ...(hoverStyle ? { hoverStyle } : {}) });
    }
  }
  const reusableComponents: ReusableComponentEntry[] = [];
  if (Array.isArray(value.reusableComponents)) {
    const seenReusableIds = new Set<string>();
    const seenReusableNames = new Set<string>();
    for (const raw of value.reusableComponents.slice(0, 100)) {
      if (!isRecord(raw) || !isRecord(raw.template) || !WIDGET_TYPES.includes(raw.template.type as WidgetType)) continue;
      const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
      if (!name || seenReusableNames.has(name.toLocaleLowerCase())) continue;
      const rawChildren = Array.isArray(raw.children) ? raw.children.slice(0, 100) : [raw.template];
      const parsedTemplate = parseWidgets(rawChildren.map((child, index) => isRecord(child) ? ({ ...child, id: `template-${reusableComponents.length + 1}-${index + 1}` }) : child), "Modèle de composant ");
      if (!parsedTemplate.ok || !parsedTemplate.widgets[0]) continue;
      let id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim().slice(0, 100) : `component-${reusableComponents.length + 1}`;
      while (seenReusableIds.has(id)) id = `${id}-${reusableComponents.length + 1}`;
      seenReusableIds.add(id); seenReusableNames.add(name.toLocaleLowerCase());
      const children = parsedTemplate.widgets.map((child) => { delete child.reusableComponentId; delete child.reusableComponentChildIndex; return child; });
      const minX = Math.min(...children.map((child) => child.x));
      const minY = Math.min(...children.map((child) => child.y));
      for (const child of children) { child.x -= minX; child.y -= minY; }
      const template = children[0];
      template.x = 0; template.y = 0;
      const properties = Array.isArray(raw.properties) ? raw.properties.slice(0, 20).flatMap((item): ReusableComponentProperty[] => {
        if (!isRecord(item)) return [];
        const key = typeof item.key === "string" ? item.key.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) : "";
        const label = typeof item.label === "string" ? item.label.trim().slice(0, 80) : "";
        const field = item.field;
        const childIndex = Number(item.childIndex);
        if (!key || !label || !Number.isInteger(childIndex) || childIndex < 0 || childIndex >= children.length || !["text", "name", "icon", "style.color", "style.background"].includes(String(field))) return [];
        return [{ key, label, defaultValue: typeof item.defaultValue === "string" ? item.defaultValue.slice(0, 500) : "", childIndex, field: field as ReusableComponentPropertyField }];
      }) : [];
      const uniqueProperties = properties.filter((item, index) => properties.findIndex((candidate) => candidate.key === item.key) === index);
      reusableComponents.push({ id, name, template, ...(children.length > 1 ? { children } : {}), ...(uniqueProperties.length ? { properties: uniqueProperties } : {}) });
    }
  }
  const project: BerkiosProject = {
    schemaVersion: SCHEMA_VERSION,
    mode: inferredMode,
    ...(mobileFormFactor ? { mobileFormFactor } : {}),
    ...((value.architecture === "client-serveur" || value.architecture === "site-web") && inferredMode === "standalone" ? { architecture: value.architecture as "client-serveur" | "site-web" } : {}),
    ...(typeof value.assetsDir === "string" && value.assetsDir.trim() ? { assetsDir: value.assetsDir.trim().slice(0, 500) } : {}),
    ...(value.architecture === "client-serveur" && inferredMode === "standalone" && normalizeProjectBackend(value.backend) ? { backend: normalizeProjectBackend(value.backend) } : {}),
    ...(value.architecture === "site-web" && inferredMode === "standalone" ? { website: normalizeWebsiteSettings(value.website) } : {}),
    name: value.name.trim() || "Projet sans nom",
    description: str(value.description),
    author: str(value.author),
    appVersion: typeof value.appVersion === "string" && /^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(value.appVersion) ? value.appVersion : "1.0.0",
    ...(isRecord(value.designTheme) ? { designTheme: normalizeDesignTheme(value.designTheme) } : {}),
    ...(styleLibrary.length ? { styleLibrary } : {}),
    ...(reusableComponents.length ? { reusableComponents } : {}),
    ...(typeof value.androidPackageId === "string" && /^(?:[a-zA-Z][a-zA-Z0-9_]*\.)+[a-zA-Z][a-zA-Z0-9_]*$/.test(value.androidPackageId.trim()) ? { androidPackageId: value.androidPackageId.trim().toLowerCase() } : {}),
    ...(value.programming === "berkios" || value.programming === "python" || value.programming === "both" ? { programming: value.programming } : {}),
    ...(typeof value.pyCode === "string" && value.pyCode.trim() ? { pyCode: value.pyCode.slice(0, 100000) } : {}),
    primaryLanguage: typeof value.primaryLanguage === "string" ? value.primaryLanguage.slice(0, 16) : "fr",
    codeLanguage: typeof value.codeLanguage === "string" && CODE_LANGUAGES.includes(value.codeLanguage as CodeLanguage) ? value.codeLanguage as CodeLanguage : "fr",
    availableLanguages: Array.isArray(value.availableLanguages) ? [...new Set(value.availableLanguages.filter((x): x is string => typeof x === "string" && x.length <= 16))] : ["fr"],
    ...(typeof value.splashScreen === "string" && value.splashScreen.length <= 2000 ? { splashScreen: value.splashScreen } : {}),
    ...(typeof value.mainInterfaceId === "string" ? { mainInterfaceId: value.mainInterfaceId } : {}),
    ...(isValidIconDataUrl(value.icon) ? { icon: value.icon } : {}),
    ...(sanitizeLibraries(value.libraries).length ? { libraries: sanitizeLibraries(value.libraries) } : {}),
    ...(sanitizeAppModules(value.appModules).length ? { appModules: sanitizeAppModules(value.appModules) } : {}),
    ...(sanitizeApplication(value.application) ? { application: sanitizeApplication(value.application) } : {}),
    ...(isRecord(value.excelImport) ? { excelImport: value.excelImport } : {}),
    ...(isRecord(value.excelWorkbook) ? { excelWorkbook: value.excelWorkbook } : {}),
    ...(sanitizeExcelLink(value.excelLink) ? { excelLink: sanitizeExcelLink(value.excelLink) } : {}),
    ...(isRecord(value.excelPackage) ? { excelPackage: value.excelPackage } : {}),
    ...(isRecord(value.excelTranslation) ? { excelTranslation: value.excelTranslation } : {}),
    ...(sanitizeMediaRegistry(value.excelMediaRegistry) ? { excelMediaRegistry: sanitizeMediaRegistry(value.excelMediaRegistry) } : {}),
    ...(Array.isArray(value.events) && value.events.some(isRecord) ? { events: value.events.filter(isRecord) } : {}),
    ...(Array.isArray(value.procedures) && value.procedures.some(isRecord) ? { procedures: value.procedures.filter(isRecord) } : {}),
    ...(Array.isArray(value.excelTables) ? { excelTables: value.excelTables.filter(isRecord) } : {}),
    targets,
    edition: EDITIONS.includes(value.edition as Edition) ? (value.edition as Edition) : "free",
    canvas: active.canvas,
    widgets: active.widgets,
    interfaces,
    activeInterfaceId,
    dataModels,
    ...(dataRelations.length ? { dataRelations } : {}),
    ...(relationLayout.length ? { relationLayout } : {}),
    layout: normalizeLayout(isRecord(value.layout) ? value.layout : (interfaces.find((i) => i.id === activeInterfaceId)?.layout ?? {})),
    createdAt: str(value.createdAt, now),
    updatedAt: str(value.updatedAt, now),
  };
  return version === "1.0" ? { ok: true, project, migratedFrom: "1.0" } : { ok: true, project };
}
