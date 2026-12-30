import type { DrawingPreset } from "./drawing-presets.ts";
import type { WidgetType } from "./project.ts";
import { SITE_CATALOG } from "./site-components.ts";

export type CatalogStatus = "ready" | "preview" | "planned";
export interface CatalogComponent {
  id: string; category: string; name: string; label: string;
  /** Type de rendu de repli (6 types historiques). */
  base: "label" | "button" | "input" | "checkbox" | "table" | "panel";
  icon: string; status: CatalogStatus;
  /** Une phrase qui explique à quoi sert le composant (info-bulle de la bibliothèque). */
  description: string;
  /** Vrai type de composant natif quand il existe (prioritaire sur `base`). */
  native?: WidgetType;
  /** Type de champ natif pré-réglé (e-mail, téléphone, date…). */
  inputKind?: "text" | "email" | "number" | "date" | "time" | "tel" | "url";
  /** Type de graphique pré-réglé pour les composants `native: "chart"`. */
  chartKind?: "bar" | "line" | "pie";
  /** Préréglage de scène pour les composants `native: "drawing"` (voir model/drawing-presets.ts). */
  drawPreset?: DrawingPreset;
  /** Métadonnées des extensions déclaratives découvertes via le registre commun. */
  externalPackageId?: string;
  externalPackageVersion?: string;
  externalTargets?: string[];
}
export const COMPONENT_CATALOG: CatalogComponent[] = [
  {
    "category": "Entrées & formulaires",
    "name": "Champ de texte simple (TextField)",
    "label": "Champ de texte simple",
    "base": "input",
    "icon": "🔡",
    "id": "input.textfield",
    "status": "ready",
    "description": "Zone de saisie d'une ligne de texte libre."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Zone de texte multiligne (TextArea)",
    "label": "Zone de texte multiligne",
    "base": "input",
    "icon": "📝",
    "id": "input.textarea",
    "status": "ready",
    "description": "Zone de saisie multiligne pour un texte long, un commentaire ou une description."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ numérique sécurisé / Compteur (NumberInput)",
    "label": "Champ numérique sécurisé / Compteur",
    "base": "input",
    "icon": "🔢",
    "id": "input.numberinput",
    "status": "ready",
    "description": "Saisie d'un nombre avec contrôle des limites et boutons + / −.",
    "inputKind": "number"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ monétaire (avec symbole devise auto)",
    "label": "Champ monétaire",
    "base": "input",
    "icon": "💵",
    "id": "input.champ.monetaire",
    "status": "ready",
    "description": "Saisie d'un montant avec le symbole de la devise.",
    "inputKind": "number"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ de pourcentage (%)",
    "label": "Champ de pourcentage",
    "base": "input",
    "icon": "💯",
    "id": "input.champ.pourcentage",
    "status": "ready",
    "description": "Saisie d'une valeur en pourcentage (%).",
    "inputKind": "number"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ de code postal / Ville",
    "label": "Champ de code postal / Ville",
    "base": "input",
    "icon": "📮",
    "id": "input.champ.code.postal",
    "status": "ready",
    "description": "Saisie d'un code postal avec suggestion de la ville."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ de numéro de téléphone",
    "label": "Champ de numéro de téléphone",
    "base": "input",
    "icon": "📞",
    "id": "input.champ.numero.telephone",
    "status": "ready",
    "description": "Saisie d'un numéro de téléphone au clavier adapté.",
    "inputKind": "tel"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ e-mail (avec validation syntaxique)",
    "label": "Champ e-mail",
    "base": "input",
    "icon": "📧",
    "id": "input.champ.email",
    "status": "ready",
    "description": "Saisie d'une adresse e-mail avec vérification de sa forme.",
    "inputKind": "email"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ de mot de passe (PasswordInput)",
    "label": "Champ de mot de passe",
    "base": "input",
    "icon": "🔑",
    "id": "input.passwordinput",
    "status": "ready",
    "description": "Saisie masquée d'un mot de passe."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Champ de recherche dynamique (SearchInput)",
    "label": "Champ de recherche dynamique",
    "base": "input",
    "icon": "🔍",
    "id": "input.searchinput",
    "status": "ready",
    "description": "Champ de recherche qui filtre les résultats pendant la frappe."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Bouton bascule simple (Switch)",
    "label": "Bouton bascule simple",
    "base": "checkbox",
    "icon": "🎚️",
    "id": "input.switch",
    "status": "ready",
    "description": "Interrupteur à deux positions pour activer ou désactiver un réglage.",
    "native": "switch"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Case à cocher unitaire (Checkbox)",
    "label": "Case à cocher unitaire",
    "base": "checkbox",
    "icon": "☑️",
    "id": "input.checkbox",
    "status": "ready",
    "description": "Case à cocher pour répondre oui ou non à une option."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Groupe de cases à cocher (CheckboxGroup)",
    "label": "Groupe de cases à cocher",
    "base": "panel",
    "icon": "✅",
    "id": "input.checkboxgroup",
    "status": "ready",
    "description": "Plusieurs cases à cocher regroupées : l'utilisateur peut en cocher plusieurs."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Boutons radio (RadioGroup)",
    "label": "Boutons radio",
    "base": "checkbox",
    "icon": "🔘",
    "id": "input.radio",
    "status": "ready",
    "description": "Groupe d'options dont une seule peut être choisie.",
    "native": "radio"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur de menu déroulant simple (Dropdown / Select)",
    "label": "Sélecteur de menu déroulant simple",
    "base": "input",
    "icon": "🔽",
    "id": "input.dropdown",
    "status": "ready",
    "description": "Liste déroulante pour choisir une valeur parmi plusieurs.",
    "native": "dropdown"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Menu déroulant avec recherche intégrée (Searchable Select)",
    "label": "Menu déroulant avec recherche intégrée",
    "base": "input",
    "icon": "🔎",
    "id": "input.searchable.select",
    "status": "ready",
    "description": "Liste déroulante avec un champ de recherche pour retrouver une valeur."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur multiple (Tags / Chips)",
    "label": "Sélecteur multiple",
    "base": "input",
    "icon": "🏷️",
    "id": "input.tags.chips",
    "status": "ready",
    "description": "Choix de plusieurs valeurs dans une liste, affichées sous forme d'étiquettes."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur de date (DatePicker)",
    "label": "Sélecteur de date",
    "base": "input",
    "icon": "📅",
    "id": "input.date",
    "status": "ready",
    "description": "Choix d'une date dans un calendrier.",
    "inputKind": "date"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur d'heure (TimePicker)",
    "label": "Sélecteur d'heure",
    "base": "input",
    "icon": "⏰",
    "id": "input.timepicker",
    "status": "ready",
    "description": "Choix d'une heure et de minutes.",
    "inputKind": "time"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur de plage de dates (DateRangePicker)",
    "label": "Sélecteur de plage de dates",
    "base": "input",
    "icon": "🗓️",
    "id": "input.daterangepicker",
    "status": "ready",
    "description": "Choix d'une date de début et d'une date de fin."
  },
  {
    "category": "Formulaires avancés",
    "name": "Sélecteur de date moderne — Déroulant",
    "label": "Date (déroulant)",
    "base": "input",
    "icon": "🪟",
    "id": "input.datepicker.popup",
    "status": "ready",
    "description": "Champ avec calendrier déroulant : saisie au clavier, mois/années, raccourcis, plage. Piloté par dp-*.",
    "native": "datepicker"
  },
  {
    "category": "Formulaires avancés",
    "name": "Sélecteur de date moderne — Calendrier",
    "label": "Date (calendrier)",
    "base": "input",
    "icon": "🧮",
    "id": "input.datepicker.inline",
    "status": "ready",
    "description": "Calendrier toujours visible et adaptatif : semaines, plages, jours désactivés, repères. Piloté par dp-*.",
    "native": "datepicker"
  },
  {
    "category": "Formulaires avancés",
    "name": "Sélecteur de date moderne — Bande de semaine",
    "label": "Date (bande)",
    "base": "input",
    "icon": "🕓",
    "id": "input.datepicker.strip",
    "status": "ready",
    "description": "Bande horizontale de jours façon agenda mobile, idéale sur petit écran. Piloté par dp-*.",
    "native": "datepicker"
  },
  {
    "category": "Formulaires avancés",
    "name": "Sélecteur de date moderne — Molettes",
    "label": "Date (molettes)",
    "base": "input",
    "icon": "🎰",
    "id": "input.datepicker.wheel",
    "status": "ready",
    "description": "Trois molettes jour/mois/année (clic, flèches ou molette souris), tactile. Piloté par dp-*.",
    "native": "datepicker"
  },
  {
    "category": "Formulaires avancés",
    "name": "Sélecteur de date moderne — Listes",
    "label": "Date (listes)",
    "base": "input",
    "icon": "🌅",
    "id": "input.datepicker.fields",
    "status": "ready",
    "description": "Trois listes jour/mois/année, très accessibles : idéal pour une date de naissance. Piloté par dp-*.",
    "native": "datepicker"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur de couleur (ColorPicker)",
    "label": "Sélecteur de couleur",
    "base": "input",
    "icon": "🎨",
    "id": "input.colorpicker",
    "status": "ready",
    "description": "Choix d'une couleur dans une palette ou par code."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Curseur de valeur (Slider)",
    "label": "Curseur de valeur",
    "base": "input",
    "icon": "🎛️",
    "id": "input.slider",
    "status": "ready",
    "description": "Curseur à faire glisser pour choisir une valeur dans une plage.",
    "native": "slider"
  },
  {
    "category": "Entrées & formulaires",
    "name": "Double curseur de plage (RangeSlider)",
    "label": "Double curseur de plage",
    "base": "input",
    "icon": "↔️",
    "id": "input.rangeslider",
    "status": "ready",
    "description": "Curseur à deux poignées pour choisir un minimum et un maximum."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Sélecteur de fichier / Pièce jointe (FilePicker)",
    "label": "Sélecteur de fichier / Pièce jointe",
    "base": "input",
    "icon": "📎",
    "id": "input.filepicker",
    "status": "ready",
    "description": "Bouton pour choisir et joindre un fichier."
  },
  {
    "category": "Entrées & formulaires",
    "name": "Capture de signature numérique (SignaturePad)",
    "label": "Capture de signature numérique",
    "base": "panel",
    "icon": "✍️",
    "id": "input.signaturepad",
    "status": "ready",
    "description": "Zone où l'utilisateur dessine sa signature à la souris ou au doigt."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau de données basique (DataGrid)",
    "label": "Tableau de données basique",
    "base": "table",
    "icon": "📋",
    "id": "data.datagrid",
    "status": "ready",
    "description": "Affiche des données en lignes et colonnes avec en-têtes."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau Excel (grille de cellules)",
    "label": "Tableau Excel (grille de cellules)",
    "base": "table",
    "icon": "▦",
    "id": "data.excel.tableau.cellules",
    "status": "ready",
    "description": "Grille de données en lignes et colonnes, sans recherche ni boutons. Pagination désactivée par défaut, réglable."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau paginé avec tri par colonne",
    "label": "Tableau paginé avec tri par colonne",
    "base": "table",
    "icon": "📚",
    "id": "data.tableau.pagine.tri",
    "status": "preview",
    "description": "Tableau divisé en pages, triable en cliquant sur les en-têtes."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau avec filtres par colonne intégrés",
    "label": "Tableau avec filtres par colonne intégrés",
    "base": "table",
    "icon": "🔻",
    "id": "data.tableau.filtres.colonne",
    "status": "preview",
    "description": "Tableau avec un filtre sous chaque en-tête de colonne."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau éditable directement (cellules modifiables)",
    "label": "Tableau éditable directement",
    "base": "table",
    "icon": "🖊️",
    "id": "data.cellules.modifiables",
    "status": "ready",
    "description": "Tableau dont les cellules se modifient directement à l'écran."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau avec regroupement de lignes (Group By)",
    "label": "Tableau avec regroupement de lignes",
    "base": "table",
    "icon": "🗃️",
    "id": "data.tableau.regroupement.lignes",
    "status": "preview",
    "description": "Tableau qui regroupe les lignes par valeur commune, avec sous-totaux."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau croisé dynamique interactif (PivotTable UI)",
    "label": "Tableau croisé dynamique interactif",
    "base": "table",
    "icon": "🧩",
    "id": "data.tableau.croise.dynamique",
    "status": "preview",
    "description": "Synthèse croisée des données par lignes et colonnes, comme un tableau croisé Excel."
  },
  {
    "category": "Données & tableaux",
    "name": "Grille de données hiérarchique (Arbre / TreeGrid)",
    "label": "Grille de données hiérarchique",
    "base": "table",
    "icon": "🌳",
    "id": "layout.arbre.treegrid",
    "status": "preview",
    "description": "Tableau en arborescence avec lignes parentes dépliables."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau de bord KPI (Cartes de statistiques)",
    "label": "Tableau de bord KPI",
    "base": "table",
    "icon": "🎯",
    "id": "data.tableau.bord.kpi",
    "status": "preview",
    "description": "Ensemble de cartes d'indicateurs clés (valeur et tendance)."
  },
  {
    "category": "Données & tableaux",
    "name": "Carte de données unique (Single Metric Card)",
    "label": "Carte de données unique",
    "base": "panel",
    "icon": "🃏",
    "id": "layout.carte.donnees.unique",
    "status": "ready",
    "description": "Carte présentant une seule valeur importante avec son libellé.",
    "native": "kpi"
  },
  {
    "category": "Données & tableaux",
    "name": "Liste simple à puces (ListView)",
    "label": "Liste simple à puces",
    "base": "table",
    "icon": "📃",
    "id": "layout.listview",
    "status": "preview",
    "description": "Liste d'éléments précédés d'une puce."
  },
  {
    "category": "Données & tableaux",
    "name": "Liste détaillée avec avatars/images (ListTile)",
    "label": "Liste détaillée avec avatars/images",
    "base": "table",
    "icon": "👥",
    "id": "layout.listtile",
    "status": "preview",
    "description": "Liste dont chaque ligne comporte une image, un titre et un détail."
  },
  {
    "category": "Données & tableaux",
    "name": "Liste extensible / repliable (ExpansionTile)",
    "label": "Liste extensible / repliable",
    "base": "table",
    "icon": "📂",
    "id": "layout.expansiontile",
    "status": "preview",
    "description": "Liste dont les éléments se déplient pour montrer leur détail."
  },
  {
    "category": "Données & tableaux",
    "name": "Liste par glisser-déposer (ReorderableList)",
    "label": "Liste par glisser-déposer",
    "base": "table",
    "icon": "🔀",
    "id": "layout.reorderablelist",
    "status": "preview",
    "description": "Liste dont l'ordre se change en déplaçant les éléments."
  },
  {
    "category": "Données & tableaux",
    "name": "Vue en grille de cartes (CardGrid)",
    "label": "Vue en grille de cartes",
    "base": "table",
    "icon": "🎴",
    "id": "layout.cardgrid",
    "status": "preview",
    "description": "Éléments présentés sous forme de cartes disposées en grille."
  },
  {
    "category": "Données & tableaux",
    "name": "Fil d'Ariane (Breadcrumb)",
    "label": "Fil d'Ariane",
    "base": "panel",
    "icon": "🍞",
    "id": "layout.breadcrumb",
    "status": "preview",
    "description": "Chemin de navigation montrant où l'on se trouve (Accueil > Section > Page)."
  },
  {
    "category": "Données & tableaux",
    "name": "Pagination numérique simple",
    "label": "Pagination numérique simple",
    "base": "input",
    "icon": "📄",
    "id": "layout.pagination.numerique.simple",
    "status": "preview",
    "description": "Boutons de pages pour parcourir de longues listes."
  },
  {
    "category": "Données & tableaux",
    "name": "Infobulle informative (Tooltip)",
    "label": "Infobulle informative",
    "base": "panel",
    "icon": "💬",
    "id": "layout.tooltip",
    "status": "ready",
    "description": "Petit texte d'aide qui apparaît au survol d'un élément."
  },
  {
    "category": "Données & tableaux",
    "name": "Badge de notification numérique",
    "label": "Badge de notification numérique",
    "base": "input",
    "icon": "🔴",
    "id": "layout.badge.notification.numerique",
    "status": "preview",
    "description": "Pastille affichant un nombre (messages, alertes) sur un élément."
  },
  {
    "category": "Données & tableaux",
    "name": "Étiquette de statut colorée (Chip / Tag)",
    "label": "Étiquette de statut colorée",
    "base": "panel",
    "icon": "🟢",
    "id": "layout.chip.tag",
    "status": "preview",
    "description": "Étiquette colorée indiquant un état (en cours, terminé, en retard)."
  },
  {
    "category": "Données & tableaux",
    "name": "Barre de progression linéaire (LinearProgress)",
    "label": "Barre de progression linéaire",
    "base": "label",
    "icon": "📏",
    "id": "layout.linearprogress",
    "status": "ready",
    "description": "Barre horizontale montrant l'avancement d'une tâche."
  },
  {
    "category": "Données & tableaux",
    "name": "Indicateur de chargement circulaire (CircularProgress)",
    "label": "Indicateur de chargement circulaire",
    "base": "label",
    "icon": "⌛",
    "id": "layout.circularprogress",
    "status": "ready",
    "description": "Anneau de progression (ou chargement animé en mode indéterminé). Le style est modifiable dans les propriétés."
  },
  {
    "category": "Données & tableaux",
    "name": "Jauge de performance semi-circulaire (GaugeChart)",
    "label": "Jauge de performance semi-circulaire",
    "base": "label",
    "icon": "⏲️",
    "id": "layout.gaugechart",
    "status": "ready",
    "description": "Demi-cadran à aiguille montrant une valeur de 0 à 100 %. Le style est modifiable dans les propriétés."
  },
  {
    "category": "Données & tableaux",
    "name": "Timeline / Chronologie d'événements",
    "label": "Timeline / Chronologie d'événements",
    "base": "table",
    "icon": "🕰️",
    "id": "layout.timeline.chronologie.evenements",
    "status": "preview",
    "description": "Frise verticale d'événements classés dans le temps."
  },
  {
    "category": "Données & tableaux",
    "name": "Matrice de risques ou de scoring",
    "label": "Matrice de risques ou de scoring",
    "base": "table",
    "icon": "⚠️",
    "id": "layout.matrice.risques.scoring",
    "status": "preview",
    "description": "Grille croisant probabilité et impact, avec zones colorées."
  },
  {
    "category": "Données & tableaux",
    "name": "Calendrier mensuel interactif (type Outlook/Excel)",
    "label": "Calendrier mensuel interactif",
    "base": "table",
    "icon": "📆",
    "id": "layout.calendrier.mensuel.interactif",
    "status": "preview",
    "description": "Calendrier du mois où l'on sélectionne des jours et des événements."
  },
  {
    "category": "Données & tableaux",
    "name": "Vue planning / Agenda hebdomadaire",
    "label": "Vue planning / Agenda hebdomadaire",
    "base": "table",
    "icon": "📒",
    "id": "layout.vue.planning.agenda",
    "status": "preview",
    "description": "Agenda de la semaine avec les rendez-vous par heure."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau de suivi de projet (Diagramme de Gantt simplifié)",
    "label": "Tableau de suivi de projet",
    "base": "table",
    "icon": "📌",
    "id": "data.tableau.suivi.projet",
    "status": "preview",
    "description": "Tableau des tâches avec responsable, échéance et avancement."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau Kanban (Colonnes à glisser)",
    "label": "Tableau Kanban",
    "base": "table",
    "icon": "🗄️",
    "id": "data.colonnes.glisser",
    "status": "preview",
    "description": "Colonnes de cartes (à faire, en cours, terminé) à déplacer."
  },
  {
    "category": "Données & tableaux",
    "name": "Matrice de corrélation",
    "label": "Matrice de corrélation",
    "base": "table",
    "icon": "🔗",
    "id": "layout.matrice.correlation",
    "status": "preview",
    "description": "Grille colorée montrant la relation entre plusieurs variables."
  },
  {
    "category": "Données & tableaux",
    "name": "Section de notes ou commentaires textuels",
    "label": "Section de notes ou commentaires textuels",
    "base": "panel",
    "icon": "🗒️",
    "id": "layout.section.notes.commentaires",
    "status": "preview",
    "description": "Zone d'affichage de notes et de commentaires."
  },
  {
    "category": "Données & tableaux",
    "name": "Fil d'actualités / Activités récentes",
    "label": "Fil d'actualités / Activités récentes",
    "base": "panel",
    "icon": "📰",
    "id": "layout.fil.actualites.activites",
    "status": "preview",
    "description": "Liste des dernières actions ou nouvelles, la plus récente en haut."
  },
  {
    "category": "Données & tableaux",
    "name": "Indicateur de tendance (Flèche haut/bas + pourcentage)",
    "label": "Indicateur de tendance",
    "base": "input",
    "icon": "↗️",
    "id": "layout.indicateur.tendance",
    "status": "preview",
    "description": "Flèche et pourcentage montrant une hausse ou une baisse.",
    "native": "kpi"
  },
  {
    "category": "Données & tableaux",
    "name": "Panneau de comparaison côte à côte",
    "label": "Panneau de comparaison côte à côte",
    "base": "panel",
    "icon": "⚖️",
    "id": "layout.panneau.comparaison.cote",
    "status": "preview",
    "description": "Deux blocs placés l'un à côté de l'autre pour comparer des valeurs."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau récapitulatif avec lignes de totaux automatiques",
    "label": "Tableau récapitulatif avec lignes de totaux automatiques",
    "base": "table",
    "icon": "🧾",
    "id": "data.tableau.recapitulatif.lignes",
    "status": "preview",
    "description": "Tableau dont les totaux se calculent automatiquement."
  },
  {
    "category": "Données & tableaux",
    "name": "Grille de sélection de cellules multiples (type feuille de calcul)",
    "label": "Grille de sélection de cellules multiples",
    "base": "table",
    "icon": "🔳",
    "id": "layout.grille.selection.cellules",
    "status": "preview",
    "description": "Grille où l'on sélectionne plusieurs cellules à la fois."
  },
  {
    "category": "Données & tableaux",
    "name": "Mini-graphique intégré dans une cellule (Sparkline)",
    "label": "Mini-graphique intégré dans une cellule",
    "base": "panel",
    "icon": "〰️",
    "id": "chart.sparkline",
    "status": "preview",
    "description": "Petit graphique placé dans une cellule de tableau.",
    "native": "chart",
    "chartKind": "line"
  },
  {
    "category": "Données & tableaux",
    "name": "Indicateur de feu tricolore (KPI Rouge/Orange/Vert)",
    "label": "Indicateur de feu tricolore",
    "base": "label",
    "icon": "🚦",
    "id": "layout.indicateur.feu.tricolore",
    "status": "preview",
    "description": "Pastille verte, orange ou rouge selon un seuil."
  },
  {
    "category": "Données & tableaux",
    "name": "Panneau de résumé financier",
    "label": "Panneau de résumé financier",
    "base": "panel",
    "icon": "💰",
    "id": "layout.panneau.resume.financier",
    "status": "preview",
    "description": "Bloc résumant les chiffres financiers clés (recettes, dépenses, solde)."
  },
  {
    "category": "Données & tableaux",
    "name": "En-tête de tableau fixe (Sticky Header)",
    "label": "En-tête de tableau fixe",
    "base": "table",
    "icon": "📍",
    "id": "data.sticky.header",
    "status": "preview",
    "description": "En-tête qui reste visible quand on fait défiler le tableau."
  },
  {
    "category": "Données & tableaux",
    "name": "Pied de page de tableau avec compteurs",
    "label": "Pied de page de tableau avec compteurs",
    "base": "table",
    "icon": "👣",
    "id": "data.pied.page.tableau",
    "status": "preview",
    "description": "Bas de tableau affichant les totaux et le nombre de lignes."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en courbes simple (LineChart)",
    "label": "Graphique en courbes simple",
    "base": "panel",
    "icon": "📈",
    "id": "chart.linechart",
    "status": "preview",
    "description": "Courbe montrant l'évolution d'une valeur dans le temps.",
    "native": "chart",
    "chartKind": "line"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique à courbes multiples (comparaison)",
    "label": "Graphique à courbes multiples",
    "base": "panel",
    "icon": "🎢",
    "id": "chart.comparaison",
    "status": "preview",
    "description": "Plusieurs courbes superposées pour comparer des séries.",
    "native": "chart",
    "chartKind": "line"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique à aires empilées (AreaChart)",
    "label": "Graphique à aires empilées",
    "base": "panel",
    "icon": "🏔️",
    "id": "chart.areachart",
    "status": "preview",
    "description": "Aires colorées cumulées montrant la part de chaque série.",
    "native": "chart",
    "chartKind": "line"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en colonnes verticales (BarChart)",
    "label": "Graphique en colonnes verticales",
    "base": "panel",
    "icon": "📊",
    "id": "chart.barchart",
    "status": "ready",
    "description": "Colonnes verticales pour comparer des valeurs entre catégories.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en barres horizontales",
    "label": "Graphique en barres horizontales",
    "base": "panel",
    "icon": "🛤️",
    "id": "chart.graphique.barres.horizontales",
    "status": "preview",
    "description": "Barres horizontales, adaptées aux libellés longs.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en colonnes empilées",
    "label": "Graphique en colonnes empilées",
    "base": "panel",
    "icon": "🏢",
    "id": "chart.graphique.colonnes.empilees",
    "status": "preview",
    "description": "Colonnes divisées en segments pour montrer la composition.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Histogramme de distribution",
    "label": "Histogramme de distribution",
    "base": "panel",
    "icon": "🧱",
    "id": "layout.histogramme.distribution",
    "status": "preview",
    "description": "Barres montrant combien de valeurs tombent dans chaque intervalle.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique camembert (PieChart)",
    "label": "Graphique camembert",
    "base": "panel",
    "icon": "🥧",
    "id": "chart.piechart",
    "status": "ready",
    "description": "Cercle divisé en parts pour montrer la répartition d'un total.",
    "native": "chart",
    "chartKind": "pie"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en anneau (DonutChart)",
    "label": "Graphique en anneau",
    "base": "panel",
    "icon": "🍩",
    "id": "chart.donutchart",
    "status": "preview",
    "description": "Camembert évidé montrant la répartition d'un total.",
    "native": "chart",
    "chartKind": "pie"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en radar / toile d'araignée (RadarChart)",
    "label": "Graphique en radar / toile d'araignée",
    "base": "panel",
    "icon": "🕸️",
    "id": "chart.radarchart",
    "status": "preview",
    "description": "Compare plusieurs critères sur des axes partant d'un centre."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en nuage de points (ScatterPlot)",
    "label": "Graphique en nuage de points",
    "base": "panel",
    "icon": "✨",
    "id": "chart.scatterplot",
    "status": "preview",
    "description": "Points positionnés selon deux valeurs pour repérer une relation."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique à bulles (BubbleChart)",
    "label": "Graphique à bulles",
    "base": "panel",
    "icon": "🎈",
    "id": "chart.bubblechart",
    "status": "preview",
    "description": "Nuage de points où la taille de la bulle représente une troisième valeur."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en cascade (WaterfallChart - très utilisé en compta)",
    "label": "Graphique en cascade",
    "base": "panel",
    "icon": "🌊",
    "id": "chart.graphique.cascade",
    "status": "preview",
    "description": "Montre comment des hausses et des baisses mènent à un total."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en entonnoir (FunnelChart - tunnels de vente)",
    "label": "Graphique en entonnoir",
    "base": "panel",
    "icon": "⏬",
    "id": "chart.graphique.entonnoir",
    "status": "preview",
    "description": "Étapes successives qui se rétrécissent (ex. tunnel de vente)."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en anneau de progression (RadialBar)",
    "label": "Graphique en anneau de progression",
    "base": "panel",
    "icon": "⭕",
    "id": "chart.radialbar",
    "status": "preview",
    "description": "Anneau qui se remplit selon le pourcentage d'avancement."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Carte thermique (HeatMap)",
    "label": "Carte thermique",
    "base": "panel",
    "icon": "🔥",
    "id": "layout.heatmap",
    "status": "preview",
    "description": "Grille de cellules colorées selon l'intensité des valeurs."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique boursier (Chandelier / Haut-Bas-Clôture)",
    "label": "Graphique boursier",
    "base": "panel",
    "icon": "🕯️",
    "id": "chart.graphique.boursier",
    "status": "preview",
    "description": "Bougies montrant ouverture, plus haut, plus bas et clôture."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Boîte à moustaches (BoxPlot - statistiques)",
    "label": "Boîte à moustaches",
    "base": "panel",
    "icon": "📦",
    "id": "layout.boxplot.statistiques",
    "status": "preview",
    "description": "Résume la dispersion des valeurs (médiane, quartiles, extrêmes)."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique combiné (Barres + Lignes)",
    "label": "Graphique combiné",
    "base": "panel",
    "icon": "🧬",
    "id": "chart.barres.lignes",
    "status": "preview",
    "description": "Barres et courbe sur le même graphique.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique de jauge de vitesse (Speedometer)",
    "label": "Graphique de jauge de vitesse",
    "base": "panel",
    "icon": "🏎️",
    "id": "chart.speedometer",
    "status": "preview",
    "description": "Cadran à aiguille indiquant une valeur sur une échelle."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Carte géographique interactive (Régions / Pays)",
    "label": "Carte géographique interactive",
    "base": "panel",
    "icon": "🗺️",
    "id": "chart.carte.geographique.interactive",
    "status": "preview",
    "description": "Carte où l'on affiche des régions ou des pays colorés."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Carte de répartition par points",
    "label": "Carte de répartition par points",
    "base": "panel",
    "icon": "🟠",
    "id": "layout.carte.repartition.points",
    "status": "preview",
    "description": "Carte sur laquelle chaque point représente un lieu ou une quantité."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Organigramme hiérarchique (OrgChart)",
    "label": "Organigramme hiérarchique",
    "base": "table",
    "icon": "🏛️",
    "id": "layout.orgchart",
    "status": "preview",
    "description": "Schéma de la hiérarchie d'une organisation."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Arbre de décision visuel",
    "label": "Arbre de décision visuel",
    "base": "panel",
    "icon": "🌲",
    "id": "layout.arbre.decision.visuel",
    "status": "preview",
    "description": "Schéma ramifié des choix et de leurs conséquences."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Diagramme de flux de processus (FlowChart)",
    "label": "Diagramme de flux de processus",
    "base": "table",
    "icon": "🔁",
    "id": "layout.flowchart",
    "status": "preview",
    "description": "Schéma des étapes d'un processus reliées par des flèches."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique de Pareto (80/20)",
    "label": "Graphique de Pareto",
    "base": "panel",
    "icon": "🥇",
    "id": "chart.graphique.pareto",
    "status": "preview",
    "description": "Barres triées avec courbe cumulée (règle des 80/20).",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique de projection financière (Scénarios)",
    "label": "Graphique de projection financière",
    "base": "panel",
    "icon": "🔮",
    "id": "chart.graphique.projection.financiere",
    "status": "preview",
    "description": "Courbes de prévision selon différents scénarios."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Indicateur de delta budgétaire",
    "label": "Indicateur de delta budgétaire",
    "base": "label",
    "icon": "💹",
    "id": "layout.indicateur.delta.budgetaire",
    "status": "preview",
    "description": "Écart entre le budget et le réalisé, en valeur et en pourcentage.",
    "native": "kpi"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Mini-graphique de performance en barres",
    "label": "Mini-graphique de performance en barres",
    "base": "panel",
    "icon": "💪",
    "id": "chart.mini.graphique.performance",
    "status": "preview",
    "description": "Petites barres montrant la performance d'un coup d'œil.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique en radar financier",
    "label": "Graphique en radar financier",
    "base": "panel",
    "icon": "🛩️",
    "id": "chart.graphique.radar.financier",
    "status": "preview",
    "description": "Radar comparant des ratios financiers."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Nuage de mots-clés (WordCloud)",
    "label": "Nuage de mots-clés",
    "base": "panel",
    "icon": "🗯️",
    "id": "layout.wordcloud",
    "status": "preview",
    "description": "Mots affichés plus ou moins gros selon leur fréquence."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Chronologie graphique de jalons",
    "label": "Chronologie graphique de jalons",
    "base": "panel",
    "icon": "🚩",
    "id": "chart.chronologie.graphique.jalons",
    "status": "preview",
    "description": "Frise horizontale des dates clés d'un projet."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Matrice BCG (Marketing/Stratégie)",
    "label": "Matrice BCG",
    "base": "table",
    "icon": "🐄",
    "id": "layout.matrice.bcg",
    "status": "preview",
    "description": "Quadrants croisant croissance et part de marché."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Diagramme de Venn (Ensembles)",
    "label": "Diagramme de Venn",
    "base": "panel",
    "icon": "🟣",
    "id": "layout.ensembles",
    "status": "preview",
    "description": "Cercles qui se recoupent pour montrer ce que des ensembles ont en commun."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Graphique polaire",
    "label": "Graphique polaire",
    "base": "panel",
    "icon": "🌀",
    "id": "chart.graphique.polaire",
    "status": "preview",
    "description": "Valeurs réparties autour d'un centre selon des angles."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Visualiseur de structure de fichiers (Arborescence)",
    "label": "Visualiseur de structure de fichiers",
    "base": "input",
    "icon": "📁",
    "id": "layout.arborescence",
    "status": "preview",
    "description": "Arborescence de dossiers et de fichiers."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Panneau de légende de graphique dynamique",
    "label": "Panneau de légende de graphique dynamique",
    "base": "panel",
    "icon": "🔖",
    "id": "chart.panneau.legende.graphique",
    "status": "preview",
    "description": "Légende cliquable pour afficher ou masquer des séries."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Sélecteur de période pour graphiques (Mois, Trimestre, Année)",
    "label": "Sélecteur de période pour graphiques",
    "base": "panel",
    "icon": "⏱️",
    "id": "chart.selecteur.periode.graphiques",
    "status": "preview",
    "description": "Choix de la période affichée (mois, trimestre, année)."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Filtre de série de données pour graphique",
    "label": "Filtre de série de données pour graphique",
    "base": "panel",
    "icon": "🧪",
    "id": "chart.filtre.serie.donnees",
    "status": "preview",
    "description": "Choix des séries de données à montrer dans un graphique."
  },
  {
    "category": "Graphiques & visualisation",
    "name": "Bouton de zoom sur graphique",
    "label": "Bouton de zoom sur graphique",
    "base": "panel",
    "icon": "🔭",
    "id": "chart.bouton.zoom.graphique",
    "status": "preview",
    "description": "Boutons pour agrandir ou réduire la zone d'un graphique."
  },
  {
    "category": "Dessin & cartographie",
    "name": "Zone de dessin (formes vectorielles)",
    "label": "Zone de dessin",
    "base": "panel",
    "icon": "✏️",
    "id": "draw.zone.dessin",
    "status": "ready",
    "description": "Surface pour dessiner des formes, flèches, textes et repères avec un éditeur intégré.",
    "native": "drawing",
    "drawPreset": "sketch"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Tableau blanc (dessin à main levée)",
    "label": "Tableau blanc",
    "base": "panel",
    "icon": "🖍️",
    "id": "draw.tableau.blanc",
    "status": "ready",
    "description": "Tableau où l'on dessine au doigt ou à la souris, avec couleurs, gomme et annulation.",
    "native": "drawing",
    "drawPreset": "whiteboard"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Schéma annoté (image et légendes)",
    "label": "Schéma annoté",
    "base": "panel",
    "icon": "🪧",
    "id": "draw.schema.annote",
    "status": "ready",
    "description": "Schéma avec légendes, traits de repère et info-bulles ; image de fond possible.",
    "native": "drawing",
    "drawPreset": "annotated"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Légendes à placer (glisser-déposer)",
    "label": "Légendes à placer",
    "base": "panel",
    "icon": "🎓",
    "id": "draw.legendes.placer",
    "status": "ready",
    "description": "Exercice : glisser les étiquettes sur le schéma puis vérifier les réponses.",
    "native": "drawing",
    "drawPreset": "labeling"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Repère cartésien (axes, grille et points)",
    "label": "Repère cartésien",
    "base": "panel",
    "icon": "┼",
    "id": "draw.repere.cartesien",
    "status": "ready",
    "description": "Repère gradué avec grille et points nommés, pour les mathématiques et les sciences.",
    "native": "drawing",
    "drawPreset": "cartesian"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Traceur de fonctions y = f(x)",
    "label": "Traceur de fonctions",
    "base": "panel",
    "icon": "〽️",
    "id": "draw.traceur.fonctions",
    "status": "ready",
    "description": "Trace des courbes à partir de formules comme x^2/4 - 2 ou 2sin(x).",
    "native": "drawing",
    "drawPreset": "functions"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Carte à repères (image de fond et épingles)",
    "label": "Carte à repères",
    "base": "panel",
    "icon": "🗾",
    "id": "draw.carte.reperes",
    "status": "ready",
    "description": "Carte avec épingles, tracés, zones et échelle ; accepte une image de carte en fond.",
    "native": "drawing",
    "drawPreset": "map"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Papier quadrillé, millimétré ou Seyès",
    "label": "Papier quadrillé",
    "base": "panel",
    "icon": "▩",
    "id": "draw.papier.quadrille",
    "status": "ready",
    "description": "Fond quadrillé, pointé, millimétré ou Seyès pour tracer, écrire ou mesurer.",
    "native": "drawing",
    "drawPreset": "grid-paper"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Droite numérique graduée",
    "label": "Droite numérique",
    "base": "panel",
    "icon": "⟷",
    "id": "draw.droite.numerique",
    "status": "ready",
    "description": "Droite graduée avec points repérés, pour les nombres, les fractions et les intervalles.",
    "native": "drawing",
    "drawPreset": "numberline"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Frise chronologique",
    "label": "Frise chronologique",
    "base": "panel",
    "icon": "⏳",
    "id": "draw.frise.chronologique",
    "status": "ready",
    "description": "Frise d'événements datés, à modifier, pour l'histoire ou la planification.",
    "native": "drawing",
    "drawPreset": "timeline"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Diagramme de flux (étapes et flèches)",
    "label": "Diagramme de flux",
    "base": "panel",
    "icon": "🔃",
    "id": "draw.diagramme.flux",
    "status": "ready",
    "description": "Organigramme avec début, étapes, condition et fin reliés par des flèches.",
    "native": "drawing",
    "drawPreset": "flowchart"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Carte mentale (idée centrale et branches)",
    "label": "Carte mentale",
    "base": "panel",
    "icon": "🐙",
    "id": "draw.carte.mentale",
    "status": "ready",
    "description": "Idée centrale reliée à des branches, pour organiser ses idées ou réviser.",
    "native": "drawing",
    "drawPreset": "mindmap"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Forme : rectangle",
    "label": "Rectangle",
    "base": "panel",
    "icon": "▭",
    "id": "draw.forme.rectangle",
    "status": "ready",
    "description": "Rectangle redimensionnable avec fond, bordure et coins arrondis.",
    "native": "drawing",
    "drawPreset": "shape-rect"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Forme : ellipse ou cercle",
    "label": "Ellipse",
    "base": "panel",
    "icon": "⬭",
    "id": "draw.forme.ellipse",
    "status": "ready",
    "description": "Ellipse ou cercle redimensionnable avec fond et bordure.",
    "native": "drawing",
    "drawPreset": "shape-ellipse"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Forme : ligne",
    "label": "Ligne",
    "base": "panel",
    "icon": "╱",
    "id": "draw.forme.ligne",
    "status": "ready",
    "description": "Trait de séparation ou de liaison, épaisseur et style modifiables.",
    "native": "drawing",
    "drawPreset": "shape-line"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Forme : flèche",
    "label": "Flèche",
    "base": "panel",
    "icon": "➜",
    "id": "draw.forme.fleche",
    "status": "ready",
    "description": "Flèche redimensionnable dont la pointe garde toujours une bonne forme.",
    "native": "drawing",
    "drawPreset": "shape-arrow"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Forme : triangle",
    "label": "Triangle",
    "base": "panel",
    "icon": "🔺",
    "id": "draw.forme.triangle",
    "status": "ready",
    "description": "Triangle redimensionnable avec fond et bordure.",
    "native": "drawing",
    "drawPreset": "shape-triangle"
  },
  {
    "category": "Dessin & cartographie",
    "name": "Forme : étoile",
    "label": "Étoile",
    "base": "panel",
    "icon": "🌟",
    "id": "draw.forme.etoile",
    "status": "ready",
    "description": "Étoile à cinq branches redimensionnable avec fond et bordure.",
    "native": "drawing",
    "drawPreset": "shape-star"
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau conteneur simple (Container)",
    "label": "Panneau conteneur simple",
    "base": "panel",
    "icon": "🔲",
    "id": "layout.container",
    "status": "preview",
    "description": "Rectangle qui regroupe d'autres composants."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau repliable / accordéon (ExpansionPanel)",
    "label": "Panneau repliable / accordéon",
    "base": "panel",
    "icon": "🎹",
    "id": "layout.expansionpanel",
    "status": "preview",
    "description": "Panneau dont le contenu se déplie et se replie au clic."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur à onglets (TabsContainer)",
    "label": "Conteneur à onglets",
    "base": "panel",
    "icon": "🗂️",
    "id": "layout.tabscontainer",
    "status": "ready",
    "description": "Plusieurs vues accessibles par des onglets."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau latéral coulissant (Drawer / Sidebar)",
    "label": "Panneau latéral coulissant",
    "base": "panel",
    "icon": "🎞️",
    "id": "layout.drawer.sidebar",
    "status": "preview",
    "description": "Volet qui glisse depuis le bord de l'écran."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Fenêtre modale / Pop-up (ModalDialog)",
    "label": "Fenêtre modale / Pop-up",
    "base": "panel",
    "icon": "🖼️",
    "id": "layout.modaldialog",
    "status": "ready",
    "description": "Fenêtre qui s'affiche au-dessus de la page et bloque le reste."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Boîte de dialogue de confirmation",
    "label": "Boîte de dialogue de confirmation",
    "base": "panel",
    "icon": "❓",
    "id": "layout.boite.dialogue.confirmation",
    "status": "ready",
    "description": "Fenêtre demandant de confirmer ou d'annuler une action."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Diviseur visuel horizontal (Divider)",
    "label": "Diviseur visuel horizontal",
    "base": "panel",
    "icon": "➖",
    "id": "layout.divider",
    "status": "preview",
    "description": "Ligne horizontale qui sépare deux zones."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Diviseur vertical",
    "label": "Diviseur vertical",
    "base": "panel",
    "icon": "⏸️",
    "id": "layout.diviseur.vertical",
    "status": "preview",
    "description": "Ligne verticale qui sépare deux zones."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Grille de mise en page flexible (Row / Column Flex)",
    "label": "Grille de mise en page flexible",
    "base": "table",
    "icon": "🔷",
    "id": "layout.grille.mise.page",
    "status": "preview",
    "description": "Grille qui adapte le nombre de colonnes à la largeur disponible."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau à défilement (ScrollView)",
    "label": "Panneau à défilement",
    "base": "panel",
    "icon": "📜",
    "id": "layout.scrollview",
    "status": "preview",
    "description": "Zone dont le contenu défile quand il dépasse la hauteur."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Carte stylisée avec ombre (CardContainer)",
    "label": "Carte stylisée avec ombre",
    "base": "panel",
    "icon": "🎫",
    "id": "layout.cardcontainer",
    "status": "preview",
    "description": "Bloc avec coins arrondis et ombre, pour détacher un contenu."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur avec bordure personnalisée",
    "label": "Conteneur avec bordure personnalisée",
    "base": "panel",
    "icon": "🟦",
    "id": "layout.conteneur.bordure.personnalisee",
    "status": "preview",
    "description": "Panneau dont la bordure (couleur, épaisseur) se règle."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "En-tête de page standard (PageHeader)",
    "label": "En-tête de page standard",
    "base": "panel",
    "icon": "🔝",
    "id": "layout.pageheader",
    "status": "preview",
    "description": "Bandeau de titre en haut d'une page."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Pied de page d'application (Footer)",
    "label": "Pied de page d'application",
    "base": "panel",
    "icon": "🔚",
    "id": "layout.footer",
    "status": "preview",
    "description": "Bandeau en bas de l'écran (version, liens, mentions)."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Barre d'outils supérieure (Toolbar)",
    "label": "Barre d'outils supérieure",
    "base": "panel",
    "icon": "🧰",
    "id": "layout.toolbar",
    "status": "preview",
    "description": "Barre en haut de l'écran regroupant des boutons d'action."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Barre d'actions flottante (FAB - Floating Action Button)",
    "label": "Barre d'actions flottante",
    "base": "button",
    "icon": "🛸",
    "id": "layout.barre.actions.flottante",
    "status": "preview",
    "description": "Barre de boutons qui reste visible au-dessus du contenu."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau d'affichage conditionnel (Affiché selon une cellule)",
    "label": "Panneau d'affichage conditionnel",
    "base": "panel",
    "icon": "🚥",
    "id": "layout.panneau.affichage.conditionnel",
    "status": "preview",
    "description": "Panneau qui n'apparaît que si une condition est remplie."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur à colonnes redimensionnables (Splitter)",
    "label": "Conteneur à colonnes redimensionnables",
    "base": "panel",
    "icon": "📐",
    "id": "layout.splitter",
    "status": "preview",
    "description": "Colonnes dont la largeur se change en glissant la séparation."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "En-tête de section repliable",
    "label": "En-tête de section repliable",
    "base": "panel",
    "icon": "⤵️",
    "id": "layout.tete.section.repliable",
    "status": "preview",
    "description": "Titre de section qui plie ou déplie son contenu."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Grille de disposition automatique (WrapGrid)",
    "label": "Grille de disposition automatique",
    "base": "table",
    "icon": "🧲",
    "id": "layout.wrapgrid",
    "status": "preview",
    "description": "Grille qui range automatiquement les composants."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau d'onglets verticaux",
    "label": "Panneau d'onglets verticaux",
    "base": "panel",
    "icon": "📑",
    "id": "layout.panneau.onglets.verticaux",
    "status": "ready",
    "description": "Onglets placés sur le côté pour changer de vue."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Indicateur d'étape de formulaire (Stepper)",
    "label": "Indicateur d'étape de formulaire",
    "base": "label",
    "icon": "🚶",
    "id": "layout.stepper",
    "status": "preview",
    "description": "Montre l'étape en cours dans un formulaire en plusieurs étapes."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur avec effet de verre (Glassmorphism Card)",
    "label": "Conteneur avec effet de verre",
    "base": "panel",
    "icon": "🥃",
    "id": "layout.glassmorphism.card",
    "status": "preview",
    "description": "Panneau translucide avec flou, effet « verre »."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Zone de glisser-déposer de fichiers (DropZone)",
    "label": "Zone de glisser-déposer de fichiers",
    "base": "panel",
    "icon": "📥",
    "id": "layout.dropzone",
    "status": "preview",
    "description": "Zone où l'on dépose des fichiers pour les importer."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau de filtres avancés masquables",
    "label": "Panneau de filtres avancés masquables",
    "base": "panel",
    "icon": "🔧",
    "id": "layout.panneau.filtres.avances",
    "status": "preview",
    "description": "Volet de filtres que l'on affiche ou masque."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "En-tête de tableau de bord personnalisé",
    "label": "En-tête de tableau de bord personnalisé",
    "base": "table",
    "icon": "🎩",
    "id": "data.tete.tableau.bord",
    "status": "preview",
    "description": "Bandeau de titre d'un tableau de bord (logo, titre, date)."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Cadre d'intégration de contenu externe (Iframe / WebView)",
    "label": "Cadre d'intégration de contenu externe",
    "base": "panel",
    "icon": "🌐",
    "id": "layout.iframe.webview",
    "status": "preview",
    "description": "Cadre qui affiche une page web ou un contenu externe."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur de masquage de données confidentielles (Flou)",
    "label": "Conteneur de masquage de données confidentielles",
    "base": "panel",
    "icon": "🙈",
    "id": "layout.flou",
    "status": "preview",
    "description": "Panneau qui masque son contenu tant qu'on ne le révèle pas."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau d'aide contextuelle",
    "label": "Panneau d'aide contextuelle",
    "base": "panel",
    "icon": "ℹ️",
    "id": "layout.panneau.aide.contextuelle",
    "status": "preview",
    "description": "Encadré d'aide lié à la zone affichée."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Séparateur d'espace vide (Spacer / SizedBox)",
    "label": "Séparateur d'espace vide",
    "base": "panel",
    "icon": "⬜",
    "id": "layout.spacer.sizedbox",
    "status": "preview",
    "description": "Espace vide fixe entre deux composants."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur à fond dégradé de couleurs",
    "label": "Conteneur à fond dégradé de couleurs",
    "base": "panel",
    "icon": "🌈",
    "id": "layout.conteneur.fond.degrade",
    "status": "preview",
    "description": "Panneau avec un fond en dégradé de deux couleurs."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Panneau de notification flottant (Snackbar / Toast)",
    "label": "Panneau de notification flottant",
    "base": "panel",
    "icon": "🔔",
    "id": "layout.snackbar.toast",
    "status": "preview",
    "description": "Bulle de message qui s'affiche au-dessus du contenu."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "En-tête de page avec fil d'ariane intégré",
    "label": "En-tête de page avec fil d'ariane intégré",
    "base": "panel",
    "icon": "🧵",
    "id": "layout.tete.page.fil",
    "status": "preview",
    "description": "Titre de page accompagné du chemin de navigation."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Conteneur multi-écrans (Carousel / Slideshow)",
    "label": "Conteneur multi-écrans",
    "base": "panel",
    "icon": "🖥️",
    "id": "layout.carousel.slideshow",
    "status": "preview",
    "description": "Conteneur qui affiche un écran à la fois parmi plusieurs."
  },
  {
    "category": "Mise en page & conteneurs",
    "name": "Grille de disposition fixe inspirée d'Excel (Cellules A1, B1...)",
    "label": "Grille de disposition fixe inspirée d'Excel",
    "base": "button",
    "icon": "🟩",
    "id": "layout.grille.disposition.fixe",
    "status": "preview",
    "description": "Grille de cellules à taille fixe, comme une feuille Excel."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'action standard (Button)",
    "label": "Bouton d'action standard",
    "base": "button",
    "icon": "▶️",
    "id": "layout.button",
    "status": "preview",
    "description": "Bouton principal qui déclenche une action."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton avec icône intégrée",
    "label": "Bouton avec icône intégrée",
    "base": "button",
    "icon": "⭐",
    "id": "layout.bouton.icone.integree",
    "status": "preview",
    "description": "Bouton qui affiche une icône avec son texte."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton textuel simple (TextButton)",
    "label": "Bouton textuel simple",
    "base": "button",
    "icon": "🔠",
    "id": "layout.textbutton",
    "status": "preview",
    "description": "Bouton discret, sans fond, pour une action secondaire."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'exportation de données (Excel, PDF, CSV)",
    "label": "Bouton d'exportation de données",
    "base": "button",
    "icon": "📤",
    "id": "layout.bouton.exportation.donnees",
    "status": "preview",
    "description": "Exporte les données au format Excel, PDF ou CSV."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'impression directe",
    "label": "Bouton d'impression directe",
    "base": "button",
    "icon": "🖨️",
    "id": "layout.bouton.impression.directe",
    "status": "preview",
    "description": "Lance l'impression de la page ou d'un état."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de rafraîchissement des liaisons (RefreshButton)",
    "label": "Bouton de rafraîchissement des liaisons",
    "base": "button",
    "icon": "🔄",
    "id": "layout.refreshbutton",
    "status": "preview",
    "description": "Recharge les données liées (Excel, API)."
  },
  {
    "category": "Actions & navigation",
    "name": "Menu contextuel au clic droit (ContextMenu)",
    "label": "Menu contextuel au clic droit",
    "base": "button",
    "icon": "🖱️",
    "id": "layout.contextmenu",
    "status": "preview",
    "description": "Menu d'actions qui s'ouvre au clic droit."
  },
  {
    "category": "Actions & navigation",
    "name": "Menu déroulant d'actions groupées (DropdownButton)",
    "label": "Menu déroulant d'actions groupées",
    "base": "button",
    "icon": "🗳️",
    "id": "layout.dropdownbutton",
    "status": "preview",
    "description": "Bouton qui ouvre une liste d'actions associées."
  },
  {
    "category": "Actions & navigation",
    "name": "Barre de navigation principale (Navbar)",
    "label": "Barre de navigation principale",
    "base": "button",
    "icon": "🚏",
    "id": "layout.navbar",
    "status": "preview",
    "description": "Barre de liens pour passer d'une section à l'autre."
  },
  {
    "category": "Actions & navigation",
    "name": "Menu latéral de navigation (SidebarMenu)",
    "label": "Menu latéral de navigation",
    "base": "button",
    "icon": "🍔",
    "id": "layout.sidebarmenu",
    "status": "preview",
    "description": "Menu vertical sur le côté pour naviguer dans l'application."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de bascule de thème (Clair / Sombre)",
    "label": "Bouton de bascule de thème",
    "base": "button",
    "icon": "🌗",
    "id": "layout.clair.sombre",
    "status": "ready",
    "description": "Bascule clair/sombre : bouton, interrupteur ou deux choix ; réglable et programmable (theme)."
  },
  {
    "category": "Actions & navigation",
    "name": "Sélecteur de langue / internationalisation",
    "label": "Sélecteur de langue / internationalisation",
    "base": "input",
    "icon": "🌍",
    "id": "layout.selecteur.langue.internationalisation",
    "status": "preview",
    "description": "Choix de la langue de l'interface."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de validation rapide (Valider / Annuler)",
    "label": "Bouton de validation rapide",
    "base": "button",
    "icon": "✔️",
    "id": "layout.valider.annuler",
    "status": "preview",
    "description": "Valide en un clic le formulaire ou la saisie."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de réinitialisation de formulaire",
    "label": "Bouton de réinitialisation de formulaire",
    "base": "button",
    "icon": "♻️",
    "id": "layout.bouton.reinitialisation.formulaire",
    "status": "preview",
    "description": "Remet tous les champs à leur valeur de départ."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'annulation de modification (Undo)",
    "label": "Bouton d'annulation de modification",
    "base": "button",
    "icon": "↩️",
    "id": "layout.undo",
    "status": "preview",
    "description": "Annule les modifications non enregistrées."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de rétablissement (Redo)",
    "label": "Bouton de rétablissement",
    "base": "button",
    "icon": "↪️",
    "id": "layout.redo",
    "status": "preview",
    "description": "Rétablit une modification annulée."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de verrouillage / déverrouillage de saisie",
    "label": "Bouton de verrouillage / déverrouillage de saisie",
    "base": "button",
    "icon": "🔒",
    "id": "layout.bouton.verrouillage.deverrouillage",
    "status": "preview",
    "description": "Verrouille ou déverrouille la modification des champs."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de copie rapide de données dans le presse-papier",
    "label": "Bouton de copie rapide de données dans le presse-papier",
    "base": "button",
    "icon": "🖇️",
    "id": "layout.bouton.copie.rapide",
    "status": "preview",
    "description": "Copie une valeur ou un tableau dans le presse-papiers."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de partage de rapport",
    "label": "Bouton de partage de rapport",
    "base": "button",
    "icon": "📣",
    "id": "layout.bouton.partage.rapport",
    "status": "preview",
    "description": "Partage le rapport par lien ou par e-mail."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'aide ou de documentation contextuelle",
    "label": "Bouton d'aide ou de documentation contextuelle",
    "base": "button",
    "icon": "📖",
    "id": "layout.bouton.aide.documentation",
    "status": "preview",
    "description": "Ouvre l'aide liée à l'écran affiché."
  },
  {
    "category": "Actions & navigation",
    "name": "Lien hypertexte cliquable vers un fichier ou une URL",
    "label": "Lien hypertexte cliquable vers un fichier ou une URL",
    "base": "button",
    "icon": "⛓️",
    "id": "layout.lien.hypertexte.cliquable",
    "status": "preview",
    "description": "Lien qui ouvre un fichier ou une adresse web."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de fermeture de fenêtre (CloseButton)",
    "label": "Bouton de fermeture de fenêtre",
    "base": "button",
    "icon": "❌",
    "id": "layout.closebutton",
    "status": "preview",
    "description": "Ferme la fenêtre ou le panneau actif."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de réduction de panneau (Minimize)",
    "label": "Bouton de réduction de panneau",
    "base": "button",
    "icon": "🗜️",
    "id": "layout.minimize",
    "status": "preview",
    "description": "Réduit un panneau pour gagner de la place."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'agrandissement plein écran (Maximize)",
    "label": "Bouton d'agrandissement plein écran",
    "base": "button",
    "icon": "📺",
    "id": "layout.maximize",
    "status": "preview",
    "description": "Affiche un élément en plein écran."
  },
  {
    "category": "Actions & navigation",
    "name": "Sélecteur de mode d'affichage (Grille vs Liste)",
    "label": "Sélecteur de mode d'affichage",
    "base": "table",
    "icon": "👁️",
    "id": "layout.selecteur.mode.affichage",
    "status": "preview",
    "description": "Bascule entre liste, grille ou autre mode d'affichage."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de tri rapide alphabétique ou numérique",
    "label": "Bouton de tri rapide alphabétique ou numérique",
    "base": "button",
    "icon": "↕️",
    "id": "layout.bouton.tri.rapide",
    "status": "preview",
    "description": "Trie les données en ordre croissant ou décroissant."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'ajout de ligne dynamique (dans un tableau)",
    "label": "Bouton d'ajout de ligne dynamique",
    "base": "button",
    "icon": "➕",
    "id": "data.bouton.ajout.ligne",
    "status": "preview",
    "description": "Ajoute une ligne à un tableau ou à un formulaire."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de suppression de ligne ciblée",
    "label": "Bouton de suppression de ligne ciblée",
    "base": "button",
    "icon": "🗑️",
    "id": "layout.bouton.suppression.ligne",
    "status": "preview",
    "description": "Supprime la ligne sélectionnée."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de duplication d'élément",
    "label": "Bouton de duplication d'élément",
    "base": "button",
    "icon": "👯",
    "id": "layout.bouton.duplication.element",
    "status": "preview",
    "description": "Crée une copie de l'élément sélectionné."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton d'exécution de script / macro métier",
    "label": "Bouton d'exécution de script / macro métier",
    "base": "button",
    "icon": "⚙️",
    "id": "layout.bouton.execution.script",
    "status": "preview",
    "description": "Lance un script ou une macro associée."
  },
  {
    "category": "Actions & navigation",
    "name": "Sélecteur de période rapide (Aujourd'hui, Ce mois, Cette année)",
    "label": "Sélecteur de période rapide",
    "base": "input",
    "icon": "⚡",
    "id": "layout.selecteur.periode.rapide",
    "status": "preview",
    "description": "Raccourcis de période : aujourd'hui, 7 jours, mois…"
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de bascule de mode édition / lecture seule",
    "label": "Bouton de bascule de mode édition / lecture seule",
    "base": "button",
    "icon": "🔏",
    "id": "layout.bouton.bascule.mode",
    "status": "preview",
    "description": "Alterne entre modification et lecture seule."
  },
  {
    "category": "Actions & navigation",
    "name": "Indicateur de statut de connexion en temps réel",
    "label": "Indicateur de statut de connexion en temps réel",
    "base": "label",
    "icon": "📶",
    "id": "layout.indicateur.statut.connexion",
    "status": "preview",
    "description": "Montre si l'application est connectée ou hors ligne."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de synchronisation cloud / locale",
    "label": "Bouton de synchronisation cloud / locale",
    "base": "button",
    "icon": "☁️",
    "id": "layout.bouton.synchronisation.cloud",
    "status": "preview",
    "description": "Synchronise les données entre le cloud et l'appareil."
  },
  {
    "category": "Actions & navigation",
    "name": "Bouton de déconnexion / verrouillage de session",
    "label": "Bouton de déconnexion / verrouillage de session",
    "base": "button",
    "icon": "🚪",
    "id": "layout.bouton.deconnexion.verrouillage",
    "status": "preview",
    "description": "Ferme la session de l'utilisateur ou la verrouille."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Calculateur de formule dynamique (Affiche le résultat d'une cellule liée)",
    "label": "Calculateur de formule dynamique",
    "base": "panel",
    "icon": "➗",
    "id": "layout.calculateur.formule.dynamique",
    "status": "preview",
    "description": "Calcule une formule à partir de valeurs saisies."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Validateur de cohérence de données (Vérifie les erreurs de type #VALEUR! ou #REF!)",
    "label": "Validateur de cohérence de données",
    "base": "input",
    "icon": "🛡️",
    "id": "layout.validateur.coherence.donnees",
    "status": "preview",
    "description": "Vérifie que les données respectent des règles et signale les erreurs."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Visualiseur de formules de cellules (Inspecteur)",
    "label": "Visualiseur de formules de cellules",
    "base": "label",
    "icon": "🔣",
    "id": "layout.inspecteur",
    "status": "preview",
    "description": "Affiche la formule d'une cellule Excel liée."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Éditeur de texte enrichi pour notes de cellule (RichTextEditor)",
    "label": "Éditeur de texte enrichi pour notes de cellule",
    "base": "panel",
    "icon": "🅰️",
    "id": "layout.richtexteditor",
    "status": "preview",
    "description": "Éditeur de notes avec gras, listes et couleurs."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Visionneuse de documents PDF intégrée",
    "label": "Visionneuse de documents PDF intégrée",
    "base": "label",
    "icon": "📕",
    "id": "layout.visionneuse.documents.pdf",
    "status": "preview",
    "description": "Affiche un document PDF dans l'interface."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Lecteur de codes-barres / QR Code (pour caisse POS)",
    "label": "Lecteur de codes-barres / QR Code",
    "base": "panel",
    "icon": "📷",
    "id": "layout.lecteur.codes.barres",
    "status": "preview",
    "description": "Lit un code-barres ou un QR code avec la caméra."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Générateur de codes-barres visuel",
    "label": "Générateur de codes-barres visuel",
    "base": "panel",
    "icon": "🆔",
    "id": "layout.generateur.codes.barres",
    "status": "preview",
    "description": "Crée l'image d'un code-barres à partir d'une valeur."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Pavé numérique tactile virtuel (pour écrans tactiles POS)",
    "label": "Pavé numérique tactile virtuel",
    "base": "input",
    "icon": "⌨️",
    "id": "layout.pave.numerique.tactile",
    "status": "preview",
    "description": "Clavier numérique affiché à l'écran pour la saisie tactile."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Affichage de monnaie convertie en lettres (pour factures)",
    "label": "Affichage de monnaie convertie en lettres",
    "base": "label",
    "icon": "🗣️",
    "id": "layout.pour.factures",
    "status": "preview",
    "description": "Écrit un montant en toutes lettres (ex. pour un chèque)."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Tableau d'amortissement de prêt interactif",
    "label": "Tableau d'amortissement de prêt interactif",
    "base": "table",
    "icon": "🏦",
    "id": "data.tableau.amortissement.pret",
    "status": "preview",
    "description": "Calcule et affiche les échéances d'un prêt."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Grille de calcul de paie / bulletin de salaire",
    "label": "Grille de calcul de paie / bulletin de salaire",
    "base": "table",
    "icon": "👔",
    "id": "layout.grille.calcul.paie",
    "status": "preview",
    "description": "Tableau de calcul du salaire brut au net."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Formulaire de saisie de notes de frais",
    "label": "Formulaire de saisie de notes de frais",
    "base": "input",
    "icon": "🚕",
    "id": "layout.formulaire.saisie.notes",
    "status": "preview",
    "description": "Formulaire pour déclarer ses dépenses professionnelles."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Matrice de conversion d'unités",
    "label": "Matrice de conversion d'unités",
    "base": "table",
    "icon": "🌡️",
    "id": "layout.matrice.conversion.unites",
    "status": "preview",
    "description": "Tableau de conversion entre unités de mesure."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Sélecteur de taux de change dynamique",
    "label": "Sélecteur de taux de change dynamique",
    "base": "input",
    "icon": "💱",
    "id": "layout.selecteur.taux.change",
    "status": "preview",
    "description": "Choix d'une devise et de son taux de change."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Tableau de suivi de stock en temps réel",
    "label": "Tableau de suivi de stock en temps réel",
    "base": "table",
    "icon": "🏭",
    "id": "data.tableau.suivi.stock",
    "status": "preview",
    "description": "Tableau des quantités en stock, mis à jour en continu."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Matrice de validation hiérarchique (Workflow de validation)",
    "label": "Matrice de validation hiérarchique",
    "base": "table",
    "icon": "🎖️",
    "id": "layout.matrice.validation.hierarchique",
    "status": "preview",
    "description": "Tableau des validations par niveau hiérarchique."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Calculateur de marge et de prix de vente (POS)",
    "label": "Calculateur de marge et de prix de vente",
    "base": "panel",
    "icon": "💲",
    "id": "layout.pos",
    "status": "preview",
    "description": "Calcule la marge ou le prix de vente à partir du coût."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Tableau de bord des ventes journalières",
    "label": "Tableau de bord des ventes journalières",
    "base": "table",
    "icon": "🛒",
    "id": "data.tableau.bord.ventes",
    "status": "preview",
    "description": "Synthèse des ventes jour par jour."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Visionneuse de journaux d'erreurs (Logs du classeur)",
    "label": "Visionneuse de journaux d'erreurs",
    "base": "label",
    "icon": "🐞",
    "id": "layout.visionneuse.journaux.erreurs",
    "status": "preview",
    "description": "Liste des erreurs et avertissements enregistrés."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Panneau de configuration des connexions de données externes",
    "label": "Panneau de configuration des connexions de données externes",
    "base": "panel",
    "icon": "🔌",
    "id": "layout.panneau.configuration.connexions",
    "status": "preview",
    "description": "Réglage des sources de données (API, bases, fichiers)."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Éditeur de règles de mise en forme conditionnelle visuelle",
    "label": "Éditeur de règles de mise en forme conditionnelle visuelle",
    "base": "panel",
    "icon": "🖌️",
    "id": "layout.editeur.regles.mise",
    "status": "preview",
    "description": "Définit des couleurs selon la valeur des cellules."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Générateur de reçus de caisse au format ticket",
    "label": "Générateur de reçus de caisse au format ticket",
    "base": "panel",
    "icon": "🏪",
    "id": "layout.generateur.recus.caisse",
    "status": "preview",
    "description": "Met en page un reçu au format ticket de caisse."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Tableau de suivi des présences / pointage",
    "label": "Tableau de suivi des présences / pointage",
    "base": "table",
    "icon": "🕒",
    "id": "data.tableau.suivi.presences",
    "status": "preview",
    "description": "Tableau des présences et des heures de chaque personne."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Grille de planification des ressources",
    "label": "Grille de planification des ressources",
    "base": "table",
    "icon": "👷",
    "id": "layout.grille.planification.ressources",
    "status": "preview",
    "description": "Planning croisant ressources et périodes."
  },
  {
    "category": "Composants métier & Excel",
    "name": "Tableau de bord exécutif synthétique globale",
    "label": "Tableau de bord exécutif synthétique globale",
    "base": "table",
    "icon": "🕴️",
    "id": "data.tableau.bord.executif",
    "status": "preview",
    "description": "Vue d'ensemble des indicateurs clés pour la direction."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Lecteur de Code QR natif (avec décodage instantané pour le scan de produits ou de tickets)",
    "label": "Lecteur de Code QR natif",
    "base": "panel",
    "icon": "📱",
    "id": "layout.lecteur.code.qr",
    "status": "ready",
    "description": "Scanne un QR code (caméra, douchette USB ou saisie) et décode instantanément le contenu. Résultat transmis à un champ.",
    "native": "qrscanner"
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Scanner de Code-barres 1D / EAN (essentiel pour la caisse POS)",
    "label": "Scanner de Code-barres 1D / EAN",
    "base": "panel",
    "icon": "🔦",
    "id": "layout.scanner.code.barres",
    "status": "preview",
    "description": "Lit un code-barres (EAN, UPC…) avec la caméra."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Générateur dynamique de QR Code (pour afficher un reçu de paiement ou un lien de partage)",
    "label": "Générateur dynamique de QR Code",
    "base": "panel",
    "icon": "⬛",
    "id": "layout.generateur.dynamique.qr",
    "status": "preview",
    "description": "Crée un QR code à partir d'un texte ou d'un lien."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Composant Caméra / Prise de photo (pour capturer un justificatif ou un produit)",
    "label": "Composant Caméra / Prise de photo",
    "base": "panel",
    "icon": "📸",
    "id": "layout.composant.camera.prise",
    "status": "ready",
    "description": "Prend une photo (caméra ou fichier) pour un justificatif ou un produit et transmet son nom/chemin à un champ.",
    "native": "camera"
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Enregistreur audio / Notes vocales (pour ajouter des mémos audio liés à une ligne du tableau)",
    "label": "Enregistreur audio / Notes vocales",
    "base": "panel",
    "icon": "🎙️",
    "id": "data.enregistreur.audio.notes",
    "status": "ready",
    "description": "Enregistre des notes vocales liées à la ligne sélectionnée d’un tableau, avec réécoute.",
    "native": "audiorecorder"
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Lecteur de NFC / RFID (pour le scan de badges ou cartes de fidélité)",
    "label": "Lecteur de NFC / RFID",
    "base": "label",
    "icon": "📳",
    "id": "layout.lecteur.nfc.rfid",
    "status": "preview",
    "description": "Lit une puce NFC ou RFID à proximité de l'appareil."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Lecteur d'empreintes digitales / Biométrie (pour sécuriser l'accès à certaines fonctions sensibles)",
    "label": "Lecteur d'empreintes digitales / Biométrie",
    "base": "panel",
    "icon": "👆",
    "id": "layout.lecteur.empreintes.digitales",
    "status": "preview",
    "description": "Authentifie l'utilisateur par empreinte ou visage."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Géolocalisation GPS en temps réel (pour récupérer latitude, longitude et l'adresse physique)",
    "label": "Géolocalisation GPS en temps réel",
    "base": "panel",
    "icon": "🛰️",
    "id": "layout.geolocalisation.gps.temps",
    "status": "preview",
    "description": "Affiche la position GPS actuelle de l'appareil."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Boussole / Capteur d'orientation",
    "label": "Boussole / Capteur d'orientation",
    "base": "panel",
    "icon": "🧭",
    "id": "layout.boussole.capteur.orientation",
    "status": "preview",
    "description": "Indique la direction vers laquelle pointe l'appareil."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Lecteur de balises iBeacon / Bluetooth Low Energy (BLE)",
    "label": "Lecteur de balises iBeacon / Bluetooth Low Energy",
    "base": "panel",
    "icon": "📡",
    "id": "layout.ble",
    "status": "preview",
    "description": "Détecte les balises Bluetooth à proximité."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Boîte de chat / Assistant IA contextuel (pour interroger les données du tableau en langage naturel)",
    "label": "Boîte de chat / Assistant IA contextuel",
    "base": "table",
    "icon": "🤖",
    "id": "data.boite.chat.assistant",
    "status": "preview",
    "description": "Fenêtre de conversation avec un assistant IA."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Champ de résumé automatique par IA (génère un compte rendu d'un bloc de données)",
    "label": "Champ de résumé automatique par IA",
    "base": "input",
    "icon": "🧠",
    "id": "layout.champ.resume.automatique",
    "status": "preview",
    "description": "Résume automatiquement un texte long grâce à l'IA."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Traducteur de texte instantané (multilingue pour les applications internationales)",
    "label": "Traducteur de texte instantané",
    "base": "panel",
    "icon": "🗨️",
    "id": "layout.traducteur.texte.instantane",
    "status": "preview",
    "description": "Traduit un texte dans une autre langue."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Saisie vocale vers texte (Speech-to-Text) (dicter les données d'un formulaire)",
    "label": "Saisie vocale vers texte",
    "base": "input",
    "icon": "🎤",
    "id": "layout.saisie.vocale.vers",
    "status": "preview",
    "description": "Transforme la voix de l'utilisateur en texte écrit."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Synthèse vocale (Text-to-Speech) (lire à voix haute un montant ou un statut)",
    "label": "Synthèse vocale",
    "base": "panel",
    "icon": "🔊",
    "id": "layout.synthese.vocale",
    "status": "preview",
    "description": "Lit un texte à voix haute."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Reconnaissance optique de caractères (OCR) (extraire du texte depuis une image importée)",
    "label": "Reconnaissance optique de caractères",
    "base": "panel",
    "icon": "👓",
    "id": "layout.reconnaissance.optique.caracteres",
    "status": "preview",
    "description": "Extrait le texte d'une image ou d'un document scanné."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Indicateur de score prédictif / Machine Learning (visualiser une tendance calculée)",
    "label": "Indicateur de score prédictif / Machine Learning",
    "base": "label",
    "icon": "🎲",
    "id": "layout.indicateur.score.predictif",
    "status": "preview",
    "description": "Affiche un score calculé par un modèle prédictif."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Recommandateur intelligent d'articles (pour les ventes croisées en caisse)",
    "label": "Recommandateur intelligent d'articles",
    "base": "input",
    "icon": "💎",
    "id": "layout.recommandateur.intelligent.articles",
    "status": "preview",
    "description": "Suggère des éléments susceptibles d'intéresser l'utilisateur."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Analyseur de sentiment (pour les retours clients ou notes de service)",
    "label": "Analyseur de sentiment",
    "base": "panel",
    "icon": "😊",
    "id": "layout.analyseur.sentiment",
    "status": "preview",
    "description": "Indique si un texte est plutôt positif, neutre ou négatif."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Générateur de tags automatiques (classification intelligente de données)",
    "label": "Générateur de tags automatiques",
    "base": "panel",
    "icon": "#️⃣",
    "id": "layout.generateur.tags.automatiques",
    "status": "preview",
    "description": "Propose des mots-clés à partir d'un contenu."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Indicateur de présence en direct (voir qui d'autre modifie le classeur en même temps)",
    "label": "Indicateur de présence en direct",
    "base": "label",
    "icon": "🟡",
    "id": "layout.indicateur.presence.direct",
    "status": "preview",
    "description": "Montre qui est en ligne en ce moment."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Fil de commentaires collaboratif par cellule / par ligne (type Google Docs)",
    "label": "Fil de commentaires collaboratif par cellule / par ligne",
    "base": "panel",
    "icon": "💭",
    "id": "layout.fil.commentaires.collaboratif",
    "status": "preview",
    "description": "Discussion attachée à une cellule ou à une ligne."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Historique des modifications avec curseur temporel (Time Machine des données)",
    "label": "Historique des modifications avec curseur temporel",
    "base": "input",
    "icon": "⏪",
    "id": "layout.historique.modifications.curseur",
    "status": "preview",
    "description": "Remonte dans le temps pour voir les versions précédentes."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Bouton de synchronisation Cloud instantanée (avec indicateur de statut hors-ligne/en-ligne)",
    "label": "Bouton de synchronisation Cloud instantanée",
    "base": "button",
    "icon": "⛅",
    "id": "layout.bouton.synchronisation.cloud.2",
    "status": "preview",
    "description": "Envoie les modifications vers le cloud immédiatement."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Gestionnaire de partage de lien sécurisé (générer un accès invité)",
    "label": "Gestionnaire de partage de lien sécurisé",
    "base": "panel",
    "icon": "🔐",
    "id": "layout.gestionnaire.partage.lien",
    "status": "preview",
    "description": "Crée un lien de partage protégé et réglable."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Tableau de bord des notifications push (alertes en temps réel)",
    "label": "Tableau de bord des notifications push",
    "base": "table",
    "icon": "📲",
    "id": "data.tableau.bord.notifications",
    "status": "preview",
    "description": "Liste et suivi des notifications envoyées."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Panneau de gestion des versions du projet (Rollback / Restauration)",
    "label": "Panneau de gestion des versions du projet",
    "base": "panel",
    "icon": "🧷",
    "id": "layout.rollback.restauration",
    "status": "preview",
    "description": "Liste des versions du projet avec restauration."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Indicateur de conflit de fusion de données (lorsque deux utilisateurs modifient la même cellule)",
    "label": "Indicateur de conflit de fusion de données",
    "base": "label",
    "icon": "💥",
    "id": "layout.indicateur.conflit.fusion",
    "status": "preview",
    "description": "Signale que deux modifications se contredisent."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Boîte de messagerie interne / Chat d'équipe",
    "label": "Boîte de messagerie interne / Chat d'équipe",
    "base": "panel",
    "icon": "✉️",
    "id": "layout.boite.messagerie.interne",
    "status": "preview",
    "description": "Messagerie de discussion entre membres de l'équipe."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Flux d'activités en temps réel de l'équipe",
    "label": "Flux d'activités en temps réel de l'équipe",
    "base": "table",
    "icon": "📻",
    "id": "layout.flux.activites.temps",
    "status": "preview",
    "description": "Actions de l'équipe affichées au fur et à mesure."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Bouton à effet \"Néon / Glow\" (design futuriste)",
    "label": "Bouton à effet \"Néon / Glow\"",
    "base": "button",
    "icon": "💡",
    "id": "layout.design.futuriste",
    "status": "preview",
    "description": "Bouton avec halo lumineux de style néon."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Panneau à effet de verre dépoli (Glassmorphism)",
    "label": "Panneau à effet de verre dépoli",
    "base": "panel",
    "icon": "🧊",
    "id": "layout.glassmorphism",
    "status": "preview",
    "description": "Panneau translucide au fond flou."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Sélecteur de thème dynamique (Clair / Sombre / AMOLED / Personnalisé)",
    "label": "Sélecteur de thème dynamique",
    "base": "input",
    "icon": "🎭",
    "id": "layout.selecteur.theme.dynamique",
    "status": "preview",
    "description": "Choix du thème de couleurs de l'application."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Carrousel d'images ou de bannières publicitaires",
    "label": "Carrousel d'images ou de bannières publicitaires",
    "base": "panel",
    "icon": "🎠",
    "id": "layout.carrousel.images.bannieres",
    "status": "preview",
    "description": "Défilement d'images ou de bannières."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Composant de \"Tirage vers le bas pour actualiser\" (Pull-to-refresh)",
    "label": "Composant de \"Tirage vers le bas pour actualiser\"",
    "base": "panel",
    "icon": "👇",
    "id": "layout.composant.tirage.vers",
    "status": "preview",
    "description": "Geste de tirer la liste vers le bas pour la recharger."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Effet de squelette de chargement (Skeleton Loader) pour les tableaux lourds",
    "label": "Effet de squelette de chargement",
    "base": "table",
    "icon": "💀",
    "id": "data.skeleton.loader",
    "status": "preview",
    "description": "Forme grise animée affichée pendant le chargement."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Panneau latéral dynamique à gestes (Swipe Drawer)",
    "label": "Panneau latéral dynamique à gestes",
    "base": "panel",
    "icon": "🤚",
    "id": "layout.swipe.drawer",
    "status": "preview",
    "description": "Volet latéral qu'on ouvre en glissant le doigt."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Éléments de micro-animations de succès / validation (Lottie animations)",
    "label": "Éléments de micro-animations de succès / validation",
    "base": "panel",
    "icon": "🎉",
    "id": "layout.lottie.animations",
    "status": "preview",
    "description": "Petite animation confirmant qu'une action a réussi."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Onglets flottants avec effet de lévitation",
    "label": "Onglets flottants avec effet de lévitation",
    "base": "panel",
    "icon": "🪂",
    "id": "layout.onglets.flottants.effet",
    "status": "preview",
    "description": "Onglets en relief qui se soulèvent au survol."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Bouton d'action flottant multi-niveaux (Speed Dial FAB)",
    "label": "Bouton d'action flottant multi-niveaux",
    "base": "button",
    "icon": "🚀",
    "id": "layout.bouton.action.flottant",
    "status": "preview",
    "description": "Bouton rond qui déploie plusieurs actions."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Widget de saisie de carte bancaire sécurisée (avec masquage automatique)",
    "label": "Widget de saisie de carte bancaire sécurisée",
    "base": "input",
    "icon": "💳",
    "id": "layout.widget.saisie.carte",
    "status": "preview",
    "description": "Saisie du numéro, de la date et du code d'une carte."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Bouton de paiement mobile (Apple Pay / Google Pay / PayPal)",
    "label": "Bouton de paiement mobile",
    "base": "button",
    "icon": "🤳",
    "id": "layout.bouton.paiement.mobile",
    "status": "preview",
    "description": "Bouton de paiement par mobile ou portefeuille numérique."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Calculateur de pourboire interactif (pour les solutions de caisse POS)",
    "label": "Calculateur de pourboire interactif",
    "base": "panel",
    "icon": "🙏",
    "id": "layout.calculateur.pourboire.interactif",
    "status": "preview",
    "description": "Calcule le pourboire et la part de chacun."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Générateur de facture au format ticket de caisse thermique",
    "label": "Générateur de facture au format ticket de caisse thermique",
    "base": "panel",
    "icon": "🧻",
    "id": "layout.generateur.facture.format",
    "status": "preview",
    "description": "Met en page une facture au format ticket thermique."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Affichage de convertisseur de devises cryptographiques / fiat en direct",
    "label": "Affichage de convertisseur de devises cryptographiques / fiat en direct",
    "base": "panel",
    "icon": "🤑",
    "id": "chart.affichage.convertisseur.devises",
    "status": "preview",
    "description": "Convertit montants entre cryptomonnaies et devises."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Panneau de résumé de panier d'achat e-commerce",
    "label": "Panneau de résumé de panier d'achat e-commerce",
    "base": "panel",
    "icon": "🛍️",
    "id": "layout.panneau.resume.panier",
    "status": "preview",
    "description": "Récapitule les articles, frais et total d'un panier."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Sélecteur de mode de livraison dynamique",
    "label": "Sélecteur de mode de livraison dynamique",
    "base": "input",
    "icon": "🚚",
    "id": "layout.selecteur.mode.livraison",
    "status": "preview",
    "description": "Choix du mode de livraison avec délai et coût."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Indicateur de progression de commande (Étape 1, 2, 3...)",
    "label": "Indicateur de progression de commande",
    "base": "label",
    "icon": "📬",
    "id": "layout.indicateur.progression.commande",
    "status": "preview",
    "description": "Étapes d'une commande : préparée, expédiée, livrée."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Badges de certification de sécurité de paiement",
    "label": "Badges de certification de sécurité de paiement",
    "base": "label",
    "icon": "🏅",
    "id": "layout.badges.certification.securite",
    "status": "preview",
    "description": "Logos rassurant sur la sécurité du paiement."
  },
  {
    "category": "Capture, IA, cloud & composants modernes",
    "name": "Tableau de suivi des flux de trésorerie en cascade moderne",
    "label": "Tableau de suivi des flux de trésorerie en cascade moderne",
    "base": "table",
    "icon": "💸",
    "id": "data.tableau.suivi.flux",
    "status": "preview",
    "description": "Cascade des entrées et sorties d'argent vers le solde."
  },
  {
    "category": "Navigation & menus",
    "name": "Bouton interface précédente",
    "label": "Interface précédente",
    "base": "button",
    "icon": "⬅️",
    "id": "navigation.back",
    "status": "ready",
    "description": "Revient à l’interface visitée précédemment dans l’aperçu ou l’application."
  },
  {
    "category": "Navigation & menus",
    "name": "Bouton interface suivante",
    "label": "Interface suivante",
    "base": "button",
    "icon": "➡️",
    "id": "navigation.forward",
    "status": "ready",
    "description": "Avance dans l’historique de navigation de l’aperçu ou de l’application."
  },
  {
    "category": "Navigation & menus",
    "name": "Fil d’Ariane",
    "label": "Fil d’Ariane",
    "base": "label",
    "icon": "🪄",
    "id": "navigation.breadcrumb.trail",
    "status": "ready",
    "description": "Affiche le chemin de navigation de la page active."
  },
  {
    "category": "Navigation & menus",
    "name": "Barre de navigation latérale",
    "label": "Barre de navigation latérale",
    "base": "panel",
    "icon": "🪜",
    "id": "layout.sidebar.navigation",
    "status": "ready",
    "description": "Navigation verticale entre les sections d’une application."
  },
  {
    "category": "Navigation & menus",
    "name": "Barre d’onglets",
    "label": "Barre d’onglets",
    "base": "panel",
    "icon": "🪝",
    "id": "navigation.tabbar",
    "status": "ready",
    "description": "Permet de passer entre plusieurs vues dans le même espace."
  },
  {
    "category": "Navigation & menus",
    "name": "Menu contextuel",
    "label": "Menu contextuel",
    "base": "panel",
    "icon": "🪡",
    "id": "navigation.contextmenu",
    "status": "ready",
    "description": "Propose des actions liées à l’élément sélectionné."
  },
  {
    "category": "Navigation & menus",
    "name": "Pagination",
    "label": "Pagination",
    "base": "panel",
    "icon": "🧶",
    "id": "navigation.pagination",
    "status": "ready",
    "description": "Découpe une liste de résultats en pages navigables."
  },
  {
    "category": "Affichage & contenu",
    "name": "Avatar utilisateur",
    "label": "Avatar utilisateur",
    "base": "label",
    "icon": "🪣",
    "id": "display.user.avatar",
    "status": "preview",
    "description": "Affiche une photo ou les initiales d’un utilisateur."
  },
  {
    "category": "Affichage & contenu",
    "name": "Badge de statut",
    "label": "Badge de statut",
    "base": "label",
    "icon": "🧽",
    "id": "display.status.badge",
    "status": "preview",
    "description": "Indique un état comme actif, en attente ou terminé."
  },
  {
    "category": "Affichage & contenu",
    "name": "Infobulle",
    "label": "Infobulle",
    "base": "label",
    "icon": "🪥",
    "id": "display.tooltip",
    "status": "ready",
    "description": "Présente une aide courte au survol ou à la demande."
  },
  {
    "category": "Affichage & contenu",
    "name": "Accordéon repliable",
    "label": "Accordéon repliable",
    "base": "panel",
    "icon": "🪒",
    "id": "display.accordion",
    "status": "preview",
    "description": "Affiche ou masque un bloc de contenu."
  },
  {
    "category": "Affichage & contenu",
    "name": "Carte de contenu",
    "label": "Carte de contenu",
    "base": "panel",
    "icon": "🧴",
    "id": "display.content.card",
    "status": "preview",
    "description": "Regroupe un titre, du texte et des actions dans une carte."
  },
  {
    "category": "Affichage & contenu",
    "name": "Séparateur horizontal",
    "label": "Séparateur horizontal",
    "base": "label",
    "icon": "🪤",
    "id": "display.divider.horizontal",
    "status": "preview",
    "description": "Sépare visuellement deux zones de contenu."
  },
  {
    "category": "Affichage & contenu",
    "name": "Indicateur de chargement",
    "label": "Indicateur de chargement",
    "base": "label",
    "icon": "🧿",
    "id": "display.loading.spinner",
    "status": "preview",
    "description": "Signale qu’une opération est en cours."
  },
  {
    "category": "Affichage & contenu",
    "name": "Barre de progression",
    "label": "Barre de progression",
    "base": "label",
    "icon": "🪬",
    "id": "display.progress.bar",
    "status": "ready",
    "description": "Montre l’avancement d’une tâche ou d’un téléchargement."
  },
  {
    "category": "Affichage & contenu",
    "name": "Bannière d’alerte",
    "label": "Bannière d’alerte",
    "base": "panel",
    "icon": "🪷",
    "id": "display.alert.banner",
    "status": "preview",
    "description": "Affiche un message important avec un niveau de gravité."
  },
  {
    "category": "Affichage & contenu",
    "name": "Fenêtre modale",
    "label": "Fenêtre modale",
    "base": "panel",
    "icon": "🪻",
    "id": "overlay.modal.dialog",
    "status": "preview",
    "description": "Affiche une boîte de dialogue au-dessus de l’interface."
  },
  {
    "category": "Affichage & contenu",
    "name": "Panneau tiroir latéral",
    "label": "Panneau tiroir latéral",
    "base": "panel",
    "icon": "🪺",
    "id": "overlay.side.drawer",
    "status": "preview",
    "description": "Ouvre un panneau coulissant depuis un bord de l’écran."
  },
  {
    "category": "Formulaires avancés",
    "name": "Zone de dépôt de fichiers",
    "label": "Zone de dépôt de fichiers",
    "base": "panel",
    "icon": "🪹",
    "id": "input.file.dropzone",
    "status": "preview",
    "description": "Permet de sélectionner ou déposer un fichier."
  },
  {
    "category": "Formulaires avancés",
    "name": "Champ de signature",
    "label": "Champ de signature",
    "base": "panel",
    "icon": "🪸",
    "id": "input.signature",
    "status": "preview",
    "description": "Réserve une zone pour recueillir une signature."
  },
  {
    "category": "Formulaires avancés",
    "name": "Évaluation par étoiles",
    "label": "Évaluation par étoiles",
    "base": "input",
    "icon": "🪼",
    "id": "input.rating.stars",
    "status": "preview",
    "description": "Permet de noter un élément avec des étoiles."
  },
  {
    "category": "Formulaires avancés",
    "name": "Sélecteur de plage numérique",
    "label": "Sélecteur de plage numérique",
    "base": "input",
    "icon": "🫧",
    "id": "input.range.numeric",
    "status": "preview",
    "description": "Choisit une valeur entre un minimum et un maximum."
  },
  {
    "category": "Formulaires avancés",
    "name": "Champ de saisie OTP",
    "label": "Champ de saisie OTP",
    "base": "input",
    "icon": "🪭",
    "id": "input.otp.code",
    "status": "preview",
    "description": "Saisit un code de validation à usage unique."
  },
  {
    "category": "Données & tableaux",
    "name": "Tableau avec tri",
    "label": "Tableau avec tri",
    "base": "table",
    "icon": "🪮",
    "id": "data.table.sortable",
    "status": "preview",
    "description": "Présente des lignes triables par colonne."
  },
  {
    "category": "Données & tableaux",
    "name": "Liste de données filtrable",
    "label": "Liste de données filtrable",
    "base": "table",
    "icon": "🫗",
    "id": "data.list.filterable",
    "status": "preview",
    "description": "Affiche une liste filtrable selon plusieurs critères."
  },
  {
    "category": "Données & tableaux",
    "name": "Chronologie d’événements",
    "label": "Chronologie d’événements",
    "base": "panel",
    "icon": "🛝",
    "id": "data.timeline.events",
    "status": "preview",
    "description": "Présente les événements dans l’ordre chronologique."
  },
  {
    "category": "Données & tableaux",
    "name": "Vue calendrier",
    "label": "Vue calendrier",
    "base": "panel",
    "icon": "🛞",
    "id": "data.calendar.view",
    "status": "preview",
    "description": "Affiche des événements et rendez-vous dans un calendrier."
  },
  {
    "category": "Données & tableaux",
    "name": "Galerie d’images",
    "label": "Galerie d’images",
    "base": "panel",
    "icon": "🛟",
    "id": "media.image.gallery",
    "status": "preview",
    "description": "Présente plusieurs images dans une grille ou une galerie."
  },
  {
    "category": "Actions & retours",
    "name": "Menu d’actions",
    "label": "Menu d’actions",
    "base": "button",
    "icon": "🛎️",
    "id": "action.menu",
    "status": "ready",
    "description": "Regroupe plusieurs actions secondaires dans un menu."
  },
  {
    "category": "Actions & retours",
    "name": "Bouton icône seul",
    "label": "Bouton icône seul",
    "base": "button",
    "icon": "🧯",
    "id": "action.icon.button",
    "status": "ready",
    "description": "Déclenche une action avec une icône compacte."
  },
  {
    "category": "Actions & retours",
    "name": "Notification toast",
    "label": "Notification toast",
    "base": "panel",
    "icon": "🪪",
    "id": "feedback.toast.notification",
    "status": "ready",
    "description": "Affiche brièvement un retour de réussite ou d’erreur."
  },
  {
    "category": "Actions & retours",
    "name": "État vide illustré",
    "label": "État vide illustré",
    "base": "panel",
    "icon": "🪑",
    "id": "feedback.empty.state",
    "status": "ready",
    "description": "Explique qu’une liste ne contient encore aucun élément."
  },
  {
    "category": "Appareil & système",
    "name": "État du réseau natif",
    "label": "État du réseau",
    "base": "panel",
    "icon": "N/S",
    "id": "system.network.status",
    "status": "ready",
    "description": "Détecte le type de réseau sur l’appareil. Ne garantit pas l’accès à Internet.",
    "native": "networkstatus"
  },
  {
    "category": "Affichage & contenu",
    "name": "Lecteur PDF natif",
    "label": "Lecteur PDF",
    "base": "panel",
    "icon": "🗎",
    "id": "content.pdf.reader",
    "status": "ready",
    "description": "Sélectionne un PDF et affiche son contenu dans l’application générée.",
    "native": "pdfreader"
  },
  {
    "category": "Affichage & contenu",
    "name": "Lecteur vidéo",
    "label": "Lecteur vidéo",
    "base": "panel",
    "icon": "🎬",
    "id": "media.video.player",
    "status": "ready",
    "description": "Lit une vidéo (MP4, WebM…) : fichier, adresse web ou vidéo intégrée, pilotée par le code.",
    "native": "video"
  },
  {
    "category": "Affichage & contenu",
    "name": "Canevas de jeu 2D (MyGame)",
    "label": "Canevas de jeu",
    "base": "panel",
    "icon": "🎮",
    "id": "content.game.canvas",
    "status": "ready",
    "description": "Surface de dessin 2D pilotée par le code, base de MyGame (jeux).",
    "native": "gamecanvas"
  },

  {
    "category": "Données & tableaux",
    "name": "Tableau de données (DataTable)",
    "label": "Tableau de données",
    "base": "table",
    "icon": "🗞️",
    "id": "data.datatable.moderne",
    "status": "ready",
    "description": "Tableau rempli par le code (dt-remplir, dt-ajouter…) : colonnes typées, tri, recherche, filtres, pages, totaux.",
    "native": "datatable"
  },

  // Composants dédiés aux interfaces importées depuis Excel.
  {
    "category": "Excel & feuilles de calcul",
    "name": "Barre de formule Excel",
    "label": "Barre de formule Excel",
    "base": "input",
    "icon": "ƒx",
    "id": "excel.formula.bar",
    "status": "ready",
    "description": "Champ de saisie pour afficher ou modifier la formule ou la valeur de la cellule sélectionnée.",
    "inputKind": "text"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Zone Nom / adresse de cellule",
    "label": "Zone Nom Excel",
    "base": "input",
    "icon": "⌖",
    "id": "excel.name.box",
    "status": "ready",
    "description": "Saisie d'une référence de cellule ou de plage, par exemple A1 ou B2:D8.",
    "inputKind": "text"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Onglet de feuille Excel",
    "label": "Onglet de feuille Excel",
    "base": "button",
    "icon": "▤",
    "id": "excel.worksheet.tab",
    "status": "preview",
    "description": "Bouton servant d'onglet pour naviguer entre les interfaces correspondant aux feuilles du classeur."
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Grille de cellules Excel",
    "label": "Grille de cellules Excel",
    "base": "table",
    "icon": "🔬",
    "id": "excel.cell.grid",
    "status": "ready",
    "description": "Tableau de données en lignes et colonnes, utilisable comme grille de feuille importée.",
    "native": "table"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Liste déroulante de validation Excel",
    "label": "Liste de validation Excel",
    "base": "input",
    "icon": "▾",
    "id": "excel.data.validation.list",
    "status": "ready",
    "description": "Liste de choix correspondant à une validation de données de type liste.",
    "native": "select"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Segment / filtre visuel Excel (Slicer)",
    "label": "Segment de filtre Excel",
    "base": "input",
    "icon": "⛃",
    "id": "excel.slicer",
    "status": "preview",
    "description": "Sélecteur de catégorie destiné à filtrer un tableau ou un tableau croisé dynamique.",
    "native": "select"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Filtre chronologique Excel",
    "label": "Chronologie Excel",
    "base": "input",
    "icon": "◷",
    "id": "excel.timeline.filter",
    "status": "preview",
    "description": "Sélecteur de date servant de base à un filtre chronologique sur les données.",
    "inputKind": "date"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Bouton de commande VBA",
    "label": "Bouton de commande VBA",
    "base": "button",
    "icon": "▣",
    "id": "excel.vba.command.button",
    "status": "ready",
    "description": "Bouton de formulaire auquel associer une action BERKIOS traduite depuis une macro VBA."
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Case à cocher Excel / VBA",
    "label": "Case à cocher Excel",
    "base": "checkbox",
    "icon": "⊠",
    "id": "excel.form.checkbox",
    "status": "ready",
    "description": "Contrôle booléen compatible avec les cases à cocher de formulaire Excel.",
    "native": "checkbox"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Bouton d'option Excel / VBA",
    "label": "Bouton d'option Excel",
    "base": "input",
    "icon": "◉",
    "id": "excel.form.option.button",
    "status": "ready",
    "description": "Choix unique parmi plusieurs options, similaire à un OptionButton VBA.",
    "native": "radio"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Zone de liste Excel / VBA",
    "label": "Zone de liste Excel",
    "base": "input",
    "icon": "☷",
    "id": "excel.form.listbox",
    "status": "ready",
    "description": "Liste d'options pour remplacer un contrôle ListBox d'un UserForm.",
    "native": "select"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Curseur / barre de défilement Excel",
    "label": "Curseur Excel",
    "base": "input",
    "icon": "⇳",
    "id": "excel.form.scrollbar",
    "status": "ready",
    "description": "Contrôle numérique à curseur, équivalent simplifié d'un ScrollBar ou SpinButton.",
    "native": "slider"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Tableau croisé dynamique Excel",
    "label": "Tableau croisé dynamique Excel",
    "base": "table",
    "icon": "⊞",
    "id": "excel.pivot.table",
    "status": "preview",
    "description": "Vue tabulaire destinée à afficher une synthèse croisée des données du classeur.",
    "native": "table"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Graphique Excel lié aux données",
    "label": "Graphique Excel lié",
    "base": "panel",
    "icon": "▧",
    "id": "excel.chart",
    "status": "ready",
    "description": "Graphique BERKIOS pouvant être relié à des données importées du classeur.",
    "native": "chart",
    "chartKind": "bar"
  },
  {
    "category": "Excel & feuilles de calcul",
    "name": "Note / commentaire de cellule",
    "label": "Note de cellule Excel",
    "base": "input",
    "icon": "🗩",
    "id": "excel.cell.note",
    "status": "ready",
    "description": "Champ texte pour afficher ou modifier une note ou un commentaire associé à une donnée."
  },
];

// Composants propres aux projets de site web (voir site-components.ts).
COMPONENT_CATALOG.push(...SITE_CATALOG);
