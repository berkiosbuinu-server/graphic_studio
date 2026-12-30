// BERKIOS CODE v0.7.307 — composants créés par code : boucle de cartes (« cartes ») et commandes panneau, label, bouton, champ…
// Équivalent Dart de studio/src/model/component-builder.ts (module pur, sans Flutter) : les deux doivent évoluer ensemble.
// Un composant fabriqué est une Map JSON identique à un composant du projet + `dynamicGroup`.

/// Carte en cours de construction : posée par « cartes » pendant l'exécution du corps ; les composants créés dedans lui sont rattachés.
class BuilderCard {
  const BuilderCard(this.group, this.index, this.x, this.y, this.variables);
  final String group;
  final int index;
  final double x;
  final double y;
  final Set<String> variables;
}

const List<String> builderTypes = <String>['panel', 'label', 'button', 'input', 'checkbox', 'switch', 'dropdown', 'select', 'slider', 'radio', 'kpi'];
bool isBuildableType(String value) => builderTypes.contains(value);

/// Alias français / anglais d'un type vers le type du projet (comparés sans accents ni majuscules).
const Map<String, String> builderTypeAliases = <String, String>{
  'panneau': 'panel', 'panel': 'panel', 'cadre': 'panel',
  'label': 'label', 'etiquette': 'label', 'texte': 'label',
  'bouton': 'button', 'button': 'button',
  'champ': 'input', 'input': 'input', 'saisie': 'input',
  'case-a-cocher': 'checkbox', 'checkbox': 'checkbox', 'case': 'checkbox',
  'interrupteur': 'switch', 'switch': 'switch',
  'liste-deroulante': 'dropdown', 'dropdown': 'dropdown', 'select': 'select',
  'curseur': 'slider', 'slider': 'slider',
  'radio': 'radio', 'kpi': 'kpi', 'indicateur': 'kpi',
};

const int maxBuiltWidgets = 5000;
const int maxCards = 500;
const int defaultMaxCards = 200;
const double maxCoord = 20000;

const Map<String, String> _accentMap = <String, String>{
  'à': 'a', 'á': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a', 'ç': 'c', 'è': 'e', 'é': 'e', 'ê': 'e', 'ë': 'e',
  'ì': 'i', 'í': 'i', 'î': 'i', 'ï': 'i', 'ñ': 'n', 'ò': 'o', 'ó': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o', 'ù': 'u', 'ú': 'u', 'û': 'u', 'ü': 'u', 'ý': 'y', 'ÿ': 'y',
};
String normalizeKeyword(String s) {
  final lower = s.trim().toLowerCase();
  final out = StringBuffer();
  for (final rune in lower.runes) {
    final ch = String.fromCharCode(rune);
    out.write(_accentMap[ch] ?? ch);
  }
  return out.toString();
}

/// Style par défaut d'un type : identique à defaultStyle() de project.ts.
Map<String, dynamic> defaultBuiltStyle(String type) {
  final base = <String, dynamic>{'color': '#182230', 'background': 'transparent', 'fontSize': 14, 'fontWeight': 'normal', 'align': 'left', 'radius': 0, 'borderColor': '#cbd5e1', 'borderWidth': 0};
  switch (type) {
    case 'label':
      return <String, dynamic>{...base, 'fontSize': 20};
    case 'button':
      return <String, dynamic>{...base, 'color': '#ffffff', 'background': '#2563eb', 'fontWeight': 'bold', 'align': 'center', 'radius': 10};
    case 'input':
      return <String, dynamic>{...base, 'background': '#ffffff', 'color': '#475467', 'radius': 8, 'borderWidth': 1};
    case 'dropdown':
    case 'select':
      return <String, dynamic>{...base, 'background': '#ffffff', 'color': '#475467', 'radius': 8, 'borderWidth': 1};
    case 'kpi':
      return <String, dynamic>{...base, 'background': '#ffffff', 'radius': 10, 'borderWidth': 1};
    case 'panel':
      return <String, dynamic>{...base, 'background': '#f1f5f9', 'radius': 12, 'borderWidth': 1, 'borderColor': '#e2e8f0'};
    default:
      return base;
  }
}

// ───────────────────────── options « mot valeur » ─────────────────────────
const Map<String, String> _optionWords = <String, String>{
  'fond': 'background', 'background': 'background',
  'couleur': 'color', 'color': 'color',
  'bord': 'border', 'border': 'border', 'contour': 'border',
  'epaisseur': 'borderWidth', 'border-width': 'borderWidth',
  'rayon': 'radius', 'radius': 'radius',
  'taille': 'fontSize', 'size': 'fontSize', 'font-size': 'fontSize',
  'gras': 'bold', 'bold': 'bold',
  'alignement': 'align', 'align': 'align',
  'options': 'options',
  'visible': 'visible',
  'clic': 'click', 'click': 'click',
  'changement': 'change', 'change': 'change',
};

bool isOptionWord(String text) => _optionWords.containsKey(normalizeKeyword(text));

class ParsedBuilderOptions {
  ParsedBuilderOptions(this.values, this.eventKind, this.eventAt);
  /// Option canonique → index de son premier argument dans la ligne (drapeaux : index du mot-clé).
  final Map<String, int> values;
  /// « click » | « change » | null ; eventAt = index de la première commande imbriquée.
  final String? eventKind;
  final int eventAt;
}

/// Lit les options à partir de `from`. Retourne le résultat, ou un message d'erreur (String).
Object parseBuilderOptions(List<String> args, List<bool> quoted, int from) {
  final values = <String, int>{};
  String? eventKind;
  var eventAt = -1;
  for (var i = from; i < args.length; i++) {
    final canonical = quoted[i] ? null : _optionWords[normalizeKeyword(args[i])];
    if (canonical == null) return 'Option inconnue « ' + args[i] + ' » (fond, couleur, bord, epaisseur, rayon, taille, gras, alignement, options, visible, clic, changement).';
    if (canonical == 'click' || canonical == 'change') {
      if (i + 1 >= args.length) return 'Après « ' + args[i] + ' », écrivez la commande à exécuter (ex. ' + args[i] + ' u_editer "{\$i}").';
      eventKind = canonical;
      eventAt = i + 1;
      break;
    }
    if (values.containsKey(canonical)) return 'L\'option « ' + args[i] + ' » est donnée deux fois.';
    if (canonical == 'bold') {
      values[canonical] = i;
      continue;
    }
    if (i + 1 >= args.length) return 'L\'option « ' + args[i] + ' » attend une valeur.';
    values[canonical] = i + 1;
    i++;
  }
  return ParsedBuilderOptions(values, eventKind, eventAt);
}

final RegExp _colorRe = RegExp(r'^(#[0-9a-f]{3,8}|[a-z]{3,20}|transparent|rgba?\([0-9 ,.%]+\))$', caseSensitive: false);
bool isBuilderColor(String text) => _colorRe.hasMatch(text.trim());
bool? parseBuilderBool(String text) {
  final t = normalizeKeyword(text);
  if (const <String>{'oui', 'true', 'vrai', 'yes', '1'}.contains(t)) return true;
  if (const <String>{'non', 'false', 'faux', 'no', '0'}.contains(t)) return false;
  return null;
}

const Map<String, String> _aligns = <String, String>{'gauche': 'left', 'left': 'left', 'centre': 'center', 'center': 'center', 'droite': 'right', 'right': 'right'};
String? parseBuilderAlign(String text) => _aligns[normalizeKeyword(text)];

final RegExp _nameRe = RegExp(r'^[\p{L}\p{N}_-]{1,64}$', unicode: true);
bool isValidBuilderName(String text) => _nameRe.hasMatch(text);
final RegExp _loopVarRe = RegExp(r'^\$[\p{L}_][\p{L}\p{N}_]*$', unicode: true);

// ───────────────────────── boucle « cartes » ─────────────────────────
const Set<String> _forWords = <String>{'pour', 'for'};
const Set<String> _fromWords = <String>{'de', 'from'};
const Set<String> _toWords = <String>{'a', 'to', 'jusqua', 'jusqu\'a'};
const Set<String> _inWords = <String>{'dans', 'in'};
const Map<String, String> _cardOptionWords = <String, String>{
  'colonnes': 'columns', 'columns': 'columns', 'largeur': 'width', 'width': 'width', 'hauteur': 'height', 'height': 'height',
  'espace': 'gap', 'gap': 'gap', 'espace-x': 'gapX', 'gap-x': 'gapX', 'espace-y': 'gapY', 'gap-y': 'gapY',
  'x': 'x', 'y': 'y', 'max': 'max', 'maximum': 'max', 'indice': 'index', 'index': 'index',
};

class BuilderCardsHeader {
  BuilderCardsHeader(this.mode, this.from, this.to, this.list, this.options);
  final String mode; // range | list
  final int from;
  final int to;
  final int list;
  final Map<String, int> options;
  int get group => 0;
  int get variable => 2;
}

/// Analyse l'en-tête d'une boucle de cartes. Retourne un BuilderCardsHeader, ou un message d'erreur (String).
Object parseCardsHeader(List<String> args, List<bool> quoted) {
  const usage = 'Syntaxe : cartes "groupe" pour "\$i" de 1 a "\$total" [colonnes 4] [largeur 265] [hauteur 190] [espace 20] [x 40] [y 262]  — ou — cartes "groupe" pour "\$element" dans "\$liste" [indice "\$i"] …, puis le corps de la carte en retrait.';
  String word(int i) => i < args.length && !quoted[i] ? normalizeKeyword(args[i]) : '';
  if (args.length < 5 || !_forWords.contains(word(1))) return usage;
  if (!isValidBuilderName(args[0])) return 'Nom de boucle invalide « ' + args[0] + ' » : lettres, chiffres, _ et - (64 caractères au plus).';
  if (!_loopVarRe.hasMatch(args[2])) return 'La variable de boucle doit commencer par \$ (ex. "\$i"), reçu « ' + args[2] + ' ».';
  int next;
  String mode;
  var from = -1;
  var to = -1;
  var list = -1;
  if (_fromWords.contains(word(3))) {
    if (args.length < 6 || !_toWords.contains(word(5))) return usage;
    mode = 'range';
    from = 4;
    to = 6;
    next = 7;
    if (to >= args.length) return usage;
  } else if (_inWords.contains(word(3))) {
    mode = 'list';
    list = 4;
    next = 5;
  } else {
    return usage;
  }
  final options = <String, int>{};
  for (var i = next; i < args.length; i++) {
    final key = quoted[i] ? null : _cardOptionWords[normalizeKeyword(args[i])];
    if (key == null) return 'Option inconnue « ' + args[i] + ' » dans l\'en-tête (colonnes, largeur, hauteur, espace, espace-x, espace-y, x, y, max, indice).';
    if (i + 1 >= args.length) return 'L\'option « ' + args[i] + ' » attend une valeur.';
    if (options.containsKey(key)) return 'L\'option « ' + args[i] + ' » est donnée deux fois.';
    if (key == 'index' && !_loopVarRe.hasMatch(args[i + 1])) return '« indice » attend une variable commençant par \$ (ex. indice "\$i"), reçu « ' + args[i + 1] + ' ».';
    options[key] = i + 1;
    i++;
  }
  if (mode == 'range' && options.containsKey('index')) return '« indice » ne sert que pour une boucle « dans » une liste (avec « de … a … », la variable de boucle est déjà le numéro).';
  return BuilderCardsHeader(mode, from, to, list, options);
}

/// Position (coin haut gauche) de la carte n° `k` (0 = première) dans la grille.
(double, double) cardPosition(int k, double x, double y, double width, double height, int columns, double gapX, double gapY) {
  final col = k % columns;
  final row = k ~/ columns;
  return (x + col * (width + gapX), y + row * (height + gapY));
}

/// Nom d'un composant dans une carte : « usr_3_nom ».
String cardWidgetName(String group, int index, String local) => group + '_' + index.toString() + '_' + local;

// ───────────────────────── gestionnaire d'événement ─────────────────────────
String serializeBuilderToken(String text, bool quoted) {
  if (!quoted) return text;
  return '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n').replaceAll('\r', '\\r').replaceAll('\t', '\\t') + '"';
}

final RegExp _bracedVarRe = RegExp(r'\{(\$[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*)\}', unicode: true);

/// Fige à la création de la carte les valeurs qui lui sont propres : « {$i} » → valeur de $i ; un mot « $i » seul si $i est une variable de la boucle.
(String, bool) freezeBuilderToken(String text, bool quoted, String? Function(String) read, Set<String> loopVariables) {
  if (!quoted && loopVariables.contains(text)) {
    final v = read(text);
    if (v != null) return (v, true);
  }
  final frozen = text.replaceAllMapped(_bracedVarRe, (m) => read(m.group(1)!) ?? m.group(0)!);
  return (frozen, quoted);
}

/// Code du composant : « quand clic » (ou « quand changement ») suivi de la commande.
String builderHandlerSource(String kind, List<(String, bool)> tokens) =>
    'quand ' + (kind == 'click' ? 'clic' : 'changement') + '\n  ' + tokens.map((t) => serializeBuilderToken(t.$1, t.$2)).join(' ');
