// BERKIOS CODE — interpréteur des scripts de composants pour les applications Flutter générées (v0.7.77).
// Équivalent Dart de studio/src/model/component-script.ts + component-script-commands.ts.
// Aucune évaluation de code : le script est analysé ligne par ligne puis exécuté commande par commande.
// Les sections « generated » sont produites par scripts/generate-dart-script-tables.mjs : ne pas les modifier à la main.
import 'dart:convert';
import 'dart:math' as math;
import 'package:crypto/crypto.dart' as crypto;
import 'berkios_builder.dart';
import 'berkios_rest_api.dart';
import 'package:file_picker/file_picker.dart';
import 'package:battery_plus/battery_plus.dart';

/// Pont entre l'interpréteur et l'application Flutter (composants, interfaces, fichiers, dialogues…).
abstract class BerkiosScriptHost {
  bool hasTarget(String ref);
  String getValue(String ref);
  void setValue(String ref, String value);
  void setVisibility(String ref, String mode);
  void notify(String message, String kind);
  void openTarget(String target);
  void gotoInterface(String target);
  void toggleSidebar();
  /// Commande « theme » : request = 'light' | 'dark' | 'system' | 'toggle' ; retourne le thème actif ('light' ou 'dark').
  /// Par défaut non pris en charge : l'application générée surcharge ces trois méthodes pour gérer son thème.
  String setTheme(String request) => throw BerkiosHostError('Le changement de thème n’est pas encore pris en charge par cette application générée.');
  String getTheme() => throw BerkiosHostError('Le thème actif n’est pas encore disponible dans cette application générée.');
  void configureThemeToggle(String ref, String prop, String value) => throw BerkiosHostError('La configuration du bouton de thème n’est pas encore prise en charge par cette application générée.');
  void stopTimer();
  void styleLetters(String ref, String positions, String prop, String value) => throw BerkiosHostError('style-lettres n’est pas disponible ici.');
  void textImage(String ref, String prop, String value) => throw BerkiosHostError('image-texte n’est pas disponible ici.');
  void moveBy(String ref, double dx, double dy);
  void placeAt(String ref, double x, double y);
  Future<String> httpGet(String url);
  /// Requête HTTP complète des commandes « API REST » (api-serveur + api-appeler) : retourne {status, headers, body} quel que soit le code HTTP.
  Future<Map<String, dynamic>> httpRequest(String method, String url, String body, Map<String, String> headers);
  void audio(String action, String value);
  /// Commande « video » : action = play | pause | toggle | stop | volume | seek | forward | back | source | loop | speed | mute | fullscreen.
  void video(String action, String value);
  /// Commande « pdf » (verbes pdfLab : titre, texte, tableau, recu, ticket, imprimer, partager…). Retourne un résultat éventuel (nombre de pages, nom de fichier).
  Future<String?> pdf(String action, List<String> args) => throw BerkiosHostError('La génération de PDF n’est pas disponible dans cette application générée.');
  /// Commandes SQL locales (sql-lire, sql, sql-inserer) : command = sql-lire | sql-requete-parametree | sql-executer | sql-inserer.
  /// Retourne {rows: [...]} ou {changes, lastInsertRowid}. Par défaut : base indisponible (l'application générée surcharge cette méthode).
  /// « transaction … fin-transaction » : exécute [body] dans une transaction SQL ; valide à la fin, annule si [body] lève une erreur.
  Future<void> sqlTransaction(Future<void> Function() body) => throw BerkiosHostError('Aucune base SQL n’est disponible dans cette application générée.');
  Future<Map<String, dynamic>> sqlCommand(String command, List<dynamic> args) => throw BerkiosHostError('Aucune base SQL n’est disponible dans cette application générée.');
  void storeValue(String key, String value);
  String? recallValue(String key);
  void forgetValue(String key);
  void setEnabled(String ref, bool enabled);
  void focusTarget(String ref);
  void setStyle(String ref, String prop, String value);
  void animateTarget(String ref, String kind);
  Future<void> copyToClipboard(String text);
  /// Exécute un bloc Python embarqué dans un composant BERKIOS.
  Future<Map<String, dynamic>> runPython(String code);
  Future<void> saveFile(String filename, String content);
  Future<String?> authorizeExternalFolder();
  Future<String> workspaceReadFile(String relativePath);
  Future<void> workspaceWriteFile(String relativePath, String content);
  Future<String> workspaceListFolder(String relativePath);
  Future<void> workspaceCreateFolder(String relativePath);
  Future<void> workspaceDeleteFolder(String relativePath);
  void printPage();
  void beep(double frequency, int ms);
  Future<bool> confirmDialog(String question);
  Future<String?> askDialog(String question, String defaultValue);
  /// Fenêtre de dialogue typée des commandes message.modal / confirmer / demander / erreur … modal (v0.7.116).
  Future<MessageDialogResult> messageDialog(MessageDialogOptions options);
  void log(String message);
  /// Dessin sur un canevas de jeu (commandes canevas-*) : op = {op: clear|rect|line|circle|text|sprite|present, …}.
  void canvasOp(String ref, Map<String, dynamic> op);
  /// Commandes « Interface avancée » (naviguer-vers, dialogue-ouvrir, toast…). Retourne la valeur lue (parametre-route) ou une chaîne vide.
  /// Une action que l'hôte ne gère pas doit lever BerkiosHostError.
  Future<String> uiCommand(String action, List<String> args);
  /// Commandes « Classeur Excel » (feuille-activer, cellule-ecrire, table-…) : action = sheet.activate, cell.write, table.row-add …
  /// Retourne la valeur lue (cellule, calcul de tableau) ou une chaîne vide. Une action non prise en charge doit lever BerkiosHostError.
  Future<String> workbookCommand(String action, List<String> args);
  /// Commandes « Tableau de données » (dt-*) : op = columns, fill, add, sort… (voir berkios_datatable.dart). Retourne le texte lu ('' si aucun).
  /// Une opération invalide doit lever BerkiosHostError avec le message de l'erreur.
  Future<String> dataTableCommand(String target, String op, List<String> args);
  /// Composants créés par code (commandes « Composants par code », v0.7.307) : ajoute (ou remplace, même nom) un composant temporaire ;
  /// l'hôte le range dans la liste des composants de l'interface affichée (jamais enregistré dans le projet) et refuse un nom déjà pris par un composant du projet.
  void spawnWidget(Map<String, dynamic> widget);
  /// Supprime les composants créés par code : tout un groupe (`group`) ou un seul (`name`). Retourne le nombre supprimé.
  int despawnWidgets(String? group, String? name);
  /// Fin d'un lot de créations : l'hôte redessine l'interface une seule fois.
  void spawnCommit();
}

const Map<String, int> _uiCommandMinArgs = <String, int>{
  'naviguer-vers': 1,
  'naviguer-retour': 0,
  'fermer': 0,
  'redimensionner': 2,
  'geometrie': 2,
  'plein-ecran': 0,
  'defilement': 0,
  'defiler': 1,
  'parametre-route': 2,
  'dialogue-ouvrir': 2,
  'dialogue-fermer': 0,
  'menu-contextuel': 2,
  'onglet-activer': 1,
  'tableau-ligne-selectionner': 2,
  'tableau-colonne-trier': 2,
  'tableau-filtrer': 3,
  'grille-donnees': 2,
  'graphique-afficher': 3,
  'carte-afficher': 2,
  'kanban': 2,
  'calendrier-afficher': 2,
  'drag-drop': 2,
  'tooltip': 2,
  'toast': 1,
  'etat-chargement': 2,
  'skeleton': 2,
  'pagination': 3,
  'accessibilite-verifier': 1,
  'contraste-verifier': 1,
  'theme-changer': 1,
  'responsive-verifier': 1,
};

/// Erreur levée par l'application hôte (composant introuvable, fonction non prise en charge…) : le moteur y ajoute la ligne du script.
class BerkiosHostError implements Exception {
  BerkiosHostError(this.message);
  final String message;
  @override
  String toString() => message;
}

class ScriptError implements Exception {
  ScriptError(this.message, this.line);
  final String message;
  final int line;
  @override
  String toString() => message;
}

/// Écriture de propriété mise en attente : l'accesseur « ecrire » s'exécute après l'instruction.
class _PendingPropertyWrite {
  _PendingPropertyWrite(this.property, this.self, this.value);
  final ScriptProperty property;
  final String? self;
  final String value;
}

class _ScriptReturn implements Exception {
  const _ScriptReturn();
}

/// Erreur déjà notifiée à l'hôte (échec dans le corps d'une fonction) : l'appelant s'arrête sans la notifier de nouveau.
class _ScriptReported implements Exception {
  const _ScriptReported();
}

class _ExprError implements Exception {
  _ExprError(this.message);
  final String message;
  @override
  String toString() => message;
}

/// Contenu d'une fenêtre de message : kind = info | success | warning | error | confirm | ask ; cancelLabel null = un seul bouton (OK).
class MessageDialogOptions {
  MessageDialogOptions({required this.kind, required this.title, required this.message, required this.okLabel, required this.cancelLabel, required this.danger, required this.defaultValue});
  final String kind;
  final String title;
  final String message;
  final String okLabel;
  final String? cancelLabel;
  final bool danger;
  final String defaultValue;
}

/// Réponse d'une fenêtre de message : ok = OK / Oui / Valider ; value = saisie de « message.demander ».
class MessageDialogResult {
  const MessageDialogResult(this.ok, [this.value = '']);
  final bool ok;
  final String value;
}

class ScriptStatement {
  ScriptStatement(this.line, this.command, this.args, this.quoted);
  final int line;
  final String command;
  final List<String> args;
  final List<bool> quoted;
  /// Type d'un message typé (« message.confirmer » → confirm) ; null pour « message » seul.
  String? variant;
  /// Table des fonctions du script (partagée par toutes ses instructions).
  ScriptFunctionTable? functions;
  /// Corps d'un bloc (« cartes … » + lignes en retrait) ; null pour une instruction simple.
  List<ScriptStatement>? body;
}

/// Fonction déclarée dans le code d'un composant : « fonction total prix quantite » + corps indenté.
class ScriptFunction {
  ScriptFunction(this.name, this.line, this.params) : locals = List<String>.of(params);
  /// Méthode de classe : classe propriétaire, nom, genre (method | static | constructor), visibilité. `$self` est le premier paramètre d'une méthode d'instance.
  String? owner;
  String? method;
  String kind = 'function';
  String visibility = 'public';
  bool isAbstract = false;
  final String name;
  final int line;
  final List<String> params;
  /// Variables locales : paramètres + « local nom ». Restaurées à la fin de l'appel.
  final List<String> locals;
  final List<ScriptStatement> statements = <ScriptStatement>[];
}

/// Fonctions d'un script (aucune portée locale : les paramètres sont des variables $nom).
class ScriptFunctionTable {
  final Map<String, ScriptFunction> byName = <String, ScriptFunction>{};
  /// Classes (clé en minuscules) et noms de méthodes déclarées (minuscules).
  final Map<String, ScriptClass> classes = <String, ScriptClass>{};
  final Set<String> methodNames = <String>{'constructeur', 'constructor'};
  int depth = 0;
  /// Appels de fonctions depuis le début de l'exécution en cours (garde-fou contre les récursions folles).
  int calls = 0;
  /// Vrai si une classe déclare une propriété : chaque instruction lit alors ses accesseurs avant de s'exécuter.
  bool hasProperties = false;
}

/// Propriété d'une classe : « propriete age » avec accesseurs « lire » et « ecrire valeur » (v0.7.304 : aussi statique, ou exigée par une interface).
class ScriptProperty {
  ScriptProperty(this.name, this.line, this.visibility, this.owner, this.isStatic);
  final String name;
  final int line;
  final String visibility;
  final String owner;
  final bool isStatic;
  String? getter;
  String? setter;
  /// Dans une interface : accesseurs que les classes doivent offrir (un champ convient).
  bool isContract = false;
  bool contractRead = false;
  bool contractWrite = false;
}

/// Champ d'une classe (« champ solde 0 », « prive champ code », « statique champ total 0 »).
class ScriptField {
  ScriptField(this.name, this.line, this.value, this.quoted, this.visibility, this.isStatic, this.owner);
  final String name;
  final int line;
  final String value;
  final bool quoted;
  final String visibility;
  final bool isStatic;
  final String owner;
}

/// Classe déclarée dans le code : « classe Compte herite Base ». Les objets sont des références `obj:Classe#n` ; leurs champs s'écrivent `$objet.champ`.
class ScriptClass {
  ScriptClass(this.name, this.line, this.parent, this.isAbstract);
  final String name;
  final int line;
  final String? parent;
  final bool isAbstract;
  final List<ScriptField> fields = <ScriptField>[];
  /// Interfaces implémentées (classe) ou étendues (interface), noms tels qu'écrits.
  final List<String> interfaces = <String>[];
  /// Vrai pour « interface Nom » : méthodes sans corps (ou par défaut), jamais instanciée.
  bool isInterface = false;
  final List<ScriptProperty> properties = <ScriptProperty>[];
}

class ScriptTimerBlock {
  ScriptTimerBlock(this.ms, this.statements);
  final int ms;
  final List<ScriptStatement> statements;
}

class ParsedScript {
  final Map<String, List<ScriptStatement>> handlers = <String, List<ScriptStatement>>{};
  final Map<String, List<ScriptStatement>> keys = <String, List<ScriptStatement>>{};
  /// « quand touche-relachee bas » : commandes exécutées au relâchement d'une touche (v0.7.119).
  final Map<String, List<ScriptStatement>> keysUp = <String, List<ScriptStatement>>{};
  final List<ScriptTimerBlock> timers = <ScriptTimerBlock>[];
  final ScriptFunctionTable functions = ScriptFunctionTable();
  final List<String> diagnostics = <String>[];
  final List<int> diagnosticLines = <int>[];
  void addDiagnostic(int line, String message) {
    diagnosticLines.add(line);
    diagnostics.add(message);
  }
}

class _Token {
  _Token(this.text, this.quoted);
  final String text;
  final bool quoted;
}

// <generated:aliases>
const Map<String, String> _commandAliases = <String, String>{
  'message': 'message',
  'afficher-message': 'message',
  'messsage': 'message',
  'set': 'set',
  'valeur': 'set',
  'definir': 'set',
  'définir': 'set',
  'increment': 'increment',
  'incrementer': 'increment',
  'incrémenter': 'increment',
  'decrement': 'decrement',
  'decrementer': 'decrement',
  'décrémenter': 'decrement',
  'show': 'show',
  'afficher': 'show',
  'hide': 'hide',
  'masquer': 'hide',
  'toggle': 'toggle',
  'basculer': 'toggle',
  'open': 'open',
  'ouvrir': 'open',
  'calculate': 'calculate',
  'calculer': 'calculate',
  'append': 'append',
  'ajouter': 'append',
  'clear': 'clear',
  'effacer': 'clear',
  'vider': 'clear',
  'backspace': 'backspace',
  'retirer': 'backspace',
  'supprimer-dernier': 'backspace',
  'evaluate': 'evaluate',
  'evaluer': 'evaluate',
  'évaluer': 'evaluate',
  'rotate': 'rotate',
  'circuler': 'rotate',
  'faire-circuler': 'rotate',
  'stop': 'stop',
  'arreter': 'stop',
  'arrêter': 'stop',
  'if': 'if',
  'si': 'if',
  'move': 'move',
  'deplacer': 'move',
  'déplacer': 'move',
  'advance': 'advance',
  'avancer': 'advance',
  'retreat': 'retreat',
  'reculer': 'retreat',
  'up': 'up',
  'monter': 'up',
  'down': 'down',
  'descendre': 'down',
  'place': 'place',
  'placer': 'place',
  'positionner': 'place',
  'store': 'store',
  'stocker': 'store',
  'memoriser': 'store',
  'mémoriser': 'store',
  'recall': 'recall',
  'lire': 'recall',
  'read': 'recall',
  'return': 'return',
  'quitter': 'return',
  'audio': 'audio',
  'son': 'audio',
  'video': 'video',
  'vidéo': 'video',
  'pdf': 'pdf',
  'pdflab': 'pdf',
  'request': 'request',
  'requete': 'request',
  'requête': 'request',
  'http': 'request',
  'fetch': 'request',
  'extract': 'extract',
  'extraire': 'extract',
  'json': 'extract',
  'map': 'map',
  'associer': 'map',
  'goto': 'goto',
  'aller': 'goto',
  'go': 'goto',
  'naviguer': 'goto',
  'python': 'python',
  'py': 'python',
  'python3': 'python',
  'call': 'call',
  'appeler': 'call',
  'new': 'new',
  'nouveau': 'new',
  'instancier': 'new',
  'local': 'local',
  'locale': 'local',
  'give': 'give',
  'renvoyer': 'give',
  'rendre': 'give',
  'cartes': 'cards',
  'cards': 'cards',
  'cartes-supprimer': 'cards-clear',
  'cards-clear': 'cards-clear',
  'composant': 'ui-component',
  'component': 'ui-component',
  'panneau': 'ui-panel',
  'panel': 'ui-panel',
  'label': 'ui-label',
  'etiquette': 'ui-label',
  'bouton': 'ui-button',
  'button': 'ui-button',
  'champ': 'ui-field',
  'field': 'ui-field',
  'case-a-cocher': 'ui-checkbox',
  'checkbox': 'ui-checkbox',
  'interrupteur': 'ui-switch',
  'switch': 'ui-switch',
  'liste-deroulante': 'ui-dropdown',
  'dropdown': 'ui-dropdown',
  'curseur': 'ui-slider',
  'slider': 'ui-slider',
  'composant-supprimer': 'ui-remove',
  'component-remove': 'ui-remove',
  'feuille-activer': 'xl-sheet-activate',
  'sheet-activate': 'xl-sheet-activate',
  'feuille-visibilite': 'xl-sheet-visibility',
  'feuille-visibilité': 'xl-sheet-visibility',
  'sheet-visibility': 'xl-sheet-visibility',
  'feuille-imprimer': 'xl-sheet-print',
  'sheet-print': 'xl-sheet-print',
  'feuille-exporter-pdf': 'xl-sheet-export-pdf',
  'sheet-export-pdf': 'xl-sheet-export-pdf',
  'cellule-ecrire': 'xl-cell-write',
  'cellule-écrire': 'xl-cell-write',
  'cell-write': 'xl-cell-write',
  'cellule-lire': 'xl-cell-read',
  'cell-read': 'xl-cell-read',
  'cellule-vider': 'xl-cell-clear',
  'cell-clear': 'xl-cell-clear',
  'cellule-selectionner': 'xl-cell-select',
  'cellule-sélectionner': 'xl-cell-select',
  'cell-select': 'xl-cell-select',
  'cellule-decaler': 'xl-cell-offset',
  'cellule-décaler': 'xl-cell-offset',
  'cell-offset': 'xl-cell-offset',
  'table-compter': 'xl-table-count',
  'table-count': 'xl-table-count',
  'table-maximum': 'xl-table-max',
  'table-max': 'xl-table-max',
  'table-minimum': 'xl-table-min',
  'table-min': 'xl-table-min',
  'table-somme': 'xl-table-sum',
  'table-sum': 'xl-table-sum',
  'table-moyenne': 'xl-table-average',
  'table-average': 'xl-table-average',
  'table-ligne-ajouter': 'xl-table-row-add',
  'table-row-add': 'xl-table-row-add',
  'table-cellule-ecrire': 'xl-table-cell-write',
  'table-cellule-écrire': 'xl-table-cell-write',
  'table-cell-write': 'xl-table-cell-write',
  'table-chercher': 'xl-table-find',
  'table-find': 'xl-table-find',
  'ligne-supprimer': 'xl-row-delete',
  'row-delete': 'xl-row-delete',
  'enregistrement-prochaine-ligne': 'xl-record-next',
  'record-next': 'xl-record-next',
  'enregistrement-compter': 'xl-record-count',
  'record-count': 'xl-record-count',
  'enregistrement-chercher': 'xl-record-find',
  'record-find': 'xl-record-find',
  'enregistrement-ajouter': 'xl-record-add',
  'record-add': 'xl-record-add',
  'enregistrement-ajouter-unique': 'xl-record-add-unique',
  'record-add-unique': 'xl-record-add-unique',
  'enregistrement-modifier': 'xl-record-update',
  'record-update': 'xl-record-update',
  'enregistrement-supprimer': 'xl-record-delete',
  'record-delete': 'xl-record-delete',
  'table-trier': 'xl-table-sort',
  'xl-table-sort': 'xl-table-sort',
  'table-filtrer': 'xl-table-filter',
  'xl-table-filter': 'xl-table-filter',
  'table-filtre-effacer': 'xl-table-filter-clear',
  'table-filter-clear': 'xl-table-filter-clear',
  'classeur-enregistrer': 'xl-workbook-save',
  'workbook-save': 'xl-workbook-save',
  'classeur-chemin': 'xl-workbook-path',
  'workbook-path': 'xl-workbook-path',
  'application-quitter': 'xl-app-quit',
  'application-quit': 'xl-app-quit',
  'application-visible': 'xl-app-visible',
  'app-visible': 'xl-app-visible',
  'application-option': 'xl-app-option',
  'app-option': 'xl-app-option',
  'interface-fermer': 'xl-interface-close',
  'interface-close': 'xl-interface-close',
  'basculer-barre-laterale': 'toggle-sidebar',
  'basculer-barre-latérale': 'toggle-sidebar',
  'toggle-sidebar': 'toggle-sidebar',
  'toggle-sidebar-navigation': 'toggle-sidebar',
  'theme': 'theme',
  'thème': 'theme',
  'mode-theme': 'theme',
  'theme-actuel': 'theme-actuel',
  'thème-actuel': 'theme-actuel',
  'current-theme': 'theme-actuel',
  'style-lettres': 'letter-style',
  'image-texte': 'text-image',
  'theme-bouton': 'theme-config',
  'thème-bouton': 'theme-config',
  'theme-button': 'theme-config',
  'majuscules': 'upper',
  'uppercase': 'upper',
  'minuscules': 'lower',
  'lowercase': 'lower',
  'capitaliser': 'capitalize',
  'capitalize': 'capitalize',
  'nettoyer': 'trim',
  'trim': 'trim',
  'longueur': 'length',
  'length': 'length',
  'remplacer': 'replace',
  'replace': 'replace',
  'concatener': 'concat',
  'concaténer': 'concat',
  'concat': 'concat',
  'sous-texte': 'substring',
  'substring': 'substring',
  'tronquer': 'truncate',
  'truncate': 'truncate',
  'remplir-gauche': 'padstart',
  'padstart': 'padstart',
  'inverser': 'reverse',
  'reverse': 'reverse',
  'contient': 'contains',
  'contains': 'contains',
  'commence-par': 'startswith',
  'startswith': 'startswith',
  'finit-par': 'endswith',
  'endswith': 'endswith',
  'position-de': 'indexof',
  'indexof': 'indexof',
  'partie': 'part',
  'part': 'part',
  'compter-texte': 'countof',
  'countof': 'countof',
  'arrondir': 'round',
  'round': 'round',
  'plancher': 'floor',
  'floor': 'floor',
  'plafond': 'ceil',
  'ceil': 'ceil',
  'absolu': 'abs',
  'abs': 'abs',
  'racine': 'sqrt',
  'sqrt': 'sqrt',
  'puissance': 'power',
  'power': 'power',
  'modulo': 'modulo',
  'mod': 'modulo',
  'minimum': 'min',
  'min': 'min',
  'maximum': 'max',
  'max': 'max',
  'somme': 'sum',
  'sum': 'sum',
  'moyenne': 'average',
  'average': 'average',
  'avg': 'average',
  'produit': 'product',
  'product': 'product',
  'pourcentage': 'percent',
  'percent': 'percent',
  'pourcent-de': 'percentof',
  'percentof': 'percentof',
  'borner': 'clamp',
  'clamp': 'clamp',
  'aleatoire': 'random',
  'aléatoire': 'random',
  'random': 'random',
  'separer-milliers': 'thousands',
  'séparer-milliers': 'thousands',
  'thousands': 'thousands',
  'monnaie': 'currency',
  'currency': 'currency',
  'entier': 'toint',
  'integer': 'toint',
  'pgcd-multiple': 'gcdextra',
  'gcd-multiple': 'gcdextra',
  'factorielle': 'factorial',
  'factorial': 'factorial',
  'formater-nombre': 'tofixed',
  'formatnumber': 'tofixed',
  'copier': 'copy',
  'copy': 'copy',
  'echanger': 'swap',
  'échanger': 'swap',
  'swap': 'swap',
  'par-defaut': 'default',
  'par-défaut': 'default',
  'default': 'default',
  'est-vide': 'isempty',
  'isempty': 'isempty',
  'est-nombre': 'isnumber',
  'isnumber': 'isnumber',
  'choisir': 'choose',
  'choose': 'choose',
  'sauf-si': 'unless',
  'unless': 'unless',
  'repeter': 'repeat',
  'répéter': 'repeat',
  'repeat': 'repeat',
  'pendant-que': 'while',
  'tant-que': 'while',
  'while': 'while',
  'pour-chaque': 'foreach',
  'foreach': 'foreach',
  'verifier': 'assert',
  'vérifier': 'assert',
  'assert': 'assert',
  'attendre': 'wait',
  'wait': 'wait',
  'pause': 'wait',
  'journal': 'log',
  'log': 'log',
  'maintenant': 'now',
  'now': 'now',
  'aujourdhui': 'today',
  'aujourd\'hui': 'today',
  'today': 'today',
  'heure': 'time',
  'time': 'time',
  'ajouter-jours': 'adddays',
  'adddays': 'adddays',
  'ajouter-mois': 'addmonths',
  'addmonths': 'addmonths',
  'ecart-jours': 'diffdays',
  'écart-jours': 'diffdays',
  'diffdays': 'diffdays',
  'jour-semaine': 'weekday',
  'weekday': 'weekday',
  'formater-date': 'formatdate',
  'formatdate': 'formatdate',
  'age': 'age',
  'âge': 'age',
  'horodatage': 'timestamp',
  'timestamp': 'timestamp',
  'liste-ajouter': 'listadd',
  'listadd': 'listadd',
  'liste-retirer': 'listremove',
  'listremove': 'listremove',
  'liste-taille': 'listcount',
  'listcount': 'listcount',
  'liste-element': 'listget',
  'liste-élément': 'listget',
  'listget': 'listget',
  'liste-trier': 'listsort',
  'listsort': 'listsort',
  'liste-unique': 'listunique',
  'listunique': 'listunique',
  'liste-inverser': 'listreverse',
  'listreverse': 'listreverse',
  'liste-joindre': 'listjoin',
  'listjoin': 'listjoin',
  'liste-contient': 'listcontains',
  'listcontains': 'listcontains',
  'liste-somme': 'listsum',
  'listsum': 'listsum',
  'liste-max': 'listmax',
  'listmax': 'listmax',
  'liste-min': 'listmin',
  'listmin': 'listmin',
  'liste-melanger': 'listshuffle',
  'liste-mélanger': 'listshuffle',
  'listshuffle': 'listshuffle',
  'est-email': 'isemail',
  'isemail': 'isemail',
  'est-url': 'isurl',
  'isurl': 'isurl',
  'est-date': 'isdate',
  'isdate': 'isdate',
  'correspond': 'matches',
  'matches': 'matches',
  'est-entre': 'isbetween',
  'isbetween': 'isbetween',
  'obligatoire': 'required',
  'required': 'required',
  'encoder-base64': 'base64enc',
  'base64encode': 'base64enc',
  'decoder-base64': 'base64dec',
  'décoder-base64': 'base64dec',
  'base64decode': 'base64dec',
  'encoder-url': 'urlenc',
  'urlencode': 'urlenc',
  'decoder-url': 'urldec',
  'décoder-url': 'urldec',
  'urldecode': 'urldec',
  'identifiant': 'uuid',
  'uuid': 'uuid',
  'empreinte': 'hash',
  'hash': 'hash',
  'convertir': 'convert',
  'convert': 'convert',
  'entree': 'io-input',
  'entrée': 'io-input',
  'input': 'io-input',
  'entree-entier': 'io-input-int',
  'entrée-entier': 'io-input-int',
  'input-int': 'io-input-int',
  'entree-nombre': 'io-input-number',
  'entrée-nombre': 'io-input-number',
  'input-number': 'io-input-number',
  'entree-date': 'io-input-date',
  'entrée-date': 'io-input-date',
  'input-date': 'io-input-date',
  'entree-oui-non': 'io-input-yesno',
  'entrée-oui-non': 'io-input-yesno',
  'input-yesno': 'io-input-yesno',
  'entree-choix': 'io-input-choice',
  'entrée-choix': 'io-input-choice',
  'input-choice': 'io-input-choice',
  'sortie': 'io-output',
  'output': 'io-output',
  'sortie-erreur': 'io-output-error',
  'output-error': 'io-output-error',
  'sortie-succes': 'io-output-success',
  'sortie-succès': 'io-output-success',
  'output-success': 'io-output-success',
  'sortie-ajouter': 'io-output-append',
  'output-append': 'io-output-append',
  'sortie-effacer': 'io-output-clear',
  'output-clear': 'io-output-clear',
  'sortie-formater': 'io-output-format',
  'output-format': 'io-output-format',
  'naviguer-vers': 'naviguer-vers',
  'navigate-to': 'naviguer-vers',
  'fermer': 'fermer',
  'close': 'fermer',
  'redimensionner': 'redimensionner',
  'resize': 'redimensionner',
  'geometrie': 'geometrie',
  'géométrie': 'geometrie',
  'geometry': 'geometrie',
  'plein-ecran': 'plein-ecran',
  'plein-écran': 'plein-ecran',
  'fullscreen': 'plein-ecran',
  'defilement': 'defilement',
  'défilement': 'defilement',
  'scrolling': 'defilement',
  'defiler': 'defiler',
  'défiler': 'defiler',
  'scroll-to': 'defiler',
  'naviguer-retour': 'naviguer-retour',
  'navigate-back': 'naviguer-retour',
  'parametre-route': 'parametre-route',
  'route-param': 'parametre-route',
  'dialogue-ouvrir': 'dialogue-ouvrir',
  'dialog-open': 'dialogue-ouvrir',
  'dialogue-fermer': 'dialogue-fermer',
  'dialog-close': 'dialogue-fermer',
  'menu-contextuel': 'menu-contextuel',
  'context-menu': 'menu-contextuel',
  'onglet-activer': 'onglet-activer',
  'tab-activate': 'onglet-activer',
  'tableau-ligne-selectionner': 'tableau-ligne-selectionner',
  'table-row-select': 'tableau-ligne-selectionner',
  'tableau-colonne-trier': 'tableau-colonne-trier',
  'table-sort': 'tableau-colonne-trier',
  'tableau-filtrer': 'tableau-filtrer',
  'table-filter': 'tableau-filtrer',
  'grille-donnees': 'grille-donnees',
  'data-grid': 'grille-donnees',
  'graphique-afficher': 'graphique-afficher',
  'chart-show': 'graphique-afficher',
  'carte-afficher': 'carte-afficher',
  'map-show': 'carte-afficher',
  'kanban': 'kanban',
  'kanban-board': 'kanban',
  'calendrier-afficher': 'calendrier-afficher',
  'calendar-show': 'calendrier-afficher',
  'drag-drop': 'drag-drop',
  'drag-and-drop': 'drag-drop',
  'tooltip': 'tooltip',
  'tooltip-show': 'tooltip',
  'toast': 'toast',
  'toast-notification': 'toast',
  'etat-chargement': 'etat-chargement',
  'loading-state': 'etat-chargement',
  'skeleton': 'skeleton',
  'skeleton-toggle': 'skeleton',
  'pagination': 'pagination',
  'pagination-configure': 'pagination',
  'accessibilite-verifier': 'accessibilite-verifier',
  'accessibility-check': 'accessibilite-verifier',
  'contraste-verifier': 'contraste-verifier',
  'contrast-check': 'contraste-verifier',
  'theme-changer': 'theme-changer',
  'theme-change': 'theme-changer',
  'responsive-verifier': 'responsive-verifier',
  'responsive-check': 'responsive-verifier',
  'activer': 'enable',
  'enable': 'enable',
  'desactiver': 'disable',
  'désactiver': 'disable',
  'disable': 'disable',
  'focaliser': 'focus',
  'focus': 'focus',
  'cocher': 'check',
  'check': 'check',
  'decocher': 'uncheck',
  'décocher': 'uncheck',
  'uncheck': 'uncheck',
  'couleur': 'color',
  'color': 'color',
  'animer': 'animate',
  'animate': 'animate',
  'copier-presse-papiers': 'clipboardcopy',
  'clipboard': 'clipboardcopy',
  'niveau-batterie': 'battery-level',
  'batterie-niveau': 'battery-level',
  'battery-level': 'battery-level',
  'etat-batterie': 'battery-state',
  'état-batterie': 'battery-state',
  'batterie-etat': 'battery-state',
  'battery-state': 'battery-state',
  'telecharger': 'download',
  'télécharger': 'download',
  'download': 'download',
  'ouvrir-dossier-autorise': 'authorize-external-folder',
  'authorize-external-folder-native': 'authorize-external-folder',
  'lire-url-texte': 'read-url',
  'read-url-native': 'read-url',
  'disque-lire': 'workspace-read',
  'workspace-read': 'workspace-read',
  'disque-ecrire': 'workspace-write',
  'workspace-write': 'workspace-write',
  'disque-lister': 'workspace-list',
  'workspace-list': 'workspace-list',
  'disque-dossier-creer': 'workspace-mkdir',
  'workspace-mkdir': 'workspace-mkdir',
  'disque-dossier-supprimer': 'workspace-rmdir',
  'workspace-rmdir': 'workspace-rmdir',
  'dossier-supprimer-virtuel': 'virtual-delete-folder',
  'delete-virtual-folder': 'virtual-delete-folder',
  'canevas-effacer': 'canvas-clear',
  'canvas-clear': 'canvas-clear',
  'canevas-rect': 'canvas-rect',
  'canevas-rectangle': 'canvas-rect',
  'canvas-rect': 'canvas-rect',
  'canevas-ligne': 'canvas-line',
  'canvas-line': 'canvas-line',
  'canevas-cercle': 'canvas-circle',
  'canvas-circle': 'canvas-circle',
  'canevas-texte': 'canvas-text',
  'canvas-text': 'canvas-text',
  'canevas-sprite': 'canvas-sprite',
  'canvas-sprite': 'canvas-sprite',
  'canevas-afficher': 'canvas-present',
  'canvas-present': 'canvas-present',
  'solitaire-nouvelle-native': 'solitaire-new',
  'solitaire-new': 'solitaire-new',
  'solitaire-piocher-native': 'solitaire-draw',
  'solitaire-draw': 'solitaire-draw',
  'solitaire-deplacer-native': 'solitaire-move',
  'solitaire-move': 'solitaire-move',
  'solitaire-annuler-native': 'solitaire-undo',
  'solitaire-undo': 'solitaire-undo',
  'solitaire-dessiner-native': 'solitaire-render',
  'solitaire-render': 'solitaire-render',
  'solitaire-toucher-native': 'solitaire-tap',
  'solitaire-tap': 'solitaire-tap',
  'imprimer': 'print',
  'print': 'print',
  'bip': 'beep',
  'beep': 'beep',
  'confirmer': 'confirm',
  'confirm': 'confirm',
  'demander': 'ask',
  'ask': 'ask',
  'oublier': 'forget',
  'forget': 'forget',
  'remplir-droite': 'padend',
  'padend': 'padend',
  'centrer-texte': 'center',
  'center': 'center',
  'repeter-texte': 'strrepeat',
  'repeat-text': 'strrepeat',
  'phrase': 'sentence',
  'sentence-case': 'sentence',
  'inverser-casse': 'swapcase',
  'swap-case': 'swapcase',
  'nettoyer-debut': 'trimstart',
  'trim-start': 'trimstart',
  'nettoyer-fin': 'trimend',
  'trim-end': 'trimend',
  'retirer-espaces': 'nospaces',
  'remove-spaces': 'nospaces',
  'sans-accents': 'removeaccents',
  'remove-accents': 'removeaccents',
  'slug': 'slugify',
  'slugify': 'slugify',
  'compter-mots': 'wordcount',
  'wordcount': 'wordcount',
  'compter-lignes': 'linecount',
  'linecount': 'linecount',
  'derniere-position': 'lastindexof',
  'last-indexof': 'lastindexof',
  'avant-texte': 'before',
  'text-before': 'before',
  'apres-texte': 'after',
  'text-after': 'after',
  'entre-textes': 'between',
  'text-between': 'between',
  'supprimer-texte': 'removetext',
  'remove-text': 'removetext',
  'inserer-texte': 'insertat',
  'insert-text': 'insertat',
  'caractere-de': 'charat',
  'char-at': 'charat',
  'code-caractere': 'charcode',
  'char-code': 'charcode',
  'caractere-code': 'fromcharcode',
  'from-char-code': 'fromcharcode',
  'initiales': 'initials',
  'initials': 'initials',
  'signe-nombre': 'sign',
  'sign': 'sign',
  'racine-cubique': 'cbrt',
  'cube-root': 'cbrt',
  'exponentielle': 'exp',
  'exp': 'exp',
  'logarithme-neperien': 'ln',
  'ln': 'ln',
  'logarithme': 'log10',
  'log10': 'log10',
  'sinus': 'sin',
  'sin': 'sin',
  'cosinus': 'cos',
  'cos': 'cos',
  'tangente': 'tan',
  'tan': 'tan',
  'hypotenuse': 'hypot',
  'hypot': 'hypot',
  'ppcm': 'lcm',
  'lcm': 'lcm',
  'fibonacci': 'fibonacci',
  'fibo': 'fibonacci',
  'mediane': 'median',
  'median': 'median',
  'ecart-type': 'stddev',
  'stddev': 'stddev',
  'variance': 'variance',
  'variance-values': 'variance',
  'arrondir-a': 'roundto',
  'round-to': 'roundto',
  'interpoler': 'lerp',
  'lerp': 'lerp',
  'variation': 'pctchange',
  'percent-change': 'pctchange',
  'remise': 'discount',
  'discount': 'discount',
  'ajouter-taxe': 'addtax',
  'add-tax': 'addtax',
  'retirer-taxe': 'removetax',
  'remove-tax': 'removetax',
  'interets-composes': 'compound',
  'compound-interest': 'compound',
  'mensualite': 'payment',
  'loan-payment': 'payment',
  'changer-base': 'changebase',
  'change-base': 'changebase',
  'en-romain': 'toroman',
  'to-roman': 'toroman',
  'tronquer-nombre': 'trunc',
  'trunc': 'trunc',
  'arrondir-superieur': 'roundup',
  'round-up': 'roundup',
  'arrondir-inferieur': 'rounddown',
  'round-down': 'rounddown',
  'entier-valide': 'isint',
  'is-integer-value': 'isint',
  'est-pair-nombre': 'isevenextra',
  'is-even-number': 'isevenextra',
  'est-impair-nombre': 'isoddextra',
  'is-odd-number': 'isoddextra',
  'est-premier-nombre': 'isprimeextra',
  'is-prime-number': 'isprimeextra',
  'pgcd': 'gcd',
  'gcd': 'gcd',
  'factorielle-avancee': 'factorialextra',
  'factorial-extra': 'factorialextra',
  'combinaison': 'combination',
  'n-choose-k': 'combination',
  'arrangements': 'permutation',
  'n-permute-k': 'permutation',
  'aleatoire-intervalle': 'randomint',
  'random-int-extra': 'randomint',
  'aleatoire-reel': 'randomfloat',
  'random-real-extra': 'randomfloat',
  'minimum-borne': 'clampmin',
  'clamp-min': 'clampmin',
  'maximum-borne': 'clampmax',
  'clamp-max': 'clampmax',
  'changer-echelle': 'maprange',
  'map-range': 'maprange',
  'degres-en-radians-nombre': 'deg2rad',
  'degrees-to-radians-number': 'deg2rad',
  'radians-en-degres-nombre': 'rad2deg',
  'radians-to-degrees-number': 'rad2deg',
  'arcsinus': 'asin',
  'asin': 'asin',
  'arccosinus': 'acos',
  'acos': 'acos',
  'arctangente': 'atan',
  'atan': 'atan',
  'sinus-hyperbolique': 'sinh',
  'sinh': 'sinh',
  'cosinus-hyperbolique': 'cosh',
  'cosh': 'cosh',
  'tangente-hyperbolique': 'tanh',
  'tanh': 'tanh',
  'logarithme-binaire': 'log2',
  'log2': 'log2',
  'logarithme-base': 'logbase',
  'log-base': 'logbase',
  'exponentielle-moins-un': 'expm1',
  'expm1': 'expm1',
  'logarithme-plus-un': 'log1p',
  'log1p': 'log1p',
  'distance-3d': 'hypot3',
  'hypot3': 'hypot3',
  'distance-nombres': 'distance',
  'numeric-distance': 'distance',
  'moyenne-ponderee': 'meanweighted',
  'weighted-mean': 'meanweighted',
  'percentile': 'percentile',
  'percentile-value': 'percentile',
  'quartile': 'quartile',
  'quartile-value': 'quartile',
  'etendue': 'range',
  'range': 'range',
  'compter-nombres': 'countnumbers',
  'count-numbers': 'countnumbers',
  'somme-si': 'sumif',
  'sum-if': 'sumif',
  'compter-si': 'countif',
  'count-if': 'countif',
  'produit-si': 'productif',
  'product-if': 'productif',
  'somme-carres': 'sumsquares',
  'sum-squares': 'sumsquares',
  'somme-carres-ecarts': 'sumsqdiff',
  'sum-squared-diffs': 'sumsqdiff',
  'moyenne-geometrique': 'geomean',
  'geometric-mean': 'geomean',
  'moyenne-harmonique': 'harmonicmean',
  'harmonic-mean': 'harmonicmean',
  'variance-echantillon': 'variance_sample',
  'sample-variance': 'variance_sample',
  'ecart-type-echantillon': 'stddevsample',
  'sample-stddev': 'stddevsample',
  'covariance': 'covariance',
  'covariance-value': 'covariance',
  'correlation': 'correlation',
  'correlation-value': 'correlation',
  'loi-normale-densite': 'normalpdf',
  'normal-pdf': 'normalpdf',
  'loi-normale-cdf': 'normalcdf',
  'normal-cdf': 'normalcdf',
  'partie-entiere': 'degrees',
  'integer-part': 'degrees',
  'partie-decimale': 'frac',
  'fractional-part': 'frac',
  'liste-position': 'listindex',
  'list-indexof': 'listindex',
  'liste-inserer': 'listinsert',
  'list-insert': 'listinsert',
  'liste-modifier': 'listset',
  'list-set': 'listset',
  'liste-retirer-position': 'listremoveat',
  'list-removeat': 'listremoveat',
  'liste-premier': 'listfirst',
  'list-first': 'listfirst',
  'liste-dernier': 'listlast',
  'list-last': 'listlast',
  'liste-extraire': 'listslice',
  'list-slice': 'listslice',
  'liste-prendre': 'listtake',
  'list-take': 'listtake',
  'liste-sauter': 'listskip',
  'list-skip': 'listskip',
  'liste-moyenne': 'listavg',
  'list-average': 'listavg',
  'liste-garder': 'listkeep',
  'list-keep': 'listkeep',
  'liste-ecarter': 'listdrop',
  'list-drop': 'listdrop',
  'liste-fusionner': 'listmerge',
  'list-merge': 'listmerge',
  'liste-commun': 'listcommon',
  'list-common': 'listcommon',
  'liste-difference': 'listdiff',
  'list-diff': 'listdiff',
  'liste-compter': 'listcountof',
  'list-countof': 'listcountof',
  'ajouter-annees': 'addyears',
  'add-years': 'addyears',
  'debut-mois': 'startofmonth',
  'start-of-month': 'startofmonth',
  'fin-mois': 'endofmonth',
  'end-of-month': 'endofmonth',
  'debut-semaine': 'startofweek',
  'start-of-week': 'startofweek',
  'jours-dans-mois': 'daysinmonth',
  'days-in-month': 'daysinmonth',
  'numero-semaine': 'weeknumber',
  'week-number': 'weeknumber',
  'jour-annee': 'dayofyear',
  'day-of-year': 'dayofyear',
  'trimestre': 'quarter',
  'quarter': 'quarter',
  'nom-mois': 'monthname',
  'month-name': 'monthname',
  'ecart-mois': 'diffmonths',
  'diff-months': 'diffmonths',
  'ajouter-jours-ouvres': 'addbusinessdays',
  'add-business-days': 'addbusinessdays',
  'prochain-jour': 'nextweekday',
  'next-weekday': 'nextweekday',
  'est-entier': 'isinteger',
  'is-integer': 'isinteger',
  'est-pair': 'iseven',
  'is-even': 'iseven',
  'est-impair': 'isodd',
  'is-odd': 'isodd',
  'est-premier': 'isprime',
  'is-prime': 'isprime',
  'est-alphabetique': 'isalpha',
  'is-alpha': 'isalpha',
  'est-telephone': 'isphone',
  'is-phone': 'isphone',
  'est-ip': 'isip',
  'is-ip': 'isip',
  'est-couleur-hexa': 'ishexcolor',
  'is-hex-color': 'ishexcolor',
  'est-bissextile': 'isleap',
  'is-leap-year': 'isleap',
  'est-week-end': 'isweekend',
  'is-weekend': 'isweekend',
  'rgb-en-hexa': 'rgb2hex',
  'rgb-to-hex': 'rgb2hex',
  'hexa-en-rgb': 'hex2rgb',
  'hex-to-rgb': 'hex2rgb',
  'eclaircir-couleur': 'lighten',
  'lighten': 'lighten',
  'assombrir-couleur': 'darken',
  'darken': 'darken',
  'melanger-couleurs': 'mixcolors',
  'mix-colors': 'mixcolors',
  'couleur-lisible': 'contrasttext',
  'readable-text-color': 'contrasttext',
  'inverser-booleen': 'negate',
  'negate': 'negate',
  'premier-non-vide': 'coalesce',
  'coalesce': 'coalesce',
  'comparer': 'compare',
  'compare': 'compare',
  'chercher-cle': 'lookup',
  'lookup': 'lookup',
  'incrementer-modulo': 'incrementmod',
  'increment-mod': 'incrementmod',
  'encoder-html': 'htmlenc',
  'html-encode': 'htmlenc',
  'decoder-html': 'htmldec',
  'html-decode': 'htmldec',
  'rot13': 'rot13',
  'rot-13': 'rot13',
  'somme-controle': 'crc32',
  'crc-32': 'crc32',
  'cesar': 'caesar',
  'caesar': 'caesar',
  'graine-aleatoire': 'rnd-seed',
  'random-seed': 'rnd-seed',
  'etat-aleatoire': 'rnd-getstate',
  'random-getstate': 'rnd-getstate',
  'restaurer-etat-aleatoire': 'rnd-setstate',
  'random-setstate': 'rnd-setstate',
  'flottant-aleatoire': 'rnd-float',
  'random-float': 'rnd-float',
  'bits-aleatoires': 'rnd-bits',
  'random-bits': 'rnd-bits',
  'octets-aleatoires': 'rnd-bytes',
  'random-bytes': 'rnd-bytes',
  'pile-ou-face': 'rnd-coin',
  'coin-flip': 'rnd-coin',
  'entier-aleatoire': 'rnd-int',
  'random-int': 'rnd-int',
  'intervalle-aleatoire': 'rnd-range',
  'random-range': 'rnd-range',
  'entier-sous': 'rnd-below',
  'random-below': 'rnd-below',
  'binomiale-aleatoire': 'rnd-binomial',
  'random-binomial': 'rnd-binomial',
  'booleen-aleatoire': 'rnd-bool',
  'random-bool': 'rnd-bool',
  'reel-aleatoire': 'rnd-uniform',
  'random-uniform': 'rnd-uniform',
  'triangulaire-aleatoire': 'rnd-triangular',
  'random-triangular': 'rnd-triangular',
  'gauss-aleatoire': 'rnd-gauss',
  'random-gauss': 'rnd-gauss',
  'normale-aleatoire': 'rnd-normal',
  'random-normalvariate': 'rnd-normal',
  'lognormale-aleatoire': 'rnd-lognormal',
  'random-lognormvariate': 'rnd-lognormal',
  'exponentielle-aleatoire': 'rnd-expo',
  'random-expovariate': 'rnd-expo',
  'gamma-aleatoire': 'rnd-gamma',
  'random-gammavariate': 'rnd-gamma',
  'beta-aleatoire': 'rnd-beta',
  'random-betavariate': 'rnd-beta',
  'pareto-aleatoire': 'rnd-pareto',
  'random-paretovariate': 'rnd-pareto',
  'weibull-aleatoire': 'rnd-weibull',
  'random-weibullvariate': 'rnd-weibull',
  'vonmises-aleatoire': 'rnd-vonmises',
  'random-vonmisesvariate': 'rnd-vonmises',
  'choix-aleatoire': 'rnd-choice',
  'random-choice': 'rnd-choice',
  'choix-multiples-aleatoires': 'rnd-choices',
  'random-choices': 'rnd-choices',
  'echantillon-aleatoire': 'rnd-sample',
  'random-sample': 'rnd-sample',
  'melanger-aleatoire': 'rnd-shuffle',
  'random-shuffle': 'rnd-shuffle',
  'echantillon-intervalle': 'rnd-sample-range',
  'random-sample-range': 'rnd-sample-range',
  'permutation-aleatoire': 'rnd-permutation',
  'random-permutation': 'rnd-permutation',
  'tirer-element': 'rnd-draw',
  'draw-item': 'rnd-draw',
  'melanger-texte': 'rnd-shuffle-text',
  'shuffle-text': 'rnd-shuffle-text',
  'liste-entiers-aleatoires': 'rnd-int-list',
  'random-int-list': 'rnd-int-list',
  'lancer-de': 'rnd-die',
  'roll-die': 'rnd-die',
  'lancer-des': 'rnd-dice',
  'roll-dice': 'rnd-dice',
  'tirer-carte': 'rnd-card',
  'draw-card': 'rnd-card',
  'tirage-loto': 'rnd-lottery',
  'lottery-draw': 'rnd-lottery',
  'choix-pondere': 'rnd-weighted',
  'weighted-choice': 'rnd-weighted',
  'lettres-aleatoires': 'rnd-letters',
  'random-letters': 'rnd-letters',
  'chiffres-aleatoires': 'rnd-digits',
  'random-digits': 'rnd-digits',
  'chaine-aleatoire': 'rnd-string',
  'random-string': 'rnd-string',
  'hexa-aleatoire': 'rnd-hex',
  'random-hex': 'rnd-hex',
  'nom-aleatoire': 'rnd-name',
  'random-name': 'rnd-name',
  'uuid-reproductible': 'rnd-uuid',
  'seeded-uuid': 'rnd-uuid',
  'couleur-aleatoire': 'rnd-color',
  'random-color': 'rnd-color',
  'ip-aleatoire': 'rnd-ip',
  'random-ipv4': 'rnd-ip',
  'date-aleatoire': 'rnd-date',
  'random-date': 'rnd-date',
  'heure-aleatoire': 'rnd-time',
  'random-time': 'rnd-time',
  'entier-securise': 'rnd-secure-int',
  'secure-int': 'rnd-secure-int',
  'jeton-aleatoire': 'rnd-token',
  'secure-token': 'rnd-token',
  'mot-de-passe-aleatoire': 'rnd-password',
  'random-password': 'rnd-password',
  'chemin-element': 'pth-name',
  'pathlib-name': 'pth-name',
  'chemin-radical': 'pth-stem',
  'pathlib-stem': 'pth-stem',
  'chemin-suffixe': 'pth-suffix',
  'pathlib-suffix': 'pth-suffix',
  'chemin-suffixes': 'pth-suffixes',
  'pathlib-suffixes': 'pth-suffixes',
  'chemin-parent': 'pth-parent',
  'pathlib-parent': 'pth-parent',
  'chemin-parents': 'pth-parents',
  'pathlib-parents': 'pth-parents',
  'chemin-parties': 'pth-parts',
  'pathlib-parts': 'pth-parts',
  'chemin-lecteur': 'pth-drive',
  'pathlib-drive': 'pth-drive',
  'chemin-racine': 'pth-root',
  'pathlib-root': 'pth-root',
  'chemin-ancre': 'pth-anchor',
  'pathlib-anchor': 'pth-anchor',
  'chemin-est-absolu': 'pth-isabsolute',
  'pathlib-is-absolute': 'pth-isabsolute',
  'chemin-est-reserve': 'pth-isreserved',
  'pathlib-is-reserved': 'pth-isreserved',
  'chemin-en-posix': 'pth-asposix',
  'pathlib-as-posix': 'pth-asposix',
  'chemin-en-windows': 'pth-aswindows',
  'pathlib-as-windows': 'pth-aswindows',
  'chemin-uri': 'pth-asuri',
  'pathlib-as-uri': 'pth-asuri',
  'chemin-profondeur': 'pth-depth',
  'pathlib-depth': 'pth-depth',
  'chemin-partie': 'pth-part',
  'pathlib-part': 'pth-part',
  'chemin-assembler': 'pth-joinpath',
  'pathlib-joinpath': 'pth-joinpath',
  'chemin-avec-nom': 'pth-withname',
  'pathlib-with-name': 'pth-withname',
  'chemin-avec-radical': 'pth-withstem',
  'pathlib-with-stem': 'pth-withstem',
  'chemin-avec-suffixe': 'pth-withsuffix',
  'pathlib-with-suffix': 'pth-withsuffix',
  'chemin-relatif-a': 'pth-relativeto',
  'pathlib-relative-to': 'pth-relativeto',
  'chemin-est-sous': 'pth-isrelativeto',
  'pathlib-is-relative-to': 'pth-isrelativeto',
  'chemin-correspond': 'pth-match',
  'pathlib-match': 'pth-match',
  'chemin-correspond-tout': 'pth-fullmatch',
  'pathlib-full-match': 'pth-fullmatch',
  'chemin-egaux': 'pth-same',
  'pathlib-equals': 'pth-same',
  'chemin-normaliser': 'pth-normpath',
  'pathlib-normpath': 'pth-normpath',
  'chemin-absolu': 'pth-abspath',
  'pathlib-absolute': 'pth-abspath',
  'chemin-relatif-de': 'pth-relpath',
  'pathlib-relpath': 'pth-relpath',
  'chemin-commun': 'pth-commonpath',
  'pathlib-commonpath': 'pth-commonpath',
  'chemin-scinder-ext': 'pth-splitext',
  'pathlib-splitext': 'pth-splitext',
  'chemin-scinder': 'pth-split',
  'pathlib-split': 'pth-split',
  'chemin-queue': 'pth-basename',
  'pathlib-basename': 'pth-basename',
  'chemin-tete': 'pth-dirname',
  'pathlib-dirname': 'pth-dirname',
  'chemin-style': 'pth-style',
  'pathlib-style': 'pth-style',
  'chemin-courant': 'pth-cwd',
  'pathlib-cwd': 'pth-cwd',
  'chemin-aller': 'pth-chdir',
  'pathlib-chdir': 'pth-chdir',
  'np-array': 'np-array',
  'numlib-array': 'np-array',
  'np-zeros': 'np-zeros',
  'numlib-zeros': 'np-zeros',
  'np-ones': 'np-ones',
  'numlib-ones': 'np-ones',
  'np-full': 'np-full',
  'numlib-full': 'np-full',
  'np-eye': 'np-eye',
  'numlib-eye': 'np-eye',
  'np-arange': 'np-arange',
  'numlib-arange': 'np-arange',
  'np-linspace': 'np-linspace',
  'numlib-linspace': 'np-linspace',
  'np-logspace': 'np-logspace',
  'numlib-logspace': 'np-logspace',
  'np-diag': 'np-diag',
  'numlib-diag': 'np-diag',
  'np-tril': 'np-tril',
  'numlib-tril': 'np-tril',
  'np-triu': 'np-triu',
  'numlib-triu': 'np-triu',
  'np-zeros-like': 'np-zeros-like',
  'numlib-zeros-like': 'np-zeros-like',
  'np-ones-like': 'np-ones-like',
  'numlib-ones-like': 'np-ones-like',
  'np-rand': 'np-rand',
  'numlib-rand': 'np-rand',
  'np-randn': 'np-randn',
  'numlib-randn': 'np-randn',
  'np-random-randint': 'np-random-randint',
  'numlib-random-randint': 'np-random-randint',
  'np-random-choice': 'np-random-choice',
  'numlib-random-choice': 'np-random-choice',
  'np-permutation': 'np-permutation',
  'numlib-permutation': 'np-permutation',
  'np-shape': 'np-shape',
  'numlib-shape': 'np-shape',
  'np-ndim': 'np-ndim',
  'numlib-ndim': 'np-ndim',
  'np-size': 'np-size',
  'numlib-size': 'np-size',
  'np-reshape': 'np-reshape',
  'numlib-reshape': 'np-reshape',
  'np-ravel': 'np-ravel',
  'numlib-ravel': 'np-ravel',
  'np-transpose': 'np-transpose',
  'numlib-transpose': 'np-transpose',
  'np-swapaxes': 'np-swapaxes',
  'numlib-swapaxes': 'np-swapaxes',
  'np-expand-dims': 'np-expand-dims',
  'numlib-expand-dims': 'np-expand-dims',
  'np-squeeze': 'np-squeeze',
  'numlib-squeeze': 'np-squeeze',
  'np-concatenate': 'np-concatenate',
  'numlib-concatenate': 'np-concatenate',
  'np-stack': 'np-stack',
  'numlib-stack': 'np-stack',
  'np-vstack': 'np-vstack',
  'numlib-vstack': 'np-vstack',
  'np-hstack': 'np-hstack',
  'numlib-hstack': 'np-hstack',
  'np-flip': 'np-flip',
  'numlib-flip': 'np-flip',
  'np-roll': 'np-roll',
  'numlib-roll': 'np-roll',
  'np-repeat': 'np-repeat',
  'numlib-repeat': 'np-repeat',
  'np-tile': 'np-tile',
  'numlib-tile': 'np-tile',
  'np-delete': 'np-delete',
  'numlib-delete': 'np-delete',
  'np-item': 'np-item',
  'numlib-item': 'np-item',
  'np-slice': 'np-slice',
  'numlib-slice': 'np-slice',
  'np-setitem': 'np-setitem',
  'numlib-setitem': 'np-setitem',
  'np-take': 'np-take',
  'numlib-take': 'np-take',
  'np-mask': 'np-mask',
  'numlib-mask': 'np-mask',
  'np-where': 'np-where',
  'numlib-where': 'np-where',
  'np-argwhere': 'np-argwhere',
  'numlib-argwhere': 'np-argwhere',
  'np-abs': 'np-abs',
  'numlib-abs': 'np-abs',
  'np-sqrt': 'np-sqrt',
  'numlib-sqrt': 'np-sqrt',
  'np-cbrt': 'np-cbrt',
  'numlib-cbrt': 'np-cbrt',
  'np-square': 'np-square',
  'numlib-square': 'np-square',
  'np-exp': 'np-exp',
  'numlib-exp': 'np-exp',
  'np-expm1': 'np-expm1',
  'numlib-expm1': 'np-expm1',
  'np-log': 'np-log',
  'numlib-log': 'np-log',
  'np-log2': 'np-log2',
  'numlib-log2': 'np-log2',
  'np-log10': 'np-log10',
  'numlib-log10': 'np-log10',
  'np-log1p': 'np-log1p',
  'numlib-log1p': 'np-log1p',
  'np-sin': 'np-sin',
  'numlib-sin': 'np-sin',
  'np-cos': 'np-cos',
  'numlib-cos': 'np-cos',
  'np-tan': 'np-tan',
  'numlib-tan': 'np-tan',
  'np-arcsin': 'np-arcsin',
  'numlib-arcsin': 'np-arcsin',
  'np-arccos': 'np-arccos',
  'numlib-arccos': 'np-arccos',
  'np-arctan': 'np-arctan',
  'numlib-arctan': 'np-arctan',
  'np-sinh': 'np-sinh',
  'numlib-sinh': 'np-sinh',
  'np-cosh': 'np-cosh',
  'numlib-cosh': 'np-cosh',
  'np-tanh': 'np-tanh',
  'numlib-tanh': 'np-tanh',
  'np-floor': 'np-floor',
  'numlib-floor': 'np-floor',
  'np-ceil': 'np-ceil',
  'numlib-ceil': 'np-ceil',
  'np-trunc': 'np-trunc',
  'numlib-trunc': 'np-trunc',
  'np-sign': 'np-sign',
  'numlib-sign': 'np-sign',
  'np-negative': 'np-negative',
  'numlib-negative': 'np-negative',
  'np-reciprocal': 'np-reciprocal',
  'numlib-reciprocal': 'np-reciprocal',
  'np-radians': 'np-radians',
  'numlib-radians': 'np-radians',
  'np-degrees': 'np-degrees',
  'numlib-degrees': 'np-degrees',
  'np-isnan': 'np-isnan',
  'numlib-isnan': 'np-isnan',
  'np-isinf': 'np-isinf',
  'numlib-isinf': 'np-isinf',
  'np-isfinite': 'np-isfinite',
  'numlib-isfinite': 'np-isfinite',
  'np-logical-not': 'np-logical-not',
  'numlib-logical-not': 'np-logical-not',
  'np-round': 'np-round',
  'numlib-round': 'np-round',
  'np-clip': 'np-clip',
  'numlib-clip': 'np-clip',
  'np-nan-to-num': 'np-nan-to-num',
  'numlib-nan-to-num': 'np-nan-to-num',
  'np-add': 'np-add',
  'numlib-add': 'np-add',
  'np-subtract': 'np-subtract',
  'numlib-subtract': 'np-subtract',
  'np-multiply': 'np-multiply',
  'numlib-multiply': 'np-multiply',
  'np-divide': 'np-divide',
  'numlib-divide': 'np-divide',
  'np-floor-divide': 'np-floor-divide',
  'numlib-floor-divide': 'np-floor-divide',
  'np-mod': 'np-mod',
  'numlib-mod': 'np-mod',
  'np-power': 'np-power',
  'numlib-power': 'np-power',
  'np-maximum': 'np-maximum',
  'numlib-maximum': 'np-maximum',
  'np-minimum': 'np-minimum',
  'numlib-minimum': 'np-minimum',
  'np-arctan2': 'np-arctan2',
  'numlib-arctan2': 'np-arctan2',
  'np-hypot': 'np-hypot',
  'numlib-hypot': 'np-hypot',
  'np-gcd': 'np-gcd',
  'numlib-gcd': 'np-gcd',
  'np-lcm': 'np-lcm',
  'numlib-lcm': 'np-lcm',
  'np-equal': 'np-equal',
  'numlib-equal': 'np-equal',
  'np-not-equal': 'np-not-equal',
  'numlib-not-equal': 'np-not-equal',
  'np-greater': 'np-greater',
  'numlib-greater': 'np-greater',
  'np-greater-equal': 'np-greater-equal',
  'numlib-greater-equal': 'np-greater-equal',
  'np-less': 'np-less',
  'numlib-less': 'np-less',
  'np-less-equal': 'np-less-equal',
  'numlib-less-equal': 'np-less-equal',
  'np-logical-and': 'np-logical-and',
  'numlib-logical-and': 'np-logical-and',
  'np-logical-or': 'np-logical-or',
  'numlib-logical-or': 'np-logical-or',
  'np-logical-xor': 'np-logical-xor',
  'numlib-logical-xor': 'np-logical-xor',
  'np-isclose': 'np-isclose',
  'numlib-isclose': 'np-isclose',
  'np-allclose': 'np-allclose',
  'numlib-allclose': 'np-allclose',
  'np-array-equal': 'np-array-equal',
  'numlib-array-equal': 'np-array-equal',
  'np-sum': 'np-sum',
  'numlib-sum': 'np-sum',
  'np-prod': 'np-prod',
  'numlib-prod': 'np-prod',
  'np-mean': 'np-mean',
  'numlib-mean': 'np-mean',
  'np-median': 'np-median',
  'numlib-median': 'np-median',
  'np-std': 'np-std',
  'numlib-std': 'np-std',
  'np-var': 'np-var',
  'numlib-var': 'np-var',
  'np-min': 'np-min',
  'numlib-min': 'np-min',
  'np-max': 'np-max',
  'numlib-max': 'np-max',
  'np-ptp': 'np-ptp',
  'numlib-ptp': 'np-ptp',
  'np-argmin': 'np-argmin',
  'numlib-argmin': 'np-argmin',
  'np-argmax': 'np-argmax',
  'numlib-argmax': 'np-argmax',
  'np-count-nonzero': 'np-count-nonzero',
  'numlib-count-nonzero': 'np-count-nonzero',
  'np-nansum': 'np-nansum',
  'numlib-nansum': 'np-nansum',
  'np-nanmean': 'np-nanmean',
  'numlib-nanmean': 'np-nanmean',
  'np-nanmin': 'np-nanmin',
  'numlib-nanmin': 'np-nanmin',
  'np-nanmax': 'np-nanmax',
  'numlib-nanmax': 'np-nanmax',
  'np-any': 'np-any',
  'numlib-any': 'np-any',
  'np-all': 'np-all',
  'numlib-all': 'np-all',
  'np-percentile': 'np-percentile',
  'numlib-percentile': 'np-percentile',
  'np-quantile': 'np-quantile',
  'numlib-quantile': 'np-quantile',
  'np-average': 'np-average',
  'numlib-average': 'np-average',
  'np-cumsum': 'np-cumsum',
  'numlib-cumsum': 'np-cumsum',
  'np-cumprod': 'np-cumprod',
  'numlib-cumprod': 'np-cumprod',
  'np-diff': 'np-diff',
  'numlib-diff': 'np-diff',
  'np-cov': 'np-cov',
  'numlib-cov': 'np-cov',
  'np-corrcoef': 'np-corrcoef',
  'numlib-corrcoef': 'np-corrcoef',
  'np-sort': 'np-sort',
  'numlib-sort': 'np-sort',
  'np-argsort': 'np-argsort',
  'numlib-argsort': 'np-argsort',
  'np-unique': 'np-unique',
  'numlib-unique': 'np-unique',
  'np-unique-counts': 'np-unique-counts',
  'numlib-unique-counts': 'np-unique-counts',
  'np-searchsorted': 'np-searchsorted',
  'numlib-searchsorted': 'np-searchsorted',
  'np-isin': 'np-isin',
  'numlib-isin': 'np-isin',
  'np-union1d': 'np-union1d',
  'numlib-union1d': 'np-union1d',
  'np-intersect1d': 'np-intersect1d',
  'numlib-intersect1d': 'np-intersect1d',
  'np-setdiff1d': 'np-setdiff1d',
  'numlib-setdiff1d': 'np-setdiff1d',
  'np-bincount': 'np-bincount',
  'numlib-bincount': 'np-bincount',
  'np-histogram': 'np-histogram',
  'numlib-histogram': 'np-histogram',
  'np-dot': 'np-dot',
  'numlib-dot': 'np-dot',
  'np-matmul': 'np-matmul',
  'numlib-matmul': 'np-matmul',
  'np-inner': 'np-inner',
  'numlib-inner': 'np-inner',
  'np-outer': 'np-outer',
  'numlib-outer': 'np-outer',
  'np-cross': 'np-cross',
  'numlib-cross': 'np-cross',
  'np-kron': 'np-kron',
  'numlib-kron': 'np-kron',
  'np-trace': 'np-trace',
  'numlib-trace': 'np-trace',
  'np-det': 'np-det',
  'numlib-det': 'np-det',
  'np-inv': 'np-inv',
  'numlib-inv': 'np-inv',
  'np-solve': 'np-solve',
  'numlib-solve': 'np-solve',
  'np-matrix-power': 'np-matrix-power',
  'numlib-matrix-power': 'np-matrix-power',
  'np-matrix-rank': 'np-matrix-rank',
  'numlib-matrix-rank': 'np-matrix-rank',
  'np-norm': 'np-norm',
  'numlib-norm': 'np-norm',
  'np-cholesky': 'np-cholesky',
  'numlib-cholesky': 'np-cholesky',
  'np-qr': 'np-qr',
  'numlib-qr': 'np-qr',
  'np-eigh': 'np-eigh',
  'numlib-eigh': 'np-eigh',
  'np-svd': 'np-svd',
  'numlib-svd': 'np-svd',
  'np-pinv': 'np-pinv',
  'numlib-pinv': 'np-pinv',
  'np-lstsq': 'np-lstsq',
  'numlib-lstsq': 'np-lstsq',
  'np-polyfit': 'np-polyfit',
  'numlib-polyfit': 'np-polyfit',
  'np-polyval': 'np-polyval',
  'numlib-polyval': 'np-polyval',
  'np-interp': 'np-interp',
  'numlib-interp': 'np-interp',
  'np-trapezoid': 'np-trapezoid',
  'numlib-trapezoid': 'np-trapezoid',
  'np-gradient': 'np-gradient',
  'numlib-gradient': 'np-gradient',
  'np-convolve': 'np-convolve',
  'numlib-convolve': 'np-convolve',
  'sql-lire': 'sql-read',
  'sql-read': 'sql-read',
  'sql': 'sql-query',
  'sql-requete': 'sql-query',
  'sql-query': 'sql-query',
  'sql-inserer': 'sql-insert',
  'sql-insert': 'sql-insert',
  'transaction': 'transaction',
  'begin-transaction': 'transaction',
  'fin-transaction': 'end-transaction',
  'end-transaction': 'end-transaction',
  'dernier-id': 'sql-last-id',
  'last-id': 'sql-last-id',
  'sql-dernier-id': 'sql-last-id',
  'matrice-identite': 'mx-identity',
  'matrix-identity': 'mx-identity',
  'matrice-nulle': 'mx-zeros',
  'matrix-zeros': 'mx-zeros',
  'matrice-diagonale': 'mx-diag',
  'matrix-diagonal': 'mx-diag',
  'matrice-dimensions': 'mx-size',
  'matrix-size': 'mx-size',
  'matrice-transposee': 'mx-transpose',
  'matrix-transpose': 'mx-transpose',
  'matrice-somme': 'mx-add',
  'matrix-add': 'mx-add',
  'matrice-difference': 'mx-sub',
  'matrix-subtract': 'mx-sub',
  'matrice-produit': 'mx-mul',
  'matrix-multiply': 'mx-mul',
  'matrice-echelle': 'mx-scale',
  'matrix-scale': 'mx-scale',
  'matrice-puissance': 'mx-pow',
  'matrix-power': 'mx-pow',
  'matrice-determinant': 'mx-det',
  'matrix-determinant': 'mx-det',
  'matrice-inverse': 'mx-inv',
  'matrix-inverse': 'mx-inv',
  'matrice-trace': 'mx-trace',
  'matrix-trace': 'mx-trace',
  'matrice-rang': 'mx-rank',
  'matrix-rank': 'mx-rank',
  'matrice-echelonnee': 'mx-rref',
  'matrix-rref': 'mx-rref',
  'matrice-resoudre': 'mx-solve',
  'matrix-solve': 'mx-solve',
  'matrice-ligne': 'mx-row',
  'matrix-row': 'mx-row',
  'matrice-colonne': 'mx-col',
  'matrix-column': 'mx-col',
  'matrice-element': 'mx-get',
  'matrix-get': 'mx-get',
  'matrice-definir-element': 'mx-set',
  'matrix-set': 'mx-set',
  'matrice-est': 'mx-is',
  'matrix-is': 'mx-is',
  'vecteur-somme': 'vec-add',
  'vector-add': 'vec-add',
  'vecteur-difference': 'vec-sub',
  'vector-subtract': 'vec-sub',
  'vecteur-echelle': 'vec-scale',
  'vector-scale': 'vec-scale',
  'vecteur-produit-scalaire': 'vec-dot',
  'vector-dot': 'vec-dot',
  'vecteur-produit-vectoriel': 'vec-cross',
  'vector-cross': 'vec-cross',
  'vecteur-norme': 'vec-norm',
  'vector-norm': 'vec-norm',
  'vecteur-normaliser': 'vec-normalize',
  'vector-normalize': 'vec-normalize',
  'vecteur-angle': 'vec-angle',
  'vector-angle': 'vec-angle',
  'vecteur-projection': 'vec-project',
  'vector-project': 'vec-project',
  'vecteur-distance': 'vec-distance',
  'vector-distance': 'vec-distance',
  'dire': 'aud-speak',
  'speak': 'aud-speak',
  'dire-arreter': 'aud-speak-stop',
  'speak-stop': 'aud-speak-stop',
  'dire-en-cours': 'aud-speaking',
  'speaking': 'aud-speaking',
  'voix-liste': 'aud-voices',
  'voice-list': 'aud-voices',
  'voix-choisir': 'aud-voice',
  'voice-set': 'aud-voice',
  'volume-son': 'aud-volume',
  'audio-volume': 'aud-volume',
  'note-jouer': 'aud-note',
  'note-play': 'aud-note',
  'melodie-jouer': 'aud-melody',
  'melody-play': 'aud-melody',
  'note-frequence': 'aud-frequency',
  'note-frequency': 'aud-frequency',
  'sons-arreter': 'aud-stop-all',
  'audio-stop-all': 'aud-stop-all',
  'son-jouer': 'aud-play',
  'sound-play': 'aud-play',
  'son-pause': 'aud-pause',
  'sound-pause': 'aud-pause',
  'son-reprendre': 'aud-resume',
  'sound-resume': 'aud-resume',
  'son-arreter': 'aud-stop',
  'sound-stop': 'aud-stop',
  'son-aller-a': 'aud-seek',
  'sound-seek': 'aud-seek',
  'son-position': 'aud-position',
  'sound-position': 'aud-position',
  'son-duree': 'aud-duration',
  'sound-duration': 'aud-duration',
  'son-boucle': 'aud-loop',
  'sound-loop': 'aud-loop',
  'son-etat': 'aud-state',
  'sound-state': 'aud-state',
  'api-creer': 'rest-create',
  'api-create': 'rest-create',
  'api-ressource': 'rest-resource',
  'api-resource': 'rest-resource',
  'api-route': 'rest-route',
  'api-add-route': 'rest-route',
  'api-serveur': 'rest-base',
  'api-base': 'rest-base',
  'api-donnees': 'rest-seed',
  'api-seed': 'rest-seed',
  'api-securiser': 'rest-secure',
  'api-secure': 'rest-secure',
  'api-cle': 'rest-key',
  'api-key': 'rest-key',
  'api-cors': 'rest-cors',
  'api-set-cors': 'rest-cors',
  'api-limite': 'rest-limit',
  'api-rate-limit': 'rest-limit',
  'api-appeler': 'rest-call',
  'api-call': 'rest-call',
  'api-statut': 'rest-status',
  'api-status': 'rest-status',
  'api-entete': 'rest-header',
  'api-header': 'rest-header',
  'api-routes': 'rest-routes',
  'api-list-routes': 'rest-routes',
  'api-openapi': 'rest-openapi',
  'api-export-openapi': 'rest-openapi',
  'api-exporter-serveur': 'rest-export-server',
  'api-export-server': 'rest-export-server',
  'api-exporter-spec': 'rest-export-spec',
  'api-export-spec': 'rest-export-spec',
  'api-importer-spec': 'rest-import-spec',
  'api-import-spec': 'rest-import-spec',
  'api-compter': 'rest-count',
  'api-count': 'rest-count',
  'api-vider': 'rest-clear',
  'api-clear': 'rest-clear',
  'dt-colonnes': 'dt-columns',
  'datatable-columns': 'dt-columns',
  'dt-remplir': 'dt-fill',
  'datatable-fill': 'dt-fill',
  'dt-importer-csv': 'dt-csv',
  'datatable-import-csv': 'dt-csv',
  'dt-ajouter': 'dt-add',
  'datatable-add': 'dt-add',
  'dt-ajouter-objet': 'dt-add-object',
  'datatable-add-object': 'dt-add-object',
  'dt-modifier': 'dt-set',
  'datatable-set': 'dt-set',
  'dt-supprimer': 'dt-remove',
  'datatable-remove': 'dt-remove',
  'dt-supprimer-selection': 'dt-remove-selected',
  'datatable-remove-selected': 'dt-remove-selected',
  'dt-vider': 'dt-clear',
  'datatable-clear': 'dt-clear',
  'dt-trier': 'dt-sort',
  'datatable-sort': 'dt-sort',
  'dt-tri-effacer': 'dt-sort-clear',
  'datatable-sort-clear': 'dt-sort-clear',
  'dt-chercher': 'dt-search',
  'datatable-search': 'dt-search',
  'dt-filtrer': 'dt-filter',
  'datatable-filter': 'dt-filter',
  'dt-filtres-effacer': 'dt-filter-clear',
  'datatable-filter-clear': 'dt-filter-clear',
  'dt-page': 'dt-page',
  'datatable-page': 'dt-page',
  'dt-page-info': 'dt-page-info',
  'datatable-page-info': 'dt-page-info',
  'dt-taille-page': 'dt-page-size',
  'datatable-page-size': 'dt-page-size',
  'dt-selectionner': 'dt-select',
  'datatable-select': 'dt-select',
  'dt-selection': 'dt-selection',
  'datatable-selection': 'dt-selection',
  'dt-selection-valeur': 'dt-selection-value',
  'datatable-selection-value': 'dt-selection-value',
  'dt-ligne': 'dt-row',
  'datatable-row': 'dt-row',
  'dt-valeur': 'dt-value',
  'datatable-value': 'dt-value',
  'dt-derniere-ligne': 'dt-last-id',
  'datatable-last-id': 'dt-last-id',
  'dt-compter': 'dt-count',
  'datatable-count': 'dt-count',
  'dt-calculer': 'dt-calc',
  'datatable-calc': 'dt-calc',
  'dt-exporter': 'dt-export',
  'datatable-export': 'dt-export',
  'dt-option': 'dt-option',
  'datatable-option': 'dt-option',
  'dt-chargement': 'dt-loading',
  'datatable-loading': 'dt-loading',
  'dt-pied': 'dt-footer',
  'datatable-footer': 'dt-footer',
  'dt-colonne-visible': 'dt-column-visible',
  'datatable-column-visible': 'dt-column-visible',
  'dt-largeur': 'dt-column-width',
  'datatable-column-width': 'dt-column-width',
  'dt-derniere-modification': 'dt-last-edit',
  'datatable-last-edit': 'dt-last-edit',
  'dp-style': 'dp-style',
  'datepicker-style': 'dp-style',
  'dp-mode': 'dp-mode',
  'datepicker-mode': 'dp-mode',
  'dp-option': 'dp-option',
  'datepicker-option': 'dp-option',
  'dp-limites': 'dp-limits',
  'datepicker-limits': 'dp-limits',
  'dp-jours-desactives': 'dp-weekdays-off',
  'datepicker-weekdays-off': 'dp-weekdays-off',
  'dp-dates-desactivees': 'dp-dates-off',
  'datepicker-dates-off': 'dp-dates-off',
  'dp-marquer': 'dp-mark',
  'datepicker-mark': 'dp-mark',
  'dp-marques-effacer': 'dp-marks-clear',
  'datepicker-marks-clear': 'dp-marks-clear',
  'dp-definir': 'dp-set',
  'datepicker-set': 'dp-set',
  'dp-effacer': 'dp-clear',
  'datepicker-clear': 'dp-clear',
  'dp-lire': 'dp-get',
  'datepicker-get': 'dp-get',
  'dp-plage': 'dp-range-set',
  'datepicker-range': 'dp-range-set',
  'dp-debut': 'dp-start',
  'datepicker-start': 'dp-start',
  'dp-fin': 'dp-end',
  'datepicker-end': 'dp-end',
  'dp-duree': 'dp-duration',
  'datepicker-duration': 'dp-duration',
  'dp-aujourdhui': 'dp-today',
  'datepicker-today': 'dp-today',
  'dp-deplacer': 'dp-shift',
  'datepicker-shift': 'dp-shift',
  'dp-afficher': 'dp-goto',
  'datepicker-goto': 'dp-goto',
  'dp-ouvrir': 'dp-open',
  'datepicker-open': 'dp-open',
  'dp-fermer': 'dp-close',
  'datepicker-close': 'dp-close',
  'dp-rempli': 'dp-filled',
  'datepicker-filled': 'dp-filled',
  'dp-jour-semaine': 'dp-weekday',
  'datepicker-weekday': 'dp-weekday',
  'dp-etat': 'dp-state',
  'datepicker-state': 'dp-state',
  'masquer-identifiant': 'security-mask',
  'mask-identifier': 'security-mask',
  'valider-email-strict': 'security-email',
  'validate-email-strict': 'security-email',
  'normaliser-telephone': 'security-phone',
  'normalize-phone': 'security-phone',
  'force-mot-de-passe': 'security-password',
  'password-strength': 'security-password',
  'generer-code': 'security-token',
  'generate-code': 'security-token',
  'anonymiser-texte': 'security-redact',
  'redact-text': 'security-redact',
  'valider-url': 'security-url',
  'validate-url': 'security-url',
  'extraire-domaine': 'security-domain',
  'extract-domain': 'security-domain',
  'generer-identifiant': 'security-uuid',
  'generate-uuid': 'security-uuid',
  'egalite-securisee': 'security-compare',
  'secure-equal': 'security-compare',
  'valider-latitude': 'geo-lat',
  'validate-latitude': 'geo-lat',
  'valider-longitude': 'geo-lon',
  'validate-longitude': 'geo-lon',
  'distance-haversine': 'geo-distance',
  'haversine-distance': 'geo-distance',
  'degres-en-radians': 'geo-deg-rad',
  'degrees-to-radians': 'geo-deg-rad',
  'radians-en-degres': 'geo-rad-deg',
  'radians-to-degrees': 'geo-rad-deg',
  'direction-cardinale': 'geo-direction',
  'cardinal-direction': 'geo-direction',
  'formater-coordonnees': 'geo-dms',
  'format-coordinates': 'geo-dms',
  'quadrant-coordonnees': 'geo-geohash',
  'coordinate-quadrant': 'geo-geohash',
  'aire-rectangle': 'geo-area',
  'rectangle-area': 'geo-area',
  'perimetre-rectangle': 'geo-perimeter',
  'rectangle-perimeter': 'geo-perimeter',
  'indice-masse-corporelle': 'health-bmi',
  'body-mass-index': 'health-bmi',
  'surface-corporelle': 'health-bsa',
  'body-surface-area': 'health-bsa',
  'temperature-fahrenheit': 'health-temp',
  'convert-celsius-fahrenheit': 'health-temp',
  'temperature-celsius': 'health-temp-c',
  'convert-fahrenheit-celsius': 'health-temp-c',
  'calculer-debit': 'health-dose',
  'calculate-flow-rate': 'health-dose',
  'convertir-mg-g': 'health-lab',
  'mg-to-g': 'health-lab',
  'convertir-g-mg': 'health-lab2',
  'g-to-mg': 'health-lab2',
  'dans-intervalle': 'health-range',
  'in-reference-range': 'health-range',
  'age-en-annees': 'health-age',
  'age-in-years': 'health-age',
  'pression-format': 'health-blood',
  'format-blood-pressure': 'health-blood',
  'calculer-tva': 'fin-vat',
  'calculate-vat': 'fin-vat',
  'prix-hors-taxe': 'fin-net',
  'price-before-tax': 'fin-net',
  'prix-ttc': 'fin-gross',
  'price-with-tax': 'fin-gross',
  'appliquer-remise': 'fin-discount',
  'apply-discount': 'fin-discount',
  'taux-marge': 'fin-margin',
  'margin-rate': 'fin-margin',
  'coefficient-multiplicateur': 'fin-markup',
  'markup-factor': 'fin-markup',
  'interet-simple': 'fin-interest',
  'simple-interest': 'fin-interest',
  'capitalise': 'fin-compound',
  'annual-compound': 'fin-compound',
  'mensualite-simple': 'fin-installment',
  'monthly-installment': 'fin-installment',
  'solde-debit-credit': 'fin-balance',
  'debit-credit-balance': 'fin-balance',
  'stat-mediane': 'sci-median',
  'stat-median': 'sci-median',
  'variance-population': 'sci-variance',
  'population-variance': 'sci-variance',
  'ecart-type-population': 'sci-std',
  'population-standard-deviation': 'sci-std',
  'etendue-statistique': 'sci-range',
  'statistical-range': 'sci-range',
  'score-z': 'sci-zscore',
  'z-score': 'sci-zscore',
  'interpolation-lineaire': 'sci-linear',
  'linear-interpolation': 'sci-linear',
  'sinus-degres': 'sci-sin',
  'sine-degrees': 'sci-sin',
  'cosinus-degres': 'sci-cos',
  'cosine-degrees': 'sci-cos',
  'logarithme-naturel': 'sci-log',
  'natural-log': 'sci-log',
  'exponentielle-naturelle': 'sci-exp',
  'natural-exponential': 'sci-exp',
  'encoder-parametre-url': 'net-query',
  'url-encode': 'net-query',
  'decoder-parametre-url': 'net-decode',
  'url-decode': 'net-decode',
  'encoder-base64-texte': 'net-base64',
  'base64-text-encode': 'net-base64',
  'decoder-base64-texte': 'net-base64d',
  'base64-text-decode': 'net-base64d',
  'extraire-parametre-url': 'net-query-param',
  'url-query-param': 'net-query-param',
  'extraire-hote-url': 'net-host',
  'url-host': 'net-host',
  'extraire-chemin-url': 'net-path',
  'url-path': 'net-path',
  'joindre-url': 'net-join',
  'join-url': 'net-join',
  'valider-json': 'net-json-valid',
  'validate-json': 'net-json-valid',
  'formater-json': 'net-json-pretty',
  'pretty-json': 'net-json-pretty',
  'document-compter-mots': 'doc-words',
  'document-word-count': 'doc-words',
  'document-compter-lignes': 'doc-lines',
  'document-line-count': 'doc-lines',
  'compter-phrases': 'doc-sentences',
  'sentence-count': 'doc-sentences',
  'creer-slug': 'doc-slug',
  'create-slug': 'doc-slug',
  'echapper-csv': 'doc-csv',
  'escape-csv': 'doc-csv',
  'echapper-markdown': 'doc-md',
  'escape-markdown': 'doc-md',
  'retirer-html': 'doc-html-strip',
  'strip-html': 'doc-html-strip',
  'normaliser-paragraphes': 'doc-paragraph',
  'normalize-paragraphs': 'doc-paragraph',
  'document-initiales': 'doc-initials',
  'document-initials': 'doc-initials',
  'temps-lecture': 'doc-reading',
  'reading-time': 'doc-reading',
  'generer-reference-produit': 'commerce-sku',
  'generate-sku': 'commerce-sku',
  'valider-ean13': 'commerce-barcode',
  'validate-ean13': 'commerce-barcode',
  'valider-quantite': 'commerce-qty',
  'validate-quantity': 'commerce-qty',
  'stock-apres-mouvement': 'commerce-stock',
  'stock-after-movement': 'commerce-stock',
  'total-commande': 'commerce-order',
  'order-total': 'commerce-order',
  'nombre-colis': 'commerce-pack',
  'package-count': 'commerce-pack',
  'poids-total': 'commerce-weight',
  'total-weight': 'commerce-weight',
  'volume-colis': 'commerce-volume',
  'package-volume': 'commerce-volume',
  'seuil-reapprovisionnement': 'commerce-reorder',
  'reorder-threshold': 'commerce-reorder',
  'benefice-brut': 'commerce-profit',
  'gross-profit': 'commerce-profit',
  'convertir-note': 'edu-grade',
  'convert-grade': 'edu-grade',
  'moyenne-notes': 'edu-average',
  'grade-average': 'edu-average',
  'mention-note': 'edu-mention',
  'grade-mention': 'edu-mention',
  'admis-ou-echec': 'edu-pass',
  'pass-or-fail': 'edu-pass',
  'rang-simple': 'edu-rank',
  'simple-rank': 'edu-rank',
  'progression-pedagogique': 'edu-percent',
  'learning-progress': 'edu-percent',
  'trimestre-date': 'edu-trimester',
  'date-trimester': 'edu-trimester',
  'semaine-annee': 'edu-week',
  'week-of-year': 'edu-week',
  'jours-entre-dates': 'edu-days',
  'days-between-dates': 'edu-days',
  'note-lettre': 'edu-letter',
  'letter-grade': 'edu-letter',
  'rendement-hectare': 'agri-yield',
  'yield-per-hectare': 'agri-yield',
  'densite-semis': 'agri-seed',
  'seeding-density': 'agri-seed',
  'taux-humidite': 'agri-moisture',
  'moisture-rate': 'agri-moisture',
  'pluie-millimetres': 'agri-rain',
  'rainfall-volume': 'agri-rain',
  'dose-engrais': 'agri-fertilizer',
  'fertilizer-dose': 'agri-fertilizer',
  'plants-par-rang': 'agri-spacing',
  'plants-per-row': 'agri-spacing',
  'classer-ph': 'agri-ph',
  'classify-ph': 'agri-ph',
  'co2-facteur-emission': 'agri-co2',
  'co2-emission-factor': 'agri-co2',
  'besoin-eau-plante': 'agri-water',
  'plant-water-need': 'agri-water',
  'taux-perte-recolte': 'agri-loss',
  'harvest-loss-rate': 'agri-loss',
};
const Map<String, String> _extraUsage = <String, String>{
  'cards': 'cartes "groupe" pour "\$i" de 1 a "\$total" [colonnes 4] [largeur 265] [hauteur 190] [espace 20] [x 40] [y 262] [max 200]  (puis le corps de la carte en retrait)',
  'cards-clear': 'cartes-supprimer "groupe"',
  'ui-component': 'composant "type" "nom" x y largeur hauteur ["texte"] [options] [clic commande …]',
  'ui-panel': 'panneau "nom" x y largeur hauteur [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-label': 'label "nom" x y largeur hauteur ["texte"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-button': 'bouton "nom" x y largeur hauteur ["texte"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-field': 'champ "nom" x y largeur hauteur ["texte"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-checkbox': 'case-a-cocher "nom" x y largeur hauteur ["texte"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-switch': 'interrupteur "nom" x y largeur hauteur ["texte"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-dropdown': 'liste-deroulante "nom" x y largeur hauteur ["texte"] [options "a,b,c"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-slider': 'curseur "nom" x y largeur hauteur ["texte"] [fond "#fff"] [couleur "#000"] [bord "#ccc"] [epaisseur 1] [rayon 12] [taille 14] [gras] [alignement centre] [visible non] [clic commande …]',
  'ui-remove': 'composant-supprimer "nom"',
  'xl-sheet-activate': 'feuille-activer "Feuille"',
  'xl-sheet-visibility': 'feuille-visibilite "Feuille" visible|masquee|tres-masquee',
  'xl-sheet-print': 'feuille-imprimer',
  'xl-sheet-export-pdf': 'feuille-exporter-pdf "Fichier.pdf"',
  'xl-cell-write': 'cellule-ecrire "Réf" valeur',
  'xl-cell-read': 'cellule-lire "Réf" "Résultat"',
  'xl-cell-clear': 'cellule-vider "Plage"',
  'xl-cell-select': 'cellule-selectionner "Réf"',
  'xl-cell-offset': 'cellule-decaler "Réf" lignes colonnes "Résultat"',
  'xl-table-count': 'table-compter "Table" "Colonne" "Résultat"',
  'xl-table-max': 'table-maximum "Table" "Colonne" "Résultat"',
  'xl-table-min': 'table-minimum "Table" "Colonne" "Résultat"',
  'xl-table-sum': 'table-somme "Table" "Colonne" "Résultat"',
  'xl-table-average': 'table-moyenne "Table" "Colonne" "Résultat"',
  'xl-table-row-add': 'table-ligne-ajouter "Table" "Résultat"',
  'xl-table-cell-write': 'table-cellule-ecrire "Table" "Ligne" colonne valeur',
  'xl-table-find': 'table-chercher "Table" "Colonne" valeur "Résultat"',
  'xl-row-delete': 'ligne-supprimer "Réf"',
  'xl-record-next': 'enregistrement-prochaine-ligne "Feuille" "Résultat"',
  'xl-record-count': 'enregistrement-compter "Feuille" "Résultat"',
  'xl-record-find': 'enregistrement-chercher "Feuille" "Résultat" "Colonne" valeur ["Colonne2" valeur2 …]',
  'xl-record-add': 'enregistrement-ajouter "Feuille" "Résultat" "Colonne" valeur ["Colonne2" valeur2 …]',
  'xl-record-add-unique': 'enregistrement-ajouter-unique "Feuille" "Résultat" "ColonneUnique" valeur ["Colonne2" valeur2 …]',
  'xl-record-update': 'enregistrement-modifier "Feuille" ligne "Colonne" valeur ["Colonne2" valeur2 …]',
  'xl-record-delete': 'enregistrement-supprimer "Feuille" ligne',
  'xl-table-sort': 'table-trier "Table" "Colonne" croissant|decroissant',
  'xl-table-filter': 'table-filtrer "Table" colonne valeur',
  'xl-table-filter-clear': 'table-filtre-effacer "Table"',
  'xl-workbook-save': 'classeur-enregistrer',
  'xl-workbook-path': 'classeur-chemin "Résultat"',
  'xl-app-quit': 'application-quitter',
  'xl-app-visible': 'application-visible vrai|faux',
  'xl-app-option': 'application-option "barre-formule|barre-etat|ruban|onglets" vrai|faux',
  'xl-interface-close': 'interface-fermer',
  'toggle-sidebar': 'basculer-barre-laterale',
  'theme': 'theme "clair|sombre|auto|basculer"',
  'theme-actuel': 'theme-actuel "Cible"',
  'letter-style': 'style-lettres "Composant" "positions" propriété "valeur"',
  'text-image': 'image-texte "Composant" propriété "valeur"',
  'theme-config': 'theme-bouton "Bouton" propriété "valeur"',
  'upper': 'majuscules "Cible"',
  'lower': 'minuscules "Cible"',
  'capitalize': 'capitaliser "Cible"',
  'trim': 'nettoyer "Cible"',
  'length': 'longueur "Source" "Résultat"',
  'replace': 'remplacer "Cible" "ancien" "nouveau"',
  'concat': 'concatener "Résultat" "A" "B" …',
  'substring': 'sous-texte "Source" début [longueur] "Résultat"',
  'truncate': 'tronquer "Cible" nombre ["…"]',
  'padstart': 'remplir-gauche "Cible" largeur ["0"]',
  'reverse': 'inverser "Cible"',
  'contains': 'contient "Source" "texte" "Résultat"',
  'startswith': 'commence-par "Source" "texte" "Résultat"',
  'endswith': 'finit-par "Source" "texte" "Résultat"',
  'indexof': 'position-de "Source" "texte" "Résultat"',
  'part': 'partie "Source" "séparateur" n "Résultat"',
  'countof': 'compter-texte "Source" "texte" "Résultat"',
  'round': 'arrondir "Cible" [décimales]',
  'floor': 'plancher "Cible"',
  'ceil': 'plafond "Cible"',
  'abs': 'absolu "Cible"',
  'sqrt': 'racine "Cible"',
  'power': 'puissance "Cible" exposant',
  'modulo': 'modulo "Cible" diviseur',
  'min': 'minimum "Résultat" "A" "B" …',
  'max': 'maximum "Résultat" "A" "B" …',
  'sum': 'somme "Résultat" "A" "B" …',
  'average': 'moyenne "Résultat" "A" "B" …',
  'product': 'produit "Résultat" "A" "B" …',
  'percent': 'pourcentage "Résultat" "Partie" "Total" [décimales]',
  'percentof': 'pourcent-de "Résultat" "Valeur" taux',
  'clamp': 'borner "Cible" minimum maximum',
  'random': 'aleatoire "Résultat" [minimum maximum]',
  'thousands': 'separer-milliers "Cible" [" "]',
  'currency': 'monnaie "Cible" "EUR" ["fr-FR"]',
  'toint': 'entier "Cible"',
  'gcdextra': 'pgcd-multiple "Résultat" "A" "B"',
  'factorial': 'factorielle "Cible"',
  'tofixed': 'formater-nombre "Cible" décimales',
  'copy': 'copier "Source" "Cible"',
  'swap': 'echanger "A" "B"',
  'default': 'par-defaut "Cible" "valeur"',
  'isempty': 'est-vide "Source" "Résultat"',
  'isnumber': 'est-nombre "Source" "Résultat"',
  'choose': 'choisir "Résultat" "Gauche" > "Droite" "si vrai" "si faux"',
  'unless': 'sauf-si "Cible" = "x" alors commande …',
  'repeat': 'repeter 3 [fois] commande …',
  'while': 'pendant-que "Cible" < "Valeur" alors commande …',
  'foreach': 'pour-chaque "\$element" dans "pomme,poire" alors commande …',
  'assert': 'verifier "Cible" >= 0 ["message d\'erreur"]',
  'wait': 'attendre 500 [ms|s]',
  'log': 'journal "texte"',
  'now': 'maintenant "Résultat" ["JJ/MM/AAAA HH:mm"]',
  'today': 'aujourdhui "Résultat"',
  'time': 'heure "Résultat"',
  'adddays': 'ajouter-jours "Date" n',
  'addmonths': 'ajouter-mois "Date" n',
  'diffdays': 'ecart-jours "Début" "Fin" "Résultat"',
  'weekday': 'jour-semaine "Date" "Résultat" [en]',
  'formatdate': 'formater-date "Cible" "JJ/MM/AAAA"',
  'age': 'age "Naissance" "Résultat"',
  'timestamp': 'horodatage "Résultat"',
  'listadd': 'liste-ajouter "Liste" "élément"',
  'listremove': 'liste-retirer "Liste" "élément"',
  'listcount': 'liste-taille "Liste" "Résultat"',
  'listget': 'liste-element "Liste" n "Résultat"',
  'listsort': 'liste-trier "Liste" [decroissant]',
  'listunique': 'liste-unique "Liste"',
  'listreverse': 'liste-inverser "Liste"',
  'listjoin': 'liste-joindre "Liste" "séparateur" "Résultat"',
  'listcontains': 'liste-contient "Liste" "élément" "Résultat"',
  'listsum': 'liste-somme "Liste" "Résultat"',
  'listmax': 'liste-max "Liste" "Résultat"',
  'listmin': 'liste-min "Liste" "Résultat"',
  'listshuffle': 'liste-melanger "Liste"',
  'isemail': 'est-email "Source" "Résultat"',
  'isurl': 'est-url "Source" "Résultat"',
  'isdate': 'est-date "Source" "Résultat"',
  'matches': 'correspond "Source" "motif" "Résultat"',
  'isbetween': 'est-entre "Source" minimum maximum "Résultat"',
  'required': 'obligatoire "Champ1" "Champ2" …',
  'base64enc': 'encoder-base64 "Cible"',
  'base64dec': 'decoder-base64 "Cible"',
  'urlenc': 'encoder-url "Cible"',
  'urldec': 'decoder-url "Cible"',
  'uuid': 'identifiant "Résultat"',
  'hash': 'empreinte "Source" "Résultat"',
  'convert': 'convertir "Valeur" "km" "mi" "Résultat"',
  'io-input': 'entree "Question" "Résultat" [texte|entier|nombre|date] ["défaut"]',
  'io-input-int': 'entree-entier "Question" "Résultat" ["défaut"]',
  'io-input-number': 'entree-nombre "Question" "Résultat" ["défaut"]',
  'io-input-date': 'entree-date "Question" "Résultat" ["défaut"]',
  'io-input-yesno': 'entree-oui-non "Question" "Résultat"',
  'io-input-choice': 'entree-choix "Question" "Résultat" "a|b|c"',
  'io-output': 'sortie "Texte"',
  'io-output-error': 'sortie-erreur "Texte"',
  'io-output-success': 'sortie-succes "Texte"',
  'io-output-append': 'sortie-ajouter "Cible" "Texte"',
  'io-output-clear': 'sortie-effacer "Cible"',
  'io-output-format': 'sortie-formater "Modèle %1 %2" "Résultat" valeur1 valeur2…',
  'naviguer-vers': 'naviguer-vers "Route" [parametres]',
  'fermer': 'fermer ["Interface"]',
  'redimensionner': 'redimensionner ["Interface"] largeur hauteur',
  'geometrie': 'geometrie ["Interface"] largeur hauteur [x y]',
  'plein-ecran': 'plein-ecran ["Interface"] [vrai|faux|basculer]',
  'defilement': 'defilement ["Interface"] [vrai|faux|basculer] [vertical|horizontal|les-deux]',
  'defiler': 'defiler ["Interface"] haut|bas|gauche|droite|debut|fin | position y [x] | relatif dy [dx] | vers "Composant"',
  'naviguer-retour': 'naviguer-retour',
  'parametre-route': 'parametre-route "Nom" "Résultat"',
  'dialogue-ouvrir': 'dialogue-ouvrir "Titre" "Contenu"',
  'dialogue-fermer': 'dialogue-fermer',
  'menu-contextuel': 'menu-contextuel "Cible" "Options"',
  'onglet-activer': 'onglet-activer "Onglet"',
  'tableau-ligne-selectionner': 'tableau-ligne-selectionner "Tableau" "Index"',
  'tableau-colonne-trier': 'tableau-colonne-trier "Tableau" "Colonne"',
  'tableau-filtrer': 'tableau-filtrer "Tableau" "Colonne" "Valeur"',
  'grille-donnees': 'grille-donnees "Cible" "JSON"',
  'graphique-afficher': 'graphique-afficher "Cible" barres|courbes "JSON"',
  'carte-afficher': 'carte-afficher "Cible" "JSON"',
  'kanban': 'kanban "Cible" "JSON"',
  'calendrier-afficher': 'calendrier-afficher "Cible" "JSON"',
  'drag-drop': 'drag-drop "Source" "Destination"',
  'tooltip': 'tooltip "Cible" "Texte"',
  'toast': 'toast "Message" [type]',
  'etat-chargement': 'etat-chargement "Cible" vrai|faux',
  'skeleton': 'skeleton "Cible" vrai|faux',
  'pagination': 'pagination "Cible" "Page" "Taille"',
  'accessibilite-verifier': 'accessibilite-verifier "Cible"',
  'contraste-verifier': 'contraste-verifier "Cible"',
  'theme-changer': 'theme-changer clair|sombre|systeme',
  'responsive-verifier': 'responsive-verifier "Cible"',
  'enable': 'activer "Cible"',
  'disable': 'desactiver "Cible"',
  'focus': 'focaliser "Cible"',
  'check': 'cocher "Case"',
  'uncheck': 'decocher "Case"',
  'color': 'couleur "Cible" "#ff0000" [fond]',
  'animate': 'animer "Cible" secousse|secousse-verticale|pulsation|fondu|fondu-entree|rebond|rotation|zoom|glisser-gauche|glisser-droite|glisser-haut|glisser-bas',
  'clipboardcopy': 'copier-presse-papiers "Source"',
  'battery-level': 'niveau-batterie "\$niveau"',
  'battery-state': 'etat-batterie "\$etat"',
  'download': 'telecharger "nom.txt" "Source"',
  'authorize-external-folder': 'ouvrir-dossier-autorise "\$chemin"',
  'read-url': 'lire-url-texte "https://exemple.org/rapport.txt" "\$contenu"',
  'workspace-read': 'disque-lire "chemin/relatif.txt" "\$resultat"',
  'workspace-write': 'disque-ecrire "chemin/relatif.txt" "contenu"',
  'workspace-list': 'disque-lister "dossier" "\$resultat"',
  'workspace-mkdir': 'disque-dossier-creer "dossier/sous-dossier"',
  'workspace-rmdir': 'disque-dossier-supprimer "dossier/sous-dossier"',
  'virtual-delete-folder': 'dossier-supprimer-virtuel "Dossier"',
  'canvas-clear': 'canevas-effacer "Canevas" ["#ffffff"]',
  'canvas-rect': 'canevas-rect "Canevas" x y largeur hauteur "#535353" [contour [épaisseur]]',
  'canvas-line': 'canevas-ligne "Canevas" x1 y1 x2 y2 "#535353" [épaisseur]',
  'canvas-circle': 'canevas-cercle "Canevas" x y rayon "#535353" [contour [épaisseur]]',
  'canvas-text': 'canevas-texte "Canevas" x y "Texte" [taille] ["#535353"] [gauche|centre|droite]',
  'canvas-sprite': 'canevas-sprite "Canevas" x y "..##/.####/..##." [échelle] ["#535353"]',
  'canvas-present': 'canevas-afficher "Canevas"',
  'solitaire-new': 'solitaire-new "Canevas" [1|3]',
  'solitaire-draw': 'solitaire-draw "Canevas"',
  'solitaire-move': 'solitaire-move "Canevas" source index offset destination index',
  'solitaire-undo': 'solitaire-undo "Canevas"',
  'solitaire-render': 'solitaire-render "Canevas"',
  'solitaire-tap': 'solitaire-tap "Canevas" x y',
  'print': 'imprimer',
  'beep': 'bip [fréquence] [durée_ms]',
  'confirm': 'confirmer "Question ?" "Résultat"',
  'ask': 'demander "Question" "Résultat" ["valeur par défaut"]',
  'forget': 'oublier "clé"',
  'padend': 'remplir-droite "Cible" largeur ["0"]',
  'center': 'centrer-texte "Cible" largeur [" "]',
  'strrepeat': 'repeter-texte "Cible" n',
  'sentence': 'phrase "Cible"',
  'swapcase': 'inverser-casse "Cible"',
  'trimstart': 'nettoyer-debut "Cible"',
  'trimend': 'nettoyer-fin "Cible"',
  'nospaces': 'retirer-espaces "Cible"',
  'removeaccents': 'sans-accents "Cible"',
  'slugify': 'slug "Cible"',
  'wordcount': 'compter-mots "Source" "Résultat"',
  'linecount': 'compter-lignes "Source" "Résultat"',
  'lastindexof': 'derniere-position "Source" "texte" "Résultat"',
  'before': 'avant-texte "Source" "séparateur" "Résultat"',
  'after': 'apres-texte "Source" "séparateur" "Résultat"',
  'between': 'entre-textes "Source" "début" "fin" "Résultat"',
  'removetext': 'supprimer-texte "Cible" "motif"',
  'insertat': 'inserer-texte "Cible" position "texte"',
  'charat': 'caractere-de "Source" n "Résultat"',
  'charcode': 'code-caractere "Source" "Résultat"',
  'fromcharcode': 'caractere-code "Résultat" code',
  'initials': 'initiales "Source" "Résultat"',
  'sign': 'signe-nombre "Cible"',
  'cbrt': 'racine-cubique "Cible"',
  'exp': 'exponentielle "Cible"',
  'ln': 'logarithme-neperien "Cible"',
  'log10': 'logarithme "Cible"',
  'sin': 'sinus "Cible"',
  'cos': 'cosinus "Cible"',
  'tan': 'tangente "Cible"',
  'hypot': 'hypotenuse "Résultat" "A" "B"',
  'lcm': 'ppcm "Résultat" "A" "B" …',
  'fibonacci': 'fibonacci "Résultat" n',
  'median': 'mediane "Résultat" "A" "B" …',
  'stddev': 'ecart-type "Résultat" "A" "B" …',
  'variance': 'variance "Résultat" "A" "B" …',
  'roundto': 'arrondir-a "Cible" pas',
  'lerp': 'interpoler "Résultat" "A" "B" t',
  'pctchange': 'variation "Résultat" "Ancien" "Nouveau" [décimales]',
  'discount': 'remise "Résultat" "Prix" pourcentage',
  'addtax': 'ajouter-taxe "Résultat" "HT" taux',
  'removetax': 'retirer-taxe "Résultat" "TTC" taux',
  'compound': 'interets-composes "Résultat" "Capital" taux annees [periodes]',
  'payment': 'mensualite "Résultat" "Capital" taux_annuel mois',
  'changebase': 'changer-base "Résultat" "Valeur" base_source base_cible',
  'toroman': 'en-romain "Résultat" n',
  'trunc': 'tronquer-nombre "Cible" [décimales]',
  'roundup': 'arrondir-superieur "Cible" [décimales]',
  'rounddown': 'arrondir-inferieur "Cible" [décimales]',
  'isint': 'entier-valide "Résultat" "Valeur"',
  'isevenextra': 'est-pair-nombre "Résultat" "Valeur"',
  'isoddextra': 'est-impair-nombre "Résultat" "Valeur"',
  'isprimeextra': 'est-premier-nombre "Résultat" "Valeur"',
  'gcd': 'pgcd "Résultat" "A" "B" …',
  'factorialextra': 'factorielle-avancee "Résultat" n',
  'combination': 'combinaison "Résultat" n k',
  'permutation': 'arrangements "Résultat" n k',
  'randomint': 'aleatoire-intervalle "Résultat" minimum maximum',
  'randomfloat': 'aleatoire-reel "Résultat" minimum maximum',
  'clampmin': 'minimum-borne "Cible" minimum',
  'clampmax': 'maximum-borne "Cible" maximum',
  'maprange': 'changer-echelle "Résultat" valeur min1 max1 min2 max2',
  'deg2rad': 'degres-en-radians-nombre "Cible"',
  'rad2deg': 'radians-en-degres-nombre "Cible"',
  'asin': 'arcsinus "Cible"',
  'acos': 'arccosinus "Cible"',
  'atan': 'arctangente "Cible"',
  'sinh': 'sinus-hyperbolique "Cible"',
  'cosh': 'cosinus-hyperbolique "Cible"',
  'tanh': 'tangente-hyperbolique "Cible"',
  'log2': 'logarithme-binaire "Cible"',
  'logbase': 'logarithme-base "Résultat" valeur base',
  'expm1': 'exponentielle-moins-un "Cible"',
  'log1p': 'logarithme-plus-un "Cible"',
  'hypot3': 'distance-3d "Résultat" x y z',
  'distance': 'distance-nombres "Résultat" A B',
  'meanweighted': 'moyenne-ponderee "Résultat" valeur poids valeur poids …',
  'percentile': 'percentile "Résultat" taux "A" "B" …',
  'quartile': 'quartile "Résultat" rang "A" "B" …',
  'range': 'etendue "Résultat" "A" "B" …',
  'countnumbers': 'compter-nombres "Résultat" "A" "B" …',
  'sumif': 'somme-si "Résultat" seuil "A" "B" …',
  'countif': 'compter-si "Résultat" seuil "A" "B" …',
  'productif': 'produit-si "Résultat" seuil "A" "B" …',
  'sumsquares': 'somme-carres "Résultat" "A" "B" …',
  'sumsqdiff': 'somme-carres-ecarts "Résultat" "A" "B" …',
  'geomean': 'moyenne-geometrique "Résultat" "A" "B" …',
  'harmonicmean': 'moyenne-harmonique "Résultat" "A" "B" …',
  'variance_sample': 'variance-echantillon "Résultat" "A" "B" …',
  'stddevsample': 'ecart-type-echantillon "Résultat" "A" "B" …',
  'covariance': 'covariance "Résultat" "A1" "A2" … "B1" "B2" …',
  'correlation': 'correlation "Résultat" "A1" "A2" … "B1" "B2" …',
  'normalpdf': 'loi-normale-densite "Résultat" x moyenne ecart-type',
  'normalcdf': 'loi-normale-cdf "Résultat" x moyenne ecart-type',
  'degrees': 'partie-entiere "Cible"',
  'frac': 'partie-decimale "Cible"',
  'listindex': 'liste-position "Liste" "élément" "Résultat"',
  'listinsert': 'liste-inserer "Liste" n "élément"',
  'listset': 'liste-modifier "Liste" n "élément"',
  'listremoveat': 'liste-retirer-position "Liste" n',
  'listfirst': 'liste-premier "Liste" "Résultat"',
  'listlast': 'liste-dernier "Liste" "Résultat"',
  'listslice': 'liste-extraire "Liste" début nombre',
  'listtake': 'liste-prendre "Liste" n',
  'listskip': 'liste-sauter "Liste" n',
  'listavg': 'liste-moyenne "Liste" "Résultat"',
  'listkeep': 'liste-garder "Liste" "texte"',
  'listdrop': 'liste-ecarter "Liste" "texte"',
  'listmerge': 'liste-fusionner "Liste" "Autre"',
  'listcommon': 'liste-commun "Liste" "Autre"',
  'listdiff': 'liste-difference "Liste" "Autre"',
  'listcountof': 'liste-compter "Liste" "élément" "Résultat"',
  'addyears': 'ajouter-annees "Date" n',
  'startofmonth': 'debut-mois "Date"',
  'endofmonth': 'fin-mois "Date"',
  'startofweek': 'debut-semaine "Date"',
  'daysinmonth': 'jours-dans-mois "Date" "Résultat"',
  'weeknumber': 'numero-semaine "Date" "Résultat"',
  'dayofyear': 'jour-annee "Date" "Résultat"',
  'quarter': 'trimestre "Date" "Résultat"',
  'monthname': 'nom-mois "Date" "Résultat" [en]',
  'diffmonths': 'ecart-mois "Début" "Fin" "Résultat"',
  'addbusinessdays': 'ajouter-jours-ouvres "Date" n',
  'nextweekday': 'prochain-jour "Date" "lundi"',
  'isinteger': 'est-entier "Source" "Résultat"',
  'iseven': 'est-pair "Source" "Résultat"',
  'isodd': 'est-impair "Source" "Résultat"',
  'isprime': 'est-premier "Source" "Résultat"',
  'isalpha': 'est-alphabetique "Source" "Résultat"',
  'isphone': 'est-telephone "Source" "Résultat"',
  'isip': 'est-ip "Source" "Résultat"',
  'ishexcolor': 'est-couleur-hexa "Source" "Résultat"',
  'isleap': 'est-bissextile "Source" "Résultat"',
  'isweekend': 'est-week-end "Date" "Résultat"',
  'rgb2hex': 'rgb-en-hexa "Résultat" rouge vert bleu',
  'hex2rgb': 'hexa-en-rgb "Source" "Résultat"',
  'lighten': 'eclaircir-couleur "Cible" pourcent',
  'darken': 'assombrir-couleur "Cible" pourcent',
  'mixcolors': 'melanger-couleurs "Résultat" "Couleur1" "Couleur2" [pourcent]',
  'contrasttext': 'couleur-lisible "Source" "Résultat"',
  'negate': 'inverser-booleen "Cible"',
  'coalesce': 'premier-non-vide "Résultat" "A" "B" …',
  'compare': 'comparer "A" "B" "Résultat"',
  'lookup': 'chercher-cle "Résultat" "Source" "a=1, b=2" ["défaut"]',
  'incrementmod': 'incrementer-modulo "Cible" pas modulo',
  'htmlenc': 'encoder-html "Cible"',
  'htmldec': 'decoder-html "Cible"',
  'rot13': 'rot13 "Cible"',
  'crc32': 'somme-controle "Source" "Résultat"',
  'caesar': 'cesar "Cible" decalage',
  'rnd-seed': 'graine-aleatoire ["valeur"]',
  'rnd-getstate': 'etat-aleatoire "Résultat"',
  'rnd-setstate': 'restaurer-etat-aleatoire "Etat"',
  'rnd-float': 'flottant-aleatoire "Résultat"',
  'rnd-bits': 'bits-aleatoires "Résultat" nombre-de-bits',
  'rnd-bytes': 'octets-aleatoires "Résultat" nombre-d-octets',
  'rnd-coin': 'pile-ou-face "Résultat"',
  'rnd-int': 'entier-aleatoire "Résultat" minimum maximum',
  'rnd-range': 'intervalle-aleatoire "Résultat" fin  |  "Résultat" début fin [pas]',
  'rnd-below': 'entier-sous "Résultat" borne',
  'rnd-binomial': 'binomiale-aleatoire "Résultat" [n] [p]',
  'rnd-bool': 'booleen-aleatoire "Résultat" [probabilité]',
  'rnd-uniform': 'reel-aleatoire "Résultat" a b',
  'rnd-triangular': 'triangulaire-aleatoire "Résultat" [minimum] [maximum] [mode]',
  'rnd-gauss': 'gauss-aleatoire "Résultat" [mu] [sigma]',
  'rnd-normal': 'normale-aleatoire "Résultat" [mu] [sigma]',
  'rnd-lognormal': 'lognormale-aleatoire "Résultat" mu sigma',
  'rnd-expo': 'exponentielle-aleatoire "Résultat" [lambda]',
  'rnd-gamma': 'gamma-aleatoire "Résultat" alpha beta',
  'rnd-beta': 'beta-aleatoire "Résultat" alpha beta',
  'rnd-pareto': 'pareto-aleatoire "Résultat" alpha',
  'rnd-weibull': 'weibull-aleatoire "Résultat" alpha beta',
  'rnd-vonmises': 'vonmises-aleatoire "Résultat" mu kappa',
  'rnd-choice': 'choix-aleatoire "Résultat" "a, b, c"',
  'rnd-choices': 'choix-multiples-aleatoires "Résultat" "a, b, c" k ["poids"]',
  'rnd-sample': 'echantillon-aleatoire "Résultat" "a, b, c" k',
  'rnd-shuffle': 'melanger-aleatoire "Liste"',
  'rnd-sample-range': 'echantillon-intervalle "Résultat" début fin k',
  'rnd-permutation': 'permutation-aleatoire "Résultat" n',
  'rnd-draw': 'tirer-element "Liste" "Résultat"',
  'rnd-shuffle-text': 'melanger-texte "Cible"',
  'rnd-int-list': 'liste-entiers-aleatoires "Résultat" n minimum maximum',
  'rnd-die': 'lancer-de "Résultat" [faces]',
  'rnd-dice': 'lancer-des "Résultat" "2d6+3"',
  'rnd-card': 'tirer-carte "Résultat"',
  'rnd-lottery': 'tirage-loto "Résultat" k maximum',
  'rnd-weighted': 'choix-pondere "Résultat" "a, b, c" "1, 2, 7"',
  'rnd-letters': 'lettres-aleatoires "Résultat" n [minuscules|majuscules|mixtes]',
  'rnd-digits': 'chiffres-aleatoires "Résultat" n',
  'rnd-string': 'chaine-aleatoire "Résultat" n ["alphabet"]',
  'rnd-hex': 'hexa-aleatoire "Résultat" n',
  'rnd-name': 'nom-aleatoire "Résultat"',
  'rnd-uuid': 'uuid-reproductible "Résultat"',
  'rnd-color': 'couleur-aleatoire "Résultat"',
  'rnd-ip': 'ip-aleatoire "Résultat"',
  'rnd-date': 'date-aleatoire "Résultat" "début" "fin"',
  'rnd-time': 'heure-aleatoire "Résultat" ["HH:mm" "HH:mm"]',
  'rnd-secure-int': 'entier-securise "Résultat" minimum maximum',
  'rnd-token': 'jeton-aleatoire "Résultat" [octets]',
  'rnd-password': 'mot-de-passe-aleatoire "Résultat" [longueur]',
  'pth-name': 'chemin-element "Résultat" "Chemin"',
  'pth-stem': 'chemin-radical "Résultat" "Chemin"',
  'pth-suffix': 'chemin-suffixe "Résultat" "Chemin"',
  'pth-suffixes': 'chemin-suffixes "Résultat" "Chemin"',
  'pth-parent': 'chemin-parent "Résultat" "Chemin"',
  'pth-parents': 'chemin-parents "Résultat" "Chemin"',
  'pth-parts': 'chemin-parties "Résultat" "Chemin"',
  'pth-drive': 'chemin-lecteur "Résultat" "Chemin"',
  'pth-root': 'chemin-racine "Résultat" "Chemin"',
  'pth-anchor': 'chemin-ancre "Résultat" "Chemin"',
  'pth-isabsolute': 'chemin-est-absolu "Résultat" "Chemin"',
  'pth-isreserved': 'chemin-est-reserve "Résultat" "Chemin"',
  'pth-asposix': 'chemin-en-posix "Résultat" "Chemin"',
  'pth-aswindows': 'chemin-en-windows "Résultat" "Chemin"',
  'pth-asuri': 'chemin-uri "Résultat" "Chemin"',
  'pth-depth': 'chemin-profondeur "Résultat" "Chemin"',
  'pth-part': 'chemin-partie "Résultat" "Chemin" position',
  'pth-joinpath': 'chemin-assembler "Résultat" "a" "b" ["c" …]',
  'pth-withname': 'chemin-avec-nom "Résultat" "Chemin" "nouveau.ext"',
  'pth-withstem': 'chemin-avec-radical "Résultat" "Chemin" "radical"',
  'pth-withsuffix': 'chemin-avec-suffixe "Résultat" "Chemin" ".ext"',
  'pth-relativeto': 'chemin-relatif-a "Résultat" "Chemin" "Base" [remonter]',
  'pth-isrelativeto': 'chemin-est-sous "Résultat" "Chemin" "Base"',
  'pth-match': 'chemin-correspond "Résultat" "Chemin" "*.txt"',
  'pth-fullmatch': 'chemin-correspond-tout "Résultat" "Chemin" "**/*.py"',
  'pth-same': 'chemin-egaux "Résultat" "A" "B"',
  'pth-normpath': 'chemin-normaliser "Résultat" "Chemin"',
  'pth-abspath': 'chemin-absolu "Résultat" "Chemin" ["Base"]',
  'pth-relpath': 'chemin-relatif-de "Résultat" "Chemin" ["Début"]',
  'pth-commonpath': 'chemin-commun "Résultat" "a" "b" ["c" …]',
  'pth-splitext': 'chemin-scinder-ext "\$racine" "\$extension" "Chemin"',
  'pth-split': 'chemin-scinder "\$tete" "\$queue" "Chemin"',
  'pth-basename': 'chemin-queue "Résultat" "Chemin"',
  'pth-dirname': 'chemin-tete "Résultat" "Chemin"',
  'pth-style': 'chemin-style auto/posix/windows',
  'pth-cwd': 'chemin-courant "Résultat"',
  'pth-chdir': 'chemin-aller "Chemin"',
  'np-array': 'np-array "Résultat" "Texte"',
  'np-zeros': 'np-zeros "Résultat" "forme"',
  'np-ones': 'np-ones "Résultat" "forme"',
  'np-full': 'np-full "Résultat" "forme" valeur',
  'np-eye': 'np-eye "Résultat" n [m] [k=d]',
  'np-arange': 'np-arange "Résultat" [début] fin [pas]',
  'np-linspace': 'np-linspace "Résultat" début fin [nombre] [endpoint=false]',
  'np-logspace': 'np-logspace "Résultat" début fin [nombre] [base=b]',
  'np-diag': 'np-diag "Résultat" "Tableau" [k=d]',
  'np-tril': 'np-tril "Résultat" "Tableau" [k=d]',
  'np-triu': 'np-triu "Résultat" "Tableau" [k=d]',
  'np-zeros-like': 'np-zeros-like "Résultat" "Tableau"',
  'np-ones-like': 'np-ones-like "Résultat" "Tableau"',
  'np-rand': 'np-rand "Résultat" ["forme"]',
  'np-randn': 'np-randn "Résultat" ["forme"]',
  'np-random-randint': 'np-random-randint "Résultat" bas [haut] ["forme"]',
  'np-random-choice': 'np-random-choice "Résultat" "Tableau" [taille] [replace=false]',
  'np-permutation': 'np-permutation "Résultat" "Tableau"',
  'np-shape': 'np-shape "Résultat" "Tableau"',
  'np-ndim': 'np-ndim "Résultat" "Tableau"',
  'np-size': 'np-size "Résultat" "Tableau"',
  'np-reshape': 'np-reshape "Résultat" "Tableau" "forme"',
  'np-ravel': 'np-ravel "Résultat" "Tableau"',
  'np-transpose': 'np-transpose "Résultat" "Tableau" ["axes"]',
  'np-swapaxes': 'np-swapaxes "Résultat" "Tableau" axe1 axe2',
  'np-expand-dims': 'np-expand-dims "Résultat" "Tableau" axe',
  'np-squeeze': 'np-squeeze "Résultat" "Tableau" [axis=n]',
  'np-concatenate': 'np-concatenate "Résultat" "A" "B" … [axis=n]',
  'np-stack': 'np-stack "Résultat" "A" "B" … [axis=n]',
  'np-vstack': 'np-vstack "Résultat" "A" "B" …',
  'np-hstack': 'np-hstack "Résultat" "A" "B" …',
  'np-flip': 'np-flip "Résultat" "Tableau" [axis=n]',
  'np-roll': 'np-roll "Résultat" "Tableau" décalage [axis=n]',
  'np-repeat': 'np-repeat "Résultat" "Tableau" fois [axis=n]',
  'np-tile': 'np-tile "Résultat" "Tableau" "fois"',
  'np-delete': 'np-delete "Résultat" "Tableau" "indices" [axis=n]',
  'np-item': 'np-item "Résultat" "Tableau" i [j …]',
  'np-slice': 'np-slice "Résultat" "Tableau" "indexation"',
  'np-setitem': 'np-setitem "Tableau" "indexation" valeur',
  'np-take': 'np-take "Résultat" "Tableau" "indices" [axis=n]',
  'np-mask': 'np-mask "Résultat" "Tableau" "masque"',
  'np-where': 'np-where "Résultat" "condition" "si-vrai" "si-faux"',
  'np-argwhere': 'np-argwhere "Résultat" "Tableau"',
  'np-abs': 'np-abs "Résultat" "Tableau"',
  'np-sqrt': 'np-sqrt "Résultat" "Tableau"',
  'np-cbrt': 'np-cbrt "Résultat" "Tableau"',
  'np-square': 'np-square "Résultat" "Tableau"',
  'np-exp': 'np-exp "Résultat" "Tableau"',
  'np-expm1': 'np-expm1 "Résultat" "Tableau"',
  'np-log': 'np-log "Résultat" "Tableau"',
  'np-log2': 'np-log2 "Résultat" "Tableau"',
  'np-log10': 'np-log10 "Résultat" "Tableau"',
  'np-log1p': 'np-log1p "Résultat" "Tableau"',
  'np-sin': 'np-sin "Résultat" "Tableau"',
  'np-cos': 'np-cos "Résultat" "Tableau"',
  'np-tan': 'np-tan "Résultat" "Tableau"',
  'np-arcsin': 'np-arcsin "Résultat" "Tableau"',
  'np-arccos': 'np-arccos "Résultat" "Tableau"',
  'np-arctan': 'np-arctan "Résultat" "Tableau"',
  'np-sinh': 'np-sinh "Résultat" "Tableau"',
  'np-cosh': 'np-cosh "Résultat" "Tableau"',
  'np-tanh': 'np-tanh "Résultat" "Tableau"',
  'np-floor': 'np-floor "Résultat" "Tableau"',
  'np-ceil': 'np-ceil "Résultat" "Tableau"',
  'np-trunc': 'np-trunc "Résultat" "Tableau"',
  'np-sign': 'np-sign "Résultat" "Tableau"',
  'np-negative': 'np-negative "Résultat" "Tableau"',
  'np-reciprocal': 'np-reciprocal "Résultat" "Tableau"',
  'np-radians': 'np-radians "Résultat" "Tableau"',
  'np-degrees': 'np-degrees "Résultat" "Tableau"',
  'np-isnan': 'np-isnan "Résultat" "Tableau"',
  'np-isinf': 'np-isinf "Résultat" "Tableau"',
  'np-isfinite': 'np-isfinite "Résultat" "Tableau"',
  'np-logical-not': 'np-logical-not "Résultat" "Tableau"',
  'np-round': 'np-round "Résultat" "Tableau" [decimals=n]',
  'np-clip': 'np-clip "Résultat" "Tableau" min max',
  'np-nan-to-num': 'np-nan-to-num "Résultat" "Tableau" [nan] [posinf=x] [neginf=x]',
  'np-add': 'np-add "Résultat" "A" "B"',
  'np-subtract': 'np-subtract "Résultat" "A" "B"',
  'np-multiply': 'np-multiply "Résultat" "A" "B"',
  'np-divide': 'np-divide "Résultat" "A" "B"',
  'np-floor-divide': 'np-floor-divide "Résultat" "A" "B"',
  'np-mod': 'np-mod "Résultat" "A" "B"',
  'np-power': 'np-power "Résultat" "A" "B"',
  'np-maximum': 'np-maximum "Résultat" "A" "B"',
  'np-minimum': 'np-minimum "Résultat" "A" "B"',
  'np-arctan2': 'np-arctan2 "Résultat" "A" "B"',
  'np-hypot': 'np-hypot "Résultat" "A" "B"',
  'np-gcd': 'np-gcd "Résultat" "A" "B"',
  'np-lcm': 'np-lcm "Résultat" "A" "B"',
  'np-equal': 'np-equal "Résultat" "A" "B"',
  'np-not-equal': 'np-not-equal "Résultat" "A" "B"',
  'np-greater': 'np-greater "Résultat" "A" "B"',
  'np-greater-equal': 'np-greater-equal "Résultat" "A" "B"',
  'np-less': 'np-less "Résultat" "A" "B"',
  'np-less-equal': 'np-less-equal "Résultat" "A" "B"',
  'np-logical-and': 'np-logical-and "Résultat" "A" "B"',
  'np-logical-or': 'np-logical-or "Résultat" "A" "B"',
  'np-logical-xor': 'np-logical-xor "Résultat" "A" "B"',
  'np-isclose': 'np-isclose "Résultat" "A" "B" [rtol=x] [atol=x]',
  'np-allclose': 'np-allclose "Résultat" "A" "B" [rtol=x] [atol=x]',
  'np-array-equal': 'np-array-equal "Résultat" "A" "B"',
  'np-sum': 'np-sum "Résultat" "Tableau" [axis=n]',
  'np-prod': 'np-prod "Résultat" "Tableau" [axis=n]',
  'np-mean': 'np-mean "Résultat" "Tableau" [axis=n]',
  'np-median': 'np-median "Résultat" "Tableau" [axis=n]',
  'np-std': 'np-std "Résultat" "Tableau" [axis=n] [ddof=d]',
  'np-var': 'np-var "Résultat" "Tableau" [axis=n] [ddof=d]',
  'np-min': 'np-min "Résultat" "Tableau" [axis=n]',
  'np-max': 'np-max "Résultat" "Tableau" [axis=n]',
  'np-ptp': 'np-ptp "Résultat" "Tableau" [axis=n]',
  'np-argmin': 'np-argmin "Résultat" "Tableau" [axis=n]',
  'np-argmax': 'np-argmax "Résultat" "Tableau" [axis=n]',
  'np-count-nonzero': 'np-count-nonzero "Résultat" "Tableau" [axis=n]',
  'np-nansum': 'np-nansum "Résultat" "Tableau" [axis=n]',
  'np-nanmean': 'np-nanmean "Résultat" "Tableau" [axis=n]',
  'np-nanmin': 'np-nanmin "Résultat" "Tableau" [axis=n]',
  'np-nanmax': 'np-nanmax "Résultat" "Tableau" [axis=n]',
  'np-any': 'np-any "Résultat" "Tableau" [axis=n]',
  'np-all': 'np-all "Résultat" "Tableau" [axis=n]',
  'np-percentile': 'np-percentile "Résultat" "Tableau" q [axis=n]',
  'np-quantile': 'np-quantile "Résultat" "Tableau" q [axis=n]',
  'np-average': 'np-average "Résultat" "Tableau" ["poids"] [axis=n]',
  'np-cumsum': 'np-cumsum "Résultat" "Tableau" [axis=n]',
  'np-cumprod': 'np-cumprod "Résultat" "Tableau" [axis=n]',
  'np-diff': 'np-diff "Résultat" "Tableau" [n] [axis=n]',
  'np-cov': 'np-cov "Résultat" "Tableau" ["y"] [ddof=d]',
  'np-corrcoef': 'np-corrcoef "Résultat" "Tableau" ["y"]',
  'np-sort': 'np-sort "Résultat" "Tableau" [axis=n]',
  'np-argsort': 'np-argsort "Résultat" "Tableau" [axis=n]',
  'np-unique': 'np-unique "Résultat" "Tableau"',
  'np-unique-counts': 'np-unique-counts "Valeurs" "Effectifs" "Tableau"',
  'np-searchsorted': 'np-searchsorted "Résultat" "Trié" "valeurs" [side=left]',
  'np-isin': 'np-isin "Résultat" "Tableau" "ensemble"',
  'np-union1d': 'np-union1d "Résultat" "A" "B"',
  'np-intersect1d': 'np-intersect1d "Résultat" "A" "B"',
  'np-setdiff1d': 'np-setdiff1d "Résultat" "A" "B"',
  'np-bincount': 'np-bincount "Résultat" "Tableau" [minlength=n]',
  'np-histogram': 'np-histogram "Effectifs" "Bornes" "Tableau" classes [min max]',
  'np-dot': 'np-dot "Résultat" "A" "B"',
  'np-matmul': 'np-matmul "Résultat" "A" "B"',
  'np-inner': 'np-inner "Résultat" "A" "B"',
  'np-outer': 'np-outer "Résultat" "A" "B"',
  'np-cross': 'np-cross "Résultat" "A" "B"',
  'np-kron': 'np-kron "Résultat" "A" "B"',
  'np-trace': 'np-trace "Résultat" "Tableau" [k=d]',
  'np-det': 'np-det "Résultat" "Tableau"',
  'np-inv': 'np-inv "Résultat" "Tableau"',
  'np-solve': 'np-solve "Résultat" "A" "B"',
  'np-matrix-power': 'np-matrix-power "Résultat" "Tableau" n',
  'np-matrix-rank': 'np-matrix-rank "Résultat" "Tableau"',
  'np-norm': 'np-norm "Résultat" "Tableau" [ord=x] [axis=n]',
  'np-cholesky': 'np-cholesky "Résultat" "Tableau"',
  'np-qr': 'np-qr "Q" "R" "Tableau"',
  'np-eigh': 'np-eigh "Valeurs" "Vecteurs" "Tableau"',
  'np-svd': 'np-svd "U" "S" "Vt" "Tableau"',
  'np-pinv': 'np-pinv "Résultat" "Tableau"',
  'np-lstsq': 'np-lstsq "Résultat" "A" "B"',
  'np-polyfit': 'np-polyfit "Résultat" "x" "y" degré',
  'np-polyval': 'np-polyval "Résultat" "coefficients" "x"',
  'np-interp': 'np-interp "Résultat" "x" "xp" "fp"',
  'np-trapezoid': 'np-trapezoid "Résultat" "y" ["x"] [dx=h]',
  'np-gradient': 'np-gradient "Résultat" "f" [pas]',
  'np-convolve': 'np-convolve "Résultat" "a" "v" [mode=full]',
  'sql-read': 'sql-lire "\$resultat" "table" ["colonne=valeur, colonne2=valeur2"]',
  'sql-query': 'sql "\$resultat" "SELECT … WHERE nom LIKE ? AND age > ?" valeur1 valeur2 …',
  'sql-insert': 'sql-inserer "table" \'{"nom":"Ana","solde":0}\'  |  "nom=Ana, solde=0"  |  "nom, solde" "Ana" 0',
  'transaction': 'transaction … fin-transaction',
  'end-transaction': 'fin-transaction',
  'sql-last-id': 'dernier-id "\$id"',
  'mx-identity': 'matrice-identite "Résultat" n',
  'mx-zeros': 'matrice-nulle "Résultat" lignes colonnes [valeur]',
  'mx-diag': 'matrice-diagonale "Résultat" "1, 2, 3"',
  'mx-size': 'matrice-dimensions "Résultat" "Matrice"',
  'mx-transpose': 'matrice-transposee "Résultat" "Matrice"',
  'mx-add': 'matrice-somme "Résultat" "A" "B"',
  'mx-sub': 'matrice-difference "Résultat" "A" "B"',
  'mx-mul': 'matrice-produit "Résultat" "A" "B"',
  'mx-scale': 'matrice-echelle "Résultat" "Matrice" facteur',
  'mx-pow': 'matrice-puissance "Résultat" "Matrice" n',
  'mx-det': 'matrice-determinant "Résultat" "Matrice"',
  'mx-inv': 'matrice-inverse "Résultat" "Matrice"',
  'mx-trace': 'matrice-trace "Résultat" "Matrice"',
  'mx-rank': 'matrice-rang "Résultat" "Matrice"',
  'mx-rref': 'matrice-echelonnee "Résultat" "Matrice"',
  'mx-solve': 'matrice-resoudre "Résultat" "A" "B"',
  'mx-row': 'matrice-ligne "Résultat" "Matrice" numéro',
  'mx-col': 'matrice-colonne "Résultat" "Matrice" numéro',
  'mx-get': 'matrice-element "Résultat" "Matrice" ligne colonne',
  'mx-set': 'matrice-definir-element "Matrice" ligne colonne valeur',
  'mx-is': 'matrice-est "Résultat" "Matrice" carree|symetrique|diagonale|identite|orthogonale|inversible|nulle',
  'vec-add': 'vecteur-somme "Résultat" "u" "v"',
  'vec-sub': 'vecteur-difference "Résultat" "u" "v"',
  'vec-scale': 'vecteur-echelle "Résultat" "u" facteur',
  'vec-dot': 'vecteur-produit-scalaire "Résultat" "u" "v"',
  'vec-cross': 'vecteur-produit-vectoriel "Résultat" "u" "v"',
  'vec-norm': 'vecteur-norme "Résultat" "u" [p|inf]',
  'vec-normalize': 'vecteur-normaliser "Résultat" "u"',
  'vec-angle': 'vecteur-angle "Résultat" "u" "v" [degres|radians]',
  'vec-project': 'vecteur-projection "Résultat" "u" "v"',
  'vec-distance': 'vecteur-distance "Résultat" "u" "v"',
  'aud-speak': 'dire "Texte" ["fr-FR"] [vitesse]',
  'aud-speak-stop': 'dire-arreter',
  'aud-speaking': 'dire-en-cours "Résultat"',
  'aud-voices': 'voix-liste "Résultat"',
  'aud-voice': 'voix-choisir "nom"',
  'aud-volume': 'volume-son 0 à 100',
  'aud-note': 'note-jouer "La4" [durée_ms] [sinus|carre|triangle|dent-de-scie]',
  'aud-melody': 'melodie-jouer "do4:200, re4:200, silence:100, mi4:400" [forme]',
  'aud-frequency': 'note-frequence "Résultat" "La4"',
  'aud-stop-all': 'sons-arreter',
  'aud-play': 'son-jouer "adresse ou data:" [boucle]',
  'aud-pause': 'son-pause',
  'aud-resume': 'son-reprendre',
  'aud-stop': 'son-arreter',
  'aud-seek': 'son-aller-a secondes',
  'aud-position': 'son-position "Résultat"',
  'aud-duration': 'son-duree "Résultat"',
  'aud-loop': 'son-boucle vrai|faux',
  'aud-state': 'son-etat "Résultat"',
  'rest-create': 'api-creer "Nom" ["/prefixe"] ["1.0.0"]',
  'rest-resource': 'api-ressource "produits" "nom:texte*, prix:nombre, sku:texte*!"',
  'rest-route': 'api-route "GET" "/salut/:nom" "Bonjour {nom}" [statut] [public]',
  'rest-base': 'api-serveur ["https://api.monsite.com"]',
  'rest-seed': 'api-donnees "produits" \'[{"nom":"Stylo","sku":"A1"}]\'',
  'rest-secure': 'api-securiser [oui|non]',
  'rest-key': 'api-cle "nom" "lecture|ecriture|admin" "Résultat"',
  'rest-cors': 'api-cors "https://monsite.com, https://app.monsite.com"',
  'rest-limit': 'api-limite 120',
  'rest-call': 'api-appeler "Résultat" "GET" "/api/produits" ["corps JSON"] ["cle"]',
  'rest-status': 'api-statut "Résultat"',
  'rest-header': 'api-entete "Résultat" "Location"',
  'rest-routes': 'api-routes "Résultat"',
  'rest-openapi': 'api-openapi "Résultat"',
  'rest-export-server': 'api-exporter-serveur "Résultat"',
  'rest-export-spec': 'api-exporter-spec "Résultat"',
  'rest-import-spec': 'api-importer-spec "Source"',
  'rest-count': 'api-compter "Résultat" "produits"',
  'rest-clear': 'api-vider ["produits"]',
  'dt-columns': 'dt-colonnes "Table" "ref:Référence, produit:Produit, prix:>Prix:monnaie:EUR, stock:Stock:nombre, etat:Statut:badge, dispo:Dispo:booleen"',
  'dt-fill': 'dt-remplir "Table" \'[{"produit":"Stylo","prix":1.5},{"produit":"Cahier","prix":3}]\'',
  'dt-csv': 'dt-importer-csv "Table" "Nom;Prix\\nStylo;1,5" [oui|non]',
  'dt-add': 'dt-ajouter "Table" valeur1 valeur2 …',
  'dt-add-object': 'dt-ajouter-objet "Table" \'{"id":"A1","produit":"Stylo"}\' ["Résultat"]',
  'dt-set': 'dt-modifier "Table" "id" colonne valeur',
  'dt-remove': 'dt-supprimer "Table" "id"',
  'dt-remove-selected': 'dt-supprimer-selection "Table" ["Résultat"]',
  'dt-clear': 'dt-vider "Table"',
  'dt-sort': 'dt-trier "Table" colonne [croissant|decroissant]',
  'dt-sort-clear': 'dt-tri-effacer "Table"',
  'dt-search': 'dt-chercher "Table" "texte"',
  'dt-filter': 'dt-filtrer "Table" colonne "valeur"',
  'dt-filter-clear': 'dt-filtres-effacer "Table"',
  'dt-page': 'dt-page "Table" numero|suivante|precedente|premiere|derniere',
  'dt-page-info': 'dt-page-info "Table" "Résultat"',
  'dt-page-size': 'dt-taille-page "Table" 25',
  'dt-select': 'dt-selectionner "Table" "id"|tout|aucun [vrai|faux]',
  'dt-selection': 'dt-selection "Table" "Résultat"',
  'dt-selection-value': 'dt-selection-valeur "Table" colonne "Résultat"',
  'dt-row': 'dt-ligne "Table" "id" "Résultat"',
  'dt-value': 'dt-valeur "Table" "id" colonne "Résultat"',
  'dt-last-id': 'dt-derniere-ligne "Table" "Résultat"',
  'dt-count': 'dt-compter "Table" "Résultat" [filtre|total|selection]',
  'dt-calc': 'dt-calculer "Table" "Résultat" colonne somme|moyenne|min|max|compter [total]',
  'dt-export': 'dt-exporter "Table" "Résultat" [csv|json] [total]',
  'dt-option': 'dt-option "Table" rayures|survol|recherche|entete-fixe|numeros|edition|redimensionnement|densite|selection|message-vide|langue valeur',
  'dt-loading': 'dt-chargement "Table" [vrai|faux]',
  'dt-footer': 'dt-pied "Table" colonne somme|moyenne|min|max|compter|aucun',
  'dt-column-visible': 'dt-colonne-visible "Table" colonne vrai|faux',
  'dt-column-width': 'dt-largeur "Table" colonne 180|auto',
  'dt-last-edit': 'dt-derniere-modification "Table" "Résultat" [valeur|avant|ligne|colonne|json]',
  'dp-style': 'dp-style "Date" deroulant|calendrier|bande|molette|listes',
  'dp-mode': 'dp-mode "Date" simple|plage',
  'dp-option': 'dp-option "Date" format|langue|premier-jour|semaines|aujourdhui|effacer|raccourcis|lecture-seule|indice|accent|densite|annee-min|annee-max|jours-bande valeur',
  'dp-limits': 'dp-limites "Date" "2026-01-01" "2026-12-31"',
  'dp-weekdays-off': 'dp-jours-desactives "Date" "samedi, dimanche"',
  'dp-dates-off': 'dp-dates-desactivees "Date" "2026-12-25, 2026-12-30..2027-01-02"',
  'dp-mark': 'dp-marquer "Date" "2026-12-25" "Noël" rouge',
  'dp-marks-clear': 'dp-marques-effacer "Date"',
  'dp-set': 'dp-definir "Date" "25/12/2026"',
  'dp-clear': 'dp-effacer "Date"',
  'dp-get': 'dp-lire "Date" "\$d" [format]',
  'dp-range-set': 'dp-plage "Date" "2026-12-01" "2026-12-10"',
  'dp-start': 'dp-debut "Date" "\$d" [format]',
  'dp-end': 'dp-fin "Date" "\$f" [format]',
  'dp-duration': 'dp-duree "Date" "\$n" [jours|nuits|semaines|mois]',
  'dp-today': 'dp-aujourdhui "Date"',
  'dp-shift': 'dp-deplacer "Date" nombre jour|semaine|mois|annee',
  'dp-goto': 'dp-afficher "Date" "2027-03-01"',
  'dp-open': 'dp-ouvrir "Date"',
  'dp-close': 'dp-fermer "Date"',
  'dp-filled': 'dp-rempli "Date" "\$ok"',
  'dp-weekday': 'dp-jour-semaine "Date" "\$j" [long|court|numero|iso]',
  'dp-state': 'dp-etat "Date" "\$e"',
  'security-mask': 'masquer-identifiant "Source" "Résultat"',
  'security-email': 'valider-email-strict "Source" "Résultat"',
  'security-phone': 'normaliser-telephone "Source" "Résultat"',
  'security-password': 'force-mot-de-passe "Source" "Résultat"',
  'security-token': 'generer-code "Résultat" [longueur]',
  'security-redact': 'anonymiser-texte "Source" "Résultat"',
  'security-url': 'valider-url "Source" "Résultat"',
  'security-domain': 'extraire-domaine "Source" "Résultat"',
  'security-uuid': 'generer-identifiant "Résultat"',
  'security-compare': 'egalite-securisee "A" "B" "Résultat"',
  'geo-lat': 'valider-latitude "Source" "Résultat"',
  'geo-lon': 'valider-longitude "Source" "Résultat"',
  'geo-distance': 'distance-haversine "Lat1" "Lon1" "Lat2" "Lon2" "Résultat"',
  'geo-deg-rad': 'degres-en-radians "Source" "Résultat"',
  'geo-rad-deg': 'radians-en-degres "Source" "Résultat"',
  'geo-direction': 'direction-cardinale "Azimut" "Résultat"',
  'geo-dms': 'formater-coordonnees "Latitude" "Longitude" "Résultat"',
  'geo-geohash': 'quadrant-coordonnees "Latitude" "Longitude" "Résultat"',
  'geo-area': 'aire-rectangle "Largeur" "Hauteur" "Résultat"',
  'geo-perimeter': 'perimetre-rectangle "Largeur" "Hauteur" "Résultat"',
  'health-bmi': 'indice-masse-corporelle "PoidsKg" "TailleM" "Résultat"',
  'health-bsa': 'surface-corporelle "PoidsKg" "TailleCm" "Résultat"',
  'health-temp': 'temperature-fahrenheit "Celsius" "Résultat"',
  'health-temp-c': 'temperature-celsius "Fahrenheit" "Résultat"',
  'health-dose': 'calculer-debit "VolumeMl" "DureeHeures" "Résultat"',
  'health-lab': 'convertir-mg-g "SourceMg" "Résultat"',
  'health-lab2': 'convertir-g-mg "SourceG" "Résultat"',
  'health-range': 'dans-intervalle "Valeur" "Min" "Max" "Résultat"',
  'health-age': 'age-en-annees "DateNaissance" "Résultat"',
  'health-blood': 'pression-format "Systolique" "Diastolique" "Résultat"',
  'fin-vat': 'calculer-tva "Base" "Taux" "Résultat"',
  'fin-net': 'prix-hors-taxe "TTC" "Taux" "Résultat"',
  'fin-gross': 'prix-ttc "HT" "Taux" "Résultat"',
  'fin-discount': 'appliquer-remise "Prix" "Taux" "Résultat"',
  'fin-margin': 'taux-marge "Cout" "Vente" "Résultat"',
  'fin-markup': 'coefficient-multiplicateur "Cout" "Vente" "Résultat"',
  'fin-interest': 'interet-simple "Capital" "Taux" "Annees" "Résultat"',
  'fin-compound': 'capitalise "Capital" "Taux" "Periodes" "Résultat"',
  'fin-installment': 'mensualite-simple "Capital" "Mois" "Résultat"',
  'fin-balance': 'solde-debit-credit "Debit" "Credit" "Résultat"',
  'sci-median': 'stat-mediane "Résultat" valeur1 valeur2 …',
  'sci-variance': 'variance-population "Résultat" valeur1 valeur2 …',
  'sci-std': 'ecart-type-population "Résultat" valeur1 valeur2 …',
  'sci-range': 'etendue-statistique "Résultat" valeur1 valeur2 …',
  'sci-zscore': 'score-z "Valeur" "Moyenne" "EcartType" "Résultat"',
  'sci-linear': 'interpolation-lineaire "X" "X1" "Y1" "X2" "Y2" "Résultat"',
  'sci-sin': 'sinus-degres "Angle" "Résultat"',
  'sci-cos': 'cosinus-degres "Angle" "Résultat"',
  'sci-log': 'logarithme-naturel "Source" "Résultat"',
  'sci-exp': 'exponentielle-naturelle "Source" "Résultat"',
  'net-query': 'encoder-parametre-url "Source" "Résultat"',
  'net-decode': 'decoder-parametre-url "Source" "Résultat"',
  'net-base64': 'encoder-base64-texte "Cible"',
  'net-base64d': 'decoder-base64-texte "Cible"',
  'net-query-param': 'extraire-parametre-url "URL" "Nom" "Résultat"',
  'net-host': 'extraire-hote-url "URL" "Résultat"',
  'net-path': 'extraire-chemin-url "URL" "Résultat"',
  'net-join': 'joindre-url "Base" "Chemin" "Résultat"',
  'net-json-valid': 'valider-json "Source" "Résultat"',
  'net-json-pretty': 'formater-json "Source" "Résultat"',
  'doc-words': 'document-compter-mots "Source" "Résultat"',
  'doc-lines': 'document-compter-lignes "Source" "Résultat"',
  'doc-sentences': 'compter-phrases "Source" "Résultat"',
  'doc-slug': 'creer-slug "Source" "Résultat"',
  'doc-csv': 'echapper-csv "Source" "Résultat"',
  'doc-md': 'echapper-markdown "Source" "Résultat"',
  'doc-html-strip': 'retirer-html "Source" "Résultat"',
  'doc-paragraph': 'normaliser-paragraphes "Source" "Résultat"',
  'doc-initials': 'document-initiales "Source" "Résultat"',
  'doc-reading': 'temps-lecture "Source" "Résultat"',
  'commerce-sku': 'generer-reference-produit "Nom" "Résultat"',
  'commerce-barcode': 'valider-ean13 "Source" "Résultat"',
  'commerce-qty': 'valider-quantite "Source" "Résultat"',
  'commerce-stock': 'stock-apres-mouvement "Stock" "Entree" "Sortie" "Résultat"',
  'commerce-order': 'total-commande "Resultat" prix1 quantite1 prix2 quantite2 …',
  'commerce-pack': 'nombre-colis "Quantite" "ParColis" "Résultat"',
  'commerce-weight': 'poids-total "PoidsUnitaire" "Quantite" "Résultat"',
  'commerce-volume': 'volume-colis "Longueur" "Largeur" "Hauteur" "Résultat"',
  'commerce-reorder': 'seuil-reapprovisionnement "VenteJour" "DelaiJours" "StockSecurite" "Résultat"',
  'commerce-profit': 'benefice-brut "Ventes" "Cout" "Résultat"',
  'edu-grade': 'convertir-note "Note" "Sur" "Bareme" "Résultat"',
  'edu-average': 'moyenne-notes "Résultat" note1 note2 …',
  'edu-mention': 'mention-note "NoteSur20" "Résultat"',
  'edu-pass': 'admis-ou-echec "Note" "Seuil" "Résultat"',
  'edu-rank': 'rang-simple "Note" "ListeNotes" "Résultat"',
  'edu-percent': 'progression-pedagogique "Faits" "Total" "Résultat"',
  'edu-trimester': 'trimestre-date "Date" "Résultat"',
  'edu-week': 'semaine-annee "Date" "Résultat"',
  'edu-days': 'jours-entre-dates "Date1" "Date2" "Résultat"',
  'edu-letter': 'note-lettre "NoteSur100" "Résultat"',
  'agri-yield': 'rendement-hectare "RecolteKg" "SurfaceHa" "Résultat"',
  'agri-seed': 'densite-semis "Graines" "SurfaceM2" "Résultat"',
  'agri-moisture': 'taux-humidite "MasseHumide" "MasseSeche" "Résultat"',
  'agri-rain': 'pluie-millimetres "SurfaceM2" "HauteurMm" "Résultat"',
  'agri-fertilizer': 'dose-engrais "DoseKgHa" "SurfaceHa" "Résultat"',
  'agri-spacing': 'plants-par-rang "LongueurM" "EspacementCm" "Résultat"',
  'agri-ph': 'classer-ph "ValeurPH" "Résultat"',
  'agri-co2': 'co2-facteur-emission "MasseKg" "Facteur" "Résultat"',
  'agri-water': 'besoin-eau-plante "LitresParM2" "SurfaceM2" "Résultat"',
  'agri-loss': 'taux-perte-recolte "RecolteInitiale" "RecoltePerdue" "Résultat"',
};
// </generated:aliases>
// <generated:excel-specs>
const Map<String, _ExcelSpec> _excelSpecs = <String, _ExcelSpec>{
  'xl-sheet-activate': _ExcelSpec('sheet.activate', 1, -1, -1, -1, '', <String, String>{}),
  'xl-sheet-visibility': _ExcelSpec('sheet.visibility', 2, -1, -1, 1, 'état', <String, String>{'visible': 'visible', 'true': 'visible', 'vrai': 'visible', 'masquee': 'hidden', 'masquée': 'hidden', 'hidden': 'hidden', 'false': 'hidden', 'faux': 'hidden', 'tres-masquee': 'veryhidden', 'très-masquée': 'veryhidden', 'veryhidden': 'veryhidden'}),
  'xl-sheet-print': _ExcelSpec('sheet.print', 0, -1, -1, -1, '', <String, String>{}),
  'xl-sheet-export-pdf': _ExcelSpec('sheet.export-pdf', 1, -1, -1, -1, '', <String, String>{}),
  'xl-cell-write': _ExcelSpec('cell.write', 2, -1, -1, -1, '', <String, String>{}),
  'xl-cell-read': _ExcelSpec('cell.read', 2, 1, -1, -1, '', <String, String>{}),
  'xl-cell-clear': _ExcelSpec('cell.clear', 1, -1, -1, -1, '', <String, String>{}),
  'xl-cell-select': _ExcelSpec('cell.select', 1, -1, -1, -1, '', <String, String>{}),
  'xl-cell-offset': _ExcelSpec('cell.offset', 4, 3, -1, -1, '', <String, String>{}),
  'xl-table-count': _ExcelSpec('table.count', 3, 2, -1, -1, '', <String, String>{}),
  'xl-table-max': _ExcelSpec('table.max', 3, 2, -1, -1, '', <String, String>{}),
  'xl-table-min': _ExcelSpec('table.min', 3, 2, -1, -1, '', <String, String>{}),
  'xl-table-sum': _ExcelSpec('table.sum', 3, 2, -1, -1, '', <String, String>{}),
  'xl-table-average': _ExcelSpec('table.average', 3, 2, -1, -1, '', <String, String>{}),
  'xl-table-row-add': _ExcelSpec('table.row-add', 2, 1, -1, -1, '', <String, String>{}),
  'xl-table-cell-write': _ExcelSpec('table.cell-write', 4, -1, -1, -1, '', <String, String>{}),
  'xl-table-find': _ExcelSpec('table.find', 4, 3, -1, -1, '', <String, String>{}),
  'xl-row-delete': _ExcelSpec('row.delete', 1, -1, -1, -1, '', <String, String>{}),
  'xl-record-next': _ExcelSpec('record.next', 2, 1, -1, -1, '', <String, String>{}),
  'xl-record-count': _ExcelSpec('record.count', 2, 1, -1, -1, '', <String, String>{}),
  'xl-record-find': _ExcelSpec('record.find', 4, 1, -1, -1, '', <String, String>{}),
  'xl-record-add': _ExcelSpec('record.add', 4, 1, -1, -1, '', <String, String>{}),
  'xl-record-add-unique': _ExcelSpec('record.add-unique', 4, 1, -1, -1, '', <String, String>{}),
  'xl-record-update': _ExcelSpec('record.update', 4, -1, -1, -1, '', <String, String>{}),
  'xl-record-delete': _ExcelSpec('record.delete', 2, -1, -1, -1, '', <String, String>{}),
  'xl-table-sort': _ExcelSpec('table.sort', 3, -1, -1, 2, 'ordre', <String, String>{'croissant': 'asc', 'asc': 'asc', 'ascending': 'asc', 'xlascending': 'asc', 'decroissant': 'desc', 'décroissant': 'desc', 'desc': 'desc', 'descending': 'desc', 'xldescending': 'desc'}),
  'xl-table-filter': _ExcelSpec('table.filter', 3, -1, -1, -1, '', <String, String>{}),
  'xl-table-filter-clear': _ExcelSpec('table.filter-clear', 1, -1, -1, -1, '', <String, String>{}),
  'xl-workbook-save': _ExcelSpec('workbook.save', 0, -1, -1, -1, '', <String, String>{}),
  'xl-workbook-path': _ExcelSpec('workbook.path', 1, 0, -1, -1, '', <String, String>{}),
  'xl-app-quit': _ExcelSpec('app.quit', 0, -1, -1, -1, '', <String, String>{}),
  'xl-app-visible': _ExcelSpec('app.visible', 1, -1, 0, -1, '', <String, String>{}),
  'xl-app-option': _ExcelSpec('app.option', 2, -1, 1, 0, 'option', <String, String>{'barre-formule': 'formula-bar', 'barre-de-formule': 'formula-bar', 'formula-bar': 'formula-bar', 'barre-etat': 'status-bar', 'barre-d\'etat': 'status-bar', 'barre-d\'état': 'status-bar', 'status-bar': 'status-bar', 'ruban': 'ribbon', 'ribbon': 'ribbon', 'onglets': 'sheet-tabs', 'sheet-tabs': 'sheet-tabs'}),
  'xl-interface-close': _ExcelSpec('form.close', 0, -1, -1, -1, '', <String, String>{}),
};
// </generated:excel-specs>

const Set<String> _controlCommands = <String>{'if', 'unless', 'repeat', 'cards', 'transaction', 'end-transaction'};
/// Description d'une commande « Classeur Excel » (table générée depuis EXCEL_COMMAND_SPECS du Studio : voir scripts/generate-dart-script-tables.mjs).
class _ExcelSpec {
  const _ExcelSpec(this.action, this.min, this.result, this.flag, this.choiceIndex, this.choiceLabel, this.choiceValues);
  final String action;
  final int min;
  final int result;
  final int flag;
  final int choiceIndex;
  final String choiceLabel;
  final Map<String, String> choiceValues;
}

/// Description d'une commande « Tableau de données » (table générée depuis les def("dt-…") du Studio : voir scripts/generate-dart-script-tables.mjs).
class _DtSpec {
  const _DtSpec(this.op, this.min, this.result, this.optionalResult, this.literal, this.col, this.row);
  final String op;
  final int min;
  final int result;
  final bool optionalResult;
  final List<int> literal;
  final List<int> col;
  final List<int> row;
}
// <generated:dt-specs>
const Map<String, _DtSpec> _dtSpecs = <String, _DtSpec>{
  'dt-columns': _DtSpec('columns', 2, -1, false, <int>[], <int>[], <int>[]),
  'dt-fill': _DtSpec('fill', 2, -1, false, <int>[1], <int>[], <int>[]),
  'dt-csv': _DtSpec('csv', 2, -1, false, <int>[1], <int>[], <int>[]),
  'dt-add': _DtSpec('add', 2, -1, false, <int>[], <int>[], <int>[]),
  'dt-add-object': _DtSpec('add-object', 2, 2, true, <int>[1], <int>[], <int>[]),
  'dt-set': _DtSpec('set', 4, -1, false, <int>[], <int>[2], <int>[1]),
  'dt-remove': _DtSpec('remove', 2, -1, false, <int>[], <int>[], <int>[1]),
  'dt-remove-selected': _DtSpec('remove-selected', 1, 1, true, <int>[], <int>[], <int>[]),
  'dt-clear': _DtSpec('clear', 1, -1, false, <int>[], <int>[], <int>[]),
  'dt-sort': _DtSpec('sort', 2, -1, false, <int>[], <int>[1], <int>[]),
  'dt-sort-clear': _DtSpec('sort-clear', 1, -1, false, <int>[], <int>[], <int>[]),
  'dt-search': _DtSpec('search', 1, -1, false, <int>[], <int>[], <int>[]),
  'dt-filter': _DtSpec('filter', 3, -1, false, <int>[], <int>[1], <int>[]),
  'dt-filter-clear': _DtSpec('filter-clear', 1, -1, false, <int>[], <int>[], <int>[]),
  'dt-page': _DtSpec('page', 2, -1, false, <int>[], <int>[], <int>[]),
  'dt-page-info': _DtSpec('page-info', 2, 1, false, <int>[], <int>[], <int>[]),
  'dt-page-size': _DtSpec('page-size', 2, -1, false, <int>[], <int>[], <int>[]),
  'dt-select': _DtSpec('select', 2, -1, false, <int>[], <int>[], <int>[1]),
  'dt-selection': _DtSpec('selection', 2, 1, false, <int>[], <int>[], <int>[]),
  'dt-selection-value': _DtSpec('selection-value', 3, 2, false, <int>[], <int>[1], <int>[]),
  'dt-row': _DtSpec('row', 3, 2, false, <int>[], <int>[], <int>[1]),
  'dt-value': _DtSpec('value', 4, 3, false, <int>[], <int>[2], <int>[1]),
  'dt-last-id': _DtSpec('last-id', 2, 1, false, <int>[], <int>[], <int>[]),
  'dt-count': _DtSpec('count', 2, 1, false, <int>[], <int>[], <int>[]),
  'dt-calc': _DtSpec('calc', 4, 1, false, <int>[], <int>[2], <int>[]),
  'dt-export': _DtSpec('export', 2, 1, false, <int>[], <int>[], <int>[]),
  'dt-option': _DtSpec('option', 3, -1, false, <int>[], <int>[], <int>[]),
  'dt-loading': _DtSpec('loading', 1, -1, false, <int>[], <int>[], <int>[]),
  'dt-footer': _DtSpec('footer', 3, -1, false, <int>[], <int>[1], <int>[]),
  'dt-column-visible': _DtSpec('column-visible', 3, -1, false, <int>[], <int>[1], <int>[]),
  'dt-column-width': _DtSpec('column-width', 3, -1, false, <int>[], <int>[1], <int>[]),
  'dt-last-edit': _DtSpec('last-edit-value', 2, 1, false, <int>[], <int>[], <int>[]),
};
// </generated:dt-specs>

const Set<String> _trueWords = <String>{'true', 'vrai', 'oui', 'yes', 'on', '1'};
const Set<String> _falseWords = <String>{'false', 'faux', 'non', 'no', 'off', '0'};

const List<String> _comparators = <String>['=', '==', '!=', '≠', '<', '<=', '≤', '>', '>=', '≥'];

const Map<String, String> _eventAliases = <String, String>{
  'click': 'click', 'clic': 'click', 'change': 'change', 'changement': 'change', 'submit': 'submit', 'soumettre': 'submit',
  'load': 'load', 'chargement': 'load', 'focus': 'focus', 'blur': 'blur',
  'close': 'close', 'fermeture': 'close',
};

const Map<String, String> _audioActions = <String, String>{
  'jouer': 'play', 'play': 'play', 'lecture': 'play', 'lire': 'play', 'pause': 'pause', 'basculer': 'toggle', 'toggle': 'toggle',
  'arreter': 'stop', 'arrêter': 'stop', 'stop': 'stop', 'volume': 'volume', 'position': 'seek', 'seek': 'seek',
  'avancer': 'forward', 'forward': 'forward', 'reculer': 'back', 'back': 'back', 'rewind': 'back', 'source': 'source', 'boucle': 'loop', 'loop': 'loop',
};

// ── Lecteur vidéo (v0.7.290) ─────────────────────────────────────────────────────────────────────────────────────
// Même sémantique que studio/src/model/video.ts : actions, valeurs (volume, position, vitesse, booléens) et variables {video.*}.
// Le lecteur lui-même (media_kit) est fourni par l'extension « media.video » et se déclare auprès de BerkiosVideoHub.
const Map<String, String> _videoActions = <String, String>{
  'jouer': 'play', 'play': 'play', 'lecture': 'play', 'lire': 'play', 'reproducir': 'play', 'cheza': 'play',
  'pause': 'pause', 'pausar': 'pause', 'simamisha': 'pause',
  'basculer': 'toggle', 'toggle': 'toggle', 'alternar': 'toggle', 'badilisha': 'toggle',
  'arreter': 'stop', 'stop': 'stop', 'detener': 'stop', 'acha': 'stop',
  'volume': 'volume', 'volumen': 'volume', 'sauti': 'volume',
  'position': 'seek', 'seek': 'seek', 'posicion': 'seek', 'nafasi': 'seek',
  'avancer': 'forward', 'forward': 'forward', 'adelantar': 'forward', 'songa-mbele': 'forward',
  'reculer': 'back', 'back': 'back', 'rewind': 'back', 'retroceder': 'back', 'rudi-nyuma': 'back',
  'source': 'source', 'fuente': 'source', 'chanzo': 'source',
  'boucle': 'loop', 'loop': 'loop', 'bucle': 'loop', 'rudia': 'loop',
  'vitesse': 'speed', 'speed': 'speed', 'velocidad': 'speed', 'kasi': 'speed',
  'muet': 'mute', 'mute': 'mute', 'silencio': 'mute', 'silenciar': 'mute', 'nyamazisha': 'mute',
  'plein-ecran': 'fullscreen', 'pleinecran': 'fullscreen', 'fullscreen': 'fullscreen', 'pantalla-completa': 'fullscreen', 'skrini-nzima': 'fullscreen',
};

const Map<String, String> _videoProps = <String, String>{
  'temps': 'time', 'time': 'time', 'position': 'time', 'tiempo': 'time', 'muda': 'time',
  'duree': 'duration', 'duration': 'duration', 'duracion': 'duration',
  'progression': 'progress', 'progress': 'progress', 'progreso': 'progress',
  'etat': 'status', 'status': 'status', 'estado': 'status', 'hali': 'status',
  'volume': 'volume', 'volumen': 'volume', 'sauti': 'volume',
  'vitesse': 'speed', 'speed': 'speed', 'velocidad': 'speed', 'kasi': 'speed',
  'titre': 'title', 'title': 'title', 'titulo': 'title',
  'largeur': 'width', 'width': 'width', 'ancho': 'width',
  'hauteur': 'height', 'height': 'height', 'alto': 'height',
  'muet': 'muted', 'muted': 'muted', 'silenciado': 'muted',
  'boucle': 'loop', 'loop': 'loop', 'bucle': 'loop',
  'erreur': 'error', 'error': 'error',
  'source': 'source', 'src': 'source', 'fuente': 'source',
};

String _videoStrip(String s) {
  const from = 'àáâäãèéêëìíîïòóôöõùúûüçñ';
  const to = 'aaaaaeeeeiiiiooooouuuucn';
  final b = StringBuffer();
  for (final r in s.trim().toLowerCase().runes) {
    final ch = String.fromCharCode(r);
    final i = from.indexOf(ch);
    b.write(i >= 0 ? to[i] : ch);
  }
  return b.toString();
}

/// Action canonique d'un mot de script (« jouer », « plein-écran »…), ou null.
String? resolveVideoAction(String word) => _videoActions[_videoStrip(word).replaceAll('_', '-')];

final RegExp _videoRefRe = RegExp(r'^(?:video|vid[ée]o)\.([\p{L}]+)$', caseSensitive: false, unicode: true);

/// « video.temps » → « time » ; null si la référence n'est pas une propriété vidéo.
String? videoPropOf(String ref) {
  final m = _videoRefRe.firstMatch(ref.trim());
  if (m == null) return null;
  return _videoProps[_videoStrip(m.group(1)!)];
}

/// Temps lisible : m:ss, ou h:mm:ss à partir d'une heure.
String formatVideoTime(double seconds) {
  final t = seconds.isFinite && seconds > 0 ? seconds.floor() : 0;
  final h = t ~/ 3600, m = (t % 3600) ~/ 60, s = t % 60;
  final ss = s.toString().padLeft(2, '0');
  return h > 0 ? h.toString() + ':' + m.toString().padLeft(2, '0') + ':' + ss : m.toString() + ':' + ss;
}

double? _videoNum(String v) => double.tryParse(v.trim().replaceAll(',', '.'));
bool _videoRelative(String v) => v.trim().startsWith('+') || v.trim().startsWith('-');

double parseVideoVolume(String value, double current) {
  final n = _videoNum(value);
  if (value.trim().isEmpty || n == null || !n.isFinite) throw BerkiosHostError('Le volume doit être un nombre de 0 à 100 (ou +10 / -10).');
  final base = _videoRelative(value) ? current + n : n;
  return (math.min(100.0, math.max(0.0, base)) * 10).round() / 10;
}

double parseVideoSpeed(String value, double current) {
  final v = _videoStrip(value);
  if (v == 'normal' || v == 'normale') return 1.0;
  final n = _videoNum(value);
  if (v.isEmpty || n == null || !n.isFinite) throw BerkiosHostError('La vitesse doit être un nombre de 0,25 à 4 (ou +0.25 / -0.25, ou « normal »).');
  final base = _videoRelative(value) ? current + n : n;
  return (math.min(4.0, math.max(0.25, base)) * 100).round() / 100;
}

double parseVideoPosition(String value, double duration) {
  final raw = value.trim().replaceAll(',', '.');
  if (raw.isEmpty) throw BerkiosHostError('Indiquez une position en secondes (ex. video position 30), en m:ss ou en pourcentage (50%).');
  double t;
  if (raw.endsWith('%')) {
    final p = double.tryParse(raw.substring(0, raw.length - 1));
    if (p == null || !p.isFinite || !(duration > 0)) throw BerkiosHostError('Position en pourcentage impossible : la durée est inconnue.');
    t = math.min(100.0, math.max(0.0, p)) / 100 * duration;
  } else if (raw.contains(':')) {
    final parts = raw.split(':');
    final numRe = RegExp(r'^\d+(?:\.\d+)?$');
    if (parts.length > 3 || parts.any((p) => !numRe.hasMatch(p))) throw BerkiosHostError('Position invalide « ' + value + ' » (ex. 1:30).');
    t = parts.fold<double>(0, (acc, p) => acc * 60 + double.parse(p));
  } else {
    final n = double.tryParse(raw);
    if (n == null || !n.isFinite) throw BerkiosHostError('Position invalide « ' + value + ' » (secondes, m:ss ou 50%).');
    t = n;
  }
  return math.max(0.0, duration > 0 ? math.min(duration, t) : t);
}

double parseVideoSkip(String value) {
  if (value.trim().isEmpty) return 10.0;
  final n = _videoNum(value);
  if (n == null || !n.isFinite || n < 0) throw BerkiosHostError('Le saut doit être un nombre de secondes positif (ex. video avancer 10).');
  return n;
}

/// oui/non (fr, en, es, sw) → true/false ; « basculer » ou vide → null (inverser).
bool? parseVideoFlag(String value) {
  final v = _videoStrip(value);
  if (v.isEmpty || v == 'basculer' || v == 'toggle' || v == 'alternar' || v == 'badilisha') return null;
  if (const <String>['oui', 'yes', 'true', '1', 'on', 'si', 'ndiyo', 'vrai'].contains(v)) return true;
  if (const <String>['non', 'no', 'false', '0', 'off', 'hapana', 'faux'].contains(v)) return false;
  throw BerkiosHostError('Valeur « ' + value + ' » inconnue : écrivez oui, non ou basculer.');
}

/// Source de vidéo acceptée par la commande « video source » : adresse http(s) publique sans identifiants, ou vidéo intégrée
/// (data URI mp4/webm/ogg/quicktime). Un chemin de fichier n'est accepté que s'il provient d'un composant (sélecteur de fichier) : `fromWidget`.
bool isPlayableVideoSource(String v, {bool fromWidget = false}) {
  if (v.isEmpty || v.length > 12000000) return false;
  if (RegExp(r'^data:video/(mp4|webm|ogg|quicktime);base64,[A-Za-z0-9+/]+={0,2}$', caseSensitive: false).hasMatch(v)) return true;
  if (v.length <= 2048 && !RegExp(r'[\s\u0000-\u001f]').hasMatch(v)) {
    final u = Uri.tryParse(v);
    if (u != null && (u.scheme == 'http' || u.scheme == 'https') && u.host.isNotEmpty && u.userInfo.isEmpty) return true;
  }
  if (fromWidget && v.length <= 4096 && !RegExp(r'^[a-zA-Z][a-zA-Z0-9+.-]*:').hasMatch(v.replaceFirst(RegExp(r'^[a-zA-Z]:[\\/]'), ''))) return true;
  return false;
}

/// Photographie de l'état d'un lecteur (copie de VideoState côté TypeScript).
class BerkiosVideoSnapshot {
  const BerkiosVideoSnapshot({
    this.source = '', this.title = '', this.status = 'none', this.time = 0, this.duration = 0, this.volume = 80, this.speed = 1,
    this.muted = false, this.loop = false, this.width = 0, this.height = 0, this.error = '',
  });
  final String source;
  final String title;
  /// none | playing | paused | stopped | ended | error
  final String status;
  final double time, duration, volume, speed;
  final bool muted, loop;
  final int width, height;
  final String error;
}

/// Lecteur piloté par la commande « video » (implémenté par le composant natif « Lecteur vidéo »).
abstract class BerkiosVideoController {
  BerkiosVideoSnapshot get snapshot;
  Future<void> open(String source, String title);
  void play();
  void pause();
  void stop();
  void seek(double seconds);
  void setVolume(double percent);
  void setSpeed(double speed);
  void setMuted(bool muted);
  void setLoop(bool loop);
  /// enable == null : inverser.
  void setFullscreen(bool? enable);
}

/// Annuaire des lecteurs vidéo vivants de l'application et exécution des actions de la commande « video ».
class BerkiosVideoHub {
  BerkiosVideoHub._();
  static final BerkiosVideoHub instance = BerkiosVideoHub._();
  final Map<String, BerkiosVideoController> _controllers = <String, BerkiosVideoController>{};
  String? _active;

  void register(String id, BerkiosVideoController controller) {
    _controllers[id] = controller;
    _active ??= id;
  }

  void unregister(String id, BerkiosVideoController controller) {
    if (identical(_controllers[id], controller)) _controllers.remove(id);
    if (_active == id && !_controllers.containsKey(id)) _active = _controllers.isEmpty ? null : _controllers.keys.first;
  }

  /// Désigne le lecteur piloté par les commandes suivantes.
  void select(String id) {
    if (_controllers.containsKey(id)) _active = id;
  }

  bool isRef(String ref) => videoPropOf(ref) != null;

  BerkiosVideoController? get _current => _active == null ? null : _controllers[_active];

  BerkiosVideoSnapshot get snapshot => _current?.snapshot ?? const BerkiosVideoSnapshot();

  BerkiosVideoController _need() {
    final c = _current;
    if (c == null) throw BerkiosHostError('Aucun lecteur vidéo dans cette interface : ajoutez un composant « Lecteur vidéo ».');
    return c;
  }

  /// Valeur texte d'une propriété {video.xxx}.
  String read(String ref) {
    final prop = videoPropOf(ref);
    if (prop == null) return '';
    final s = snapshot;
    switch (prop) {
      case 'time': return formatVideoTime(s.time);
      case 'duration': return formatVideoTime(s.duration);
      case 'progress': return s.duration > 0 ? ((s.time / s.duration * 1000).round() / 10).toString() : '0';
      case 'status':
        switch (s.status) {
          case 'playing': return 'En lecture';
          case 'paused': return 'En pause';
          case 'stopped': return 'Arrêtée';
          case 'ended': return 'Terminée';
          case 'error': return 'Erreur';
          default: return 'Aucune vidéo';
        }
      case 'volume': return (s.muted ? 0 : s.volume.round()).toString();
      case 'speed': return s.speed == s.speed.roundToDouble() ? s.speed.round().toString() : s.speed.toString();
      case 'title': return s.title;
      case 'width': return s.width.toString();
      case 'height': return s.height.toString();
      case 'muted': return s.muted ? 'oui' : 'non';
      case 'loop': return s.loop ? 'oui' : 'non';
      case 'error': return s.error;
      case 'source': return s.source.startsWith('data:') ? '(vidéo intégrée)' : s.source;
    }
    return '';
  }

  Future<void> openSource(String source, String title) => _need().open(source, title);

  /// Actions autres que « source » (la résolution de la source dépend de l'application : voir BerkiosScriptHost.video).
  void run(String action, String value) {
    final c = _need();
    final s = c.snapshot;
    void needSource() {
      if (s.source.isEmpty) throw BerkiosHostError("Aucune vidéo : choisissez d'abord un fichier ou une adresse (video source …).");
    }
    switch (action) {
      case 'play': needSource(); c.play(); return;
      case 'pause': needSource(); c.pause(); return;
      case 'toggle': needSource(); if (s.status == 'playing') { c.pause(); } else { c.play(); } return;
      case 'stop': needSource(); c.stop(); return;
      case 'volume': {
        final n = parseVideoVolume(value, s.muted ? 0 : s.volume);
        c.setVolume(n);
        if (n > 0) c.setMuted(false);
        return;
      }
      case 'seek': needSource(); c.seek(parseVideoPosition(value, s.duration)); return;
      case 'forward': {
        needSource();
        final t = s.time + parseVideoSkip(value);
        c.seek(s.duration > 0 ? math.min(s.duration, t) : t);
        return;
      }
      case 'back': needSource(); c.seek(math.max(0.0, s.time - parseVideoSkip(value))); return;
      case 'loop': { final f = parseVideoFlag(value); c.setLoop(f ?? !s.loop); return; }
      case 'speed': c.setSpeed(parseVideoSpeed(value, s.speed)); return;
      case 'mute': { final f = parseVideoFlag(value); c.setMuted(f ?? !s.muted); return; }
      case 'fullscreen': c.setFullscreen(parseVideoFlag(value)); return;
    }
    throw BerkiosHostError('Action vidéo inconnue « ' + action + ' ».');
  }
}

const Map<String, String> _keyAliases = <String, String>{
  'espace': ' ', 'space': ' ', 'spacebar': ' ', 'barre': ' ', 'barre-espace': ' ', "barre-d'espace": ' ', 'barre_espace': ' ',
  'haut': 'arrowup', 'up': 'arrowup', 'flèche-haut': 'arrowup', 'fleche-haut': 'arrowup',
  'bas': 'arrowdown', 'down': 'arrowdown', 'flèche-bas': 'arrowdown', 'fleche-bas': 'arrowdown',
  'gauche': 'arrowleft', 'left': 'arrowleft', 'flèche-gauche': 'arrowleft', 'fleche-gauche': 'arrowleft',
  'droite': 'arrowright', 'right': 'arrowright', 'flèche-droite': 'arrowright', 'fleche-droite': 'arrowright',
  'entree': 'enter', 'entrée': 'enter', 'retour': 'enter', 'echap': 'escape', 'échap': 'escape', 'esc': 'escape',
  'tabulation': 'tab', 'suppr': 'delete', 'retour-arriere': 'backspace', 'retour-arrière': 'backspace',
};

String normalizeScriptKey(String name) {
  if (name == ' ') return ' ';
  final k = name.trim().toLowerCase();
  return _keyAliases[k] ?? k;
}

final RegExp _timerRe = RegExp(r'^(?:toutes\s+les|chaque|every)\s+(\d+(?:[.,]\d+)?)\s*(ms|millisecondes?|s|secondes?|seconds?)\s*:?$', caseSensitive: false);
final RegExp _keyUpHeaderRe = RegExp(r'^(?:on|when|quand|lorsque)\s+(?:touche-relachee|touche-relâchée|touche-relache|key-up|keyup|key-release)\s+(.+?)\s*:?$', caseSensitive: false, unicode: true);
final RegExp _keyHeaderRe = RegExp(r'^(?:on|when|quand|lorsque)\s+(?:touche|key)\s+(.+?)\s*:?$', caseSensitive: false);
final RegExp _headerRe = RegExp(r'^(?:on|when|quand|lorsque)\s+([\p{L}]+)\s*:?$', caseSensitive: false, unicode: true);
final RegExp _thenRe = RegExp(r'^(alors|then)$', caseSensitive: false);
/// « fonction total prix quantite » (ou « fonction total avec prix quantite ») : nom puis paramètres, sans parenthèses ni accolades.
final RegExp _functionRe = RegExp(r'^(?:fonction|function|fn)\s+([\p{L}_][\p{L}\p{N}_-]*)((?:\s+\$?[\p{L}_][\p{L}\p{N}_]*)*)\s*:?$', caseSensitive: false, unicode: true);
const String _ident = r'[\p{L}_][\p{L}\p{N}_]*';
const String _modifiers = r'(?:(?:prive|privé|private|protege|protégé|protected|public|statique|static|abstraite|abstract)\s+)*';
const String _identList = _ident + r'(?:\s*,\s*' + _ident + r')*';
final RegExp _classRe = RegExp(r'^(?:(abstraite|abstract)\s+)?(?:classe|class)\s+(?:(abstraite|abstract)\s+(?=' + _ident + r'))?(' + _ident + r')(?:\s+(?:herite|hérite|etend|étend|extends|inherits)\s+(' + _ident + r'))?(?:\s+(?:implemente|implémente|implements)\s+(' + _identList + r'))?\s*:?$', caseSensitive: false, unicode: true);
final RegExp _interfaceRe = RegExp(r'^(?:interface|interfaz|kiolesura)\s+(' + _ident + r')(?:\s+(?:herite|hérite|etend|étend|extends)\s+(' + _identList + r'))?\s*:?$', caseSensitive: false, unicode: true);
final RegExp _propertyRe = RegExp('^(' + _modifiers + r')(?:propriete|propriété|property)\s+(' + _ident + r')((?:\s+(?:lire|read|ecrire|écrire|write))*)\s*:?$', caseSensitive: false, unicode: true);
/// Accesseurs d'une propriété : « lire » (« read ») et « ecrire valeur » (« write valeur »).
final RegExp _accessorRe = RegExp(r'^(lire|read|ecrire|écrire|write)(?:\s+\$?(' + _ident + r'))?\s*:?$', caseSensitive: false, unicode: true);
/// Méthodes natives de tout objet : « $o.est Classe » (« instanceof ») et « $o.nomclasse » (« classname »).
const Set<String> _builtinMethods = <String>{'est', 'instanceof', 'nomclasse', 'classname'};
/// Références « $a.b.c » repérées dans les arguments d'une instruction (lecture préalable des propriétés).
final RegExp _refScanRe = RegExp(r'\$[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)+', unicode: true);
int _indentOf(String text) {
  var n = 0;
  for (final unit in text.codeUnits) {
    if (unit == 0x20) {
      n++;
    } else if (unit == 0x09) {
      n += 2;
    } else {
      break;
    }
  }
  return n;
}

/// Noms (minuscules) de toutes les interfaces d'une classe : les siennes, celles de ses parents, et celles qu'elles étendent (parcours en largeur, ordre stable).
Set<String> _interfaceClosure(Map<String, ScriptClass> classes, ScriptClass cls) {
  final out = <String>{};
  final pending = <String>[];
  ScriptClass? cur = cls;
  for (var guard = 0; cur != null && guard < 50; guard++) {
    pending.addAll(cur.interfaces);
    cur = cur.parent == null ? null : classes[cur.parent!.toLowerCase()];
  }
  for (var k = 0; k < pending.length; k++) {
    final name = pending[k].toLowerCase();
    if (!out.add(name)) continue;
    final iface = classes[name];
    if (iface != null && iface.isInterface) pending.addAll(iface.interfaces);
  }
  return out;
}
final RegExp _fieldRe = RegExp('^(' + _modifiers + r')(?:champ|field|attribut|attribute)\s+(' + _ident + r')(?:\s+(.*))?$', caseSensitive: false, unicode: true);
final RegExp _methodRe = RegExp('^(' + _modifiers + r')(?:methode|méthode|method)\s+(' + _ident + r')((?:\s+\$?' + _ident + r')*)\s*:?$', caseSensitive: false, unicode: true);
final RegExp _ctorRe = RegExp(r'^(?:constructeur|constructor)((?:\s+\$?' + _ident + r')*)\s*:?$', caseSensitive: false, unicode: true);
/// « $objet.methode », « Classe.methode », « parent.methode » : appel de méthode.
final RegExp _methodRef = RegExp(r'^(\$?' + _ident + r')\.(' + _ident + r')$', unicode: true);
/// Variable ou champ d'objet : $x, $objet.champ, $Classe.statique.
final RegExp _variableRef = RegExp(r'^\$[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*$', unicode: true);
const String _objPrefix = 'obj:';
final RegExp _withRe = RegExp(r'^(avec|with)$', caseSensitive: false);
final RegExp _afterKeywordRe = RegExp(r'^(alors|then|sinon|else|autrement|fois|times|x)$', caseSensitive: false);
const int _maxFunctionParams = 8;
/// Profondeur maximale d'appels imbriqués (récursion comprise) et nombre maximal d'appels par exécution d'événement.
const int _maxCallDepth = 100;
const int _maxCalls = 20000;
const Set<String> _callWords = <String>{'appeler', 'call'};
/// Noms de fonctions du script en cours d'analyse (analyse synchrone).
Set<String> _parsingFunctionNames = <String>{};
final RegExp _timesRe = RegExp(r'^(fois|times|x)$', caseSensitive: false);
final RegExp _numericLiteral = RegExp(r'^[+-]?\d+(?:[.,]\d+)?$');
final RegExp _variableRe = RegExp(r'^\$[\p{L}_][\p{L}\p{N}_]*$', unicode: true);
final RegExp _fieldVarRe = RegExp(r'^\$[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)+$', unicode: true);

String? resolveScriptCommand(String name) => _commandAliases[name] ?? (_resolveMessageType(name) != null ? 'message' : null);

// ───────────────────────────── messages typés (v0.7.116) ─────────────────────────────
// message.info | succes | avertir | erreur | modal | confirmer | demander — mêmes règles que studio/src/model/message-command.ts.
class _MessageTypeDef {
  const _MessageTypeDef(this.kind, this.modal, this.names, this.title);
  final String kind;
  final bool modal;
  final List<String> names;
  final String title;
}

const Map<String, _MessageTypeDef> _messageTypes = <String, _MessageTypeDef>{
  'info': _MessageTypeDef('info', true, <String>['info', 'information', 'infos'], 'Information'),
  'success': _MessageTypeDef('success', true, <String>['succes', 'succès', 'reussite', 'réussite', 'ok', 'success'], 'Succès'),
  'warning': _MessageTypeDef('warning', true, <String>['avertir', 'avertissement', 'attention', 'alerte', 'warning', 'warn'], 'Avertissement'),
  'error': _MessageTypeDef('error', true, <String>['erreur', 'echec', 'échec', 'error'], 'Erreur'),
  'modal': _MessageTypeDef('info', true, <String>['modal', 'modale', 'dialogue', 'dialog', 'fenetre', 'fenêtre'], 'Information'),
  'confirm': _MessageTypeDef('confirm', true, <String>['confirmer', 'confirmation', 'confirm', 'question'], 'Confirmation'),
  'ask': _MessageTypeDef('ask', true, <String>['demander', 'saisir', 'saisie', 'ask', 'prompt'], 'Saisie'),
};
final Map<String, String> _messageTypeByName = <String, String>{
  for (final entry in _messageTypes.entries) for (final name in entry.value.names) name: entry.key,
};
const String _messageTypeList = 'info, succes, avertir, erreur, modal, confirmer, demander';
const Set<String> _messageModalWords = <String>{'modal', 'modale', 'dialogue', 'dialog', 'popup', 'fenetre', 'fenêtre'};
const Set<String> _messageToastWords = <String>{'toast', 'bandeau', 'notification'};
const Set<String> _messageTitleWords = <String>{'titre', 'title'};
const Set<String> _messageButtonWords = <String>{'bouton', 'boutons', 'button', 'buttons'};
const Set<String> _messageIntoWords = <String>{'dans', 'into'};
const Set<String> _messageThenWords = <String>{'alors', 'then'};
const Set<String> _messageElseWords = <String>{'sinon', 'else', 'autrement'};
const Set<String> _messageDangerWords = <String>{'danger', 'dangereux', 'destructif'};
final Set<String> _messageReserved = <String>{
  ..._messageModalWords, ..._messageToastWords, ..._messageTitleWords, ..._messageButtonWords,
  ..._messageIntoWords, ..._messageThenWords, ..._messageElseWords, ..._messageDangerWords,
};
const String _messageUsage = 'message[.type] "texte" [modal|bandeau] [titre "Titre"] [boutons "OK" ["Non"]] [danger] ["\$cible"] [alors commande … [sinon commande …]]';
final RegExp _typedMessageRe = RegExp(r'^message\.([\p{L}-]+)$', unicode: true);
final RegExp _typedMessageLooseRe = RegExp(r'^message\.[\p{L}-]*$', unicode: true);
final RegExp _messageParenthesesRe = RegExp(r'^(message\.[\p{L}-]+)\s*\((.*)\)\s*:?$', unicode: true);

/// Identifiant du type pour « message.confirmer » (nom en minuscules), ou null.
String? _resolveMessageType(String commandName) {
  final m = _typedMessageRe.firstMatch(commandName.trim().toLowerCase());
  return m == null ? null : _messageTypeByName[m.group(1)!];
}

bool _looksLikeTypedMessage(String commandName) => _typedMessageLooseRe.hasMatch(commandName.trim().toLowerCase());

/// Forme avec parenthèses : « message.confirmer("Supprimer ?", "$ok") » devient « message.confirmer "Supprimer ?" "$ok" ».
String _normalizeMessageParentheses(String line) {
  final m = _messageParenthesesRe.firstMatch(line.trim());
  if (m == null) return line;
  final out = StringBuffer();
  var quote = '';
  var lastIsSpace = false;
  for (final ch in m.group(2)!.split('')) {
    if (quote.isNotEmpty) {
      out.write(ch);
      if (ch == quote) quote = '';
      lastIsSpace = false;
      continue;
    }
    if (ch == '"' || ch == "'") {
      quote = ch;
      out.write(ch);
      lastIsSpace = false;
      continue;
    }
    final c = ch == ',' ? ' ' : ch;
    final isSpace = c.trim().isEmpty;
    if (isSpace && lastIsSpace) continue;
    out.write(c);
    lastIsSpace = isSpace;
  }
  return m.group(1)! + ' ' + out.toString().trim();
}

/// « oui » / « non » se comparent avec true / false / vrai / faux : null si le texte n'est pas un de ces mots.
bool? _booleanWord(String text) {
  final t = text.trim().toLowerCase();
  if (t == 'oui' || t == 'yes' || t == 'true' || t == 'vrai') return true;
  if (t == 'non' || t == 'no' || t == 'false' || t == 'faux') return false;
  return null;
}

class _MessageSyntaxError implements Exception {
  _MessageSyntaxError(this.message);
  final String message;
  @override
  String toString() => message;
}

class _MessageBranch {
  _MessageBranch(this.name, this.args, this.quoted);
  final String name;
  final List<String> args;
  final List<bool> quoted;
}

class _MessageSpec {
  _MessageSpec(this.type, this.kind, this.text, this.textQuoted, this.modal);
  final String type;
  final String kind;
  final String text;
  final bool textQuoted;
  bool modal;
  bool danger = false;
  String? title;
  String? okLabel;
  String? cancelLabel;
  String? target;
  _MessageBranch? yes;
  _MessageBranch? no;
}

_MessageBranch _messageBranch(List<String> tokens, List<bool> quoted, String label) {
  if (tokens.isEmpty || quoted[0]) throw _MessageSyntaxError('Après « ' + label + ' », écrivez une commande (ex. ' + label + ' message.info "Fait").');
  return _MessageBranch(tokens.first, tokens.sublist(1), quoted.sublist(1));
}

/// Analyse les arguments d'un message typé ; lève _MessageSyntaxError (message prêt à afficher).
_MessageSpec _parseMessageArgs(String type, List<String> args, List<bool> quoted) {
  final def = _messageTypes[type];
  if (def == null) throw _MessageSyntaxError('Type de message inconnu « ' + type + ' » (' + _messageTypeList + ').');
  final interactive = def.kind == 'confirm' || def.kind == 'ask';
  bool isWord(int i, Set<String> words) => !quoted[i] && words.contains(args[i].toLowerCase());
  var i = 0;
  var text = '';
  final textQuoted = args.isNotEmpty && quoted[0];
  if (textQuoted) {
    text = args[0];
    i = 1;
  } else {
    final words = <String>[];
    while (i < args.length && !quoted[i] && !_messageReserved.contains(args[i].toLowerCase())) {
      words.add(args[i]);
      i++;
    }
    text = words.join(' ');
  }
  if (text.trim().isEmpty && def.kind != 'info' && def.kind != 'success') throw _MessageSyntaxError('Texte manquant. Syntaxe : ' + _messageUsage);
  final spec = _MessageSpec(type, def.kind, text, textQuoted, def.modal);
  for (; i < args.length; i++) {
    if (isWord(i, _messageModalWords)) {
      spec.modal = true;
      continue;
    }
    if (isWord(i, _messageToastWords)) {
      if (interactive) throw _MessageSyntaxError('« ' + args[i] + ' » est impossible avec ' + (type == 'confirm' ? 'message.confirmer' : 'message.demander') + ' : la réponse se donne dans une fenêtre.');
      spec.modal = false;
      continue;
    }
    if (isWord(i, _messageDangerWords)) {
      spec.danger = true;
      continue;
    }
    if (isWord(i, _messageTitleWords)) {
      if (i + 1 >= args.length) throw _MessageSyntaxError('« titre » attend un texte : titre "Mon titre".');
      spec.title = args[++i];
      continue;
    }
    if (isWord(i, _messageButtonWords)) {
      if (i + 1 >= args.length || !quoted[i + 1]) throw _MessageSyntaxError('« boutons » attend un ou deux textes entre guillemets : boutons "Supprimer" "Garder".');
      spec.okLabel = args[++i];
      if (i + 1 < args.length && quoted[i + 1]) spec.cancelLabel = args[++i];
      continue;
    }
    if (isWord(i, _messageIntoWords)) {
      if (!interactive) throw _MessageSyntaxError('« dans » ne s\'utilise qu\'avec message.confirmer et message.demander.');
      if (i + 1 >= args.length) throw _MessageSyntaxError('« dans » attend une cible : dans "\$reponse".');
      spec.target = args[++i];
      continue;
    }
    if (isWord(i, _messageThenWords) || isWord(i, _messageElseWords)) {
      // « alors A sinon B », « alors A » ou « sinon B » (réponse Non / saisie annulée seulement).
      final startsWithElse = isWord(i, _messageElseWords);
      final rest = args.sublist(i + 1);
      final restQuoted = quoted.sublist(i + 1);
      final elseAt = startsWithElse ? -1 : _indexWhereWord(rest, restQuoted, _messageElseWords);
      if ((startsWithElse || elseAt >= 0) && !interactive) throw _MessageSyntaxError('« sinon » n\'a de sens qu\'avec message.confirmer (Non) ou message.demander (annulé).');
      if (startsWithElse) {
        spec.no = _messageBranch(rest, restQuoted, 'sinon');
      } else {
        final yesEnd = elseAt < 0 ? rest.length : elseAt;
        spec.yes = _messageBranch(rest.sublist(0, yesEnd), restQuoted.sublist(0, yesEnd), 'alors');
        if (elseAt >= 0) spec.no = _messageBranch(rest.sublist(elseAt + 1), restQuoted.sublist(elseAt + 1), 'sinon');
      }
      return spec;
    }
    if (interactive && spec.target == null) {
      spec.target = args[i];
      continue;
    }
    throw _MessageSyntaxError('Argument inattendu « ' + args[i] + ' ». Syntaxe : ' + _messageUsage);
  }
  return spec;
}

/// Analyse les arguments d'une instruction de message typé ; l'erreur de syntaxe devient une erreur de script (avec sa ligne).
_MessageSpec _messageSpecOf(ScriptStatement st) {
  try {
    return _parseMessageArgs(st.variant!, st.args, st.quoted);
  } on _MessageSyntaxError catch (error) {
    throw ScriptError(error.message, st.line);
  }
}

int _indexWhereWord(List<String> tokens, List<bool> quoted, Set<String> words) {
  for (var k = 0; k < tokens.length; k++) {
    if (!quoted[k] && words.contains(tokens[k].toLowerCase())) return k;
  }
  return -1;
}

/// Découpe une ligne en mots ; les guillemets " ou ' regroupent un texte (échappement avec \).
List<_Token> _tokenizeLine(String line) {
  final out = <_Token>[];
  var i = 0;
  while (i < line.length) {
    final ch = line[i];
    if (ch.trim().isEmpty) {
      i++;
      continue;
    }
    if (ch == '"' || ch == "'" || ch == '“' || ch == '«') {
      final close = ch == '“' ? '”' : (ch == '«' ? '»' : ch);
      final buffer = StringBuffer();
      i++;
      while (i < line.length && line[i] != close) {
        if (line[i] == '\\' && i + 1 < line.length) {
          // Mêmes échappements que le Studio (component-script.ts) : \n \r \t deviennent des caractères de contrôle, \x donne x.
          final escaped = line[i + 1];
          buffer.write(escaped == 'n' ? '\n' : (escaped == 'r' ? '\r' : (escaped == 't' ? '\t' : escaped)));
          i += 2;
        } else {
          buffer.write(line[i]);
          i++;
        }
      }
      i++;
      out.add(_Token(buffer.toString(), true));
    } else {
      final buffer = StringBuffer();
      while (i < line.length && line[i].trim().isNotEmpty) {
        buffer.write(line[i]);
        i++;
      }
      out.add(_Token(buffer.toString(), false));
    }
  }
  return out;
}

/// Valide une ligne déjà découpée (commande intégrée uniquement) et en fait une instruction ; null + diagnostic sinon.
ScriptStatement? _buildStatement(List<_Token> tokens, int line, ParsedScript parsed) {
  final commandName = tokens.first.text.replaceFirst(RegExp(r':$'), '').toLowerCase();
  final command = resolveScriptCommand(commandName);
  if (command == null) {
    parsed.addDiagnostic(line, _looksLikeTypedMessage(commandName)
        ? 'Type de message inconnu « ' + tokens.first.text + ' » (message.' + _messageTypeList.replaceAll(', ', ', message.') + ').'
        : 'Commande inconnue « ' + tokens.first.text + ' »');
    return null;
  }
  final rest = tokens.sublist(1);
  final variant = _resolveMessageType(commandName);
  if (variant != null) {
    try {
      final spec = _parseMessageArgs(variant, rest.map((t) => t.text).toList(), rest.map((t) => t.quoted).toList());
      for (final branch in <_MessageBranch?>[spec.yes, spec.no]) {
        if (branch == null) continue;
        final nested = branch.name.toLowerCase();
        final id = resolveScriptCommand(nested);
        if ((id == null && !_libraryByName.containsKey(nested) && !_parsingFunctionNames.contains(nested)) || (id != null && _controlCommands.contains(id))) {
          throw _MessageSyntaxError('Commande inconnue ou interdite après alors / sinon : « ' + branch.name + ' ».');
        }
      }
    } on _MessageSyntaxError catch (error) {
      parsed.addDiagnostic(line, error.message);
      return null;
    }
  }
  if (command == 'if' || command == 'unless') {
    final thenAt = rest.indexWhere((t) => !t.quoted && _thenRe.hasMatch(t.text));
    final nestedName = thenAt >= 0 && thenAt + 1 < rest.length ? rest[thenAt + 1].text.toLowerCase() : '';
    final nestedId = resolveScriptCommand(nestedName);
    final nestedLibrary = _libraryByName.containsKey(nestedName);
    if (thenAt != 3 || (nestedId == null && !nestedLibrary && !_parsingFunctionNames.contains(nestedName)) || (nestedId != null && _controlCommands.contains(nestedId))) {
      parsed.addDiagnostic(line, command == 'if' ? 'Syntaxe : si "Cible" >= 100 alors commande …' : 'Syntaxe : sauf-si "Cible" >= 100 alors commande …');
      return null;
    }
    if (!_comparators.contains(rest[1].text)) {
      parsed.addDiagnostic(line, 'Comparateur inconnu « ' + rest[1].text + ' » (= != < <= > >=)');
      return null;
    }
  }
  if (command == 'repeat') {
    final at = rest.length > 1 && !rest[1].quoted && _timesRe.hasMatch(rest[1].text) ? 2 : 1;
    final nestedName = at < rest.length ? rest[at].text.toLowerCase() : '';
    final nestedId = resolveScriptCommand(nestedName);
    final nestedLibrary = _libraryByName.containsKey(nestedName);
    if (rest.isEmpty || (nestedId == null && !nestedLibrary && !_parsingFunctionNames.contains(nestedName)) || (nestedId != null && _controlCommands.contains(nestedId))) {
      parsed.addDiagnostic(line, 'Syntaxe : repeter 3 [fois] commande …');
      return null;
    }
  }
  if (command == 'cards') {
    final header = parseCardsHeader(rest.map((t) => t.text).toList(), rest.map((t) => t.quoted).toList());
    if (header is String) {
      parsed.addDiagnostic(line, header);
      return null;
    }
  }
  return ScriptStatement(line, command, rest.map((t) => t.text).toList(), rest.map((t) => t.quoted).toList())..variant = variant;
}

// ───────────────────────────── bibliothèques (extensions) ─────────────────────────────
// Une bibliothèque est un fichier de données (« berkios-library/1 ») : ses commandes sont des macros BERKIOS CODE qui se
// développent, à l'analyse, en commandes intégrées. Elle est validée par le Studio et le Bridge avant d'arriver ici.
class LibraryCommandDef {
  LibraryCommandDef(this.names, this.usage, this.minArgs, this.maxArgs, this.body);
  final List<String> names;
  final String usage;
  final int minArgs;
  final int? maxArgs;
  final List<String> body;
}

class _RegisteredCommand {
  _RegisteredCommand(this.libraryId, this.command);
  final String libraryId;
  final LibraryCommandDef command;
}

final Map<String, _RegisteredCommand> _libraryByName = <String, _RegisteredCommand>{};

/// Active les bibliothèques du projet (liste JSON). Remplace les précédentes ; retourne les conflits de noms.
List<String> setActiveLibraries(List<dynamic> libraries) {
  _libraryByName.clear();
  final notes = <String>[];
  final ambiguous = <String>{};
  for (final lib in libraries.whereType<Map>()) {
    final libId = lib['id']?.toString() ?? '';
    for (final c in (lib['commands'] as List? ?? const []).whereType<Map>()) {
      final def = LibraryCommandDef(
        (c['names'] as List? ?? const []).map((n) => n.toString().toLowerCase()).toList(),
        c['usage']?.toString() ?? '',
        (c['minArgs'] as num?)?.toInt() ?? 0,
        (c['maxArgs'] as num?)?.toInt(),
        (c['body'] as List? ?? const []).map((l) => l.toString()).toList(),
      );
      for (final name in def.names) {
        _libraryByName[libId + '.' + name] = _RegisteredCommand(libId, def);
        if (resolveScriptCommand(name) != null) {
          notes.add('« ' + name + ' » (' + libId + ') existe déjà dans BERKIOS CODE : utilisez ' + libId + '.' + name + '.');
          continue;
        }
        final previous = _libraryByName[name];
        if (previous != null && previous.libraryId != libId) {
          ambiguous.add(name);
          notes.add('« ' + name + ' » est défini par ' + previous.libraryId + ' et ' + libId + ' : utilisez le nom qualifié.');
        } else {
          _libraryByName[name] = _RegisteredCommand(libId, def);
        }
      }
    }
  }
  for (final name in ambiguous) {
    _libraryByName.remove(name);
  }
  return notes;
}

/// Développe une commande de bibliothèque en instructions intégrées (%1…%9 et %* = arguments de l'appel).
List<ScriptStatement?> _expandLibraryCommand(_RegisteredCommand entry, String callName, List<_Token> args, int line, ParsedScript parsed) {
  final command = entry.command;
  if (args.length < command.minArgs || (command.maxArgs != null && args.length > command.maxArgs!)) {
    parsed.addDiagnostic(line, 'Syntaxe : ' + command.usage);
    return <ScriptStatement?>[];
  }
  final out = <ScriptStatement?>[];
  for (final bodyLine in command.body) {
    final text = bodyLine.trim();
    if (text.isEmpty || text.startsWith('#') || text.startsWith('//')) continue;
    final tokens = <_Token>[];
    for (final token in _tokenizeLine(text)) {
      if (!token.quoted && token.text == '%*') {
        tokens.addAll(args);
      } else if (!token.quoted && RegExp(r'^%\d$').hasMatch(token.text)) {
        final at = int.parse(token.text.substring(1)) - 1;
        tokens.add(at < args.length ? args[at] : _Token('', true));
      } else {
        tokens.add(_Token(token.text.replaceAllMapped(RegExp(r'%(\d)'), (m) {
          final at = int.parse(m.group(1)!) - 1;
          return at < args.length ? args[at].text : '';
        }), token.quoted));
      }
    }
    final before = parsed.diagnostics.length;
    final statement = _buildStatement(tokens, line, parsed);
    if (statement == null) {
      if (parsed.diagnostics.length > before) {
        parsed.diagnostics[parsed.diagnostics.length - 1] = callName + ' (' + entry.libraryId + ') : ' + parsed.diagnostics.last;
      }
      return <ScriptStatement?>[];
    }
    out.add(statement);
  }
  return out;
}

String _pythonLiteral(String value) {
  final v = value.trim();
  if (RegExp(r'^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,15})?$').hasMatch(v)) return v;
  if (v == 'true') return 'True';
  if (v == 'false') return 'False';
  return jsonEncode(value);
}

String _substitutePythonVariables(String code, String? Function(String) read) {
  final out = StringBuffer();
  var i = 0;
  while (i < code.length) {
    final ch = code[i];
    if (ch == '#') {
      final end = code.indexOf('\n', i);
      final stop = end < 0 ? code.length : end;
      out.write(code.substring(i, stop));
      i = stop;
      continue;
    }
    if (ch == '"' || ch == "'") {
      final tripleDelimiter = List<String>.filled(3, ch).join();
      final triple = i + 2 < code.length && code.substring(i, i + 3) == tripleDelimiter;
      final delimiter = triple ? tripleDelimiter : ch;
      var j = i + delimiter.length;
      while (j < code.length && !code.startsWith(delimiter, j)) {
        if (code.codeUnitAt(j) == 92 && j + 1 < code.length) j++;
        j++;
      }
      j = (j + delimiter.length).clamp(0, code.length).toInt();
      out.write(code.substring(i, j));
      i = j;
      continue;
    }
    if (ch == r'$' && (out.isEmpty || !RegExp(r'[\w$]').hasMatch(out.toString().substring(out.length - 1)))) {
      final match = RegExp(r'^\$([A-Za-z_][A-Za-z0-9_]*)').firstMatch(code.substring(i));
      if (match != null) {
        final ref = r'$' + match.group(1)!;
        final value = read(ref);
        out.write(value == null ? 'None' : _pythonLiteral(value));
        i += match.group(0)!.length;
        continue;
      }
    }
    out.write(ch);
    i++;
  }
  return out.toString();
}

ParsedScript parseScript(String source, {String interfaceSource = '', bool interfaceScope = false}) {
  final parsed = ParsedScript();
  String? currentKey;
  String? currentKeyUp;
  ScriptTimerBlock? currentTimer;
  ScriptFunction? currentFunction;
  ScriptClass? currentClass;
  ScriptProperty? currentProperty;
  var propertyIndent = 0;
  int? accessorIndent;
  var current = interfaceScope ? 'load' : 'click';
  final lines = source.split(RegExp(r'\r?\n'));
  // Blocs ouverts (« cartes … ») : leur corps est formé des lignes suivantes, plus indentées que l'en-tête.
  final blocks = <(ScriptStatement, int)>[];
  final blockHeaders = <ScriptStatement>[];
  // « transaction … fin-transaction » : bloc délimité par un marqueur de fin ; il ne s'imbrique pas et reste dans un même événement / fonction.
  ScriptStatement? txStatement;
  List<ScriptStatement>? txHome;
  List<ScriptStatement> homeOf() {
    if (blocks.isNotEmpty) return blocks.last.$1.body!;
    if (currentFunction != null) return currentFunction!.statements;
    if (currentTimer != null) return currentTimer!.statements;
    if (currentKeyUp != null) return parsed.keysUp[currentKeyUp]!;
    if (currentKey != null) return parsed.keys[currentKey]!;
    return parsed.handlers.putIfAbsent(current, () => <ScriptStatement>[]);
  }

  // Fonctions de l'interface : héritées (utilisables, redéfinissables) par le code des composants.
  final own = <String>{};
  ScriptFunctionTable? inherited;
  if (!interfaceScope && interfaceSource.trim().isNotEmpty) {
    final iface = parseScript(interfaceSource, interfaceScope: true);
    if (iface.diagnostics.isNotEmpty) {
      parsed.addDiagnostic(1, 'Code de l\'interface, ligne ' + iface.diagnosticLines.first.toString() + ' : ' + iface.diagnostics.first);
    } else {
      inherited = iface.functions;
    }
  }

  // Première passe : les fonctions peuvent être appelées avant d'être déclarées.
  final names = <String>{};
  final pythonNames = <String>{};
  inherited?.byName.forEach((key, fn) {
    parsed.functions.byName[key] = fn;
    names.add(key);
  });
  for (final line in lines) {
    final m = _functionRe.firstMatch(line.trim());
    if (m != null) names.add(m.group(1)!.toLowerCase());
  }
  inherited?.classes.forEach((key, cls) => parsed.functions.classes[key] = cls);
  parsed.functions.methodNames.addAll(inherited?.methodNames ?? const <String>{});
  for (final line in lines) {
    final mm = _methodRe.firstMatch(line.trim());
    if (mm != null) parsed.functions.methodNames.add(mm.group(2)!.toLowerCase());
    if (_classRe.hasMatch(line.trim()) || _interfaceRe.hasMatch(line.trim())) parsed.functions.methodNames.addAll(_builtinMethods);
  }
  bool isMethodRef(String text) {
    final m = _methodRef.firstMatch(text);
    return m != null && parsed.functions.methodNames.contains(m.group(2)!.toLowerCase());
  }
  _parsingFunctionNames = names;
  bool isInlinePythonStart(String value, {bool sticky = false}) {
    if (value.isEmpty || value.startsWith(r'$') || value.startsWith('#')) return false;
    if (RegExp(r'^(?:import\s+[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*|from\s+\S+\s+import\s+|(?:async\s+)?def\s+[A-Za-z_]\w*\s*\(|class\s+[A-Za-z_]\w*|@[A-Za-z_]\w*)').hasMatch(value)) return true;
    if (RegExp(r'^(?:for\s+.+\s+in\s+.+|while\s+.+|with\s+.+|if\s+.+|elif\s+.+|except(?:\s+.*)?|try|else|finally)\s*:\s*$').hasMatch(value)) return true;
    if (sticky && RegExp(r'^(?:pass|break|continue|raise(?:\s+.+)?|assert\s+.+|return(?:\s+.*)?)$').hasMatch(value)) return true;
    final call = RegExp(r'^([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*\(').firstMatch(value);
    if (call != null) {
      final head = call.group(1)!.toLowerCase();
      const builtins = <String>{'print','map','range','set','open','input','filter','sorted','list','dict','len','str','int','float','min','max','sum','abs','round','zip','enumerate','type','isinstance','getattr','setattr','hasattr','format','repr','json','exec','eval'};
      if (head.startsWith('message.') || (!head.contains('.') && (resolveScriptCommand(head) != null || _libraryByName.containsKey(head) || names.contains(head)) && !builtins.contains(head))) return false;
      return true;
    }
    final assign = RegExp(r'^([A-Za-z_]\w*(?:\s*(?:\.[A-Za-z_]\w*|\[[^\]]*\]))*)\s*(=|\+=|-=|\*=|/=|//=|%=|\*\*=|\|=|&=|:=)(?!=)\s*(.*)$').firstMatch(value);
    if (assign != null) {
      final target = assign.group(1)!; final op = assign.group(2)!; final rhs = assign.group(3)!;
      final root = target.split(RegExp(r'[.\[\s]')).first;
      if (rhs.trim().isEmpty && op == '=') return false;
      if (op != '=' || target.contains('.') || target.contains('[') || pythonNames.contains(root)) return true;
      if (RegExp(r'\b(?:None|True|False|lambda)\b|[\[\{]|[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*\s*\(|\b[fFrRbB]').hasMatch(rhs)) return true;
      if (sticky && resolveScriptCommand(root.toLowerCase()) == null && !_libraryByName.containsKey(root.toLowerCase())) return true;
    }
    return false;
  }

  for (var i = 0; i < lines.length; i++) {
    final raw = lines[i].trim();
    if (raw.isEmpty || raw.startsWith('#') || raw.startsWith('//')) continue;
    final lineIndent = _indentOf(lines[i]);
    while (blocks.isNotEmpty && lineIndent <= blocks.last.$2) {
      blocks.removeLast();
    }
    final classHeader = _classRe.firstMatch(raw);
    final interfaceHeader = classHeader != null ? null : _interfaceRe.firstMatch(raw);
    if (classHeader != null || interfaceHeader != null) {
      currentTimer = null;
      currentKey = null;
      currentKeyUp = null;
      currentFunction = null;
      currentProperty = null;
      final isInterface = interfaceHeader != null;
      final cname = isInterface ? interfaceHeader!.group(1)! : classHeader!.group(3)!;
      final ckey = cname.toLowerCase();
      if (parsed.functions.classes.containsKey(ckey) && !(inherited?.classes.containsKey(ckey) ?? false)) {
        parsed.addDiagnostic(i + 1, (isInterface ? 'L\'interface' : 'La classe') + ' « ' + cname + ' » est déclarée deux fois (une classe et une interface ne peuvent pas porter le même nom).');
        currentClass = null;
        continue;
      }
      final listed = (isInterface ? interfaceHeader!.group(2) : classHeader!.group(5)) ?? '';
      final created = ScriptClass(cname, i + 1, isInterface ? null : classHeader!.group(4), isInterface || classHeader!.group(1) != null || classHeader.group(2) != null);
      created.isInterface = isInterface;
      created.interfaces.addAll(listed.split(',').map((x) => x.trim()).where((x) => x.isNotEmpty));
      currentClass = created;
      parsed.functions.classes[ckey] = created;
      continue;
    }
    final cls = currentClass;
    if (cls != null && !_functionRe.hasMatch(raw) && !_timerRe.hasMatch(raw) && !_keyUpHeaderRe.hasMatch(raw) && !_keyHeaderRe.hasMatch(raw) && !_headerRe.hasMatch(raw)) {
      final activeProperty = currentProperty;
      final accessor = activeProperty != null ? _accessorRe.firstMatch(raw) : null;
      if (accessor != null && activeProperty != null && _indentOf(lines[i]) > propertyIndent && (accessorIndent == null || _indentOf(lines[i]) == accessorIndent)) {
        final isGet = RegExp(r'^(lire|read)$', caseSensitive: false).hasMatch(accessor.group(1)!);
        accessorIndent = _indentOf(lines[i]);
        currentTimer = null;
        currentKey = null;
        currentKeyUp = null;
        currentFunction = null;
        if (isGet && accessor.group(2) != null) {
          parsed.addDiagnostic(i + 1, '« lire » n\'a pas de paramètre (écrivez « lire » seul).');
          continue;
        }
        if ((isGet ? activeProperty.getter : activeProperty.setter) != null) {
          parsed.addDiagnostic(i + 1, 'La propriété « ' + activeProperty.name + ' » a déjà un accesseur « ' + (isGet ? 'lire' : 'ecrire') + ' ».');
          continue;
        }
        final given = isGet ? <String>[] : <String>[r'$' + (accessor.group(2) ?? 'valeur')];
        final accessorParams = activeProperty.isStatic ? given : <String>[r'$self', ...given];
        final akey = (cls.name + '.' + (isGet ? 'get' : 'set') + ':' + activeProperty.name).toLowerCase();
        currentFunction = ScriptFunction(akey, i + 1, accessorParams)
          ..owner = cls.name
          ..method = ((isGet ? 'get' : 'set') + ':' + activeProperty.name).toLowerCase()
          ..kind = activeProperty.isStatic ? 'static' : 'method'
          ..visibility = 'public'
          ..isAbstract = false;
        own.add(akey);
        parsed.functions.byName[akey] = currentFunction;
        if (isGet) {
          activeProperty.getter = akey;
        } else {
          activeProperty.setter = akey;
        }
        continue;
      }
      final property = accessor != null ? null : _propertyRe.firstMatch(raw);
      if (property != null) {
        final pmods = property.group(1)!.toLowerCase().split(RegExp(r'\s+')).where((m) => m.isNotEmpty).toList();
        bool phas(List<String> words) => pmods.any(words.contains);
        final pname = property.group(2)!;
        currentTimer = null;
        currentKey = null;
        currentKeyUp = null;
        currentFunction = null;
        currentProperty = null;
        final contractWords = property.group(3)!.toLowerCase().split(RegExp(r'\s+')).where((m) => m.isNotEmpty).toList();
        if (phas(<String>['abstraite', 'abstract'])) {
          parsed.addDiagnostic(i + 1, 'Une propriété ne peut pas être abstraite (déclarez-la dans une interface : « propriete nom »).');
          continue;
        }
        if (cls.isInterface) {
          if (pmods.isNotEmpty) {
            parsed.addDiagnostic(i + 1, 'Dans une interface, écrivez « propriete nom [lire] [ecrire] » sans modificateur.');
            continue;
          }
          if (cls.properties.any((x) => x.name.toLowerCase() == pname.toLowerCase())) {
            parsed.addDiagnostic(i + 1, 'La propriété « ' + pname + ' » est déclarée deux fois dans l\'interface « ' + cls.name + ' ».');
            continue;
          }
          final want = ScriptProperty(pname, i + 1, 'public', cls.name, false)
            ..isContract = true
            ..contractRead = contractWords.isEmpty || contractWords.any((w) => w == 'lire' || w == 'read')
            ..contractWrite = contractWords.any((w) => w == 'ecrire' || w == 'écrire' || w == 'write');
          cls.properties.add(want);
          continue;
        }
        if (contractWords.isNotEmpty) {
          parsed.addDiagnostic(i + 1, '« lire » / « ecrire » à la suite du nom ne servent que dans une interface ; dans une classe, écrivez-les en retrait sous « propriete ».');
          continue;
        }
        final lower = pname.toLowerCase();
        if (cls.fields.any((f) => f.name.toLowerCase() == lower) || cls.properties.any((x) => x.name.toLowerCase() == lower)) {
          parsed.addDiagnostic(i + 1, '« ' + pname + ' » est déjà déclaré dans la classe « ' + cls.name + ' ».');
          continue;
        }
        final created = ScriptProperty(pname, i + 1, phas(<String>['prive', 'privé', 'private']) ? 'private' : (phas(<String>['protege', 'protégé', 'protected']) ? 'protected' : 'public'), cls.name, phas(<String>['statique', 'static']));
        currentProperty = created;
        cls.properties.add(created);
        propertyIndent = _indentOf(lines[i]);
        accessorIndent = null;
        continue;
      }
      final field = _fieldRe.firstMatch(raw);
      final method = field != null ? null : _methodRe.firstMatch(raw);
      final ctor = (field != null || method != null) ? null : _ctorRe.firstMatch(raw);
      if (field != null || method != null || ctor != null) {
        final mods = (field?.group(1) ?? method?.group(1) ?? '').toLowerCase().split(RegExp(r'\s+')).where((m) => m.isNotEmpty).toList();
        bool has(List<String> words) => mods.any(words.contains);
        final visibility = has(<String>['prive', 'privé', 'private']) ? 'private' : (has(<String>['protege', 'protégé', 'protected']) ? 'protected' : 'public');
        currentProperty = null;
        if (field != null) {
          currentFunction = null;
          final fname = field.group(2)!;
          if (cls.isInterface) {
            parsed.addDiagnostic(i + 1, 'Une interface ne déclare que des signatures « methode nom paramètres » (pas de champ).');
            continue;
          }
          if (cls.properties.any((x) => x.name.toLowerCase() == fname.toLowerCase())) {
            parsed.addDiagnostic(i + 1, '« ' + fname + ' » est déjà une propriété de la classe « ' + cls.name + ' ».');
            continue;
          }
          if (has(<String>['abstraite', 'abstract'])) {
            parsed.addDiagnostic(i + 1, 'Seule une méthode peut être abstraite.');
            continue;
          }
          if (cls.fields.any((f) => f.name.toLowerCase() == fname.toLowerCase())) {
            parsed.addDiagnostic(i + 1, 'Le champ « ' + fname + ' » est déclaré deux fois dans la classe « ' + cls.name + ' ».');
            continue;
          }
          final valueTokens = _tokenizeLine(field.group(3) ?? '');
          final quoted = valueTokens.length != 1 || valueTokens[0].quoted;
          cls.fields.add(ScriptField(fname, i + 1, valueTokens.length == 1 ? valueTokens[0].text : valueTokens.map((t) => t.text).join(' '), quoted, visibility, has(<String>['statique', 'static']), cls.name));
          continue;
        }
        final isCtor = ctor != null;
        final mname = isCtor ? 'constructeur' : method!.group(2)!;
        final words = (isCtor ? ctor.group(1)! : method!.group(3)!).trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
        final declared = words.map((w) => w.startsWith(r'$') ? w : r'$' + w).toList();
        final isStatic = has(<String>['statique', 'static']);
        final isAbstract = has(<String>['abstraite', 'abstract']) || cls.isInterface;
        final key = (cls.name + '.' + mname).toLowerCase();
        currentTimer = null;
        currentKey = null;
        currentKeyUp = null;
        currentFunction = null;
        if (cls.isInterface && (isCtor || isStatic || visibility != 'public')) {
          parsed.addDiagnostic(i + 1, 'Une interface ne contient que des méthodes d\'instance publiques (ni constructeur, ni statique, ni privé).');
          continue;
        }
        if (isCtor && (isStatic || isAbstract)) {
          parsed.addDiagnostic(i + 1, 'Un constructeur ne peut être ni statique ni abstrait.');
          continue;
        }
        if (isStatic && isAbstract) {
          parsed.addDiagnostic(i + 1, 'Une méthode ne peut pas être à la fois statique et abstraite.');
          continue;
        }
        if (isAbstract && !cls.isAbstract) {
          parsed.addDiagnostic(i + 1, 'La méthode abstraite « ' + mname + ' » exige une classe abstraite (« abstraite classe ' + cls.name + ' »).');
          continue;
        }
        if (own.contains(key)) {
          parsed.addDiagnostic(i + 1, 'La méthode « ' + mname + ' » est déclarée deux fois dans la classe « ' + cls.name + ' ».');
          continue;
        }
        if (cls.fields.any((f) => f.name.toLowerCase() == mname.toLowerCase())) {
          parsed.addDiagnostic(i + 1, '« ' + mname + ' » est déjà un champ de la classe « ' + cls.name + ' ».');
          continue;
        }
        final params = isStatic ? declared : <String>[r'$self', ...declared];
        if (declared.length > _maxFunctionParams) {
          parsed.addDiagnostic(i + 1, 'Une méthode accepte ' + _maxFunctionParams.toString() + ' paramètres au maximum.');
          continue;
        }
        if (params.toSet().length != params.length) {
          parsed.addDiagnostic(i + 1, 'Deux paramètres portent le même nom (« self » est réservé).');
          continue;
        }
        currentFunction = ScriptFunction(key, i + 1, params)
          ..owner = cls.name
          ..method = mname.toLowerCase()
          ..kind = isCtor ? 'constructor' : (isStatic ? 'static' : 'method')
          ..visibility = visibility
          ..isAbstract = isAbstract;
        own.add(key);
        parsed.functions.byName[key] = currentFunction;
        continue;
      }
      if (currentFunction == null) {
        parsed.addDiagnostic(i + 1, 'Dans la classe « ' + cls.name + ' », déclarez « champ nom [valeur] », « methode nom paramètres » ou « constructeur paramètres ».');
        continue;
      }
    }
    final fnHeader = _functionRe.firstMatch(raw);
    if (fnHeader != null) {
      currentClass = null;
      final name = fnHeader.group(1)!.toLowerCase();
      final words = fnHeader.group(2)!.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).toList();
      if (words.isNotEmpty && _withRe.hasMatch(words.first)) words.removeAt(0);
      final params = words.map((w) => w.startsWith(r'$') ? w : r'$' + w).toList();
      currentTimer = null;
      currentKey = null;
      currentKeyUp = null;
      currentFunction = null;
      if (resolveScriptCommand(name) != null || _libraryByName.containsKey(name)) {
        parsed.addDiagnostic(i + 1, '« ' + fnHeader.group(1)! + ' » est déjà le nom d\'une commande : choisissez un autre nom de fonction.');
        continue;
      }
      if (own.contains(name)) {
        parsed.addDiagnostic(i + 1, 'La fonction « ' + fnHeader.group(1)! + ' » est déclarée deux fois.');
        continue;
      }
      if (params.length > _maxFunctionParams) {
        parsed.addDiagnostic(i + 1, 'Une fonction accepte ' + _maxFunctionParams.toString() + ' paramètres au maximum.');
        continue;
      }
      if (params.toSet().length != params.length) {
        parsed.addDiagnostic(i + 1, 'Deux paramètres portent le même nom.');
        continue;
      }
      currentFunction = ScriptFunction(name, i + 1, params);
      own.add(name);
      parsed.functions.byName[name] = currentFunction;
      continue;
    }
    final timer = _timerRe.firstMatch(raw);
    if (timer != null) {
      final value = double.tryParse(timer.group(1)!.replaceFirst(',', '.')) ?? 0;
      final unit = timer.group(2)!.toLowerCase();
      final ms = unit.startsWith('m') ? value : value * 1000;
      if (!(ms >= 20 && ms <= 3600000)) {
        parsed.addDiagnostic(i + 1, 'La période doit être comprise entre 20 ms et 1 heure.');
        continue;
      }
      if (interfaceScope) {
        parsed.addDiagnostic(i + 1, 'Le code de l\'interface accepte les variables, les fonctions et « quand chargement » (pas de minuterie).');
        continue;
      }
      currentClass = null;
      currentTimer = ScriptTimerBlock(ms.round(), <ScriptStatement>[]);
      currentKey = null;
      currentKeyUp = null;
      currentFunction = null;
      parsed.timers.add(currentTimer);
      continue;
    }
    final keyUpHeader = _keyUpHeaderRe.firstMatch(raw);
    if (keyUpHeader != null) {
      final tokens = _tokenizeLine(keyUpHeader.group(1)!);
      final name = tokens.isEmpty ? '' : tokens.first.text;
      if (name.isEmpty) {
        parsed.addDiagnostic(i + 1, 'Précisez une touche : quand touche-relachee bas');
        continue;
      }
      currentClass = null;
      currentKeyUp = normalizeScriptKey(name);
      currentTimer = null;
      currentKey = null;
      currentFunction = null;
      parsed.keysUp.putIfAbsent(currentKeyUp, () => <ScriptStatement>[]);
      continue;
    }
    final keyHeader = _keyHeaderRe.firstMatch(raw);
    if (keyHeader != null) {
      final tokens = _tokenizeLine(keyHeader.group(1)!);
      final name = tokens.isEmpty ? '' : tokens.first.text;
      if (interfaceScope) {
        parsed.addDiagnostic(i + 1, 'Le code de l\'interface accepte les variables, les fonctions et « quand chargement » (pas de touche).');
        continue;
      }
      if (name.isEmpty) {
        parsed.addDiagnostic(i + 1, 'Précisez une touche : quand touche espace');
        continue;
      }
      currentClass = null;
      currentKey = normalizeScriptKey(name);
      currentKeyUp = null;
      currentTimer = null;
      currentFunction = null;
      parsed.keys.putIfAbsent(currentKey, () => <ScriptStatement>[]);
      continue;
    }
    final header = _headerRe.firstMatch(raw);
    if (header != null) {
      final ev = _eventAliases[header.group(1)!.toLowerCase()];
      if (ev == null) {
        parsed.addDiagnostic(i + 1, 'Événement inconnu « ' + header.group(1)! + ' »');
        continue;
      }
      if (interfaceScope && ev != 'load' && ev != 'close') {
        parsed.addDiagnostic(i + 1, 'Le code de l\'interface accepte seulement « quand chargement » et « quand fermeture » ; les clics se programment dans les composants.');
        continue;
      }
      current = ev;
      currentClass = null;
      currentTimer = null;
      currentKey = null;
      currentKeyUp = null;
      currentFunction = null;
      continue;
    }
    List<ScriptStatement?> built;
    if (currentClass == null && isInlinePythonStart(raw)) {
      final baseIndent = lineIndent;
      final body = <String>[];
      var j = i;
      while (j < lines.length) {
        final candidate = lines[j];
        final value = candidate.trim();
        final indent = _indentOf(candidate);
        if (j > i && value.isNotEmpty) {
          if (indent < baseIndent) break;
          if (indent == baseIndent && !isInlinePythonStart(value, sticky: true) && !RegExp(r'^(?:elif\b.*|else|except\b.*|finally)\s*:\s*$').hasMatch(value)) break;
        }
        if (value.isEmpty) { body.add(''); j++; continue; }
        body.add(candidate.substring(min(baseIndent, candidate.length)));
        final assignment = RegExp(r'^([A-Za-z_]\w*)\s*=').firstMatch(value);
        if (assignment != null) pythonNames.add(assignment.group(1)!);
        final loop = RegExp(r'^for\s+([A-Za-z_]\w*)\s+in\s').firstMatch(value);
        if (loop != null) pythonNames.add(loop.group(1)!);
        j++;
      }
      while (body.isNotEmpty && body.last.trim().isEmpty) { body.removeLast(); }
      final code = body.join('\n').trim();
      if (code.isNotEmpty) {
        built = <ScriptStatement?>[ScriptStatement(i + 1, 'python', <String>[code, 'inline'], <bool>[true, true])];
        i = j - 1;
      } else {
        continue;
      }
    } else if (RegExp(r'^python\s*:?$', caseSensitive: false).hasMatch(raw)) {
      final markerIndent = _indentOf(lines[i]);
      final pythonLines = <String>[];
      var j = i + 1;
      while (j < lines.length) {
        final candidate = lines[j];
        if (candidate.trim().isEmpty) {
          pythonLines.add('');
          j++;
          continue;
        }
        final candidateIndent = _indentOf(candidate);
        if (candidateIndent > markerIndent) {
          pythonLines.add(candidate);
          j++;
          continue;
        }
        break;
      }
      final nonBlank = pythonLines.where((line) => line.trim().isNotEmpty).toList();
      if (nonBlank.isEmpty) {
        parsed.addDiagnostic(i + 1, 'Le bloc Python est vide : ajoutez du code Python en retrait sous « python : ».');
        i = j - 1;
        continue;
      }
      final minIndent = nonBlank.map(_indentOf).reduce((a, b) => a < b ? a : b);
      final code = pythonLines.map((line) => line.trim().isEmpty ? '' : line.substring(minIndent)).join('\n').trim();
      built = <ScriptStatement?>[ScriptStatement(i + 1, 'python', <String>[code], <bool>[true])];
      i = j - 1;
    } else {
      final tokens = _tokenizeLine(_normalizeMessageParentheses(raw));
      if (tokens.isEmpty) continue;
      final callName = tokens.first.text.replaceFirst(RegExp(r':$'), '').toLowerCase();
      final isCommand = resolveScriptCommand(callName) != null;
      final lib = isCommand ? null : _libraryByName[callName];
      if (!isCommand && lib == null && tokens.length >= 3 && !tokens[1].quoted && tokens[1].text == '=') {
        built = _assignmentStatements(tokens, i + 1, names, isMethodRef);
      } else if (!isCommand && lib == null && !tokens.first.quoted && isMethodRef(tokens.first.text)) {
        // « $compte.deposer 50 », « Compte.creer 3 », « parent.deposer 5 » : appel de méthode.
        built = <ScriptStatement?>[
          ScriptStatement(i + 1, 'call', <String>[tokens.first.text, ...tokens.skip(1).map((t) => t.text)], <bool>[true, ...tokens.skip(1).map((t) => t.quoted)]),
        ];
      } else if (!isCommand && lib == null && names.contains(callName)) {
        // Appel direct par le nom : « total 12 3 » équivaut à « appeler total 12 3 ».
        built = <ScriptStatement?>[
          ScriptStatement(i + 1, 'call', <String>[callName, ...tokens.skip(1).map((t) => t.text)], <bool>[true, ...tokens.skip(1).map((t) => t.quoted)]),
        ];
      } else {
        built = lib != null ? _expandLibraryCommand(lib, callName, tokens.sublist(1), i + 1, parsed) : <ScriptStatement?>[_buildStatement(tokens, i + 1, parsed)];
      }
    }
    for (final statement in built) {
      if (statement == null) continue;
      if (statement.command == 'local') {
        final variable = statement.args.isNotEmpty ? (statement.args[0].startsWith(r'$') ? statement.args[0] : r'$' + statement.args[0]) : '';
        if (currentFunction == null) {
          parsed.addDiagnostic(i + 1, '« local » se place dans une fonction, sous sa déclaration.');
          continue;
        }
        if (!_variableName.hasMatch(variable)) {
          parsed.addDiagnostic(i + 1, 'Syntaxe : local nom [valeur]');
          continue;
        }
        statement.args[0] = variable;
        statement.quoted[0] = false;
        if (!currentFunction.locals.contains(variable)) currentFunction.locals.add(variable);
      }
      final openBlock = blocks.isEmpty ? null : blocks.last;
      final txHere = homeOf();
      if (txStatement != null && !identical(txHome, txHere)) {
        parsed.addDiagnostic(txStatement!.line, '« transaction » n\'est pas fermée par « fin-transaction » dans le même bloc (événement, fonction, minuterie…).');
        txStatement = null;
        txHome = null;
      }
      if (statement.command == 'end-transaction') {
        if (txStatement == null) {
          parsed.addDiagnostic(statement.line, '« fin-transaction » sans « transaction » ouverte.');
        } else {
          txStatement = null;
          txHome = null;
        }
        continue;
      }
      if (statement.command == 'transaction') {
        if (txStatement != null) {
          parsed.addDiagnostic(statement.line, 'Une « transaction » ne peut pas en contenir une autre.');
        } else if (openBlock != null) {
          parsed.addDiagnostic(statement.line, '« transaction » ne se place pas dans une boucle « cartes ».');
        } else {
          statement.body = <ScriptStatement>[];
          txHere.add(statement);
          txStatement = statement;
          txHome = txHere;
        }
        continue;
      }
      if (txStatement != null) {
        if (statement.command == 'cards') {
          parsed.addDiagnostic(statement.line, 'Une boucle « cartes » ne se place pas dans une « transaction ».');
        } else {
          txStatement!.body!.add(statement);
        }
        continue;
      }
      if (statement.command == 'cards') {
        if (openBlock != null) {
          parsed.addDiagnostic(i + 1, 'Une boucle « cartes » ne peut pas contenir une autre boucle « cartes ».');
          continue;
        }
        statement.body = <ScriptStatement>[];
        blockHeaders.add(statement);
      }
      if (openBlock != null) {
        openBlock.$1.body!.add(statement);
      } else if (currentFunction != null) {
        currentFunction.statements.add(statement);
      } else if (currentTimer != null) {
        currentTimer.statements.add(statement);
      } else if (currentKeyUp != null) {
        parsed.keysUp[currentKeyUp]!.add(statement);
      } else if (currentKey != null) {
        parsed.keys[currentKey]!.add(statement);
      } else {
        parsed.handlers.putIfAbsent(current, () => <ScriptStatement>[]).add(statement);
      }
      if (statement.command == 'cards' && statement.body != null && openBlock == null) blocks.add((statement, lineIndent));
    }
  }
  if (txStatement != null) parsed.addDiagnostic(txStatement!.line, '« transaction » n\'est jamais fermée : ajoutez « fin-transaction ».');
  for (final header in blockHeaders) {
    if (header.body!.isEmpty) parsed.addDiagnostic(header.line, 'La boucle « cartes » est vide : ajoutez le corps de la carte (panneau, label, bouton…) en retrait sous l\'en-tête.');
  }

  // Classes : parent existant, pas de cycle, champs hérités sans doublon, méthodes abstraites implémentées.
  final classTable = parsed.functions;
  // Interfaces : une méthode sans corps est une signature à implémenter ; avec un corps, c'est une méthode par défaut.
  for (final fn in classTable.byName.values) {
    final owner = fn.owner;
    if (owner != null && (classTable.classes[owner.toLowerCase()]?.isInterface ?? false) && !(inherited?.byName.containsKey(fn.name) ?? false)) {
      fn.isAbstract = fn.statements.isEmpty;
    }
  }
  List<ScriptClass> chainFrom(ScriptClass cls) {
    final out = <ScriptClass>[];
    ScriptClass? cur = cls;
    while (cur != null && out.length < 50) {
      out.insert(0, cur);
      cur = cur.parent == null ? null : classTable.classes[cur.parent!.toLowerCase()];
    }
    return out;
  }

  ScriptFunction? methodOf(String cls, String name) {
    ScriptClass? cur = classTable.classes[cls.toLowerCase()];
    for (var guard = 0; cur != null && guard < 50; guard++) {
      final fn = classTable.byName[(cur.name + '.' + name).toLowerCase()];
      if (fn != null) return fn;
      cur = cur.parent == null ? null : classTable.classes[cur.parent!.toLowerCase()];
    }
    final start = classTable.classes[cls.toLowerCase()];
    if (start != null) {
      for (final iname in _interfaceClosure(classTable.classes, start)) {
        final fn = classTable.byName[((classTable.classes[iname]?.name ?? iname) + '.' + name).toLowerCase()];
        if (fn != null && !fn.isAbstract) return fn;
      }
    }
    return null;
  }

  for (final cls in classTable.classes.values) {
    if (identical(inherited?.classes[cls.name.toLowerCase()], cls)) continue;
    // Interfaces : elles existent, sont bien des interfaces, et ne forment pas de cycle.
    for (final iname in cls.interfaces) {
      final target = classTable.classes[iname.toLowerCase()];
      if (target == null) {
        parsed.addDiagnostic(cls.line, (cls.isInterface ? 'L\'interface' : 'La classe') + ' « ' + cls.name + ' » ' + (cls.isInterface ? 'étend' : 'implémente') + ' « ' + iname + ' », qui n\'existe pas.');
      } else if (!target.isInterface) {
        parsed.addDiagnostic(cls.line, '« ' + iname + ' » est une classe : ' + (cls.isInterface ? 'une interface n\'étend que des interfaces' : 'après « implemente », indiquez des interfaces (« herite » sert aux classes)') + '.');
      }
    }
    if (cls.isInterface) {
      if (_interfaceClosure(classTable.classes, cls).contains(cls.name.toLowerCase())) parsed.addDiagnostic(cls.line, 'Cycle d\'héritage détecté dans l\'interface « ' + cls.name + ' ».');
      continue;
    }
    if (cls.parent != null) {
      final parent = classTable.classes[cls.parent!.toLowerCase()];
      if (parent == null) {
        parsed.addDiagnostic(cls.line, 'La classe « ' + cls.name + ' » hérite de « ' + cls.parent! + ' », qui n\'existe pas.');
        continue;
      }
      if (parent.isInterface) {
        parsed.addDiagnostic(cls.line, '« ' + cls.parent! + ' » est une interface : écrivez « classe ' + cls.name + ' implemente ' + cls.parent! + ' ».');
        continue;
      }
      final seen = <String>{cls.name.toLowerCase()};
      var cycle = false;
      ScriptClass? cur = parent;
      while (cur != null) {
        if (!seen.add(cur.name.toLowerCase())) {
          parsed.addDiagnostic(cls.line, 'Cycle d\'héritage détecté à la classe « ' + cur.name + ' ».');
          cycle = true;
          break;
        }
        for (final f in cur.fields) {
          for (final own0 in cls.fields) {
            if (own0.name.toLowerCase() == f.name.toLowerCase()) parsed.addDiagnostic(own0.line, 'Le champ « ' + f.name + ' » existe déjà dans la classe parente « ' + cur.name + ' ».');
          }
        }
        cur = cur.parent == null ? null : classTable.classes[cur.parent!.toLowerCase()];
      }
      if (cycle) continue;
    }
    if (!cls.isAbstract) {
      ScriptClass? cur = cls;
      for (var guard = 0; cur != null && guard < 50; guard++) {
        for (final fn in classTable.byName.values) {
          if (fn.owner?.toLowerCase() != cur.name.toLowerCase() || !fn.isAbstract) continue;
          final impl = methodOf(cls.name, fn.method!);
          if (impl == null || impl.isAbstract) parsed.addDiagnostic(cls.line, 'La classe « ' + cls.name + ' » doit implémenter la méthode abstraite « ' + fn.method! + ' » de « ' + cur.name + ' ».');
        }
        cur = cur.parent == null ? null : classTable.classes[cur.parent!.toLowerCase()];
      }
      for (final iname in _interfaceClosure(classTable.classes, cls)) {
        final iface = classTable.classes[iname];
        if (iface == null || !iface.isInterface) continue;
        for (final sig in classTable.byName.values) {
          if (sig.owner?.toLowerCase() != iname || sig.method == null) continue;
          final impl = methodOf(cls.name, sig.method!);
          if (sig.isAbstract && (impl == null || impl.isAbstract || impl.kind == 'static')) {
            parsed.addDiagnostic(cls.line, 'La classe « ' + cls.name + ' » doit implémenter la méthode « ' + sig.method! + ' » de l\'interface « ' + iface.name + ' ».');
          } else if (impl != null && impl.owner?.toLowerCase() != iname && impl.params.length != sig.params.length) {
            parsed.addDiagnostic(impl.line, 'La méthode « ' + sig.method! + ' » de « ' + (impl.owner ?? '') + ' » doit avoir ' + (sig.params.length - 1).toString() + ' paramètre(s) comme dans l\'interface « ' + iface.name + ' » (elle en a ' + (impl.params.length - 1).toString() + ').');
          }
        }
        // Propriétés exigées par l'interface : un champ ou une propriété du même nom, avec les accesseurs demandés.
        for (final want in iface.properties) {
          if (!want.isContract) continue;
          final provided = chainFrom(cls).reversed.toList();
          ScriptProperty? prop;
          ScriptField? field;
          for (final c in provided) {
            for (final x in c.properties) {
              if (prop == null && !x.isStatic && !x.isContract && x.name.toLowerCase() == want.name.toLowerCase()) prop = x;
            }
            for (final x in c.fields) {
              if (field == null && !x.isStatic && x.name.toLowerCase() == want.name.toLowerCase()) field = x;
            }
          }
          if (prop == null && field == null) {
            parsed.addDiagnostic(cls.line, 'La classe « ' + cls.name + ' » doit avoir un champ ou une propriété « ' + want.name + ' » (exigé par l\'interface « ' + iface.name + ' »).');
          } else if (prop != null && want.contractRead && prop.getter == null) {
            parsed.addDiagnostic(prop.line, 'La propriété « ' + want.name + ' » doit avoir un accesseur « lire » (interface « ' + iface.name + ' »).');
          } else if (prop != null && want.contractWrite && prop.setter == null) {
            parsed.addDiagnostic(prop.line, 'La propriété « ' + want.name + ' » doit avoir un accesseur « ecrire » (interface « ' + iface.name + ' »).');
          }
        }
      }
    }
  }
  classTable.hasProperties = classTable.classes.values.any((c) => c.properties.any((x) => !x.isContract));

  // Liaison des instructions à la table des fonctions + vérifications statiques (inconnue, récursion).
  final table = parsed.functions;
  final all = <List<ScriptStatement>>[
    ...parsed.handlers.values,
    ...parsed.keys.values,
    ...parsed.keysUp.values,
    ...parsed.timers.map((t) => t.statements),
    ...own.map((n) => table.byName[n]!.statements),
  ];
  List<ScriptStatement> withBodies(List<ScriptStatement> list) => <ScriptStatement>[
        for (final st in list) ...<ScriptStatement>[st, ...withBodies(st.body ?? const <ScriptStatement>[])],
      ];
  for (final list in all) {
    for (final st in withBodies(list)) {
      st.functions = table;
    }
  }
  List<MapEntry<String, int>> calls(List<ScriptStatement> list) => <MapEntry<String, int>>[
        for (final st in withBodies(list))
          for (final target in _calledFunctionNames(st, names)) MapEntry<String, int>(target.toLowerCase(), st.line),
      ];
  for (final list in all) {
    for (final c in calls(list)) {
      if (!table.byName.containsKey(c.key) && !parsed.diagnosticLines.contains(c.value)) {
        parsed.addDiagnostic(c.value, 'Fonction inconnue : « ' + c.key + ' ». Déclarez-la avec : fonction ' + c.key + ' paramètre…');
      }
    }
  }
  for (final fn in own.map((n) => table.byName[n]!)) {
    if (fn.statements.isEmpty && !fn.isAbstract) parsed.addDiagnostic(fn.line, 'La fonction « ' + fn.name + ' » est vide : ajoutez des commandes sous sa déclaration.');
  }

  final empty = parsed.handlers.values.every((l) => l.isEmpty) && parsed.timers.every((t) => t.statements.isEmpty) && parsed.keys.values.every((l) => l.isEmpty) && parsed.keysUp.values.every((l) => l.isEmpty);
  if (!interfaceScope && parsed.diagnostics.isEmpty && empty) {
    parsed.addDiagnostic(1, own.isNotEmpty ? 'Aucun événement n\'appelle vos fonctions : ajoutez par exemple « quand clic ».' : 'Ajoutez au moins une commande.');
  }
  return parsed;
}

final RegExp _variableName = RegExp(r'^\$[\p{L}_][\p{L}\p{N}_]*$', unicode: true);

/// « $total = 0 », « $x = $y », « $x = total 12 3 » : affectation sans commande, équivalente à set (et appel de fonction).
List<ScriptStatement?> _assignmentStatements(List<_Token> tokens, int line, Set<String> names, [bool Function(String)? isMethodRef]) {
  final target = tokens[0];
  final rest = tokens.sublist(2);
  final callAt = !rest[0].quoted && _callWords.contains(rest[0].text.toLowerCase()) && rest.length > 1 ? 1 : 0;
  final fn = rest[callAt];
  if (!fn.quoted && (names.contains(fn.text.toLowerCase()) || (isMethodRef != null && isMethodRef(fn.text)))) {
    final ref = names.contains(fn.text.toLowerCase()) ? fn.text.toLowerCase() : fn.text;
    final args = rest.sublist(callAt + 1);
    return <ScriptStatement?>[
      ScriptStatement(line, 'set', <String>[r'$resultat', ''], <bool>[false, true]),
      ScriptStatement(line, 'call', <String>[ref, ...args.map((t) => t.text)], <bool>[true, ...args.map((t) => t.quoted)]),
      ScriptStatement(line, 'set', <String>[target.text, r'{$resultat}'], <bool>[target.quoted, true]),
    ];
  }
  final value = rest.map((t) => !t.quoted && _variableRef.hasMatch(t.text) ? '{' + t.text + '}' : t.text).join(' ');
  return <ScriptStatement?>[ScriptStatement(line, 'set', <String>[target.text, value], <bool>[target.quoted, true])];
}

/// Noms de fonctions appelées par une instruction : « appeler f … », « f … » ou une commande imbriquée (« si … alors f … »).
List<String> _calledFunctionNames(ScriptStatement st, Set<String> declared) {
  if (st.command == 'call') return st.args.isNotEmpty && !st.args[0].contains('.') ? <String>[st.args[0]] : <String>[];
  final out = <String>[];
  for (var k = 0; k < st.args.length; k++) {
    if (k < st.quoted.length && st.quoted[k]) continue;
    final afterKeyword = k > 0 && !st.quoted[k - 1] && _afterKeywordRe.hasMatch(st.args[k - 1]);
    if (!afterKeyword && !(st.command == 'repeat' && k <= 2)) continue;
    final low = st.args[k].toLowerCase();
    if (_callWords.contains(low)) {
      if (k + 1 < st.args.length) out.add(st.args[k + 1]);
    } else if (declared.contains(low)) {
      out.add(st.args[k]);
    }
  }
  return out;
}

// ───────────────────────────── nombres, dates, formats ─────────────────────────────
double legacyNumber(String text) {
  final t = text.trim().replaceFirst(',', '.');
  if (t.isEmpty) return 0;
  return double.tryParse(t) ?? double.nan;
}

double parseNumber(String text) {
  final cleaned = text.replaceAll(RegExp(r'[\s\u00a0\u202f]'), '').replaceFirst(',', '.');
  if (cleaned.isEmpty) return double.nan;
  return double.tryParse(cleaned) ?? double.nan;
}

bool _isNum(String s) => parseNumber(s).isFinite;

String formatNumber(double value) {
  if (!value.isFinite) return 'Erreur';
  var rounded = double.parse(value.toStringAsPrecision(12));
  if (rounded.abs() < 1e-12) rounded = 0;
  if (rounded == rounded.truncateToDouble() && rounded.abs() < 1e15) return rounded.toInt().toString();
  return rounded.toString();
}

String _boolText(bool v) => v ? 'true' : 'false';
String _pad(int n, [int width = 2]) => n.toString().padLeft(width, '0');

class _DateParts {
  _DateParts(this.y, this.m, this.d, this.h, this.mi, this.s);
  final int y;
  final int m;
  final int d;
  final int h;
  final int mi;
  final int s;
}

_DateParts? _parseDateParts(String text) {
  final t = text.trim();
  final iso = RegExp(r'^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?').firstMatch(t);
  final fr = iso == null ? RegExp(r'^(\d{1,2})/(\d{1,2})/(\d{4})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$').firstMatch(t) : null;
  final m = iso ?? fr;
  if (m == null) return null;
  final y = int.parse(iso != null ? m.group(1)! : m.group(3)!);
  final mo = int.parse(m.group(2)!);
  final d = int.parse(iso != null ? m.group(3)! : m.group(1)!);
  final h = int.tryParse(m.group(4) ?? '0') ?? 0;
  final mi = int.tryParse(m.group(5) ?? '0') ?? 0;
  final s = int.tryParse(m.group(6) ?? '0') ?? 0;
  final probe = DateTime.utc(y, mo, d);
  if (probe.year != y || probe.month != mo || probe.day != d || h > 23 || mi > 59 || s > 59) return null;
  return _DateParts(y, mo, d, h, mi, s);
}

String _isoDate(int y, int m, int d) => _pad(y, 4) + '-' + _pad(m) + '-' + _pad(d);
int _utcDay(_DateParts p) => (DateTime.utc(p.y, p.m, p.d).millisecondsSinceEpoch / 86400000).round();
String _dateFromDay(int day) {
  final d = DateTime.fromMillisecondsSinceEpoch(day * 86400000, isUtc: true);
  return _isoDate(d.year, d.month, d.day);
}

const List<String> _daysFr = <String>['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const List<String> _daysEn = <String>['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

String _formatDateTokens(_DateParts p, String pattern) {
  return pattern.replaceAllMapped(RegExp(r'YYYY|AAAA|YY|AA|MM|DD|JJ|HH|mm|ss'), (m) {
    switch (m.group(0)) {
      case 'YYYY':
      case 'AAAA':
        return _pad(p.y, 4);
      case 'YY':
      case 'AA':
        return _pad(p.y % 100);
      case 'MM':
        return _pad(p.m);
      case 'DD':
      case 'JJ':
        return _pad(p.d);
      case 'HH':
        return _pad(p.h);
      case 'mm':
        return _pad(p.mi);
      default:
        return _pad(p.s);
    }
  });
}

_DateParts _nowParts() {
  final n = DateTime.now();
  return _DateParts(n.year, n.month, n.day, n.hour, n.minute, n.second);
}

const Map<String, Map<String, double>> _unitFamilies = <String, Map<String, double>>{
  'longueur': <String, double>{'mm': 0.001, 'cm': 0.01, 'm': 1, 'km': 1000, 'in': 0.0254, 'po': 0.0254, 'ft': 0.3048, 'pi': 0.3048, 'yd': 0.9144, 'mi': 1609.344},
  'masse': <String, double>{'mg': 0.000001, 'g': 0.001, 'kg': 1, 't': 1000, 'oz': 0.028349523125, 'lb': 0.45359237},
  'volume': <String, double>{'ml': 0.001, 'cl': 0.01, 'dl': 0.1, 'l': 1, 'm3': 1000, 'gal': 3.785411784, 'floz': 0.0295735295625},
  'duree': <String, double>{'ms': 0.001, 's': 1, 'min': 60, 'h': 3600, 'j': 86400, 'd': 86400, 'sem': 604800, 'wk': 604800},
  'surface': <String, double>{'cm2': 0.0001, 'm2': 1, 'ha': 10000, 'km2': 1000000, 'ft2': 0.09290304, 'ac': 4046.8564224},
  'vitesse': <String, double>{'m/s': 1, 'km/h': 1 / 3.6, 'mph': 0.44704, 'kt': 0.514444444},
  'donnees': <String, double>{'o': 1, 'b': 1, 'ko': 1000, 'kb': 1000, 'mo': 1e6, 'mb': 1e6, 'go': 1e9, 'gb': 1e9, 'to': 1e12, 'tb': 1e12},
};

double _convertUnits(double value, String from, String to) {
  final a = from.trim().toLowerCase().replaceAll('°', '');
  final b = to.trim().toLowerCase().replaceAll('°', '');
  const temp = <String>['c', 'f', 'k'];
  if (temp.contains(a) && temp.contains(b)) {
    final kelvin = a == 'c' ? value + 273.15 : (a == 'f' ? (value - 32) * 5 / 9 + 273.15 : value);
    return b == 'c' ? kelvin - 273.15 : (b == 'f' ? (kelvin - 273.15) * 9 / 5 + 32 : kelvin);
  }
  for (final family in _unitFamilies.values) {
    final fa = family[a];
    final fb = family[b];
    if (fa != null && fb != null) return value * fa / fb;
  }
  throw _ExprError('Conversion impossible de « ' + from + ' » vers « ' + to + ' » (unités de même famille attendues : longueur, masse, volume, durée, surface, vitesse, données, température).');
}

// ───────────────────────────── utilitaires v0.7.124 (100 commandes supplémentaires) ─────────────────────────────
/// Arrondi « moitié vers l'extérieur » (identique au Studio).
double _rnd(double x) => x.sign * (x.abs() + 0.5).floorToDouble();
double _rndTo(double x, int decimals) {
  final f = math.pow(10, decimals).toDouble();
  return _rnd(x * f) / f;
}

const String _accentFrom = 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝ';
const String _accentTo = 'aaaaaaceeeeiiiinooooouuuuyyAAAAAACEEEEIIIINOOOOOUUUUY';
const Map<String, String> _ligatures = <String, String>{'æ': 'ae', 'Æ': 'AE', 'œ': 'oe', 'Œ': 'OE', 'ß': 'ss'};
String _stripAccents(String text) {
  final out = StringBuffer();
  for (final rune in text.runes) {
    final ch = String.fromCharCode(rune);
    final i = _accentFrom.indexOf(ch);
    out.write(i >= 0 ? _accentTo[i] : (_ligatures[ch] ?? ch));
  }
  return out.toString();
}

const List<String> _monthsFr = <String>['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const List<String> _monthsEn = <String>['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
DateTime _dateOfDay(int day) => DateTime.utc(1970, 1, 1).add(Duration(days: day));
int _dayOfUtc(int y, int m, int d) => DateTime.utc(y, m, d).millisecondsSinceEpoch ~/ 86400000;
bool _isLeapYear(int y) => (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;
int _daysInMonthOf(int y, int m) => <int>[31, _isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];

/// 1 = lundi … 7 = dimanche (le 1970-01-01 était un jeudi).
int _isoWeekday(int day) => (((day + 3) % 7) + 7) % 7 + 1;
int _isoWeek(int day) {
  final thursday = day - _isoWeekday(day) + 4;
  final year = _dateOfDay(thursday).year;
  return (thursday - _dayOfUtc(year, 1, 1)) ~/ 7 + 1;
}

int _addBusinessDays(int day, int n) {
  final step = n < 0 ? -1 : 1;
  var left = n.abs();
  while (left > 0) {
    day += step;
    if (_isoWeekday(day) < 6) left--;
  }
  return day;
}

_DateParts _dateOf(_Call c, String text) {
  final p = _parseDateParts(text);
  if (p == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
  return p;
}

List<int>? _parseHexColor(String text) {
  final m = RegExp(r'^#?([0-9a-f]{3}|[0-9a-f]{6})$', caseSensitive: false).firstMatch(text.trim());
  if (m == null) return null;
  var h = m.group(1)!;
  if (h.length == 3) h = h.split('').map((x) => x + x).join();
  return <int>[int.parse(h.substring(0, 2), radix: 16), int.parse(h.substring(2, 4), radix: 16), int.parse(h.substring(4, 6), radix: 16)];
}

String _hex2(double n) => n.clamp(0, 255).toInt().toRadixString(16).padLeft(2, '0');
String _toHexColor(double r, double g, double b) => '#' + _hex2(r) + _hex2(g) + _hex2(b);
List<int> _colorOf(_Call c, String text) {
  final rgb = _parseHexColor(text);
  if (rgb == null) c.fail('Couleur invalide « ' + text + ' » (attendu #RGB ou #RRGGBB).');
  return rgb;
}

String _crc32Hex(String text) {
  var crc = 0xffffffff;
  for (final byte in utf8.encode(text)) {
    crc ^= byte;
    for (var k = 0; k < 8; k++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ((crc ^ 0xffffffff) & 0xffffffff).toRadixString(16).padLeft(8, '0');
}

String _toRoman(int n) {
  const table = <List<Object>>[
    <Object>[1000, 'M'], <Object>[900, 'CM'], <Object>[500, 'D'], <Object>[400, 'CD'], <Object>[100, 'C'], <Object>[90, 'XC'], <Object>[50, 'L'],
    <Object>[40, 'XL'], <Object>[10, 'X'], <Object>[9, 'IX'], <Object>[5, 'V'], <Object>[4, 'IV'], <Object>[1, 'I'],
  ];
  final out = StringBuffer();
  for (final row in table) {
    final v = row[0] as int;
    while (n >= v) {
      out.write(row[1] as String);
      n -= v;
    }
  }
  return out.toString();
}

int? _parseInBase(String text, int base) {
  final m = RegExp(r'^([+-]?)([0-9a-z]+)$').firstMatch(text.trim().toLowerCase());
  if (m == null) return null;
  var n = 0;
  for (final ch in m.group(2)!.split('')) {
    final d = int.parse(ch, radix: 36);
    if (d >= base) return null;
    n = n * base + d;
    if (n > 9007199254740991) return null;
  }
  return m.group(1) == '-' ? -n : n;
}

const Map<String, String> _htmlEncode = <String, String>{'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const Map<String, String> _htmlDecode = <String, String>{'amp': '&', 'lt': '<', 'gt': '>', 'quot': '"', 'apos': "'", '#39': "'"};
String _shiftLetters(String text, int n) => text.replaceAllMapped(RegExp(r'[A-Za-z]'), (m) {
      final ch = m.group(0)!;
      final base = ch.compareTo('Z') <= 0 ? 65 : 97;
      return String.fromCharCode((((ch.codeUnitAt(0) - base + n) % 26) + 26) % 26 + base);
    });
bool _isPrimeNumber(int n) {
  if (n < 2) return false;
  if (n % 2 == 0) return n == 2;
  for (var k = 3; k * k <= n; k += 2) {
    if (n % k == 0) return false;
  }
  return true;
}

bool _isIntegerValue(double n) => n.isFinite && n.floorToDouble() == n;
final RegExp _ipv4Re = RegExp(r'^(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])(\.(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])){3}$');
String? _flipBoolean(String word) {
  if (RegExp(r'^(true|vrai|oui|yes|on|1)$', caseSensitive: false).hasMatch(word)) return 'false';
  if (RegExp(r'^(false|faux|non|no|off|0|)$', caseSensitive: false).hasMatch(word)) return 'true';
  return null;
}

double _medianOf(List<double> v) {
  final s = List<double>.of(v)..sort();
  final m = s.length >> 1;
  return s.length % 2 == 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

double _varianceOf(List<double> v) {
  final mean = v.fold<double>(0, (a, b) => a + b) / v.length;
  return v.fold<double>(0, (a, b) => a + (b - mean) * (b - mean)) / v.length;
}

int _itemIndex(List<String> items, String wanted) => items.indexWhere((x) => x.toLowerCase() == wanted.toLowerCase());

int _gcd(int a, int b) {
  var x = a.abs();
  var y = b.abs();
  while (y != 0) {
    final t = x % y;
    x = y;
    y = t;
  }
  return x;
}

String _toBase64(String text) => base64.encode(utf8.encode(text));
String _fromBase64(String text) => utf8.decode(base64.decode(text.replaceAll(RegExp(r'\s+'), '')), allowMalformed: false);

String _newUuid() {
  final r = math.Random.secure();
  final b = List<int>.generate(16, (_) => r.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return h.substring(0, 8) + '-' + h.substring(8, 12) + '-' + h.substring(12, 16) + '-' + h.substring(16, 20) + '-' + h.substring(20);
}

final RegExp _emailRe = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]{2,}$');

List<String> _splitList(String text) => text.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty).toList();

/// Texte → éléments de liste. Un tableau JSON donne un élément par entrée (un objet reste un texte JSON) ; sinon liste séparée par des virgules.
List<String> _listItems(String text) {
  final t = text.trim();
  if (t.isEmpty) return <String>[];
  if (t.startsWith('[')) {
    try {
      final parsed = jsonDecode(t);
      if (parsed is List) {
        return <String>[for (final x in parsed) x == null ? '' : (x is Map || x is List) ? jsonEncode(x) : x.toString()];
      }
    } catch (_) {
      // pas du JSON : liste ordinaire
    }
  }
  return _splitList(t);
}

final RegExp _sqlIdentRe = RegExp(r'^[A-Za-z_][A-Za-z0-9_]*$');

/// Champs d'un élément « objet JSON » : {champ: valeur texte}. Un élément qui n'est pas un objet n'a aucun champ.
Map<String, String> _itemFields(String item) {
  final t = item.trim();
  if (!t.startsWith('{')) return <String, String>{};
  try {
    final o = jsonDecode(t);
    if (o is! Map) return <String, String>{};
    final out = <String, String>{};
    for (final e in o.entries) {
      final k = e.key.toString();
      if (!_sqlIdentRe.hasMatch(k)) continue;
      final v = e.value;
      out[k] = v == null ? '' : (v is Map || v is List) ? jsonEncode(v) : v.toString();
    }
    return out;
  } catch (_) {
    return <String, String>{};
  }
}

String _joinList(List<String> items) => items.join(', ');
String _listItem(String text) {
  final t = text.trim();
  final decimal = RegExp(r'^[+-]?\d+,\d+$').hasMatch(t);
  return (decimal ? t.replaceFirst(',', '.') : t.replaceAll(',', ' ')).trim();
}

const String _foldFrom = 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ';
const String _foldTo = 'aaaaaaceeeeiiiinooooouuuuyy';
String _fold(String s) {
  final out = StringBuffer();
  for (final ch in s.toLowerCase().split('')) {
    final at = _foldFrom.indexOf(ch);
    if (at >= 0) {
      out.write(_foldTo[at]);
    } else if (ch == 'œ') {
      out.write('oe');
    } else if (ch == 'æ') {
      out.write('ae');
    } else {
      out.write(ch);
    }
  }
  return out.toString();
}

int _collate(String a, String b) {
  final ra = RegExp(r'\d+|\D+').allMatches(_fold(a)).map((m) => m.group(0)!).toList();
  final rb = RegExp(r'\d+|\D+').allMatches(_fold(b)).map((m) => m.group(0)!).toList();
  final n = math.min(ra.length, rb.length);
  for (var i = 0; i < n; i++) {
    final x = ra[i];
    final y = rb[i];
    final nx = int.tryParse(x);
    final ny = int.tryParse(y);
    final c = (nx != null && ny != null) ? nx.compareTo(ny) : x.compareTo(y);
    if (c != 0) return c;
  }
  return ra.length.compareTo(rb.length);
}

List<String> _sortItems(List<String> items, bool descending) {
  final allNumbers = items.isNotEmpty && items.every(_isNum);
  final indexed = List<int>.generate(items.length, (i) => i);
  indexed.sort((x, y) {
    final c = allNumbers ? parseNumber(items[x]).compareTo(parseNumber(items[y])) : _collate(items[x], items[y]);
    return c != 0 ? c : x.compareTo(y);
  });
  final sorted = indexed.map((i) => items[i]).toList();
  return descending ? sorted.reversed.toList() : sorted;
}

bool _wantsDescending(String? word) => word != null && RegExp(r'^(desc|decroissant|décroissant|descending|z-a|inverse)$', caseSensitive: false).hasMatch(word);

/// Lit une valeur dans un JSON par chemin (« current.temperature_2m », « daily.time.1 ») ; texte vide si absente.
String extractJsonPath(String json, String path) {
  dynamic node = jsonDecode(json);
  for (final raw in path.split('.')) {
    final part = raw.trim();
    if (part.isEmpty) continue;
    if (node is List) {
      final index = int.tryParse(part);
      node = (index != null && index >= 0 && index < node.length) ? node[index] : null;
    } else if (node is Map) {
      node = node[part];
    } else {
      return '';
    }
  }
  if (node == null) return '';
  if (node is Map || node is List) return jsonEncode(node);
  if (node is double) return (node == node.truncateToDouble() && node.abs() < 1e15) ? node.toInt().toString() : node.toString();
  return node.toString();
}

/// Table « 0:Clair|1,2:Nuageux|51-57:Pluie|*:Autre » : retourne le libellé de la valeur (texte vide si aucun).
String lookupTable(String value, String table) {
  final n = double.tryParse(value.trim().replaceFirst(',', '.'));
  var fallback = '';
  for (final entry in table.split('|')) {
    final at = entry.indexOf(':');
    if (at < 0) continue;
    final keys = entry.substring(0, at).trim();
    final label = entry.substring(at + 1).trim();
    if (keys == '*') {
      fallback = label;
      continue;
    }
    for (final raw in keys.split(',')) {
      final key = raw.trim();
      final range = RegExp(r'^(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)$').firstMatch(key);
      if (range != null) {
        if (n != null && n >= double.parse(range.group(1)!) && n <= double.parse(range.group(2)!)) return label;
      } else if (key == value.trim()) {
        return label;
      }
    }
  }
  return fallback;
}

// ───────────────────────────── couleurs ─────────────────────────────
const Map<String, String> _colorNames = <String, String>{
  'black': '000000', 'white': 'ffffff', 'red': 'ff0000', 'green': '008000', 'blue': '0000ff', 'yellow': 'ffff00', 'orange': 'ffa500',
  'purple': '800080', 'pink': 'ffc0cb', 'gray': '808080', 'grey': '808080', 'brown': 'a52a2a', 'cyan': '00ffff', 'magenta': 'ff00ff',
  'teal': '008080', 'navy': '000080', 'lime': '00ff00', 'maroon': '800000', 'olive': '808000', 'silver': 'c0c0c0', 'gold': 'ffd700',
  'indigo': '4b0082', 'violet': 'ee82ee', 'turquoise': '40e0d0', 'coral': 'ff7f50', 'salmon': 'fa8072', 'beige': 'f5f5dc', 'crimson': 'dc143c',
  'noir': '000000', 'blanc': 'ffffff', 'rouge': 'ff0000', 'vert': '008000', 'bleu': '0000ff', 'jaune': 'ffff00', 'violette': '800080', 'rose': 'ffc0cb', 'gris': '808080', 'marron': 'a52a2a',
};

/// Retourne une couleur « #RRGGBB », « #AARRGGBB » ou « transparent » ; null si inconnue.
String? normalizeColor(String raw) {
  final v = raw.trim().toLowerCase();
  if (v == 'transparent') return 'transparent';
  final named = _colorNames[v];
  if (named != null) return '#' + named;
  if (!RegExp(r'^#[0-9a-f]+$').hasMatch(v)) return null;
  var hex = v.substring(1);
  if (hex.length == 3 || hex.length == 4) hex = hex.split('').map((c) => c + c).join();
  if (hex.length == 6) return '#' + hex;
  if (hex.length == 8) return '#' + hex.substring(6) + hex.substring(0, 6);
  return null;
}

// ───────────────────────────── devises ─────────────────────────────
String _groupDigits(String digits, String sep) {
  final out = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) out.write(sep);
    out.write(digits[i]);
  }
  return out.toString();
}

String _formatCurrency(double value, String code, String locale) {
  const symbols = <String, String>{'EUR': '€', 'USD': '\$', 'GBP': '£', 'JPY': '¥', 'CAD': 'CA\$', 'CHF': 'CHF', 'CDF': 'FC', 'XAF': 'FCFA', 'XOF': 'F\u202fCFA', 'MAD': 'MAD', 'CNY': 'CN¥', 'INR': '₹'};
  final decimals = code == 'JPY' || code == 'XAF' || code == 'XOF' ? 0 : 2;
  final negative = value < 0;
  final fixed = value.abs().toStringAsFixed(decimals);
  final parts = fixed.split('.');
  final french = locale.toLowerCase().startsWith('fr');
  final intPart = _groupDigits(parts[0], french ? '\u202f' : ',');
  final number = decimals == 0 ? intPart : intPart + (french ? ',' : '.') + parts[1];
  final symbol = symbols[code] ?? code;
  final sign = negative ? '-' : '';
  return french ? sign + number + '\u00a0' + symbol : sign + symbol + number;
}

// ───────────────────────────── expressions arithmétiques ─────────────────────────────
class _Expr {
  _Expr(this.tokens, [this.resolve]);
  final List<String> tokens;
  final String Function(String)? resolve;
  int i = 0;
  static final RegExp _num = RegExp(r'^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$');
  static const List<String> _funcs = <String>['sin', 'cos', 'tan', 'sqrt', 'log', 'ln', 'abs', 'floor', 'ceil', 'round', 'sign', 'int', 'min', 'max'];
  String peek() => i < tokens.length ? tokens[i] : '';
  String take() => i < tokens.length ? tokens[i++] : '';

  double primary() {
    final token = take();
    if (token.isEmpty) throw _ExprError('Expression incomplète');
    if (token == '(') {
      final n = or();
      if (take() != ')') throw _ExprError('Parenthèse fermante manquante');
      return n;
    }
    if (_num.hasMatch(token)) return double.parse(token);
    if (token.startsWith(r'$')) {
      final r = resolve;
      if (r == null) throw _ExprError('Variable non disponible ici : ' + token);
      final raw = r(token).trim().replaceAll(RegExp(r'\s'), '').replaceFirst(',', '.');
      final n = raw.isEmpty ? double.nan : (double.tryParse(raw) ?? double.nan);
      if (!n.isFinite) throw _ExprError('La variable ' + token + ' n\'est pas un nombre (reçu « ' + r(token) + ' »).');
      return n;
    }
    if (token == 'pi') return math.pi;
    if (token == 'e') return math.e;
    if (_funcs.contains(token)) {
      if (take() != '(') throw _ExprError('Parenthèse attendue après ' + token);
      final arg = or();
      if (token == 'min' || token == 'max') {
        if (take() != ';') throw _ExprError(token + '(a;b) attend deux valeurs séparées par « ; »');
        final other = or();
        if (take() != ')') throw _ExprError('Parenthèse fermante manquante');
        return token == 'min' ? math.min(arg, other) : math.max(arg, other);
      }
      if (take() != ')') throw _ExprError('Parenthèse fermante manquante');
      if (token == 'sqrt') {
        if (arg < 0) throw _ExprError('Racine carrée négative');
        return math.sqrt(arg);
      }
      if (token == 'log') {
        if (arg <= 0) throw _ExprError('log exige un nombre positif');
        return math.log(arg) / math.ln10;
      }
      if (token == 'ln') {
        if (arg <= 0) throw _ExprError('ln exige un nombre positif');
        return math.log(arg);
      }
      if (token == 'abs') return arg.abs();
      if (token == 'floor') return arg.floorToDouble();
      if (token == 'ceil') return arg.ceilToDouble();
      if (token == 'round') return (arg + 0.5).floorToDouble();
      if (token == 'sign') return arg > 0 ? 1.0 : (arg < 0 ? -1.0 : 0.0);
      if (token == 'int') return arg.truncateToDouble();
      final rad = arg * math.pi / 180;
      final trig = token == 'sin' ? math.sin(rad) : (token == 'cos' ? math.cos(rad) : math.tan(rad));
      return double.parse(trig.toStringAsPrecision(12));
    }
    throw _ExprError('Valeur inconnue : ' + token);
  }

  double power() {
    final n = primary();
    if (peek() == '^') {
      take();
      return math.pow(n, unary()).toDouble();
    }
    return n;
  }

  double unary() {
    if (peek() == '+') {
      take();
      return unary();
    }
    if (peek() == '-') {
      take();
      return -unary();
    }
    if (peek() == '!') {
      take();
      return unary() == 0 ? 1.0 : 0.0;
    }
    return power();
  }

  double mul() {
    var n = unary();
    while (peek() == '*' || peek() == '/' || peek() == '%') {
      final op = take();
      final r = unary();
      if ((op == '/' || op == '%') && r == 0) throw _ExprError('Division par zéro');
      n = op == '*' ? n * r : (op == '/' ? n / r : n.remainder(r));
    }
    return n;
  }

  double add() {
    var n = mul();
    while (peek() == '+' || peek() == '-') {
      final op = take();
      final r = mul();
      n = op == '+' ? n + r : n - r;
    }
    return n;
  }

  double compare() {
    var n = add();
    while (const <String>['<', '<=', '>', '>=', '==', '!='].contains(peek())) {
      final op = take();
      final r = add();
      final ok = op == '<' ? n < r : (op == '<=' ? n <= r : (op == '>' ? n > r : (op == '>=' ? n >= r : (op == '==' ? n == r : n != r))));
      n = ok ? 1.0 : 0.0;
    }
    return n;
  }

  double and() {
    var n = compare();
    while (peek() == '&&') {
      take();
      final r = compare();
      n = (n != 0 && r != 0) ? 1.0 : 0.0;
    }
    return n;
  }

  double or() {
    var n = and();
    while (peek() == '||') {
      take();
      final r = and();
      n = (n != 0 || r != 0) ? 1.0 : 0.0;
    }
    return n;
  }
}

/// Évalue une expression arithmétique (sans eval). Angles en degrés. Les parenthèses ouvertes sont refermées automatiquement.
double evaluateExpression(String source, [String Function(String)? resolve]) {
  var normalized = source.replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-').replaceAll('π', 'pi').replaceAll('√', 'sqrt').replaceAll('≤', '<=').replaceAll('≥', '>=').replaceAll('≠', '!=').replaceAll(',', '.');
  final opens = '('.allMatches(normalized).length - ')'.allMatches(normalized).length;
  if (opens > 0) normalized += ')' * opens;
  final tokens = RegExp(r'(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|\$[\p{L}_][\p{L}\p{N}_]*|[a-zA-Z]+|<=|>=|==|!=|&&|\|\||[()+\-*/%^<>!;]', unicode: true).allMatches(normalized).map((m) => m.group(0)!).toList();
  if (tokens.join('') != normalized.replaceAll(RegExp(r'\s+'), '')) throw _ExprError('Caractère non reconnu');
  if (tokens.isEmpty) return 0;
  final p = _Expr(tokens, resolve);
  final result = p.or();
  if (p.i < tokens.length) throw _ExprError('Élément inattendu : ' + p.peek());
  if (!result.isFinite) throw _ExprError('Résultat non défini');
  final rounded = double.parse(result.toStringAsPrecision(12));
  return rounded.abs() < 1e-12 ? 0 : rounded;
}

// ───────────────────────────── contexte d'une commande ─────────────────────────────
class _Call {
  _Call(this.e, this.st, this.usage);
  final BerkiosScriptEngine e;
  final ScriptStatement st;
  final String usage;
  List<String> get a => st.args;

  Never fail(String message) => throw ScriptError(message, st.line);
  void need(int count) {
    if (a.length < count) fail('Arguments manquants. Syntaxe : ' + usage);
  }

  String arg(int i) {
    if (i >= a.length) fail('Arguments manquants. Syntaxe : ' + usage);
    return a[i];
  }

  String target(int i) {
    final name = arg(i);
    if (!e._has(name)) fail('Composant introuvable : « ' + name + ' »');
    return name;
  }

  String value(int i) {
    final raw = arg(i);
    if (!st.quoted[i] && _numericLiteral.hasMatch(raw)) return raw;
    return e._has(raw) ? e._get(raw) : e._interpolate(raw);
  }

  List<String> values(int from) => <String>[for (var k = from; k < a.length; k++) value(k)];

  double number(int i, [String label = 'La valeur']) {
    final text = value(i);
    final n = parseNumber(text);
    if (text.trim().isEmpty || !n.isFinite) fail(label + ' doit être un nombre (reçu « ' + text + ' »).');
    return n;
  }

  String text(int i) => e._interpolate(arg(i));
  void write(int i, String v) => e._set(target(i), v);
  String format(double n) => formatNumber(n);

  Future<void> nested(int i) => e._executeNestedCommand(st.line, arg(i), a.sublist(i + 1), st.quoted.sublist(i + 1), st.functions);

  bool condition(int i) {
    final op = arg(i + 1);
    arg(i + 2);
    if (!_comparators.contains(op)) fail('Comparateur inconnu « ' + op + ' » (= != < <= > >=)');
    final left = e._has(arg(i)) ? e._get(arg(i)) : e._interpolate(arg(i));
    final rightIsRef = !st.quoted[i + 2] && e._has(a[i + 2]);
    final right = rightIsRef ? e._get(a[i + 2]) : e._interpolate(a[i + 2]);
    return BerkiosScriptEngine._compare(left, op, right, rightIsRef, st.quoted[i + 2]);
  }
}

// ───────────────────────────── moteur ─────────────────────────────
class BerkiosScriptEngine {
  BerkiosScriptEngine(this.host);
  final BerkiosScriptHost host;
  final Map<String, String> variables = <String, String>{};
  final Map<String, ParsedScript> _cache = <String, ParsedScript>{};
  /// API REST en cours de définition (commandes api-*, moteur berkios_rest_api.dart).
  final ApiBuilder _api = ApiBuilder();

  /// `interfaceSource` : code de l'interface active (ses fonctions sont utilisables dans le script).
  ParsedScript parse(String source, [String interfaceSource = '']) => _cache.putIfAbsent(interfaceSource + '\u0000' + source, () => parseScript(source, interfaceSource: interfaceSource));
  bool hasHandler(String source, String eventName, [String interfaceSource = '']) {
    final p = parse(source, interfaceSource);
    return p.diagnostics.isEmpty && (p.handlers[eventName]?.isNotEmpty ?? false);
  }

  List<ScriptTimerBlock> timers(String source, [String interfaceSource = '']) {
    final p = parse(source, interfaceSource);
    return p.diagnostics.isEmpty ? p.timers.where((t) => t.statements.isNotEmpty).toList() : <ScriptTimerBlock>[];
  }

  Set<String> keys(String source, [String interfaceSource = '']) {
    final p = parse(source, interfaceSource);
    return p.diagnostics.isEmpty ? p.keys.keys.where((k) => p.keys[k]!.isNotEmpty).toSet() : <String>{};
  }

  Set<String> keysUp(String source) {
    final p = parse(source);
    return p.diagnostics.isEmpty ? p.keysUp.keys.where((k) => p.keysUp[k]!.isNotEmpty).toSet() : <String>{};
  }

  /// Exécute le gestionnaire de l'événement donné ; les erreurs sont notifiées à l'hôte.
  /// Exécute le code de l'interface (variables globales, « quand chargement ») à l'affichage de l'interface.
  Future<void> runInterface(String interfaceSource) async {
    if (interfaceSource.trim().isEmpty) return;
    final p = _cache.putIfAbsent('\u0001' + interfaceSource, () => parseScript(interfaceSource, interfaceScope: true));
    if (p.diagnostics.isNotEmpty) {
      host.notify('Code de l\'interface : ligne ' + p.diagnosticLines.first.toString() + ' — ' + p.diagnostics.first, 'error');
      return;
    }
    await runStatements(p.handlers['load'] ?? <ScriptStatement>[]);
  }

  /// « quand fermeture » du code de l'interface ; $modefermeture : 0 = fermée par l'utilisateur, 1 = fermée par le code.
  Future<void> runInterfaceClose(String interfaceSource, String closeMode) async {
    if (interfaceSource.trim().isEmpty) return;
    final p = _cache.putIfAbsent('\u0001' + interfaceSource, () => parseScript(interfaceSource, interfaceScope: true));
    final handler = p.handlers['close'];
    if (p.diagnostics.isNotEmpty || handler == null || handler.isEmpty) return;
    variables[r'$modefermeture'] = closeMode;
    await runStatements(handler);
  }

  Future<void> runEvent(String source, String eventName, [String interfaceSource = '']) async {
    final p = parse(source, interfaceSource);
    if (p.diagnostics.isNotEmpty) {
      host.notify('Script : ligne ' + p.diagnosticLines.first.toString() + ' — ' + p.diagnostics.first, 'error');
      return;
    }
    await runStatements(p.handlers[eventName] ?? <ScriptStatement>[]);
  }

  /// Exécute les commandes liées à une touche (« quand touche espace »). Retourne vrai si la touche est gérée.
  Future<bool> runKey(String source, String key, [String interfaceSource = '']) async {
    final p = parse(source, interfaceSource);
    if (p.diagnostics.isNotEmpty) return false;
    final list = p.keys[normalizeScriptKey(key)];
    if (list == null || list.isEmpty) return false;
    await runStatements(list);
    return true;
  }

  /// Exécute les commandes liées au relâchement d'une touche (« quand touche-relachee bas »).
  Future<bool> runKeyUp(String source, String key, [String interfaceSource = '']) async {
    final p = parse(source, interfaceSource);
    if (p.diagnostics.isNotEmpty) return false;
    final list = p.keysUp[normalizeScriptKey(key)];
    if (list == null || list.isEmpty) return false;
    await runStatements(list);
    return true;
  }

  Future<void> runStatements(List<ScriptStatement> statements) async {
    if (statements.length > 500) {
      host.notify('Script trop long (500 commandes maximum par événement).', 'error');
      return;
    }
    try {
      for (final st in statements) {
        try {
          await _execute(st);
        } on BerkiosHostError catch (error) {
          throw ScriptError(error.message, st.line);
        }
      }
    } on _ScriptReturn {
      return;
    } on _ScriptReported {
      return;
    } on ScriptError catch (error) {
      host.notify('Script : ligne ' + error.line.toString() + ' — ' + error.message, 'error');
    } catch (error) {
      host.notify('Script : ' + error.toString(), 'error');
    }
  }

  // « $client.nom » : champ d'une ligne SQL / JSON posé par pour-chaque ou « cartes … dans » (sauf si $client est un objet de classe).
  bool _isVar(String ref) => _variableRe.hasMatch(ref) || (_fieldVarRe.hasMatch(ref) && _objectKey(ref) == null);
  bool _has(String ref) => _isVar(ref) || _objectKey(ref) != null || host.hasTarget(ref);
  String _get(String ref) {
    if (_isVar(ref)) return variables[ref] ?? '';
    final key = _objectKey(ref);
    if (key != null && key.startsWith(_propKeyPrefix)) {
      final property = _lastProperty!;
      if (property.getter == null) throw ScriptError('La propriété « ' + property.name + ' » est en écriture seule (aucun accesseur « lire »).', _currentLine);
      final cached = _propCache[ref];
      if (cached == null) throw ScriptError('La propriété « ' + property.name + ' » ne peut être lue qu\'au début d\'une instruction (« ' + ref + ' »).', _currentLine);
      return cached;
    }
    return key != null ? (variables[key] ?? '') : host.getValue(ref);
  }

  void _set(String ref, String value) {
    if (_isVar(ref)) {
      variables[ref] = value;
      return;
    }
    final key = _objectKey(ref);
    if (key != null && key.startsWith(_propKeyPrefix)) {
      final property = _lastProperty!;
      if (property.setter == null) throw ScriptError('La propriété « ' + property.name + ' » est en lecture seule (aucun accesseur « ecrire »).', _currentLine);
      _checkVisibility(property.visibility, property.owner, 'La propriété « ' + property.name + ' »');
      // L'accesseur « ecrire » s'exécute (en asynchrone) dès que l'instruction en cours est terminée.
      _pendingWrites.add(_PendingPropertyWrite(property, _lastPropertySelf, value));
      _propCache[ref] = value;
      return;
    }
    if (key != null) {
      variables[key] = value;
    } else {
      host.setValue(ref, value);
    }
  }

  // ───────────────────────── Objets (classes dans le code des composants) ─────────────────────────
  /// Classes dont une méthode est en cours d'exécution (la plus récente en dernier) : sert aux contrôles prive / protege.
  final List<String> _classStack = <String>[];
  int _currentLine = 0;
  ScriptFunctionTable? _classTable;

  ScriptClass? _classOf(String name) => _classTable?.classes[name.toLowerCase()];
  List<ScriptClass> _chainOf(ScriptClass cls) {
    final out = <ScriptClass>[];
    ScriptClass? cur = cls;
    while (cur != null && out.length < 50) {
      out.insert(0, cur);
      cur = cur.parent == null ? null : _classOf(cur.parent!);
    }
    return out;
  }

  bool _isSubclassOf(String name, String ancestor) {
    final cls = _classOf(name);
    return cls != null && _chainOf(cls).any((c) => c.name.toLowerCase() == ancestor.toLowerCase());
  }

  String _objectClassName(String ref) => ref.substring(_objPrefix.length, ref.lastIndexOf('#'));

  ScriptFunction? _findMethod(ScriptClass cls, String name) {
    for (final c in _chainOf(cls).reversed) {
      final fn = _classTable?.byName[(c.name + '.' + name).toLowerCase()];
      if (fn != null) return fn;
    }
    // Méthode par défaut d'une interface (la classe et ses parents ont priorité).
    final table = _classTable;
    if (table != null) {
      for (final iname in _interfaceClosure(table.classes, cls)) {
        final fn = table.byName[((table.classes[iname]?.name ?? iname) + '.' + name).toLowerCase()];
        if (fn != null && !fn.isAbstract) return fn;
      }
    }
    return null;
  }

  /// Vrai si la classe est `ancestor`, en hérite, ou implémente l'interface `ancestor`.
  bool _isInstanceOfName(ScriptClass cls, String ancestor) {
    final table = _classTable;
    return _isSubclassOf(cls.name, ancestor) || (table != null && _interfaceClosure(table.classes, cls).contains(ancestor.toLowerCase()));
  }

  ScriptProperty? _findProperty(ScriptClass cls, String name, bool wantStatic) {
    for (final c in _chainOf(cls).reversed) {
      for (final p in c.properties) {
        if (!p.isContract && p.isStatic == wantStatic && p.name.toLowerCase() == name.toLowerCase()) return p;
      }
    }
    return null;
  }

  // ───────────── Propriétés (v0.7.304) ─────────────
  // Le Studio appelle les accesseurs pendant la lecture d'une variable. Ici, lire une variable est synchrone alors que les accesseurs
  // s'exécutent en asynchrone : « lire » est donc appelé juste AVANT chaque instruction qui cite « $objet.propriete » (valeur gardée
  // dans _propCache), et « ecrire » juste APRÈS l'instruction qui affecte la propriété (écritures mises en attente).
  static const String _propKeyPrefix = r'$prop:';
  final Map<String, String> _propCache = <String, String>{};
  final List<_PendingPropertyWrite> _pendingWrites = <_PendingPropertyWrite>[];
  ScriptProperty? _lastProperty;
  String? _lastPropertySelf;

  /// Appelle l'accesseur « lire » : la valeur renvoyée est lue dans $resultat, qui est ensuite restauré.
  Future<String> _runGetter(ScriptProperty property, String? self) async {
    final table = _classTable!;
    _checkVisibility(property.visibility, property.owner, 'La propriété « ' + property.name + ' »');
    final previous = variables[r'$resultat'] ?? '';
    variables[r'$resultat'] = '';
    await _invokeFunction(table.byName[property.getter!]!, self == null ? <String>[] : <String>[self], _currentLine, table);
    final value = variables[r'$resultat'] ?? '';
    variables[r'$resultat'] = previous;
    return value;
  }

  Future<void> _flushPropertyWrites() async {
    final table = _classTable;
    final writes = List<_PendingPropertyWrite>.of(_pendingWrites);
    _pendingWrites.clear();
    if (table == null) return;
    for (final write in writes) {
      final self = write.self;
      await _invokeFunction(table.byName[write.property.setter!]!, self == null ? <String>[write.value] : <String>[self, write.value], _currentLine, table);
    }
  }

  /// Lit d'avance les propriétés citées par une instruction (« $p.age », « {$k.delegue.age} »…). Ne lève rien : un accès invalide est signalé à la lecture.
  Future<void> _prefetchProperties(ScriptStatement st) async {
    final seen = <String>{};
    for (final arg in st.args) {
      for (final m in _refScanRe.allMatches(arg)) {
        final ref = m.group(0)!;
        if (seen.add(ref)) await _prefetchRef(ref);
      }
    }
  }

  Future<void> _prefetchRef(String ref) async {
    final table = _classTable;
    if (table == null || table.classes.isEmpty) return;
    final parts = ref.substring(1).split('.');
    final head = variables[r'$' + parts[0]] ?? '';
    var object = '';
    var at = 1;
    if (head.startsWith(_objPrefix)) {
      object = head;
    } else {
      final cls = _classOf(parts[0]);
      if (cls == null || head.isNotEmpty) return;
      _ensureStatics(cls);
      ScriptField? sfield;
      ScriptClass? sowner;
      for (final c in _chainOf(cls).reversed) {
        for (final f in c.fields) {
          if (sfield == null && f.isStatic && f.name.toLowerCase() == parts[1].toLowerCase()) {
            sfield = f;
            sowner = c;
          }
        }
        if (sfield != null) break;
      }
      if (sfield != null && sowner != null) {
        if (parts.length == 2) return;
        object = variables[_staticKey(sowner.name, sfield.name)] ?? '';
      } else {
        final sprop = _findProperty(cls, parts[1], true);
        if (sprop == null || sprop.getter == null) return;
        final value = await _runGetter(sprop, null);
        _propCache[r'$' + parts.take(2).join('.')] = value;
        if (parts.length == 2) return;
        object = value;
      }
      at = 2;
    }
    for (; at < parts.length; at++) {
      if (!object.startsWith(_objPrefix)) return;
      final cls = _classOf(_objectClassName(object));
      if (cls == null) return;
      ScriptField? field;
      for (final c in _chainOf(cls).reversed) {
        for (final f in c.fields) {
          if (field == null && !f.isStatic && f.name.toLowerCase() == parts[at].toLowerCase()) field = f;
        }
        if (field != null) break;
      }
      if (field != null) {
        if (at == parts.length - 1) return;
        object = variables[r'$' + object + '.' + field.name] ?? '';
        continue;
      }
      final prop = _findProperty(cls, parts[at], false);
      if (prop == null || prop.getter == null) return;
      final value = await _runGetter(prop, object);
      _propCache[r'$' + parts.take(at + 1).join('.')] = value;
      if (at == parts.length - 1) return;
      object = value;
    }
  }

  void _checkVisibility(String visibility, String owner, String what) {
    if (visibility == 'public') return;
    final ctx = _classStack.isEmpty ? null : _classStack.last;
    final allowed = visibility == 'private' ? ctx?.toLowerCase() == owner.toLowerCase() : (ctx != null && _isSubclassOf(ctx, owner));
    if (!allowed) {
      throw ScriptError(what + ' est ' + (visibility == 'private' ? 'privé (réservé à la classe « ' + owner + ' »)' : 'protégé (réservé à « ' + owner + ' » et ses classes filles)') + '.', _currentLine);
    }
  }

  String _staticKey(String owner, String field) => r'$static:' + owner + '.' + field;

  /// Initialise (une fois) les champs statiques d'une classe et de ses parents.
  void _ensureStatics(ScriptClass cls) {
    for (final c in _chainOf(cls)) {
      final marker = r'$static:' + c.name + '.#init';
      if (variables[marker] == '1') continue;
      variables[marker] = '1';
      for (final f in c.fields) {
        if (f.isStatic) variables[_staticKey(c.name, f.name)] = f.value.isEmpty && !f.quoted ? '' : _argumentValue(f.value, f.quoted);
      }
    }
  }

  /// `$objet.champ`, `$self.champ` et `$Classe.champ` (statique) : clé de stockage de la variable, ou null si ce n'est pas un accès objet.
  String? _objectKey(String ref) {
    final table = _classTable;
    if (table == null || table.classes.isEmpty || !ref.startsWith(r'$') || !ref.contains('.')) return null;
    final parts = ref.substring(1).split('.');
    if (parts.length < 2 || parts.any((x) => x.isEmpty)) return null;
    final head = variables[r'$' + parts[0]] ?? '';
    var object = '';
    var at = 1;
    if (head.startsWith(_objPrefix)) {
      object = head;
    } else {
      final cls = _classOf(parts[0]);
      if (cls == null || head.isNotEmpty) return null;
      _ensureStatics(cls);
      ScriptClass? owner;
      for (final c in _chainOf(cls).reversed) {
        if (c.fields.any((f) => f.isStatic && f.name.toLowerCase() == parts[1].toLowerCase())) {
          owner = c;
          break;
        }
      }
      if (owner == null) {
        final sprop = _findProperty(cls, parts[1], true);
        if (sprop == null) throw ScriptError('La classe « ' + cls.name + ' » n\'a pas de champ statique « ' + parts[1] + ' ».', _currentLine);
        if (parts.length == 2) {
          _lastProperty = sprop;
          _lastPropertySelf = null;
          return _propKeyPrefix + ref;
        }
        object = _propCache[r'$' + parts.take(2).join('.')] ?? '';
        at = 2;
        if (!object.startsWith(_objPrefix)) throw ScriptError('« ' + parts.take(2).join('.') + ' » n\'est pas un objet.', _currentLine);
      } else {
        final field = owner.fields.firstWhere((f) => f.isStatic && f.name.toLowerCase() == parts[1].toLowerCase());
        _checkVisibility(field.visibility, owner.name, 'Le champ statique « ' + field.name + ' »');
        final key = _staticKey(owner.name, field.name);
        if (parts.length == 2) return key;
        object = variables[key] ?? '';
        at = 2;
        if (!object.startsWith(_objPrefix)) throw ScriptError('« ' + parts.take(2).join('.') + ' » n\'est pas un objet.', _currentLine);
      }
    }
    for (; at < parts.length; at++) {
      final cls = _classOf(_objectClassName(object));
      if (cls == null) throw ScriptError('Classe inconnue pour l\'objet « ' + object + ' ».', _currentLine);
      ScriptClass? owner;
      for (final c in _chainOf(cls).reversed) {
        if (c.fields.any((f) => !f.isStatic && f.name.toLowerCase() == parts[at].toLowerCase())) {
          owner = c;
          break;
        }
      }
      if (owner == null) {
        final property = _findProperty(cls, parts[at], false);
        if (property != null) {
          if (at == parts.length - 1) {
            _lastProperty = property;
            _lastPropertySelf = object;
            return _propKeyPrefix + ref;
          }
          object = _propCache[r'$' + parts.take(at + 1).join('.')] ?? '';
          if (!object.startsWith(_objPrefix)) throw ScriptError('« ' + parts.take(at + 1).join('.') + ' » n\'est pas un objet.', _currentLine);
          continue;
        }
        throw ScriptError('La classe « ' + cls.name + ' » n\'a pas de champ « ' + parts[at] + ' ».', _currentLine);
      }
      final field = owner.fields.firstWhere((f) => !f.isStatic && f.name.toLowerCase() == parts[at].toLowerCase());
      _checkVisibility(field.visibility, owner.name, 'Le champ « ' + field.name + ' »');
      final key = r'$' + object + '.' + field.name;
      if (at == parts.length - 1) return key;
      object = variables[key] ?? '';
      if (!object.startsWith(_objPrefix)) throw ScriptError('« ' + parts.take(at + 1).join('.') + ' » n\'est pas un objet.', _currentLine);
    }
    return null;
  }

  /// Remplace {Composant} ou {$variable} par sa valeur ({ville:url} : valeur encodée pour une adresse web).
  String _interpolate(String text) {
    return text.replaceAllMapped(RegExp(r'\{([^{}]+)\}'), (m) {
      final trimmed = m.group(1)!.trim();
      final isUrl = RegExp(r':url$', caseSensitive: false).hasMatch(trimmed);
      final ref = isUrl ? trimmed.substring(0, trimmed.length - 4).trim() : trimmed;
      if (!_has(ref)) return m.group(0)!;
      final value = _get(ref);
      return isUrl ? Uri.encodeComponent(value) : value;
    });
  }

  static bool _compare(String left, String op, String right, bool rightIsRef, bool rightQuoted) {
    // « oui » / « non » se comparent avec true / false / vrai / faux : si "$reponse" = oui … fonctionne aussi après « confirmer ».
    final bl = _booleanWord(left);
    final br = _booleanWord(right);
    if (bl != null && br != null && (op == '=' || op == '==' || op == '!=' || op == '≠')) return (bl == br) == (op == '=' || op == '==');
    final x = legacyNumber(left);
    final y = legacyNumber(right);
    final numeric = !rightIsRef && !rightQuoted && left.trim().isNotEmpty && x.isFinite && y.isFinite;
    final cmp = numeric ? (x - y) : (left.compareTo(right) < 0 ? -1.0 : (left.compareTo(right) > 0 ? 1.0 : 0.0));
    switch (op) {
      case '=':
      case '==':
        return cmp == 0;
      case '!=':
      case '≠':
        return cmp != 0;
      case '<':
        return cmp < 0;
      case '<=':
      case '≤':
        return cmp <= 0;
      case '>':
        return cmp > 0;
      case '>=':
      case '≥':
        return cmp >= 0;
    }
    return false;
  }

  /// Commandes « Interface avancée » : arguments interpolés, délégués à l'hôte ; parametre-route écrit le résultat dans sa cible.
  Future<void> _uiCommand(ScriptStatement st) async {
    final minArgs = _uiCommandMinArgs[st.command] ?? 0;
    _legacyNeed(st, minArgs, st.command + ' …');
    final args = <String>[for (final x in st.args) _interpolate(x)];
    final String result;
    try {
      result = await host.uiCommand(st.command, st.command == 'parametre-route' ? <String>[args[0]] : args);
    } on BerkiosHostError catch (e) {
      throw ScriptError(e.message, st.line);
    }
    if (st.command == 'parametre-route') _set(_legacyTarget(st, st.args[1]), result);
  }

  void _legacyNeed(ScriptStatement st, int count, String usage) {
    if (st.args.length < count) throw ScriptError('Arguments manquants. Syntaxe : ' + usage, st.line);
  }

  String _legacyTarget(ScriptStatement st, String name) {
    if (!_has(name)) throw ScriptError('Composant introuvable : « ' + name + ' »', st.line);
    return name;
  }

  void _deleteVirtualFolder(String rawPath, int line) {
    final input = rawPath.trim().replaceAll('\\', '/');
    final segments = input.split('/');
    final validSegment = RegExp(r'^[\p{L}\p{N}_. -]+$', unicode: true);
    if (input.isEmpty || input.startsWith('/') || segments.any((part) => part.isEmpty || part == '.' || part == '..' || !validSegment.hasMatch(part))) {
      throw ScriptError('Chemin virtuel invalide.', line);
    }
    var visited = 0;
    void removeFolder(String folder, int depth) {
      if (depth > 64 || ++visited > 5000) throw ScriptError('Suppression interrompue : limite de sécurité atteinte (64 niveaux / 5000 éléments).', line);
      final key = folder.toLowerCase();
      if (host.recallValue('fs:e:' + key) != '!d') throw ScriptError('Dossier introuvable : « ' + folder + ' »', line);
      final children = (host.recallValue('fs:i:' + key) ?? '').split(',').map((x) => x.trim()).where((x) => x.isNotEmpty).toList();
      for (final child in children) {
        if (++visited > 5000) throw ScriptError('Suppression interrompue : limite de sécurité atteinte (64 niveaux / 5000 éléments).', line);
        final isFolder = child.endsWith('/');
        final childName = isFolder ? child.substring(0, child.length - 1) : child;
        final childPath = folder + '/' + childName;
        final childKey = childPath.toLowerCase();
        if (isFolder) {
          removeFolder(childPath, depth + 1);
        } else {
          host.forgetValue('fs:e:' + childKey);
          host.forgetValue('fs:c:' + childKey);
          final current = (host.recallValue('fs:i:' + key) ?? '').split(',').map((x) => x.trim()).where((x) => x.isNotEmpty && x != child).toList();
          host.storeValue('fs:i:' + key, current.join(','));
        }
      }
      host.forgetValue('fs:e:' + key);
      host.forgetValue('fs:i:' + key);
      final splitAt = folder.lastIndexOf('/');
      final parent = splitAt < 0 ? '' : folder.substring(0, splitAt);
      final name = folder.substring(splitAt + 1) + '/';
      final parentKey = parent.toLowerCase();
      final siblings = (host.recallValue('fs:i:' + parentKey) ?? '').split(',').map((x) => x.trim()).where((x) => x.isNotEmpty && x != name).toList();
      host.storeValue('fs:i:' + parentKey, siblings.join(','));
    }
    removeFolder(input, 0);
  }

  Future<void> _executeNestedCommand(int line, String name, List<String> args, List<bool> quoted, [ScriptFunctionTable? functions]) async {
    final normalized = name.replaceFirst(RegExp(r':$'), '').toLowerCase();
    final id = resolveScriptCommand(normalized);
    if (id != null && !_controlCommands.contains(id)) {
      await _execute(ScriptStatement(line, id, args, quoted)..functions = functions..variant = _resolveMessageType(normalized));
      return;
    }
    if (id == null && functions != null && functions.byName.containsKey(normalized)) {
      await _execute(ScriptStatement(line, 'call', <String>[normalized, ...args], <bool>[true, ...quoted])..functions = functions);
      return;
    }
    if (id == null && functions != null && _methodRef.hasMatch(name) && functions.methodNames.contains(_methodRef.firstMatch(name)!.group(2)!.toLowerCase())) {
      await _execute(ScriptStatement(line, 'call', <String>[name, ...args], <bool>[true, ...quoted])..functions = functions);
      return;
    }
    final library = id == null ? _libraryByName[normalized] : null;
    if (library == null) throw ScriptError('Commande imbriquée inconnue ou interdite : « ' + name + ' »', line);
    final parsed = ParsedScript();
    final expanded = _expandLibraryCommand(library, normalized, <_Token>[
      for (var i = 0; i < args.length; i++) _Token(args[i], i < quoted.length ? quoted[i] : false),
    ], line, parsed);
    if (parsed.diagnostics.isNotEmpty) throw ScriptError(parsed.diagnostics.first, line);
    for (final statement in expanded) {
      if (statement != null) await _execute(statement..functions = functions);
    }
  }

  /// Valeur d'un argument d'appel : nombre littéral, composant / $variable (sans guillemets), sinon texte avec {…} remplacés.
  String _argumentValue(String raw, bool quoted) {
    if (!quoted && _numericLiteral.hasMatch(raw)) return raw;
    return _has(raw) ? _get(raw) : _interpolate(raw);
  }

  /// « $objet.est Nom » → 1 / 0 (classe, parent ou interface) ; « $objet.nomclasse » → nom de la classe réelle. Résultat dans $resultat.
  bool _builtinMethod(ScriptStatement st) {
    final m = _methodRef.firstMatch(st.args[0])!;
    final name = m.group(2)!.toLowerCase();
    final head = m.group(1)!;
    if (!_builtinMethods.contains(name) || !head.startsWith(r'$')) return false;
    final value = _get(head);
    if (!value.startsWith(_objPrefix)) return false;
    final cls = _classOf(_objectClassName(value));
    if (cls == null || _findMethod(cls, name) != null) return false; // une méthode du même nom déclarée par l'utilisateur a priorité
    if (name == 'nomclasse' || name == 'classname') {
      if (st.args.length != 1) throw ScriptError('« ' + m.group(2)! + ' » n\'a pas de paramètre.', st.line);
      _set(r'$resultat', cls.name);
      return true;
    }
    if (st.args.length != 2) throw ScriptError('Syntaxe : ' + head + '.' + m.group(2)! + ' NomDeClasse', st.line);
    final wanted = st.args[1].startsWith(r'$') && _get(st.args[1]) != '' ? _get(st.args[1]) : st.args[1];
    final target = _classOf(wanted);
    if (target == null) throw ScriptError('Classe ou interface inconnue : « ' + wanted + ' ».', st.line);
    _set(r'$resultat', _isInstanceOfName(cls, target.name) ? '1' : '0');
    return true;
  }

  /// Résout « $objet.methode », « Classe.methode » ou « parent.methode » : méthode à exécuter et valeur de $self (null pour une méthode statique).
  (ScriptFunction, String?) _resolveMethodCall(ScriptStatement st, ScriptFunctionTable table) {
    final m = _methodRef.firstMatch(st.args[0])!;
    final head = m.group(1)!;
    final name = m.group(2)!.toLowerCase();
    ScriptClass? cls;
    String? self;
    if (RegExp(r'^(parent|super)$', caseSensitive: false).hasMatch(head)) {
      final ctx = _classStack.isEmpty ? null : _classStack.last;
      final current = ctx == null ? null : _classOf(ctx);
      if (current == null) throw ScriptError('« parent » s\'utilise seulement dans une méthode ou un constructeur.', st.line);
      cls = current.parent == null ? null : _classOf(current.parent!);
      if (cls == null) throw ScriptError('La classe « ' + current.name + ' » n\'a pas de classe parente.', st.line);
      self = variables[r'$self'] ?? '';
      if (!self.startsWith(_objPrefix)) throw ScriptError('« parent » exige un objet courant (\$self).', st.line);
    } else if (head.startsWith(r'$')) {
      final value = _get(head);
      if (!value.startsWith(_objPrefix)) throw ScriptError(head + ' ne contient pas d\'objet : créez-le avec « nouveau Classe "' + head + '" ».', st.line);
      self = value;
      cls = _classOf(_objectClassName(value));
      if (cls == null) throw ScriptError('Classe inconnue pour l\'objet ' + head + '.', st.line);
    } else {
      cls = _classOf(head);
      if (cls == null) throw ScriptError('Classe inconnue : « ' + head + ' ».', st.line);
    }
    final fn = _findMethod(cls, name);
    if (fn == null) throw ScriptError('La classe « ' + cls.name + ' » n\'a pas de méthode « ' + m.group(2)! + ' ».', st.line);
    if (fn.isAbstract) throw ScriptError('La méthode « ' + fn.method! + ' » de « ' + fn.owner! + ' » est abstraite : elle n\'a pas de corps.', st.line);
    _currentLine = st.line;
    _checkVisibility(fn.visibility, fn.owner!, 'La méthode « ' + fn.method! + ' »');
    if (fn.kind == 'static') {
      self = null;
    } else if (self == null) {
      throw ScriptError('« ' + fn.method! + ' » est une méthode d\'instance : appelez-la sur un objet (\$objet.' + fn.method! + ').', st.line);
    }
    return (fn, self);
  }

  /// Exécute une fonction ou une méthode : valeurs copiées dans les paramètres, variables locales sauvegardées puis restaurées.
  Future<void> _invokeFunction(ScriptFunction fn, List<String> values, int line, ScriptFunctionTable table) async {
    if (table.depth >= _maxCallDepth) throw ScriptError('Appels de fonctions trop imbriqués (' + _maxCallDepth.toString() + ' maximum) : une récursion ne se termine pas ?', line);
    if (table.depth == 0) table.calls = 0;
    table.calls++;
    if (table.calls > _maxCalls) throw ScriptError('Trop d\'appels de fonctions dans une même exécution (' + _maxCalls.toString() + ' maximum).', line);
    if (fn.statements.length > 500) throw ScriptError('Fonction trop longue (500 commandes maximum).', line);
    // Variables locales (paramètres + « local ») : valeurs de l'appelant sauvegardées puis restaurées à la fin de l'appel.
    final saved = <String>[for (final name in fn.locals) _get(name)];
    for (final name in fn.locals) {
      _set(name, '');
    }
    for (var i = 0; i < fn.params.length; i++) {
      _set(fn.params[i], values[i]);
    }
    table.depth++;
    if (fn.owner != null) _classStack.add(fn.owner!);
    try {
      for (final inner in fn.statements) {
        try {
          await _execute(inner);
        } on BerkiosHostError catch (error) {
          throw ScriptError(error.message, inner.line);
        }
      }
    } on _ScriptReturn {
      // « renvoyer » / « quitter » : termine seulement la fonction.
    } on ScriptError catch (error) {
      host.notify('Script : ligne ' + error.line.toString() + ' — ' + error.message, 'error');
      throw const _ScriptReported();
    } finally {
      table.depth--;
      if (fn.owner != null) _classStack.removeLast();
      for (var i = 0; i < fn.locals.length; i++) {
        _set(fn.locals[i], saved[i]);
      }
    }
  }

  /// Appelle une fonction ou une méthode : les valeurs sont évaluées d'abord, puis copiées dans les variables $paramètre, puis le corps s'exécute.
  Future<void> _callFunction(ScriptStatement st) async {
    _legacyNeed(st, 1, 'appeler nom [valeur …]   ou simplement   nom [valeur …]');
    final table = st.functions;
    if (table != null && _methodRef.hasMatch(st.args[0]) && table.classes.isNotEmpty) {
      if (_builtinMethod(st)) return;
      final (fn, self) = _resolveMethodCall(st, table);
      final given = st.args.sublist(1);
      final declared = fn.params.where((p) => p != r'$self').toList();
      if (given.length != declared.length) {
        throw ScriptError('La méthode « ' + fn.owner! + '.' + fn.method! + ' » attend ' + declared.length.toString() + ' valeur(s) (' + (declared.isNotEmpty ? declared.map((p) => p.substring(1)).join(' ') : 'aucune valeur') + ') : ' + given.length.toString() + ' reçue(s).', st.line);
      }
      final values = <String>[for (var i = 0; i < given.length; i++) _argumentValue(given[i], i + 1 < st.quoted.length && st.quoted[i + 1])];
      await _invokeFunction(fn, self == null ? values : <String>[self, ...values], st.line, table);
      return;
    }
    final fn = table?.byName[st.args[0].toLowerCase()];
    if (table == null || fn == null) throw ScriptError('Fonction inconnue : « ' + st.args[0] + ' »', st.line);
    final given = st.args.sublist(1);
    if (given.length != fn.params.length) {
      final wanted = fn.params.isNotEmpty ? fn.params.map((p) => p.substring(1)).join(' ') : 'aucune valeur';
      throw ScriptError('La fonction « ' + fn.name + ' » attend ' + fn.params.length.toString() + ' valeur(s) (' + wanted + ') : ' + given.length.toString() + ' reçue(s).', st.line);
    }
    final values = <String>[for (var i = 0; i < given.length; i++) _argumentValue(given[i], i + 1 < st.quoted.length && st.quoted[i + 1])];
    await _invokeFunction(fn, values, st.line, table);
  }

  /// « nouveau Classe "$objet" [valeurs…] » : crée l'objet (champs initialisés, parent d'abord), puis exécute le constructeur.
  Future<void> _newObject(ScriptStatement st) async {
    _legacyNeed(st, 2, 'nouveau Classe "\$objet" [valeurs …]');
    final table = st.functions;
    final cls = _classOf(st.args[0]);
    if (table == null || cls == null) throw ScriptError('Classe inconnue : « ' + st.args[0] + ' ». Déclarez-la avec « classe ' + st.args[0] + ' ».', st.line);
    if (cls.isInterface) throw ScriptError('« ' + cls.name + ' » est une interface : on ne peut pas l\'instancier (créez une classe qui l\'implémente).', st.line);
    if (cls.isAbstract) throw ScriptError('La classe « ' + cls.name + ' » est abstraite : on ne peut pas l\'instancier.', st.line);
    final dest = st.args[1];
    if (!_has(dest)) throw ScriptError('Variable introuvable : « ' + dest + ' » (écrivez « nouveau ' + cls.name + ' "\$nom" »).', st.line);
    _ensureStatics(cls);
    final values = <String>[for (var i = 2; i < st.args.length; i++) _argumentValue(st.args[i], i < st.quoted.length && st.quoted[i])];
    final count = (int.tryParse(variables[r'$obj:count'] ?? '') ?? 0) + 1;
    variables[r'$obj:count'] = count.toString();
    final ref = _objPrefix + cls.name + '#' + count.toString();
    for (final c in _chainOf(cls)) {
      for (final f in c.fields) {
        if (!f.isStatic) variables[r'$' + ref + '.' + f.name] = f.value.isEmpty && !f.quoted ? '' : _argumentValue(f.value, f.quoted);
      }
    }
    _set(dest, ref);
    final ctor = _findMethod(cls, 'constructeur');
    if (ctor == null) {
      if (values.isNotEmpty) throw ScriptError('La classe « ' + cls.name + ' » n\'a pas de constructeur : ' + values.length.toString() + ' valeur(s) reçue(s).', st.line);
      return;
    }
    final declared = ctor.params.where((p) => p != r'$self').toList();
    if (values.length != declared.length) {
      throw ScriptError('Le constructeur de « ' + cls.name + ' » attend ' + declared.length.toString() + ' valeur(s) (' + (declared.isNotEmpty ? declared.map((p) => p.substring(1)).join(' ') : 'aucune valeur') + ') : ' + values.length.toString() + ' reçue(s).', st.line);
    }
    _currentLine = st.line;
    _checkVisibility(ctor.visibility, ctor.owner!, 'Le constructeur');
    await _invokeFunction(ctor, <String>[ref, ...values], st.line, table);
  }

  /// message.info | succes | avertir | erreur | modal | confirmer | demander : bandeau ou fenêtre ; « confirmer » et « demander »
  /// écrivent leur réponse dans $reponse (et la cible éventuelle) puis exécutent la branche « alors » (Oui / saisie validée) ou « sinon ».
  Future<void> _runTypedMessage(ScriptStatement st) async {
    final spec = _messageSpecOf(st);
    final interactive = spec.kind == 'confirm' || spec.kind == 'ask';
    var message = !spec.textQuoted && _has(spec.text) ? _get(spec.text) : _interpolate(spec.text);
    if (message.isEmpty && !interactive) message = 'Action exécutée !';
    if (interactive && message.trim().isEmpty) throw ScriptError('Texte du message vide.', st.line);
    final title = spec.title != null ? _interpolate(spec.title!) : _messageTypes[spec.type]!.title;
    Future<void> branch(bool ok) async {
      final b = ok ? spec.yes : spec.no;
      if (b != null) await _executeNestedCommand(st.line, b.name, b.args, b.quoted, st.functions);
    }

    void writeAnswer(String value) {
      _set(r'$reponse', value);
      if (spec.target != null) _set(_legacyTarget(st, spec.target!), value);
    }

    if (!spec.modal) {
      host.notify(message, spec.kind);
      await branch(true);
      return;
    }
    final okLabel = spec.okLabel ?? (spec.kind == 'confirm' ? 'Oui' : (spec.kind == 'ask' ? 'Valider' : 'OK'));
    final cancelLabel = spec.kind == 'confirm' ? (spec.cancelLabel ?? 'Non') : (spec.kind == 'ask' ? (spec.cancelLabel ?? 'Annuler') : null);
    final result = await host.messageDialog(MessageDialogOptions(
      kind: spec.kind, title: title, message: message, okLabel: okLabel, cancelLabel: cancelLabel, danger: spec.danger, defaultValue: '',
    ));
    if (spec.kind == 'confirm') writeAnswer(result.ok ? 'oui' : 'non');
    if (spec.kind == 'ask') writeAnswer(result.ok ? result.value : '');
    // Un message d'information fermé (OK ou clic à côté) enchaîne toujours sur « alors » ; seuls confirmer / demander distinguent Oui et Non.
    await branch(!interactive || result.ok);
  }

  /// Exécute une instruction ; avec des propriétés, lit d'abord leurs accesseurs « lire » et lance ensuite les « ecrire » en attente.
  Future<void> _execute(ScriptStatement st) async {
    final stTable = st.functions;
    if (stTable == null || !stTable.hasProperties) {
      await _executeCore(st);
      return;
    }
    _currentLine = st.line;
    _classTable = stTable;
    await _prefetchProperties(st);
    try {
      await _executeCore(st);
    } on _ScriptReturn {
      if (_pendingWrites.isNotEmpty) await _flushPropertyWrites();
      rethrow;
    }
    if (_pendingWrites.isNotEmpty) await _flushPropertyWrites();
  }

  Future<void> _executeCore(ScriptStatement st) async {
    final a = st.args;
    _currentLine = st.line;
    final stTable = st.functions;
    if (stTable != null && stTable.classes.isNotEmpty) _classTable = stTable;
    switch (st.command) {
      case 'python':
        _legacyNeed(st, 1, 'python : suivi d’un bloc de code Python indenté');
        final legacyPythonCode = a[0].replaceAllMapped(
          RegExp(r'\{\{berkios\.([A-Za-z_$][A-Za-z0-9_$]*)\}\}'),
          (match) {
            final ref = match.group(1)!;
            return jsonEncode(_has(ref) ? _get(ref) : host.getValue(ref));
          },
        );
        final pythonCode = _substitutePythonVariables(legacyPythonCode, (ref) => _has(ref) ? _get(ref) : host.getValue(ref));
        final result = await host.runPython(pythonCode);
        final stdout = result['stdout']?.toString() ?? '';
        final stderr = result['stderr']?.toString() ?? '';
        _set(r'$python_sortie', stdout);
        _set(r'$python_erreur', result['ok'] == true ? stderr : (result['error']?.toString() ?? stderr));
        _set(r'$python_ok', result['ok'] == true ? 'true' : 'false');
        // print() sans destination affiche un message ; target/component/to cible un composant BERKIOS.
        if (stdout.trim().isNotEmpty) host.notify(stdout.replaceFirst(RegExp(r'\n$'), ''), 'info');
        final outputs = result['widget_outputs'];
        if (outputs is List) {
          final targetedText = <String, String>{};
          for (final item in outputs) {
            if (item is! Map) continue;
            final target = item['target']?.toString() ?? '';
            if (target.trim().isEmpty) continue;
            targetedText[target] = (targetedText[target] ?? '') + (item['text']?.toString() ?? '');
          }
          for (final entry in targetedText.entries) {
            _set(entry.key, entry.value);
          }
        }
        if (a.length > 1 && a[1] == 'inline' && result['exports'] is Map) {
          final exports = result['exports'] as Map;
          for (final entry in exports.entries) {
            final name = entry.key.toString();
            if (!RegExp(r'^[A-Za-z_][A-Za-z0-9_]*$').hasMatch(name)) continue;
            final value = entry.value;
            _set(r'$' + name, value is bool ? (value ? 'true' : 'false') : value.toString());
          }
        }
        if (result['ok'] != true) throw ScriptError(result['error']?.toString() ?? 'Échec de l’exécution Python.', st.line);
        return;
      case 'message':
        if (st.variant != null) {
          await _runTypedMessage(st);
          return;
        }
        final text = _interpolate(a.join(' '));
        host.notify(text.isEmpty ? 'Action exécutée !' : text, 'info');
        return;
      case 'set':
        _legacyNeed(st, 2, 'set "Cible" "Valeur"');
        _set(_legacyTarget(st, a[0]), _interpolate(a.sublist(1).join(' ')));
        return;
      case 'return':
        throw const _ScriptReturn();
      case 'give':
        // « renvoyer valeur » : place la valeur dans $resultat puis termine la fonction (ou l'événement hors fonction).
        if (a.isNotEmpty) _set(r'$resultat', a.length == 1 ? _argumentValue(a[0], st.quoted.isNotEmpty && st.quoted[0]) : _interpolate(a.join(' ')));
        throw const _ScriptReturn();
      case 'call':
        await _callFunction(st);
        return;
      case 'new':
        await _newObject(st);
        return;
      case 'local':
        _legacyNeed(st, 1, 'local nom [valeur]');
        _set(a[0].startsWith(r'$') ? a[0] : r'$' + a[0], a.length > 1 ? _argumentValue(a[1], st.quoted.length > 1 && st.quoted[1]) : '');
        return;
      case 'audio':
        _legacyNeed(st, 1, 'audio jouer | pause | basculer | arreter | volume 50 | avancer 10 | reculer 10 | position 30 | source "Fichier ou URL"');
        final sub = _audioActions[a[0].toLowerCase()];
        if (sub == null) throw ScriptError('Action audio inconnue « ' + a[0] + ' » (jouer, pause, basculer, arreter, volume, position, avancer, reculer, source, boucle)', st.line);
        final rest = a.sublist(1);
        if (sub == 'source') {
          _legacyNeed(st, 2, 'audio source "Fichier ou URL"');
          host.audio(sub, rest.join(' '));
          return;
        }
        final raw = rest.join(' ');
        host.audio(sub, rest.length == 1 && _has(raw) ? _get(raw) : _interpolate(raw));
        return;
      case 'video':
        _legacyNeed(st, 1, 'video jouer | pause | basculer | arreter | volume 50 | position 30 | avancer 10 | reculer 10 | vitesse 1.5 | muet oui | boucle oui | plein-ecran | source "Fichier ou URL"');
        final vsub = resolveVideoAction(a[0]);
        if (vsub == null) throw ScriptError('Action vidéo inconnue « ' + a[0] + ' » (jouer, pause, basculer, arreter, volume, position, avancer, reculer, vitesse, muet, boucle, plein-ecran, source)', st.line);
        final vrest = a.sublist(1);
        if (vsub == 'source') {
          _legacyNeed(st, 2, 'video source "Fichier, composant ou URL"');
          host.video(vsub, vrest.join(' '));
          return;
        }
        final vraw = vrest.join(' ');
        host.video(vsub, vrest.length == 1 && _has(vraw) ? _get(vraw) : _interpolate(vraw));
        return;
      case 'pdf': {
        _legacyNeed(st, 1, 'pdf nouveau "Titre" | titre "…" | texte "…" | tableau "A;B|1;2" | recu "Commerce" "N°" "Article;Qté;Prix|…" | ticket … | apercu | imprimer | partager | telecharger "nom.pdf"');
        final pdfAction = a[0].toLowerCase();
        final pdfValues = <String>[for (var i = 1; i < a.length; i++) _argumentValue(a[i], i < st.quoted.length && st.quoted[i])];
        while (pdfValues.isNotEmpty && pdfValues.last.isEmpty) { pdfValues.removeLast(); }
        final pdfWantsTarget = RegExp(r'^(pages|pagecount|generer|build|generate)$').hasMatch(pdfAction);
        final pdfDest = pdfWantsTarget && a.length > 1 ? a[1] : '';
        String? pdfResult;
        try {
          pdfResult = await host.pdf(pdfAction, pdfWantsTarget ? <String>[] : pdfValues);
        } catch (error) {
          throw ScriptError(error is ScriptError ? error.message : error.toString().replaceFirst('Exception: ', ''), st.line);
        }
        if (pdfDest.isNotEmpty && pdfResult != null) _set(_legacyTarget(st, pdfDest), pdfResult);
        return;
      }
      case 'request':
        _legacyNeed(st, 2, 'requete "https://…" "\$reponse"');
        final url = _interpolate(a[0]);
        final dest = _legacyTarget(st, a[1]);
        try {
          _set(dest, await host.httpGet(url));
        } catch (error) {
          throw ScriptError(error is ScriptError ? error.message : error.toString().replaceFirst('Exception: ', ''), st.line);
        }
        return;
      case 'extract':
        _legacyNeed(st, 3, 'extraire "\$reponse" "chemin.dans.le.json" "\$cible"');
        final source = _has(a[0]) ? _get(a[0]) : a[0];
        final dest = _legacyTarget(st, a[2]);
        try {
          _set(dest, extractJsonPath(source, _interpolate(a[1])));
        } catch (_) {
          throw ScriptError("La réponse n'est pas un JSON valide.", st.line);
        }
        return;
      case 'map':
        _legacyNeed(st, 3, 'associer "\$code" "\$cible" "0:Clair|1,2:Nuageux|*:Autre"');
        final value = _has(a[0]) ? _get(a[0]) : a[0];
        final dest = _legacyTarget(st, a[1]);
        _set(dest, lookupTable(value, a.sublist(2).join(' ')));
        return;
      case 'naviguer-vers':
      case 'naviguer-retour':
      case 'fermer':
      case 'redimensionner':
      case 'geometrie':
      case 'plein-ecran':
      case 'defilement':
      case 'defiler':
      case 'parametre-route':
      case 'dialogue-ouvrir':
      case 'dialogue-fermer':
      case 'menu-contextuel':
      case 'onglet-activer':
      case 'tableau-ligne-selectionner':
      case 'tableau-colonne-trier':
      case 'tableau-filtrer':
      case 'grille-donnees':
      case 'graphique-afficher':
      case 'carte-afficher':
      case 'kanban':
      case 'calendrier-afficher':
      case 'drag-drop':
      case 'tooltip':
      case 'toast':
      case 'etat-chargement':
      case 'skeleton':
      case 'pagination':
      case 'accessibilite-verifier':
      case 'contraste-verifier':
      case 'theme-changer':
      case 'responsive-verifier':
        await _uiCommand(st);
        return;
      case 'goto':
        _legacyNeed(st, 1, 'aller "Interface"');
        host.gotoInterface(a.join(' '));
        return;
      case 'store':
        _legacyNeed(st, 2, 'stocker "clé" "Cible"');
        host.storeValue(_interpolate(a[0]), _has(a[1]) ? _get(a[1]) : _interpolate(a.sublist(1).join(' ')));
        return;
      case 'recall':
        _legacyNeed(st, 2, 'lire "clé" "Cible" ["valeur par défaut"]');
        _set(_legacyTarget(st, a[1]), host.recallValue(_interpolate(a[0])) ?? (a.length > 2 ? a[2] : ''));
        return;
      case 'increment':
      case 'decrement':
        _legacyNeed(st, 1, st.command + ' "Cible" 1');
        final t = _legacyTarget(st, a[0]);
        final step = a.length < 2 ? 1.0 : legacyNumber(a[1]);
        final currentText = _get(t);
        final current = legacyNumber(currentText.isEmpty ? '0' : currentText);
        if (!step.isFinite || !current.isFinite) throw ScriptError('La valeur et le pas doivent être numériques.', st.line);
        _set(t, formatNumber(current + (st.command == 'increment' ? step : -step)));
        return;
      case 'show':
      case 'hide':
      case 'toggle':
        _legacyNeed(st, 1, st.command + ' "Cible"');
        host.setVisibility(_legacyTarget(st, a[0]), st.command);
        return;
      case 'open':
        _legacyNeed(st, 1, 'open "Interface ou lien"');
        host.openTarget(a.join(' '));
        return;
      case 'calculate':
        _legacyNeed(st, 4, 'calculate "Résultat" "A" * "B"');
        final x = legacyNumber(_get(_legacyTarget(st, a[1])));
        final y = legacyNumber(_get(_legacyTarget(st, a[3])));
        if (!x.isFinite || !y.isFinite) throw ScriptError('Vérifiez les deux nombres.', st.line);
        const ops = <String, String>{'+': '+', '-': '-', '−': '-', '*': '*', '×': '*', 'x': '*', '/': '/', '÷': '/'};
        final o = ops[a[2]];
        if (o == null) throw ScriptError('Opérateur non pris en charge : ' + a[2], st.line);
        if (o == '/' && y == 0) throw ScriptError('Division par zéro', st.line);
        final r = o == '+' ? x + y : (o == '-' ? x - y : (o == '*' ? x * y : x / y));
        _set(_legacyTarget(st, a[0]), formatNumber(r));
        return;
      case 'append':
        _legacyNeed(st, 2, 'append "Cible" "texte"');
        final t = _legacyTarget(st, a[0]);
        _set(t, _get(t) + _interpolate(a.sublist(1).join(' ')));
        return;
      case 'clear':
        _legacyNeed(st, 1, 'clear "Cible"');
        _set(_legacyTarget(st, a[0]), '');
        return;
      case 'backspace':
        _legacyNeed(st, 1, 'backspace "Cible"');
        final t = _legacyTarget(st, a[0]);
        final chars = _get(t).runes.toList();
        _set(t, chars.isEmpty ? '' : String.fromCharCodes(chars.sublist(0, chars.length - 1)));
        return;
      case 'rotate':
        _legacyNeed(st, 1, 'rotate "Cible"');
        final t = _legacyTarget(st, a[0]);
        final chars = _get(t).runes.toList();
        if (chars.length > 1) _set(t, String.fromCharCodes(chars.sublist(1)) + String.fromCharCode(chars[0]));
        return;
      case 'stop':
        host.stopTimer();
        return;
      case 'advance':
      case 'retreat':
      case 'up':
      case 'down':
        final name = st.command == 'advance' ? 'avancer' : (st.command == 'retreat' ? 'reculer' : (st.command == 'up' ? 'monter' : 'descendre'));
        _legacyNeed(st, 1, name + ' "Cible" [pixels]');
        final t = _legacyTarget(st, a[0]);
        final n = a.length < 2 ? 10.0 : legacyNumber(a[1]);
        if (!n.isFinite) throw ScriptError('Le déplacement doit être un nombre de pixels.', st.line);
        host.moveBy(t, st.command == 'advance' ? n : (st.command == 'retreat' ? -n : 0), st.command == 'up' ? -n : (st.command == 'down' ? n : 0));
        return;
      case 'move':
        _legacyNeed(st, 2, 'deplacer "Cible" dx [dy]');
        final t = _legacyTarget(st, a[0]);
        final dx = legacyNumber(a[1]);
        final dy = a.length < 3 ? 0.0 : legacyNumber(a[2]);
        if (!dx.isFinite || !dy.isFinite) throw ScriptError('dx et dy doivent être des nombres de pixels.', st.line);
        host.moveBy(t, dx, dy);
        return;
      case 'place':
        _legacyNeed(st, 3, 'placer "Cible" x y');
        final t = _legacyTarget(st, a[0]);
        final x = legacyNumber(a[1]);
        final y = legacyNumber(a[2]);
        if (!x.isFinite || !y.isFinite) throw ScriptError('x et y doivent être des nombres de pixels.', st.line);
        host.placeAt(t, x, y);
        return;
      case 'if':
        final t = _legacyTarget(st, a[0]);
        final left = _get(t);
        final rightIsRef = !st.quoted[2] && _has(a[2]);
        final right = rightIsRef ? _get(a[2]) : _interpolate(a[2]);
        if (_compare(left, a[1], right, rightIsRef, st.quoted[2])) {
          final nestedArgs = a.sublist(4);
          await _executeNestedCommand(st.line, nestedArgs[0], nestedArgs.sublist(1), st.quoted.sublist(5), st.functions);
        }
        return;
      case 'evaluate':
        _legacyNeed(st, 2, 'evaluate "Expression" "Résultat" [silent]');
        final silent = a.sublist(2).any((w) => RegExp(r'^(silent|silencieux|silencieuse)$', caseSensitive: false).hasMatch(w));
        final expression = _has(a[0]) ? _get(a[0]) : _interpolate(a[0]);
        final resultTarget = _legacyTarget(st, a[1]);
        String resolveVar(String n) => _has(n) ? _get(n) : '';
        if (silent) {
          if (expression.trim().isEmpty) {
            _set(resultTarget, '0');
            return;
          }
          try {
            _set(resultTarget, formatNumber(evaluateExpression(expression, resolveVar)));
          } catch (_) {
            _set(resultTarget, '…');
          }
          return;
        }
        try {
          _set(resultTarget, formatNumber(evaluateExpression(expression, resolveVar)));
        } on _ExprError catch (error) {
          throw ScriptError(error.message, st.line);
        }
        return;
      default:
        await _runExtra(st);
    }
  }

  /// Canevas visé : un composant, ou une variable « $ecran » qui contient son nom (c'est ce que fait la bibliothèque MyGame).
  String _canvasTarget(_Call c) {
    if (c.a.isEmpty) c.fail('Indiquez le canevas de jeu (ex. canevas-effacer "jeu").');
    final raw = c.a[0];
    if (raw.startsWith(r'$') && _has(raw)) {
      final name = _get(raw).trim();
      if (name.isEmpty) c.fail('Aucun canevas actif : la variable ' + raw + ' est vide (écrivez jeu-canevas "Canevas" au chargement).');
      if (!_has(name)) c.fail('Composant introuvable : « ' + name + ' »');
      return name;
    }
    return c.target(0);
  }

  String _canvasColor(_Call c, int i) {
    final value = c.value(i).trim();
    if (!RegExp(r'^(#[0-9a-f]{3,8}|[a-z]{3,20}|transparent|rgba?\([0-9 ,.%]+\))$', caseSensitive: false).hasMatch(value)) {
      c.fail('Couleur invalide « ' + value + ' » (ex. #535353, red ou rgba(0,0,0,0.5)).');
    }
    return value;
  }

  /// Épaisseur du contour : 0 = rempli ; « contour [n] » = contour de n pixels (1 par défaut).
  double _canvasStroke(_Call c, int i) {
    if (c.a.length <= i) return 0.0;
    final word = c.value(i).toLowerCase();
    if (!RegExp(r'^(contour|outline|stroke|vide)$').hasMatch(word)) {
      c.fail('Option inconnue « ' + c.a[i] + ' » (écrivez contour, éventuellement suivi de l\'épaisseur).');
    }
    return c.a.length > i + 1 ? math.max(0.5, c.number(i + 1, 'épaisseur')) : 1.0;
  }

  static const String _solitaireKey = 'berkios.mygame.solitaire.v1';

  Map<String, dynamic> _solitaireLoad() {
    final raw = host.recallValue(_solitaireKey);
    if (raw == null || raw.isEmpty) throw ScriptError('Aucune partie Solitaire. Appelez solitaire-nouvelle.', 1);
    final decoded = jsonDecode(raw);
    if (decoded is! Map) throw ScriptError('État Solitaire invalide.', 1);
    return Map<String, dynamic>.from(decoded);
  }

  void _solitaireSave(Map<String, dynamic> state) => host.storeValue(_solitaireKey, jsonEncode(state));
  List<dynamic> _solList(Map<String, dynamic> s, String key) => (s[key] as List<dynamic>);
  Map<String, dynamic> _card(int rank, int suit) => <String, dynamic>{'rank': rank, 'suit': suit, 'face': false};
  bool _redCard(Map c) => (c['suit'] == 1 || c['suit'] == 2);
  String _rankLabel(int r) => r == 1 ? 'A' : r == 11 ? 'V' : r == 12 ? 'D' : r == 13 ? 'R' : '$r';
  String _suitLabel(int s) => const <String>['♠', '♥', '♦', '♣'][s as int];
  String _cardLabel(Map c) => '${_rankLabel(c['rank'] as int)}${_suitLabel(c['suit'] as int)}';

  Map<String, dynamic> _solitaireSnapshot(Map<String, dynamic> s) => <String, dynamic>{
    'stock': jsonDecode(jsonEncode(s['stock'])), 'waste': jsonDecode(jsonEncode(s['waste'])),
    'tableau': jsonDecode(jsonEncode(s['tableau'])), 'foundations': jsonDecode(jsonEncode(s['foundations'])),
    'score': s['score'] ?? 0, 'moves': s['moves'] ?? 0, 'drawCount': s['drawCount'] ?? 1,
  };

  void _solitaireRender(String canvas, Map<String, dynamic> s) {
    host.canvasOp(canvas, <String, dynamic>{'op':'clear','color':'#176b3a'});
    void rect(double x,double y,double w,double h,String color,{bool stroke=false}) => host.canvasOp(canvas,<String,dynamic>{'op':'rect','x':x,'y':y,'w':w,'h':h,'color':color,'stroke':stroke?1.0:0.0});
    void text(double x,double y,String t,double size,String color) => host.canvasOp(canvas,<String,dynamic>{'op':'text','x':x,'y':y,'text':t,'size':size,'color':color,'align':'left'});
    const cw=68.0, ch=94.0, gap=14.0, top=18.0, left=18.0;
    rect(left,top,cw,ch,'#244f9c'); text(left+18,top+50,'↻',28,'#ffffff');
    final stock=_solList(s,'stock');
    if(stock.isEmpty){rect(left,top,cw,ch,'#ffffff',stroke:true);text(left+10,top+48,'↻',24,'#176b3a');}
    final waste=_solList(s,'waste');
    rect(left+cw+gap,top,cw,ch,'#ffffff',stroke:true);
    if(waste.isNotEmpty){final c=Map<String,dynamic>.from(waste.last as Map);text(left+cw+gap+7,top+26,_cardLabel(c),20,_redCard(c)?'#c62828':'#202020');text(left+cw+gap+7,top+49,'${_rankLabel(c['rank'] as int)} ${_suitLabel(c['suit'] as int)}',12,_redCard(c)?'#c62828':'#202020');}
    final foundations=_solList(s,'foundations');
    for(var i=0;i<4;i++){final x=left+2*(cw+gap)+i*(cw+gap);rect(x,top,cw,ch,'#ffffff',stroke:true);final pile=foundations[i] as List;if(pile.isNotEmpty){final c=Map<String,dynamic>.from(pile.last as Map);text(x+7,top+27,_cardLabel(c),20,_redCard(c)?'#c62828':'#202020');}else{text(x+18,top+51,const ['♠','♥','♦','♣'][i],23,'#b9c6bd');}}
    final tableau=_solList(s,'tableau');
    for(var col=0;col<7;col++){final x=left+col*(cw+gap);final pile=tableau[col] as List;if(pile.isEmpty){rect(x,top+ch+18,cw,ch,'#ffffff',stroke:true);}for(var row=0;row<pile.length;row++){final c=Map<String,dynamic>.from(pile[row] as Map);final y=top+ch+18+row*23.0;if(c['face']!=true){rect(x,y,cw,ch,'#244f9c');}else{rect(x,y,cw,ch,'#ffffff',stroke:true);text(x+6,y+22,_cardLabel(c),17,_redCard(c)?'#c62828':'#202020');text(x+6,y+43,_suitLabel(c['suit'] as int),16,_redCard(c)?'#c62828':'#202020');}}}
    text(left,520,'Coups : ${s['moves'] ?? 0}    Score : ${s['score'] ?? 0}    Pioche : ${s['drawCount'] ?? 1}',15,'#ffffff');
    text(left,540,'MyGame · Solitaire Klondike',12,'#e2f4e8');
    host.canvasOp(canvas,<String,dynamic>{'op':'present'});
  }

  void _solitaireMove(Map<String, dynamic> s, String source, int sourceIndex, int offset, String destination, int destinationIndex, _Call c) {
    final tableau=_solList(s,'tableau'); final waste=_solList(s,'waste'); final foundations=_solList(s,'foundations');
    List<dynamic> from;
    if(source=='tableau'){if(sourceIndex<0||sourceIndex>=7)c.fail('Index de colonne source entre 0 et 6.');from=tableau[sourceIndex] as List;}
    else if(source=='waste'){from=waste;offset=from.length-1;}
    else if(source=='foundation'){if(sourceIndex<0||sourceIndex>=4)c.fail('Fondation source entre 0 et 3.');from=foundations[sourceIndex] as List;offset=from.length-1;}
    else {c.fail('Source : tableau, waste ou foundation.');}
    if(from.isEmpty||offset<0||offset>=from.length)c.fail('Aucune carte à déplacer à cette position.');
    final moving=from.sublist(offset).map((e)=>Map<String,dynamic>.from(e as Map)).toList();
    if(moving.any((e)=>e['face']!=true))c.fail('Une carte face cachée ne peut pas être déplacée.');
    for(var i=0;i<moving.length-1;i++){final a=moving[i],b=moving[i+1];if((a['rank'] as int)!=(b['rank'] as int)+1||_redCard(a)==_redCard(b))c.fail('La séquence doit alterner rouge/noir et descendre par rang.');}
    if(destination=='tableau'){
      if(destinationIndex<0||destinationIndex>=7)c.fail('Colonne destination entre 0 et 6.');final to=tableau[destinationIndex] as List;
      final first=moving.first;
      if(to.isEmpty){if(first['rank']!=13)c.fail('Seul un roi peut commencer une colonne vide.');}
      else{final top=to.last as Map;if(top['face']!=true||(top['rank'] as int)!=(first['rank'] as int)+1||_redCard(top)==_redCard(first))c.fail('Déplacement refusé : alternez les couleurs et descendez d’un rang.');}
      if(source=='tableau'&&sourceIndex==destinationIndex)c.fail('Choisissez une autre colonne.');to.addAll(moving);
    }else if(destination=='foundation'){
      if(destinationIndex<0||destinationIndex>=4)c.fail('Fondation destination entre 0 et 3.');if(moving.length!=1)c.fail('Une seule carte peut rejoindre une fondation.');final card=moving.first;final to=foundations[destinationIndex] as List;
      if((card['suit'] as int)!=destinationIndex)c.fail('La carte ne correspond pas à cette enseigne.');if(to.isEmpty){if(card['rank']!=1)c.fail('Une fondation commence par un as.');}else if((card['rank'] as int)!=(to.last['rank'] as int)+1)c.fail('La fondation doit monter de l’as au roi.');to.add(card);
    }else{c.fail('Destination : tableau ou foundation.');}
    from.removeRange(offset,from.length);
    if(source=='tableau'&&from.isNotEmpty){final last=from.last as Map;if(last['face']!=true){last['face']=true;s['score']=(s['score'] as int)+5;}}
    if(destination=='foundation')s['score']=(s['score'] as int)+10;
    if(source=='foundation')s['score']=math.max(0,(s['score'] as int)-15);
    s['moves']=(s['moves'] as int)+1;
  }

  Future<void> _runExtra(ScriptStatement st) async {
    final usage = _extraUsage[st.command];
    if (usage == null) throw ScriptError('Commande non prise en charge : ' + st.command, st.line);
    final c = _Call(this, st, usage);
    try {
      await _extra(st.command, c);
    } on _ExprError catch (error) {
      throw ScriptError(error.message, st.line);
    }
  }

  // <extras>
  List<double> _numbersOf(_Call c, List<String> items, String what) {
    final out = <double>[];
    for (final s in items) {
      final n = parseNumber(s);
      if (!n.isFinite) c.fail('« ' + s + " » n'est pas un nombre (" + what + ').');
      out.add(n);
    }
    return out;
  }

  /// Commandes « Classeur Excel » : mêmes règles que runWorkbookCommand (component-script-commands.ts du Studio).
  Future<void> _workbookCommand(String id, _Call c) async {
    final spec = _excelSpecs[id]!;
    c.need(spec.min);
    if (spec.result >= 0) c.target(spec.result);
    final args = <String>[];
    for (var i = 0; i < c.a.length; i++) {
      if (i == spec.result) continue;
      final raw = c.a[i];
      // Un texte entre guillemets est littéral ; « "$variable" » et les mots sans guillemets sont résolus.
      var value = (RegExp(r'^\$[\p{L}_]', unicode: true).hasMatch(raw) && _has(raw)) ? _get(raw) : (c.st.quoted[i] ? c.text(i) : c.value(i));
      if (spec.flag == i) {
        final word = value.trim().toLowerCase();
        if (_trueWords.contains(word)) {
          value = 'true';
        } else if (_falseWords.contains(word)) {
          value = 'false';
        } else {
          c.fail('Valeur vrai/faux attendue (reçu « ' + value + ' »).');
        }
      }
      if (spec.choiceIndex == i) {
        final normalized = spec.choiceValues[value.trim().toLowerCase()];
        if (normalized == null) c.fail('Valeur inconnue pour ' + spec.choiceLabel + ' : « ' + value + ' ».');
        value = normalized;
      }
      args.add(value);
    }
    final String out;
    try {
      out = await host.workbookCommand(spec.action, args);
    } on BerkiosHostError catch (e) {
      throw ScriptError(e.message, c.st.line);
    }
    if (spec.result >= 0) c.write(spec.result, out);
    // « feuille-activer » affiche aussi l'interface de la feuille (navigation de l'application).
    if (spec.action == 'sheet.activate') host.gotoInterface(args[0]);
  }

  /// Commandes « Tableau de données » : mêmes règles que runDataTableCommand (component-script-commands.ts du Studio).
  /// Les noms de colonnes et mots-clés sont lus tels quels ; « $variable » et « {Composant} » sont remplacés par leur valeur.
  Future<void> _dataTableCommand(String id, _Call c) async {
    final spec = _dtSpecs[id]!;
    c.need(spec.min);
    final table = c.target(0);
    final hasResult = spec.result >= 0 && (!spec.optionalResult || c.a.length > spec.result);
    final args = <String>[];
    Future<String> ask(String op, List<String> values) async {
      try {
        return await host.dataTableCommand(table, op, values);
      } on BerkiosHostError catch (e) {
        throw ScriptError(e.message, c.st.line);
      }
    }
    for (var i = 1; i < c.a.length; i++) {
      if (hasResult && i == spec.result) continue;
      final raw = c.a[i];
      if (spec.literal.contains(i)) {
        args.add(_has(raw) ? _get(raw) : raw);
      } else if (raw.startsWith(r'$') || RegExp(r'\{[^{}]+\}').hasMatch(raw)) {
        args.add(c.value(i));
      } else if ((spec.col.contains(i) || spec.row.contains(i)) && _has(raw) && (await ask(spec.col.contains(i) ? 'has-column' : 'has-row', <String>[raw])) == '0') {
        // Ni colonne ni ligne de ce nom : le texte désigne un composant ou une variable, on prend sa valeur.
        args.add(c.value(i));
      } else {
        args.add(raw);
      }
    }
    final out = await ask(spec.op, args);
    if (hasResult) c.write(spec.result, out);
  }

  /// Saisie typée (entree*) : redemande tant que la valeur est invalide ; annulation ou 20 essais → null.
  Future<String?> _askTyped(_Call c, String kind, String question, String dflt, List<String> choices) async {
    var message = question;
    for (var attempt = 0; attempt < 20; attempt++) {
      final raw = await host.askDialog(message, dflt);
      if (raw == null) return null;
      final v = raw.trim();
      String problem;
      if (kind == 'entier') {
        final n = parseNumber(v);
        if (n.isFinite && n == n.truncateToDouble()) return n.truncate().toString();
        problem = 'Entrez un nombre entier.';
      } else if (kind == 'nombre') {
        final n = parseNumber(v);
        if (n.isFinite) return formatNumber(n);
        problem = 'Entrez un nombre.';
      } else if (kind == 'date') {
        final d = _parseDateParts(v);
        if (d != null) return d.y.toString().padLeft(4, '0') + '-' + d.m.toString().padLeft(2, '0') + '-' + d.d.toString().padLeft(2, '0');
        problem = 'Entrez une date (AAAA-MM-JJ).';
      } else if (kind == 'choix') {
        final hit = choices.where((x) => x.toLowerCase() == v.toLowerCase());
        if (hit.isNotEmpty) return hit.first;
        problem = 'Choisissez parmi : ' + choices.join(', ') + '.';
      } else {
        return v;
      }
      message = problem + '\n' + question;
    }
    return null;
  }

  /// Commandes « API REST » (v0.7.294) : mêmes règles que runApiCommand (component-script-commands.ts du Studio).
  Future<void> _apiCommand(String id, _Call c) async {
    final a = c.a;
    // Valeur d'une variable ou d'un composant s'il existe ; sinon texte tel qu'écrit (les {param} d'une route ne sont pas des composants).
    String literal(int i) => _has(a[i]) ? _get(a[i]) : a[i];
    String optional(int i, String fallback) => i < a.length ? c.value(i) : fallback;
    try {
      switch (id) {
        case 'rest-create':
          c.need(1);
          _api.create(c.value(0), optional(1, '/api'), optional(2, '1.0.0'));
          return;
        case 'rest-resource':
          c.need(2);
          _api.addResource(c.value(0), c.value(1));
          return;
        case 'rest-route':
          c.need(3);
          final flag = a.length > 4 ? a[4].toLowerCase() : null;
          if (flag != null && flag != 'public' && flag != 'publique') c.fail('Le dernier argument ne peut être que « public ».');
          final status = a.length > 3 ? c.number(3, 'Statut') : 200.0;
          if (status != status.truncateToDouble()) c.fail('Le statut HTTP doit être compris entre 200 et 599.');
          _api.addRoute(c.value(0), literal(1), literal(2), status.toInt(), flag != null);
          return;
        case 'rest-base':
          _api.setBase(a.isEmpty ? '' : c.value(0));
          return;
        case 'rest-seed':
          c.need(2);
          _api.seed(c.value(0), literal(1));
          return;
        case 'rest-secure':
          final v = optional(0, 'oui').trim().toLowerCase();
          _api.setSecure(!<String>['non', 'no', 'false', '0', 'off'].contains(v));
          return;
        case 'rest-key':
          c.need(3);
          const roles = <String, String>{
            'lecture': 'read', 'lire': 'read', 'read': 'read',
            'ecriture': 'write', 'écriture': 'write', 'ecrire': 'write', 'write': 'write',
            'admin': 'admin', 'administrateur': 'admin',
          };
          final role = roles[c.value(1).trim().toLowerCase()];
          if (role == null) c.fail('Rôle inconnu : lecture, ecriture ou admin.');
          c.target(2);
          c.write(2, _api.newKey(c.value(0), role));
          return;
        case 'rest-cors':
          _api.setCors(a.isEmpty ? '' : c.value(0));
          return;
        case 'rest-limit':
          c.need(1);
          final limit = c.number(0, 'Limite');
          if (limit != limit.truncateToDouble()) c.fail('La limite doit être un entier de 0 (aucune) à 100 000 requêtes par minute.');
          _api.setRateLimit(limit.toInt());
          return;
        case 'rest-call':
          c.need(3);
          c.target(0);
          final method = c.value(1), path = c.value(2), body = optional(3, ''), key = optional(4, '');
          final remote = _api.remoteRequest(method, path, body, key);
          if (remote == null) {
            c.write(0, _api.call(method, path, body, key).body);
            return;
          }
          try {
            final res = await host.httpRequest(remote['method'] as String, remote['url'] as String, remote['body'] as String, Map<String, String>.from(remote['headers'] as Map));
            _api.recordRemote(res['status'] as int, <String, String>{for (final e in (res['headers'] as Map).entries) e.key.toString().toLowerCase(): e.value.toString()});
            c.write(0, res['body'] as String);
          } on BerkiosHostError catch (error) {
            c.fail(error.message);
          }
          return;
        case 'rest-status':
          c.need(1);
          c.write(0, _api.lastStatus.toString());
          return;
        case 'rest-header':
          c.need(2);
          c.write(0, _api.lastHeaders[c.value(1).trim().toLowerCase()] ?? '');
          return;
        case 'rest-routes':
          c.need(1);
          c.write(0, _joinList(_api.routes()));
          return;
        case 'rest-openapi':
          c.need(1);
          c.write(0, _api.openapi());
          return;
        case 'rest-export-server':
          c.need(1);
          c.write(0, _api.exportServer());
          return;
        case 'rest-export-spec':
          c.need(1);
          c.write(0, _api.exportSpec());
          return;
        case 'rest-import-spec':
          c.need(1);
          _api.importSpec(literal(0));
          return;
        case 'rest-count':
          c.need(2);
          c.write(0, _api.count(c.value(1)).toString());
          return;
        case 'rest-clear':
          _api.clearData(a.isEmpty ? null : c.value(0));
          return;
      }
    } on ApiDomainError catch (error) {
      c.fail(error.message);
    }
    c.fail('Commande API inconnue : ' + id + '.');
  }

  // ───────────────────────── Composants par code : « cartes », panneau, label, bouton… (v0.7.307) ─────────────────────────
  // Miroir de studio/src/model/component-ui-commands.ts : mêmes règles, mêmes messages.
  /// Carte en cours de construction (posée par « cartes » pendant son corps) ; null hors boucle.
  BuilderCard? _card;

  List<String> _csvItems(String text) => text.split(',').map((s) => s.trim()).where((s) => s.isNotEmpty).toList();

  double _inRange(_Call c, double value, double min, double max, String label) {
    if (!(value >= min && value <= max)) c.fail(label + ' : une valeur de ' + formatNumber(min) + ' à ' + formatNumber(max) + ' est attendue (reçu ' + formatNumber(value) + ').');
    return value;
  }

  /// Entier tronqué, borné pour qu'une valeur démesurée ne fasse pas échouer la conversion.
  int _truncated(double value) => value.clamp(-1e15, 1e15).truncate();

  /// Nombre JSON : entier quand la valeur l'est (les composants du projet utilisent des entiers).
  num _jsonNumber(double value) => value == value.truncateToDouble() && value.abs() < 1e15 ? value.toInt() : value;

  bool _knownCommandName(String name, ScriptFunctionTable? functions) {
    final n = name.replaceFirst(RegExp(r':$'), '').toLowerCase();
    if (resolveScriptCommand(n) != null || _libraryByName.containsKey(n)) return true;
    if (functions != null && functions.byName.containsKey(n)) return true;
    final m = _methodRef.firstMatch(name);
    return m != null && functions != null && functions.methodNames.contains(m.group(2)!.toLowerCase());
  }

  /// Corps d'une carte : « quitter » n'arrête que la carte en cours.
  Future<void> _runCardBody(List<ScriptStatement> body) async {
    try {
      for (final st in body) {
        try {
          await _execute(st);
        } on BerkiosHostError catch (error) {
          throw ScriptError(error.message, st.line);
        }
      }
    } on _ScriptReturn {
      return;
    }
  }

  Future<void> _runCards(_Call c) async {
    final header = parseCardsHeader(c.a, c.st.quoted);
    if (header is! BuilderCardsHeader) c.fail(header.toString());
    final body = c.st.body;
    if (body == null || body.isEmpty) c.fail('Ajoutez le corps de la carte : des commandes en retrait sous « cartes … » (panneau, label, bouton…).');
    if (_card != null) c.fail('Une boucle « cartes » ne peut pas contenir une autre boucle « cartes ».');
    final group = c.a[header.group];
    double opt(String key, double fallback, double min, double max, String label) {
      final at = header.options[key];
      return at == null ? fallback : _inRange(c, c.number(at, label), min, max, label);
    }

    final columns = opt('columns', 1, 1, 50, 'colonnes').truncate();
    final width = opt('width', 240, 1, maxCoord, 'largeur');
    final height = opt('height', 160, 1, maxCoord, 'hauteur');
    final gap = opt('gap', 16, 0, maxCoord, 'espace');
    final gapX = opt('gapX', gap, 0, maxCoord, 'espace-x');
    final gapY = opt('gapY', gap, 0, maxCoord, 'espace-y');
    final x = opt('x', 0, -maxCoord, maxCoord, 'x');
    final y = opt('y', 0, -maxCoord, maxCoord, 'y');
    final max = opt('max', defaultMaxCards.toDouble(), 1, maxCards.toDouble(), 'max').truncate();
    final variable = c.a[header.variable];
    final indexAt = header.options['index'];
    final indexVariable = indexAt == null ? '' : c.a[indexAt];

    // Éléments à parcourir : numéros « de … a … » ou éléments d'une liste (le nom de la carte porte alors la position 1, 2, 3…).
    final items = <(String, int)>[];
    if (header.mode == 'range') {
      final from = _truncated(c.number(header.from, 'début'));
      final to = _truncated(c.number(header.to, 'fin'));
      final count = math.max(0, to - from + 1);
      if (count > max) c.fail('Trop de cartes : ' + count.toString() + ' demandées, ' + max.toString() + ' au maximum (option « max », limite absolue ' + maxCards.toString() + ').');
      for (var k = 0; k < count; k++) {
        items.add(((from + k).toString(), from + k));
      }
    } else {
      final list = _listItems(c.value(header.list));
      if (list.length > max) c.fail('Trop de cartes : ' + list.length.toString() + ' éléments, ' + max.toString() + ' au maximum (option « max », limite absolue ' + maxCards.toString() + ').');
      for (var k = 0; k < list.length; k++) {
        items.add((list[k], k + 1));
      }
    }
    var cardFields = <String>[];

    host.despawnWidgets(group, null);
    try {
      for (var k = 0; k < items.length; k++) {
        cardFields = _setLoopItem(variable, items[k].$1, cardFields);
        if (indexVariable.isNotEmpty) _set(indexVariable, items[k].$2.toString());
        final loopVariables = <String>{variable, if (indexVariable.isNotEmpty) indexVariable, for (final f in cardFields) variable + '.' + f};
        final at = cardPosition(k, x, y, width, height, columns, gapX, gapY);
        _card = BuilderCard(group, items[k].$2, at.$1, at.$2, loopVariables);
        try {
          await _runCardBody(body);
        } finally {
          _card = null;
        }
      }
    } finally {
      host.spawnCommit();
    }
  }

  /// Écrit un élément dans la variable de boucle, plus un champ par colonne (« $client.nom ») si l'élément est un objet JSON.
  List<String> _setLoopItem(String variable, String item, List<String> previousFields) {
    _set(variable, item);
    final fields = _itemFields(item);
    for (final stale in previousFields) {
      if (!fields.containsKey(stale)) _set(variable + '.' + stale, '');
    }
    for (final e in fields.entries) {
      _set(variable + '.' + e.key, e.value);
    }
    return fields.keys.toList();
  }

  // ───────────────────────── Commandes SQL (sql-lire, sql, sql-inserer, dernier-id) ─────────────────────────
  String _lastRowId = '';
  static const int _maxSqlRows = 5000;

  String _sqlIdent(_Call c, String name, String label) {
    final v = name.trim();
    if (!_sqlIdentRe.hasMatch(v)) c.fail(label + ' invalide « ' + name + ' » : lettres, chiffres et _ uniquement, sans commencer par un chiffre.');
    return v;
  }

  /// Virgules hors guillemets : « a=1, b="x, y" ».
  List<String> _splitPairs(String text) {
    final parts = <String>[];
    var quote = '';
    final cur = StringBuffer();
    for (final ch in text.split('')) {
      if (quote.isNotEmpty) {
        cur.write(ch);
        if (ch == quote) quote = '';
        continue;
      }
      if (ch == '"' || ch == "'") {
        quote = ch;
        cur.write(ch);
        continue;
      }
      if (ch == ',') {
        parts.add(cur.toString());
        cur.clear();
        continue;
      }
      cur.write(ch);
    }
    parts.add(cur.toString());
    return parts.map((p) => p.trim()).where((p) => p.isNotEmpty).toList();
  }

  String _unquoteSql(String v) {
    final t = v.trim();
    return t.length >= 2 && ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) ? t.substring(1, t.length - 1) : t;
  }

  Map<String, dynamic> _parseAssignments(_Call c, String text, String label) {
    final raw = text.trim();
    final out = <String, dynamic>{};
    if (raw.isEmpty) return out;
    if (raw.startsWith('{')) {
      dynamic parsed;
      try {
        parsed = jsonDecode(raw);
      } catch (_) {
        c.fail(label + ' : JSON invalide (attendu {"colonne":"valeur"}).');
      }
      if (parsed is! Map) c.fail(label + ' : un objet JSON est attendu.');
      for (final e in parsed.entries) {
        final k = _sqlIdent(c, e.key.toString(), 'Nom de colonne');
        final v = e.value;
        if (v is Map || v is List) c.fail(label + ' : la valeur de « ' + k + ' » doit être un texte, un nombre, un booléen ou null.');
        out[k] = v is bool ? (v ? 1 : 0) : v;
      }
      return out;
    }
    for (final pair in _splitPairs(raw)) {
      final at = pair.indexOf('=');
      if (at <= 0) c.fail(label + ' : « ' + pair + ' » n\'est pas de la forme colonne=valeur.');
      out[_sqlIdent(c, pair.substring(0, at), 'Nom de colonne')] = _unquoteSql(pair.substring(at + 1));
    }
    return out;
  }

  bool _sqlReturnsRows(String statement) {
    final s = statement.replaceFirst(RegExp(r'^(\s|--[^\n]*\n|/\*[\s\S]*?\*/)+'), '');
    return RegExp(r'^(select|with|pragma|values)\b', caseSensitive: false).hasMatch(s) || RegExp(r'\breturning\b', caseSensitive: false).hasMatch(s);
  }

  String _formatSqlRows(_Call c, List<dynamic> rows) {
    if (rows.length > _maxSqlRows) c.fail('Trop de lignes : ' + rows.length.toString() + ' (limite ' + _maxSqlRows.toString() + '). Ajoutez une clause LIMIT.');
    return jsonEncode(rows, toEncodable: (o) => o.toString());
  }

  Future<Map<String, dynamic>> _sqlHost(_Call c, String command, List<dynamic> args) async {
    try {
      return await host.sqlCommand(command, args);
    } on ScriptError {
      rethrow;
    } catch (error) {
      c.fail('SQL : ' + error.toString());
    }
  }

  Future<void> _runTransaction(_Call c) async {
    final body = c.st.body ?? <ScriptStatement>[];
    final before = _lastRowId;
    try {
      await host.sqlTransaction(() => _runCardBody(body));
    } catch (error) {
      _lastRowId = before; // les identifiants insérés dans une transaction annulée n'existent plus
      if (error is ScriptError || error is _ScriptReported) rethrow;
      c.fail('SQL : ' + error.toString());
    }
  }

  Future<void> _sqlCommand(String id, _Call c) async {
    switch (id) {
      case 'sql-read':
        c.need(2);
        final table = _sqlIdent(c, c.value(1), 'Nom de table');
        final filters = c.a.length > 2 ? _parseAssignments(c, c.value(2), 'Filtres') : <String, dynamic>{};
        final r = await _sqlHost(c, 'sql-lire', <dynamic>[table, filters]);
        c.write(0, _formatSqlRows(c, (r['rows'] as List?) ?? <dynamic>[]));
        return;
      case 'sql-query':
        c.need(2);
        final statement = c.value(1).trim();
        if (statement.isEmpty) c.fail('La requête SQL est vide.');
        final params = c.values(2);
        final expected = RegExp(r'\?').allMatches(statement).length;
        if (params.length != expected) c.fail('La requête contient ' + expected.toString() + ' « ? » mais ' + params.length.toString() + ' valeur(s) sont fournies.');
        if (_sqlReturnsRows(statement)) {
          final found = await _sqlHost(c, 'sql-requete-parametree', <dynamic>[statement, params]);
          c.write(0, _formatSqlRows(c, (found['rows'] as List?) ?? <dynamic>[]));
          return;
        }
        final r = await _sqlHost(c, 'sql-executer', <dynamic>[statement, params]);
        final lastId = r['lastInsertRowid'];
        if (lastId != null) _lastRowId = lastId.toString();
        c.write(0, (r['changes'] ?? 0).toString());
        return;
      case 'sql-insert':
        c.need(2);
        final table = _sqlIdent(c, c.value(0), 'Nom de table');
        final spec = c.value(1).trim();
        final positional = c.values(2);
        Map<String, dynamic> data;
        if (spec.startsWith('{') || spec.contains('=')) {
          if (positional.isNotEmpty) c.fail('Avec « colonne=valeur » ou un objet JSON, n\'ajoutez pas de valeurs séparées.');
          data = _parseAssignments(c, spec, 'Données');
          if (data.isEmpty) c.fail('Au moins une colonne est requise.');
        } else {
          final columns = spec.split(',').map((x) => _sqlIdent(c, x, 'Nom de colonne')).toList();
          if (columns.length != positional.length) c.fail(columns.length.toString() + ' colonne(s) annoncée(s) (' + columns.join(', ') + ') mais ' + positional.length.toString() + ' valeur(s) reçue(s).');
          data = <String, dynamic>{for (var i = 0; i < columns.length; i++) columns[i]: positional[i]};
        }
        final r = await _sqlHost(c, 'sql-inserer', <dynamic>[table, data]);
        _lastRowId = r['lastInsertRowid']?.toString() ?? '';
        return;
      case 'sql-last-id':
        c.need(1);
        c.write(0, _lastRowId);
        return;
    }
  }

  void _runCardsClear(_Call c) {
    c.need(1);
    final group = c.a[0];
    if (!isValidBuilderName(group)) c.fail('Nom de boucle invalide « ' + group + ' ».');
    host.despawnWidgets(group, null);
    host.spawnCommit();
  }

  /// Crée un composant : nom x y largeur hauteur ["texte"] [options…] [clic commande …] ; `base` = nombre d'arguments avant le nom.
  void _runComponent(_Call c, String type, int base) {
    c.need(base + 5);
    if (!isBuildableType(type)) c.fail('Type de composant inconnu « ' + type + ' » (' + builderTypes.join(', ') + ').');
    final local = c.text(base);
    if (!isValidBuilderName(local)) c.fail('Nom de composant invalide « ' + local + ' » : lettres, chiffres, _ et - (64 caractères au plus).');
    final card = _card;
    final name = card != null ? cardWidgetName(card.group, card.index, local) : local;
    final x = _inRange(c, c.number(base + 1, 'x'), -maxCoord, maxCoord, 'x') + (card?.x ?? 0);
    final y = _inRange(c, c.number(base + 2, 'y'), -maxCoord, maxCoord, 'y') + (card?.y ?? 0);
    final width = _inRange(c, c.number(base + 3, 'largeur'), 1, maxCoord, 'largeur');
    final height = _inRange(c, c.number(base + 4, 'hauteur'), 1, maxCoord, 'hauteur');
    // Texte facultatif : un mot entre guillemets, ou un mot qui n'est pas une option.
    var next = base + 5;
    var text = '';
    if (next < c.a.length && (c.st.quoted[next] || !isOptionWord(c.a[next]))) {
      text = c.text(next);
      next++;
    }
    final parsed = parseBuilderOptions(c.a, c.st.quoted, next);
    if (parsed is! ParsedBuilderOptions) c.fail(parsed.toString() + ' Syntaxe : ' + c.usage);
    int? at(String key) => parsed.values[key];

    final style = defaultBuiltStyle(type);
    String? color(String key, String label) {
      final i = at(key);
      if (i == null) return null;
      final v = c.value(i).trim();
      if (!isBuilderColor(v)) c.fail(label + ' : couleur invalide « ' + v + ' » (ex. #3b5bdb, red, transparent ou rgba(0,0,0,0.5)).');
      return v;
    }

    final background = color('background', 'fond');
    if (background != null) style['background'] = background;
    final textColor = color('color', 'couleur');
    if (textColor != null) style['color'] = textColor;
    final border = color('border', 'bord');
    if (border != null) {
      style['borderColor'] = border;
      if (style['borderWidth'] == 0) style['borderWidth'] = 1;
    }
    if (at('borderWidth') != null) style['borderWidth'] = _jsonNumber(_inRange(c, c.number(at('borderWidth')!, 'epaisseur'), 0, 50, 'epaisseur'));
    if (at('radius') != null) style['radius'] = _jsonNumber(_inRange(c, c.number(at('radius')!, 'rayon'), 0, 1000, 'rayon'));
    if (at('fontSize') != null) style['fontSize'] = _jsonNumber(_inRange(c, c.number(at('fontSize')!, 'taille'), 6, 200, 'taille'));
    if (at('bold') != null) style['fontWeight'] = 'bold';
    if (at('align') != null) {
      final a = parseBuilderAlign(c.value(at('align')!));
      if (a == null) c.fail('alignement : « gauche », « centre » ou « droite » attendu (reçu « ' + c.value(at('align')!) + ' »).');
      style['align'] = a;
    }
    var visible = true;
    if (at('visible') != null) {
      final b = parseBuilderBool(c.value(at('visible')!));
      if (b == null) c.fail('visible : « oui » ou « non » attendu (reçu « ' + c.value(at('visible')!) + ' »).');
      visible = b;
    }
    final widget = <String, dynamic>{
      'id': name, 'type': type, 'name': name, 'text': text,
      'x': _jsonNumber(x), 'y': _jsonNumber(y), 'width': _jsonNumber(width), 'height': _jsonNumber(height),
      'visible': visible, 'locked': false, 'style': style, 'dynamicGroup': card?.group ?? '',
    };
    if (at('options') != null) widget['options'] = _csvItems(c.value(at('options')!));
    final eventKind = parsed.eventKind;
    if (eventKind != null) {
      final first = c.a[parsed.eventAt];
      if (c.st.quoted[parsed.eventAt] || !_knownCommandName(first, c.st.functions)) {
        c.fail('Commande inconnue après « ' + (eventKind == 'click' ? 'clic' : 'changement') + ' » : « ' + first + ' ». Écrivez une commande ou le nom d\'une fonction.');
      }
      String? read(String variable) => _has(variable) ? _get(variable) : null;
      final tokens = <(String, bool)>[
        for (var k = parsed.eventAt; k < c.a.length; k++) freezeBuilderToken(c.a[k], c.st.quoted[k], read, card?.variables ?? const <String>{}),
      ];
      widget['script'] = <String, dynamic>{'language': 'fr', 'source': builderHandlerSource(eventKind, tokens), 'target': name};
    }
    host.spawnWidget(widget);
    if (card == null) host.spawnCommit();
  }

  void _runGenericComponent(_Call c) {
    c.need(6);
    final word = normalizeKeyword(c.value(0));
    final type = builderTypeAliases[word];
    if (type == null) c.fail('Type de composant inconnu « ' + c.value(0) + ' » (' + builderTypes.join(', ') + ', ou panneau, bouton, champ…).');
    _runComponent(c, type, 1);
  }

  void _runComponentRemove(_Call c) {
    c.need(1);
    final name = c.text(0);
    if (host.despawnWidgets(null, name) == 0) c.fail('Aucun composant créé par code ne s\'appelle « ' + name + ' » (seuls les composants créés par code peuvent être supprimés).');
    host.spawnCommit();
  }

  Future<void> _builderCommand(String id, _Call c) async {
    switch (id) {
      case 'cards':
        await _runCards(c);
        return;
      case 'cards-clear':
        _runCardsClear(c);
        return;
      case 'ui-component':
        _runGenericComponent(c);
        return;
      case 'ui-remove':
        _runComponentRemove(c);
        return;
      case 'ui-panel':
        _runComponent(c, 'panel', 0);
        return;
      case 'ui-label':
        _runComponent(c, 'label', 0);
        return;
      case 'ui-button':
        _runComponent(c, 'button', 0);
        return;
      case 'ui-field':
        _runComponent(c, 'input', 0);
        return;
      case 'ui-checkbox':
        _runComponent(c, 'checkbox', 0);
        return;
      case 'ui-switch':
        _runComponent(c, 'switch', 0);
        return;
      case 'ui-dropdown':
        _runComponent(c, 'dropdown', 0);
        return;
      case 'ui-slider':
        _runComponent(c, 'slider', 0);
        return;
    }
    c.fail('Commande inconnue : ' + id + '.');
  }

  Future<void> _extra(String id, _Call c) async {
    final a = c.a;
    switch (id) {
      // <generated:excel-cases>
      case 'xl-sheet-activate':
      case 'xl-sheet-visibility':
      case 'xl-sheet-print':
      case 'xl-sheet-export-pdf':
      case 'xl-cell-write':
      case 'xl-cell-read':
      case 'xl-cell-clear':
      case 'xl-cell-select':
      case 'xl-cell-offset':
      case 'xl-table-count':
      case 'xl-table-max':
      case 'xl-table-min':
      case 'xl-table-sum':
      case 'xl-table-average':
      case 'xl-table-row-add':
      case 'xl-table-cell-write':
      case 'xl-table-find':
      case 'xl-row-delete':
      case 'xl-record-next':
      case 'xl-record-count':
      case 'xl-record-find':
      case 'xl-record-add':
      case 'xl-record-add-unique':
      case 'xl-record-update':
      case 'xl-record-delete':
      case 'xl-table-sort':
      case 'xl-table-filter':
      case 'xl-table-filter-clear':
      case 'xl-workbook-save':
      case 'xl-workbook-path':
      case 'xl-app-quit':
      case 'xl-app-visible':
      case 'xl-app-option':
      case 'xl-interface-close':
      // </generated:excel-cases>
        await _workbookCommand(id, c);
        return;
      // <generated:dt-cases>
      case 'dt-columns':
      case 'dt-fill':
      case 'dt-csv':
      case 'dt-add':
      case 'dt-add-object':
      case 'dt-set':
      case 'dt-remove':
      case 'dt-remove-selected':
      case 'dt-clear':
      case 'dt-sort':
      case 'dt-sort-clear':
      case 'dt-search':
      case 'dt-filter':
      case 'dt-filter-clear':
      case 'dt-page':
      case 'dt-page-info':
      case 'dt-page-size':
      case 'dt-select':
      case 'dt-selection':
      case 'dt-selection-value':
      case 'dt-row':
      case 'dt-value':
      case 'dt-last-id':
      case 'dt-count':
      case 'dt-calc':
      case 'dt-export':
      case 'dt-option':
      case 'dt-loading':
      case 'dt-footer':
      case 'dt-column-visible':
      case 'dt-column-width':
      case 'dt-last-edit':
      // </generated:dt-cases>
        await _dataTableCommand(id, c);
        return;
      case 'rest-create':
      case 'rest-resource':
      case 'rest-route':
      case 'rest-base':
      case 'rest-seed':
      case 'rest-secure':
      case 'rest-key':
      case 'rest-cors':
      case 'rest-limit':
      case 'rest-call':
      case 'rest-status':
      case 'rest-header':
      case 'rest-routes':
      case 'rest-openapi':
      case 'rest-export-server':
      case 'rest-export-spec':
      case 'rest-import-spec':
      case 'rest-count':
      case 'rest-clear':
        await _apiCommand(id, c);
        return;
      case 'sql-read':
      case 'sql-query':
      case 'sql-insert':
      case 'sql-last-id':
        await _sqlCommand(id, c);
        return;
      case 'transaction':
        await _runTransaction(c);
        return;
      case 'end-transaction':
        c.fail('« fin-transaction » sans « transaction » ouverte.');
      case 'cards':
      case 'cards-clear':
      case 'ui-component':
      case 'ui-panel':
      case 'ui-label':
      case 'ui-button':
      case 'ui-field':
      case 'ui-checkbox':
      case 'ui-switch':
      case 'ui-dropdown':
      case 'ui-slider':
      case 'ui-remove':
        await _builderCommand(id, c);
        return;
      case 'toggle-sidebar':
        c.need(0);
        host.toggleSidebar();
        return;
      case 'theme':
        c.need(1);
        final themeWord = c.text(0).trim().toLowerCase();
        const themeRequests = <String, String>{
          'clair': 'light', 'light': 'light', 'jour': 'light', 'sombre': 'dark', 'dark': 'dark', 'nuit': 'dark',
          'auto': 'system', 'automatique': 'system', 'systeme': 'system', 'système': 'system', 'system': 'system',
          'basculer': 'toggle', 'bascule': 'toggle', 'inverser': 'toggle', 'toggle': 'toggle',
        };
        final themeRequest = themeRequests[themeWord];
        if (themeRequest == null) throw ScriptError('Thème inconnu « ' + c.text(0) + ' » (clair, sombre, auto, basculer).', c.st.line);
        final activeTheme = host.setTheme(themeRequest);
        _set(r'$theme', activeTheme == 'dark' ? 'sombre' : 'clair');
        return;
      case 'theme-actuel':
        c.need(1);
        c.write(0, host.getTheme() == 'dark' ? 'sombre' : 'clair');
        return;
      case 'letter-style':
        c.need(4);
        host.styleLetters(c.target(0), c.text(1), c.text(2), c.text(3));
        return;
      case 'text-image':
        c.need(3);
        host.textImage(c.target(0), c.text(1), c.text(2));
        return;
      case 'theme-config':
        c.need(3);
        host.configureThemeToggle(c.target(0), c.text(1), c.text(2));
        return;
      case 'authorize-external-folder':
        c.need(1);
        final folder = await host.authorizeExternalFolder();
        if (folder == null || folder.isEmpty) return;
        c.write(0, folder);
      case 'read-url':
        c.need(2);
        final url = c.text(0).trim();
        final uri = Uri.tryParse(url);
        if (uri == null || !(uri.scheme == 'http' || uri.scheme == 'https') || uri.userInfo.isNotEmpty) c.fail('Seuls les liens HTTP/HTTPS sans identifiants intégrés sont autorisés.');
        final content = await host.httpGet(url);
        if (utf8.encode(content).length > 10 * 1024 * 1024) c.fail('Le contenu du lien dépasse la limite de 10 Mio.');
        c.write(1, content);
        return;
      case 'workspace-read':
        c.need(2);
        c.write(1, await host.workspaceReadFile(c.text(0).trim()));
        return;
      case 'workspace-write':
        c.need(2);
        await host.workspaceWriteFile(c.text(0).trim(), c.value(1));
        return;
      case 'workspace-list':
        c.need(2);
        c.write(1, await host.workspaceListFolder(c.text(0).trim()));
        return;
      case 'workspace-mkdir':
        c.need(1);
        await host.workspaceCreateFolder(c.text(0).trim());
        return;
      case 'workspace-rmdir':
        c.need(1);
        final deletePath = c.text(0).trim();
        if (deletePath.isEmpty || deletePath == '.' || deletePath == '/') c.fail('Refus de supprimer le répertoire de travail racine.');
        await host.workspaceDeleteFolder(deletePath);
        return;
      case 'virtual-delete-folder':
        c.need(1);
        _deleteVirtualFolder(c.text(0), c.st.line);
        return;
      // ───── Nombres ─────
      case 'gcdextra':
        c.need(3);
        final gcdA = c.number(1, 'premier entier');
        final gcdB = c.number(2, 'second entier');
        if (gcdA != gcdA.truncateToDouble() || gcdB != gcdB.truncateToDouble()) c.fail('Le PGCD exige deux entiers.');
        c.write(0, _gcd(gcdA.toInt(), gcdB.toInt()).toString());
        return;
      // ───── Texte ─────
      case 'upper':
        c.need(1);
        c.write(0, _get(c.target(0)).toUpperCase());
        return;
      case 'lower':
        c.need(1);
        c.write(0, _get(c.target(0)).toLowerCase());
        return;
      case 'capitalize':
        c.need(1);
        c.write(0, _get(c.target(0)).toLowerCase().replaceAllMapped(RegExp(r"(^|[\s'’-])(\p{L})", unicode: true), (m) => m.group(1)! + m.group(2)!.toUpperCase()));
        return;
      case 'trim':
        c.need(1);
        c.write(0, _get(c.target(0)).replaceAll(RegExp(r'\s+'), ' ').trim());
        return;
      case 'length':
        c.need(2);
        c.write(1, c.value(0).runes.length.toString());
        return;
      case 'replace':
        c.need(3);
        final t = c.target(0);
        final from = c.text(1);
        if (from.isEmpty) c.fail('Le texte à remplacer est vide.');
        c.write(0, _get(t).split(from).join(c.text(2)));
        return;
      case 'concat':
        c.need(2);
        c.write(0, c.values(1).join(''));
        return;
      case 'substring':
        c.need(3);
        final hasLen = a.length >= 4;
        final start = c.number(1, 'début');
        final len = hasLen ? c.number(2, 'longueur') : double.infinity;
        final chars = c.value(0).runes.toList();
        final from = math.max(0, start.truncate() - 1).toInt();
        final end = len.isFinite
            ? math.min(
                chars.length,
                from + math.max(0, len.truncate()),
              ).toInt()
            : chars.length;
        c.write(
          hasLen ? 3 : 2,
          from >= chars.length
              ? ''
              : String.fromCharCodes(
                  chars.sublist(from, math.max(from, end).toInt()),
                ),
        );
        return;
      case 'truncate':
        c.need(2);
        final t = c.target(0);
        final n = math.max(0, c.number(1).truncate());
        final chars = _get(t).runes.toList();
        final mark = a.length > 2 ? c.text(2) : '…';
        if (chars.length > n) c.write(0, String.fromCharCodes(chars.sublist(0, n)) + mark);
        return;
      case 'padstart':
        c.need(2);
        final t = c.target(0);
        final width = c.number(1, 'largeur').truncate();
        final fill = a.length > 2 ? c.text(2) : '0';
        if (fill.isEmpty) c.fail('Le caractère de remplissage est vide.');
        final current = _get(t);
        final missing = width - current.length;
        c.write(0, missing > 0 ? (fill * missing).substring(0, missing) + current : current);
        return;
      case 'reverse':
        c.need(1);
        c.write(0, String.fromCharCodes(_get(c.target(0)).runes.toList().reversed.toList()));
        return;
      case 'contains':
        c.need(3);
        c.write(2, _boolText(c.value(0).toLowerCase().contains(c.text(1).toLowerCase())));
        return;
      case 'startswith':
        c.need(3);
        c.write(2, _boolText(c.value(0).toLowerCase().startsWith(c.text(1).toLowerCase())));
        return;
      case 'endswith':
        c.need(3);
        c.write(2, _boolText(c.value(0).toLowerCase().endsWith(c.text(1).toLowerCase())));
        return;
      case 'indexof':
        c.need(3);
        c.write(2, (c.value(0).toLowerCase().indexOf(c.text(1).toLowerCase()) + 1).toString());
        return;
      case 'part':
        c.need(4);
        final sep = c.text(1);
        if (sep.isEmpty) c.fail('Le séparateur est vide.');
        final n = c.number(2, 'n').truncate();
        final pieces = c.value(0).split(sep);
        c.write(3, (n >= 1 && n <= pieces.length ? pieces[n - 1] : '').trim());
        return;
      case 'countof':
        c.need(3);
        final needle = c.text(1);
        if (needle.isEmpty) c.fail('Le texte recherché est vide.');
        c.write(2, (c.value(0).split(needle).length - 1).toString());
        return;

      // ───── Nombres ─────
      case 'round':
        c.need(1);
        c.target(0);
        final d = a.length > 1 ? c.number(1, 'décimales').truncate() : 0;
        final x = c.number(0);
        final f = math.pow(10, d).toDouble();
        final nudge = 2.220446049250313e-16 * (x > 0 ? 1 : (x < 0 ? -1 : 0));
        c.write(0, c.format(((x + nudge) * f).roundToDouble() / f));
        return;
      case 'floor':
        c.need(1);
        c.write(0, c.format(c.number(0).floorToDouble()));
        return;
      case 'ceil':
        c.need(1);
        c.write(0, c.format(c.number(0).ceilToDouble()));
        return;
      case 'abs':
        c.need(1);
        c.write(0, c.format(c.number(0).abs()));
        return;
      case 'sqrt':
        c.need(1);
        final x = c.number(0);
        if (x < 0) c.fail("Racine carrée d'un nombre négatif.");
        c.write(0, c.format(math.sqrt(x)));
        return;
      case 'power':
        c.need(2);
        final r = math.pow(c.number(0), c.number(1, 'exposant')).toDouble();
        if (!r.isFinite) c.fail('Résultat non défini.');
        c.write(0, c.format(r));
        return;
      case 'modulo':
        c.need(2);
        final d = c.number(1, 'diviseur');
        if (d == 0) c.fail('Division par zéro');
        c.write(0, c.format(c.number(0).remainder(d)));
        return;
      case 'min':
        c.need(3);
        c.write(0, c.format(_numbersOf(c, c.values(1), 'minimum').reduce((x, y) => math.min(x, y))));
        return;
      case 'max':
        c.need(3);
        c.write(0, c.format(_numbersOf(c, c.values(1), 'maximum').reduce((x, y) => math.max(x, y))));
        return;
      case 'sum':
        c.need(2);
        c.write(0, c.format(_numbersOf(c, c.values(1), 'somme').fold<double>(0, (x, y) => x + y)));
        return;
      case 'average':
        c.need(2);
        final v = _numbersOf(c, c.values(1), 'moyenne');
        c.write(0, c.format(v.fold<double>(0, (x, y) => x + y) / v.length));
        return;
      case 'product':
        c.need(2);
        c.write(0, c.format(_numbersOf(c, c.values(1), 'produit').fold<double>(1, (x, y) => x * y)));
        return;
      case 'percent':
        c.need(3);
        final total = c.number(2, 'total');
        if (total == 0) c.fail('Division par zéro');
        final d = a.length > 3 ? c.number(3).truncate() : 2;
        final f = math.pow(10, d).toDouble();
        c.write(0, c.format((c.number(1, 'partie') / total * 100 * f).roundToDouble() / f));
        return;
      case 'percentof':
        c.need(3);
        c.write(0, c.format((c.number(1, 'valeur') * c.number(2, 'taux') / 100 * 1e8).roundToDouble() / 1e8));
        return;
      case 'clamp':
        c.need(3);
        final lo = c.number(1, 'minimum');
        final hi = c.number(2, 'maximum');
        if (lo > hi) c.fail('Le minimum dépasse le maximum.');
        c.write(0, c.format(math.min(hi, math.max(lo, c.number(0)))));
        return;
      case 'random':
        c.need(1);
        var lo = a.length > 1 ? c.number(1, 'minimum').truncate() : 1;
        var hi = a.length > 2 ? c.number(2, 'maximum').truncate() : 100;
        if (lo > hi) {
          final swap = lo;
          lo = hi;
          hi = swap;
        }
        c.write(0, (lo + math.Random().nextInt(hi - lo + 1)).toString());
        return;
      case 'thousands':
        c.need(1);
        final t = c.target(0);
        final sep = a.length > 1 ? c.text(1) : ' ';
        final raw = _get(t).replaceAll(RegExp(r'[\s\u00a0\u202f]'), '');
        final m = RegExp(r'^(-?)(\d+)([.,]\d+)?$').firstMatch(raw);
        if (m == null) c.fail('La valeur doit être un nombre.');
        c.write(0, m!.group(1)! + _groupDigits(m.group(2)!, sep) + (m.group(3) ?? ''));
        return;
      case 'currency':
        c.need(2);
        final code = c.text(1).toUpperCase();
        final locale = a.length > 2 ? c.text(2) : 'fr-FR';
        if (!RegExp(r'^[A-Z]{3}$').hasMatch(code)) c.fail('Devise ou langue inconnue : « ' + code + ' » / « ' + locale + ' ».');
        c.write(0, _formatCurrency(c.number(0), code, locale));
        return;
      case 'toint':
        c.need(1);
        c.write(0, c.format(c.number(0).truncateToDouble()));
        return;
      case 'gcd':
        c.need(3);
        final x = c.number(1);
        final y = c.number(2);
        if (x != x.truncateToDouble() || y != y.truncateToDouble()) c.fail('Le PGCD exige deux entiers.');
        c.write(0, _gcd(x.toInt(), y.toInt()).toString());
        return;
      case 'factorial':
        c.need(1);
        final n = c.number(0);
        if (n != n.truncateToDouble() || n < 0 || n > 170) c.fail('La factorielle exige un entier de 0 à 170.');
        var r = 1.0;
        for (var i = 2; i <= n.toInt(); i++) {
          r *= i;
        }
        c.write(0, c.format(r));
        return;
      case 'tofixed':
        c.need(2);
        final d = c.number(1, 'décimales').truncate();
        if (d < 0 || d > 20) c.fail('Les décimales vont de 0 à 20.');
        c.write(0, c.number(0).toStringAsFixed(d).replaceFirst('.', ','));
        return;

      // ───── Logique et variables ─────
      case 'copy':
        c.need(2);
        c.write(1, c.value(0));
        return;
      case 'swap':
        c.need(2);
        final ta = c.target(0);
        final tb = c.target(1);
        final va = _get(ta);
        final vb = _get(tb);
        c.write(0, vb);
        c.write(1, va);
        return;
      case 'default':
        c.need(2);
        final t = c.target(0);
        if (_get(t).trim().isEmpty) c.write(0, c.text(1));
        return;
      case 'isempty':
        c.need(2);
        c.write(1, _boolText(c.value(0).trim().isEmpty));
        return;
      case 'isnumber':
        c.need(2);
        c.write(1, _boolText(_isNum(c.value(0))));
        return;
      case 'choose':
        c.need(6);
        c.write(0, c.condition(1) ? c.text(4) : c.text(5));
        return;
      case 'unless':
        c.need(5);
        if (!c.condition(0)) await c.nested(4);
        return;
      case 'while':
        c.need(5);
        if (!RegExp(r'^(alors|then)$', caseSensitive: false).hasMatch(a[3])) c.fail('Syntaxe : pendant-que "Cible" < "Valeur" alors commande …');
        var count = 0;
        while (c.condition(0)) {
          if (++count > 1000) c.fail('Boucle interrompue après 1000 itérations pour éviter un blocage.');
          await c.nested(4);
        }
        return;
      case 'foreach':
        c.need(5);
        final variable = a[0];
        if (!RegExp(r'^\$[\p{L}_][\p{L}\p{N}_]*$', unicode: true).hasMatch(variable)) c.fail('La variable doit commencer par \$, par exemple "\$element".');
        if (!RegExp(r'^(dans|in)$', caseSensitive: false).hasMatch(a[1])) c.fail('Syntaxe : pour-chaque "\$element" dans "pomme,poire" alors commande …');
        final at = RegExp(r'^(alors|then)$', caseSensitive: false).hasMatch(a[3]) ? 4 : 3;
        final items = _listItems(c.value(2));
        if (items.length > 1000) c.fail('La liste est limitée à 1000 éléments.');
        var previousFields = <String>[];
        for (final item in items) {
          previousFields = c.e._setLoopItem(variable, item, previousFields);
          await c.nested(at);
        }
        return;
      case 'repeat':
        c.need(2);
        final n = c.number(0, 'nombre de répétitions').truncate();
        if (n < 1 || n > 1000) c.fail('Le nombre de répétitions va de 1 à 1000.');
        final at = !c.st.quoted[1] && _timesRe.hasMatch(a[1]) ? 2 : 1;
        if (a.length <= at) c.fail('Indiquez la commande à répéter.');
        for (var k = 0; k < n; k++) {
          await c.nested(at);
        }
        return;
      case 'assert':
        c.need(3);
        if (!c.condition(0)) c.fail(a.length > 3 ? c.text(3) : 'Vérification échouée.');
        return;
      case 'wait':
        c.need(1);
        final n = c.number(0, 'durée');
        final unit = a.length > 1 ? a[1].toLowerCase() : 'ms';
        final ms = RegExp(r'^(s|sec|secondes?|seconds?)$').hasMatch(unit) ? n * 1000 : n;
        if (!(ms >= 0 && ms <= 60000)) c.fail('La durée va de 0 à 60 secondes.');
        await Future<void>.delayed(Duration(milliseconds: ms.round()));
        return;
      case 'log':
        c.need(1);
        host.log(c.values(0).join(' '));
        return;

      // ───── Dates et heure ─────
      case 'now':
        c.need(1);
        c.write(0, _formatDateTokens(_nowParts(), a.length > 1 ? c.text(1) : 'YYYY-MM-DD HH:mm:ss'));
        return;
      case 'today':
        c.need(1);
        final p = _nowParts();
        c.write(0, _isoDate(p.y, p.m, p.d));
        return;
      case 'time':
        c.need(1);
        final p = _nowParts();
        c.write(0, _pad(p.h) + ':' + _pad(p.mi) + ':' + _pad(p.s));
        return;
      case 'adddays':
        c.need(2);
        final t = c.target(0);
        final p = _parseDateParts(_get(t));
        if (p == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
        c.write(0, _dateFromDay(_utcDay(p!) + c.number(1, 'jours').truncate()));
        return;
      case 'addmonths':
        c.need(2);
        final t = c.target(0);
        final p = _parseDateParts(_get(t));
        if (p == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
        final total = p!.y * 12 + (p.m - 1) + c.number(1, 'mois').truncate();
        final y = (total / 12).floor();
        final m = total % 12;
        final last = DateTime.utc(y, m + 2, 0).day;
        c.write(0, _isoDate(y, m + 1, math.min(p.d, last)));
        return;
      case 'diffdays':
        c.need(3);
        final pa = _parseDateParts(c.value(0));
        final pb = _parseDateParts(c.value(1));
        if (pa == null || pb == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
        c.write(2, (_utcDay(pb!) - _utcDay(pa!)).toString());
        return;
      case 'weekday':
        c.need(2);
        final p = _parseDateParts(c.value(0));
        if (p == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
        final i = DateTime.utc(p!.y, p.m, p.d).weekday % 7;
        final english = a.length > 2 && <String>['en', 'english', 'anglais'].contains(a[2].toLowerCase());
        c.write(1, english ? _daysEn[i] : _daysFr[i]);
        return;
      case 'formatdate':
        c.need(2);
        final t = c.target(0);
        final p = _parseDateParts(_get(t));
        if (p == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
        c.write(0, _formatDateTokens(p!, c.text(1)));
        return;
      case 'age':
        c.need(2);
        final b = _parseDateParts(c.value(0));
        if (b == null) c.fail('Date invalide (attendu AAAA-MM-JJ).');
        final n = _nowParts();
        var years = n.y - b!.y;
        if (n.m < b.m || (n.m == b.m && n.d < b.d)) years--;
        c.write(1, math.max(0, years).toString());
        return;
      case 'timestamp':
        c.need(1);
        c.write(0, (DateTime.now().millisecondsSinceEpoch ~/ 1000).toString());
        return;

      // ───── Listes ─────
      case 'listadd':
        c.need(2);
        final t = c.target(0);
        final item = _listItem(c.text(1));
        if (item.isEmpty) c.fail("L'élément est vide.");
        c.write(0, _joinList(<String>[..._splitList(_get(t)), item]));
        return;
      case 'listremove':
        c.need(2);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final wanted = _listItem(c.text(1)).toLowerCase();
        final at = items.indexWhere((x) => x.toLowerCase() == wanted);
        if (at >= 0) items.removeAt(at);
        c.write(0, _joinList(items));
        return;
      case 'listcount':
        c.need(2);
        c.write(1, _splitList(c.value(0)).length.toString());
        return;
      case 'listget':
        c.need(3);
        final items = _splitList(c.value(0));
        final n = c.number(1, 'n').truncate();
        final at = n < 0 ? items.length + n : n - 1;
        c.write(2, at >= 0 && at < items.length ? items[at] : '');
        return;
      case 'listsort':
        c.need(1);
        final t = c.target(0);
        c.write(0, _joinList(_sortItems(_splitList(_get(t)), _wantsDescending(a.length > 1 ? a[1] : null))));
        return;
      case 'listunique':
        c.need(1);
        final t = c.target(0);
        final seen = <String>{};
        c.write(0, _joinList(_splitList(_get(t)).where((x) => seen.add(x.toLowerCase())).toList()));
        return;
      case 'listreverse':
        c.need(1);
        final t = c.target(0);
        c.write(0, _joinList(_splitList(_get(t)).reversed.toList()));
        return;
      case 'listjoin':
        c.need(3);
        c.write(2, _splitList(c.value(0)).join(c.text(1)));
        return;
      case 'listcontains':
        c.need(3);
        final needle = _listItem(c.text(1)).toLowerCase();
        c.write(2, _boolText(_splitList(c.value(0)).any((x) => x.toLowerCase() == needle)));
        return;
      case 'listsum':
        c.need(2);
        c.write(1, c.format(_numbersOf(c, _splitList(c.value(0)), 'liste').fold<double>(0, (x, y) => x + y)));
        return;
      case 'listmax':
        c.need(2);
        final v = _numbersOf(c, _splitList(c.value(0)), 'liste');
        if (v.isEmpty) c.fail('La liste est vide.');
        c.write(1, c.format(v.reduce((x, y) => math.max(x, y))));
        return;
      case 'listmin':
        c.need(2);
        final v = _numbersOf(c, _splitList(c.value(0)), 'liste');
        if (v.isEmpty) c.fail('La liste est vide.');
        c.write(1, c.format(v.reduce((x, y) => math.min(x, y))));
        return;
      case 'listshuffle':
        c.need(1);
        final t = c.target(0);
        final items = _splitList(_get(t));
        items.shuffle(math.Random());
        c.write(0, _joinList(items));
        return;

      // ───── Validation ─────
      case 'isemail':
        c.need(2);
        c.write(1, _boolText(_emailRe.hasMatch(c.value(0).trim())));
        return;
      case 'isurl':
        c.need(2);
        final uri = Uri.tryParse(c.value(0).trim());
        c.write(1, _boolText(uri != null && (uri.scheme == 'http' || uri.scheme == 'https') && uri.host.isNotEmpty));
        return;
      case 'isdate':
        c.need(2);
        c.write(1, _boolText(_parseDateParts(c.value(0)) != null));
        return;
      case 'matches':
        c.need(3);
        final pattern = c.text(1);
        final source = c.value(0);
        if (pattern.length > 200 || source.length > 10000) c.fail('Motif ou texte trop long.');
        if (RegExp(r'\([^)]*[+*][^)]*\)[+*{]').hasMatch(pattern)) c.fail('Motif trop complexe (quantificateurs imbriqués refusés).');
        RegExp? re;
        try {
          re = RegExp(pattern, unicode: true);
        } catch (_) {
          re = null;
        }
        if (re == null) c.fail('Motif invalide.');
        c.write(2, _boolText(re!.hasMatch(source)));
        return;
      case 'isbetween':
        c.need(4);
        final x = parseNumber(c.value(0));
        c.write(3, _boolText(x.isFinite && x >= c.number(1, 'minimum') && x <= c.number(2, 'maximum')));
        return;
      case 'required':
        c.need(1);
        for (var i = 0; i < a.length; i++) {
          final t = c.target(i);
          if (_get(t).trim().isEmpty) c.fail('Le champ « ' + t + ' » est obligatoire.');
        }
        return;

      // ───── Encodage, identifiants, conversion ─────
      case 'base64enc':
        c.need(1);
        c.write(0, _toBase64(_get(c.target(0))));
        return;
      case 'base64dec':
        c.need(1);
        final t = c.target(0);
        String? decoded;
        try {
          decoded = _fromBase64(_get(t));
        } catch (_) {
          decoded = null;
        }
        if (decoded == null) c.fail('Texte Base64 invalide.');
        c.write(0, decoded!);
        return;
      case 'urlenc':
        c.need(1);
        c.write(0, Uri.encodeComponent(_get(c.target(0))));
        return;
      case 'urldec':
        c.need(1);
        final t = c.target(0);
        String? decoded;
        try {
          decoded = Uri.decodeComponent(_get(t));
        } catch (_) {
          decoded = null;
        }
        if (decoded == null) c.fail('Texte encodé invalide.');
        c.write(0, decoded!);
        return;
      case 'uuid':
        c.need(1);
        c.write(0, _newUuid());
        return;
      // ───── Entrées / Sorties (v0.7.292) ─────
      case 'io-input':
        c.need(2);
        c.target(1);
        final kindName = a.length > 2 ? c.text(2).trim().toLowerCase() : 'texte';
        const kinds = <String, String>{'texte': 'texte', 'text': 'texte', 'entier': 'entier', 'int': 'entier', 'integer': 'entier', 'nombre': 'nombre', 'number': 'nombre', 'date': 'date'};
        final kind = kinds[kindName];
        if (kind == null) c.fail('Type inconnu : texte, entier, nombre ou date.');
        c.write(1, await _askTyped(c, kind, c.text(0), a.length > 3 ? c.text(3) : '', const <String>[]) ?? '');
        return;
      case 'io-input-int':
      case 'io-input-number':
      case 'io-input-date':
        c.need(2);
        c.target(1);
        final typed = id == 'io-input-int' ? 'entier' : (id == 'io-input-number' ? 'nombre' : 'date');
        c.write(1, await _askTyped(c, typed, c.text(0), a.length > 2 ? c.text(2) : '', const <String>[]) ?? '');
        return;
      case 'io-input-yesno':
        c.need(2);
        c.target(1);
        c.write(1, _boolText(await host.confirmDialog(c.text(0))));
        return;
      case 'io-input-choice':
        c.need(3);
        c.target(1);
        final options = <String>[for (final x in c.text(2).split('|')) if (x.trim().isNotEmpty) x.trim()];
        if (options.isEmpty) c.fail('Liste de choix vide.');
        c.write(1, await _askTyped(c, 'choix', c.text(0) + ' (' + options.join(' / ') + ')', options.first, options) ?? '');
        return;
      case 'io-output':
        c.need(1);
        host.notify(c.text(0), 'info');
        return;
      case 'io-output-error':
        c.need(1);
        host.notify(c.text(0), 'error');
        return;
      case 'io-output-success':
        c.need(1);
        host.notify(c.text(0), 'success');
        return;
      case 'io-output-append':
        c.need(2);
        final logRef = c.target(0);
        final logCurrent = _get(logRef);
        c.write(0, logCurrent.isEmpty ? c.text(1) : logCurrent + '\n' + c.text(1));
        return;
      case 'io-output-clear':
        c.need(1);
        c.target(0);
        c.write(0, '');
        return;
      case 'io-output-format':
        c.need(2);
        c.target(1);
        final fmtValues = <String>[for (var k = 2; k < a.length; k++) c.text(k)];
        c.write(1, c.text(0).replaceAllMapped(RegExp(r'%(%|\d+)'), (m) {
          final g = m.group(1)!;
          if (g == '%') return '%';
          final idx = int.parse(g) - 1;
          return idx >= 0 && idx < fmtValues.length ? fmtValues[idx] : '';
        }));
        return;
      case 'hash':
        c.need(2);
        c.write(1, crypto.sha256.convert(utf8.encode(c.value(0))).toString());
        return;
      case 'convert':
        c.need(4);
        c.write(3, c.format(_convertUnits(c.number(0, 'valeur'), c.text(1), c.text(2))));
        return;

      // ───── Interface ─────
      case 'enable':
        c.need(1);
        host.setEnabled(c.target(0), true);
        return;
      case 'disable':
        c.need(1);
        host.setEnabled(c.target(0), false);
        return;
      case 'focus':
        c.need(1);
        host.focusTarget(c.target(0));
        return;
      case 'check':
        c.need(1);
        c.target(0);
        c.write(0, 'true');
        return;
      case 'uncheck':
        c.need(1);
        c.target(0);
        c.write(0, 'false');
        return;
      case 'color':
        c.need(2);
        final t = c.target(0);
        final normalized = normalizeColor(c.text(1));
        if (normalized == null) c.fail('Couleur invalide (ex. #d32f2f ou red).');
        final background = a.length > 2 && <String>['fond', 'background', 'bg'].contains(a[2].toLowerCase());
        host.setStyle(t, background ? 'background' : 'color', normalized!);
        return;
      case 'animate':
        c.need(2);
        const kinds = <String, String>{'secousse': 'shake', 'shake': 'shake', 'pulsation': 'pulse', 'pulse': 'pulse', 'fondu': 'fade', 'fade': 'fade', 'rebond': 'bounce', 'bounce': 'bounce', 'rotation': 'spin', 'tourner': 'spin', 'spin': 'spin', 'zoom': 'zoom', 'agrandir': 'zoom', 'glisser-gauche': 'slide-left', 'slide-left': 'slide-left', 'glisser-droite': 'slide-right', 'slide-right': 'slide-right', 'glisser-haut': 'slide-up', 'slide-up': 'slide-up', 'glisser-bas': 'slide-down', 'slide-down': 'slide-down', 'fondu-entree': 'fade-in', 'fade-in': 'fade-in', 'secousse-verticale': 'shake-y', 'shake-y': 'shake-y'};
        final kind = kinds[c.text(1).toLowerCase()];
        if (kind == null) c.fail('Animation inconnue (secousse, pulsation, fondu, rebond, rotation, zoom, glisser-gauche/droite/haut/bas, fondu-entree).');
        host.animateTarget(c.target(0), kind!);
        return;

      // ───── Système ─────
      case 'clipboardcopy':
        c.need(1);
        await host.copyToClipboard(c.value(0));
        return;
      case 'battery-level':
        c.need(1);
        final batteryLevel = await Battery().batteryLevel;
        if (batteryLevel < 0 || batteryLevel > 100) c.fail('Le niveau de batterie est indisponible sur cette plateforme.');
        c.write(0, batteryLevel.toString());
        return;
      case 'battery-state':
        c.need(1);
        final batteryState = await Battery().batteryState;
        const stateNames = <BatteryState, String>{BatteryState.charging: 'charge', BatteryState.discharging: 'décharge', BatteryState.full: 'pleine', BatteryState.unknown: 'inconnu'};
        c.write(0, stateNames[batteryState] ?? 'inconnu');
        return;
      case 'download':
        c.need(2);
        final name = c.text(0).trim();
        if (!RegExp(r'^[\p{L}\p{N}_. -]{1,80}\.[A-Za-z0-9]{1,6}$', unicode: true).hasMatch(name) || name.contains('..')) c.fail('Nom de fichier invalide (ex. rapport.txt).');
        await host.saveFile(name, c.value(1));
        return;
      case 'solitaire-new':
        c.need(1);
        final canvas=_canvasTarget(c);
        final drawCount=a.length>1?c.number(1,'nombre de cartes à piocher').round():1;
        if(drawCount!=1&&drawCount!=3)c.fail('Choisissez une pioche de 1 ou 3 cartes.');
        final deck=<Map<String,dynamic>>[];
        for(var suit=0;suit<4;suit++){for(var rank=1;rank<=13;rank++){deck.add(_card(rank,suit));}}
        final random=math.Random();for(var i=deck.length-1;i>0;i--){final j=random.nextInt(i+1);final temp=deck[i];deck[i]=deck[j];deck[j]=temp;}
        final tableau=List<List<Map<String,dynamic>>>.generate(7,(_)=> <Map<String,dynamic>>[]);
        var cursor=0;for(var col=0;col<7;col++){for(var row=0;row<=col;row++){final card=deck[cursor++];card['face']=row==col;tableau[col].add(card);}}
        final state=<String,dynamic>{'stock':deck.sublist(cursor),'waste':<dynamic>[],'tableau':tableau,'foundations':List<List<Map<String,dynamic>>>.generate(4,(_)=><Map<String,dynamic>>[]),'score':0,'moves':0,'drawCount':drawCount,'history':<String>[],'selected':null};
        _solitaireSave(state);_solitaireRender(canvas,state);host.notify('Nouvelle partie Solitaire : 52 cartes distribuées.','success');return;
      case 'solitaire-draw':
        c.need(1);final canvas=_canvasTarget(c);final state=_solitaireLoad();final stock=_solList(state,'stock');final waste=_solList(state,'waste');
        final history=(state['history'] as List<dynamic>);history.add(jsonEncode(_solitaireSnapshot(state)));if(history.length>100)history.removeAt(0);
        if(stock.isNotEmpty){final count=math.min(state['drawCount'] as int,stock.length);for(var i=0;i<count;i++){final card=Map<String,dynamic>.from(stock.removeLast() as Map);card['face']=true;waste.add(card);}}
        else if(waste.isNotEmpty){while(waste.isNotEmpty){final card=Map<String,dynamic>.from(waste.removeLast() as Map);card['face']=false;stock.add(card);}state['score']=math.max(0,(state['score'] as int)-100);}
        else{host.notify('La pioche et la défausse sont vides.','warning');return;}
        state['moves']=(state['moves'] as int)+1;_solitaireSave(state);_solitaireRender(canvas,state);return;
      case 'solitaire-move':
        c.need(6);final canvas=_canvasTarget(c);final state=_solitaireLoad();final history=(state['history'] as List<dynamic>);history.add(jsonEncode(_solitaireSnapshot(state)));if(history.length>100)history.removeAt(0);
        final source=c.value(1).toLowerCase();final sourceIndex=c.number(2,'index source').round();final offset=c.number(3,'position de carte').round();final destination=c.value(4).toLowerCase();final destinationIndex=c.number(5,'index destination').round();
        try{_solitaireMove(state,source,sourceIndex,offset,destination,destinationIndex,c);}catch(_){if(history.isNotEmpty)history.removeLast();rethrow;}
        _solitaireSave(state);_solitaireRender(canvas,state);
        final foundations=_solList(state,'foundations');if(foundations.every((p)=>(p as List).length==13))host.notify('Victoire ! Toutes les fondations sont complètes.','success');return;
      case 'solitaire-undo':
        c.need(1);final canvas=_canvasTarget(c);final state=_solitaireLoad();final history=state['history'] as List<dynamic>;if(history.isEmpty){host.notify('Aucun coup à annuler.','warning');return;}final previous=jsonDecode(history.removeLast()) as Map<String,dynamic>;previous['history']=history;_solitaireSave(previous);_solitaireRender(canvas,previous);return;
      case 'solitaire-render':
        c.need(1);final canvas=_canvasTarget(c);_solitaireRender(canvas,_solitaireLoad());return;
      case 'solitaire-tap':
        c.need(3);final canvas=_canvasTarget(c);final state=_solitaireLoad();final x=c.number(1,'x'),y=c.number(2,'y');
        const cw=68.0,gap=14.0,left=18.0,top=18.0,cardTop=130.0,step=23.0;
        final stock=_solList(state,'stock');final waste=_solList(state,'waste');final tableau=_solList(state,'tableau');final foundations=_solList(state,'foundations');
        if(x>=left&&x<=left+cw&&y>=top&&y<=top+94){
          final hist=state['history'] as List<dynamic>;hist.add(jsonEncode(_solitaireSnapshot(state)));if(hist.length>100)hist.removeAt(0);
          if(stock.isEmpty&&waste.isEmpty){host.notify('La pioche est vide.','warning');return;}
          if(stock.isNotEmpty){final count=math.min(state['drawCount'] as int,stock.length);for(var i=0;i<count;i++){final card=Map<String,dynamic>.from(stock.removeLast() as Map);card['face']=true;waste.add(card);}}
          else{while(waste.isNotEmpty){final card=Map<String,dynamic>.from(waste.removeLast() as Map);card['face']=false;stock.add(card);}state['score']=math.max(0,(state['score'] as int)-100);}
          state['moves']=(state['moves'] as int)+1;state['selected']=null;_solitaireSave(state);_solitaireRender(canvas,state);return;
        }
        if(y>=top&&y<=top+94){
          if(x>=left+cw+gap&&x<=left+2*cw+gap){if(waste.isNotEmpty){state['selected']=<String,dynamic>{'type':'waste','index':0,'offset':waste.length-1};_solitaireSave(state);host.notify('Carte de la défausse sélectionnée. Touchez une colonne ou une fondation.','info');}return;}
          final fstart=left+2*(cw+gap);if(x>=fstart&&x<fstart+4*(cw+gap)){final fi=((x-fstart)/(cw+gap)).floor();final selected=state['selected'];if(selected is Map){try{final h=state['history'] as List<dynamic>;h.add(jsonEncode(_solitaireSnapshot(state)));if(h.length>100)h.removeAt(0);_solitaireMove(state,selected['type'] as String,selected['index'] as int,selected['offset'] as int,'foundation',fi,c);state['selected']=null;_solitaireSave(state);_solitaireRender(canvas,state);}catch(e){host.notify('Coup refusé : $e','warning');}}else{final pile=foundations[fi] as List;if(pile.isNotEmpty){state['selected']=<String,dynamic>{'type':'foundation','index':fi,'offset':pile.length-1};_solitaireSave(state);host.notify('Carte de fondation sélectionnée. Touchez une colonne.','info');}}return;}
        }
        if(y>=cardTop){final col=((x-left)/(cw+gap)).floor();if(col>=0&&col<7){final pile=tableau[col] as List;if(pile.isEmpty){final selected=state['selected'];if(selected is Map){try{final h=state['history'] as List<dynamic>;h.add(jsonEncode(_solitaireSnapshot(state)));if(h.length>100)h.removeAt(0);_solitaireMove(state,selected['type'] as String,selected['index'] as int,selected['offset'] as int,'tableau',col,c);state['selected']=null;_solitaireSave(state);_solitaireRender(canvas,state);}catch(e){host.notify('Coup refusé : $e','warning');}}return;}
          final row=((y-cardTop)/step).floor().clamp(0,pile.length-1).toInt();final card=pile[row] as Map;if(card['face']!=true){host.notify('Cette carte est face cachée.','warning');return;}
          final selected=state['selected'];if(selected is Map){if(selected['type']=='tableau'&&selected['index']==col&&selected['offset']==row){state['selected']=null;_solitaireSave(state);_solitaireRender(canvas,state);return;}try{final h=state['history'] as List<dynamic>;h.add(jsonEncode(_solitaireSnapshot(state)));if(h.length>100)h.removeAt(0);_solitaireMove(state,selected['type'] as String,selected['index'] as int,selected['offset'] as int,'tableau',col,c);state['selected']=null;_solitaireSave(state);_solitaireRender(canvas,state);}catch(e){state['selected']=<String,dynamic>{'type':'tableau','index':col,'offset':row};_solitaireSave(state);host.notify('Coup refusé : sélection remplacée.','warning');}}else{state['selected']=<String,dynamic>{'type':'tableau','index':col,'offset':row};_solitaireSave(state);host.notify('Carte sélectionnée. Touchez la colonne de destination.','info');}return;}}
        host.notify('Touchez la pioche, la défausse, une fondation ou une carte du tableau.','info');return;
      case 'canvas-clear':
        c.need(1);
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'clear', 'color': a.length > 1 ? _canvasColor(c, 1) : ''});
        return;
      case 'canvas-rect':
        c.need(6);
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'rect', 'x': c.number(1, 'x'), 'y': c.number(2, 'y'), 'w': c.number(3, 'largeur'), 'h': c.number(4, 'hauteur'), 'color': _canvasColor(c, 5), 'stroke': _canvasStroke(c, 6)});
        return;
      case 'canvas-line':
        c.need(6);
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'line', 'x1': c.number(1, 'x1'), 'y1': c.number(2, 'y1'), 'x2': c.number(3, 'x2'), 'y2': c.number(4, 'y2'), 'color': _canvasColor(c, 5), 'width': a.length > 6 ? math.max(0.5, c.number(6, 'épaisseur')) : 1.0});
        return;
      case 'canvas-circle':
        c.need(5);
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'circle', 'x': c.number(1, 'x'), 'y': c.number(2, 'y'), 'r': math.max(0.0, c.number(3, 'rayon')), 'color': _canvasColor(c, 4), 'stroke': _canvasStroke(c, 5)});
        return;
      case 'canvas-text':
        c.need(4);
        final alignWord = (a.length > 6 ? c.value(6) : 'gauche').toLowerCase();
        const aligns = <String, String>{'gauche': 'left', 'left': 'left', 'centre': 'center', 'center': 'center', 'droite': 'right', 'right': 'right'};
        final align = aligns[alignWord];
        if (align == null) c.fail('Alignement inconnu (gauche, centre, droite).');
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'text', 'x': c.number(1, 'x'), 'y': c.number(2, 'y'), 'text': c.value(3), 'size': a.length > 4 ? math.max(4.0, c.number(4, 'taille')) : 14.0, 'color': a.length > 5 ? _canvasColor(c, 5) : '#535353', 'align': align});
        return;
      case 'canvas-sprite':
        c.need(4);
        final spriteRows = c.value(3).split(RegExp(r'[/|\n]')).map((r) => r.replaceAll('\r', '')).where((r) => r.isNotEmpty).toList();
        if (spriteRows.isEmpty) c.fail('Le motif du sprite est vide.');
        if (spriteRows.length > 256 || spriteRows.any((r) => r.length > 1024)) c.fail('Sprite trop grand (1024 colonnes × 256 lignes maximum).');
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'sprite', 'x': c.number(1, 'x'), 'y': c.number(2, 'y'), 'rows': spriteRows, 'scale': a.length > 4 ? math.max(0.25, c.number(4, 'échelle')) : 1.0, 'color': a.length > 5 ? _canvasColor(c, 5) : '#535353'});
        return;
      case 'canvas-present':
        c.need(1);
        host.canvasOp(_canvasTarget(c), <String, dynamic>{'op': 'present'});
        return;
      case 'print':
        host.printPage();
        return;
      case 'beep':
        final f = a.isEmpty ? 880.0 : c.number(0, 'fréquence');
        final ms = a.length < 2 ? 150.0 : c.number(1, 'durée');
        if (!(f >= 50 && f <= 5000 && ms >= 20 && ms <= 2000)) c.fail('Fréquence 50–5000 Hz, durée 20–2000 ms.');
        host.beep(f, ms.round());
        return;
      case 'confirm':
        c.need(2);
        c.target(1);
        final ok = await host.confirmDialog(c.text(0));
        c.write(1, _boolText(ok));
        return;
      case 'ask':
        c.need(2);
        c.target(1);
        final answer = await host.askDialog(c.text(0), a.length > 2 ? c.text(2) : '');
        c.write(1, answer ?? '');
        return;
      case 'forget':
        c.need(1);
        host.forgetValue(c.text(0));
        return;
      // ───── 100 commandes supplémentaires (v0.7.124) ─────
      case 'padend':
        c.need(2);
        final t = c.target(0);
        final width = c.number(1, 'largeur').truncate();
        final fill = a.length > 2 ? c.text(2) : '0';
        if (fill.isEmpty) c.fail('Le caractère de remplissage est vide.');
        final current = _get(t);
        final missing = width - current.length;
        c.write(0, missing > 0 ? current + (fill * missing).substring(0, missing) : current);
        return;
      case 'center':
        c.need(2);
        final t = c.target(0);
        final width = c.number(1, 'largeur').truncate();
        final fill = a.length > 2 ? c.text(2) : ' ';
        if (fill.isEmpty) c.fail('Le caractère de remplissage est vide.');
        final current = _get(t);
        final missing = width - current.length;
        if (missing <= 0) return;
        final left = missing ~/ 2;
        String make(int n) => (fill * n).substring(0, n);
        c.write(0, make(left) + current + make(missing - left));
        return;
      case 'strrepeat':
        c.need(2);
        final t = c.target(0);
        final n = c.number(1, 'n').truncate();
        if (n < 0 || n > 1000) c.fail('Le nombre de répétitions doit être compris entre 0 et 1000.');
        final result = _get(t) * n;
        if (result.length > 100000) c.fail('Résultat trop long (100 000 caractères maximum).');
        c.write(0, result);
        return;
      case 'sentence':
        c.need(1);
        final t = c.target(0);
        final chars = _get(t).toLowerCase().runes.map((r) => String.fromCharCode(r)).toList();
        final i = chars.indexWhere((ch) => RegExp(r'\p{L}', unicode: true).hasMatch(ch));
        if (i >= 0) chars[i] = chars[i].toUpperCase();
        c.write(0, chars.join());
        return;
      case 'swapcase':
        c.need(1);
        final t = c.target(0);
        c.write(0, _get(t).runes.map((r) => String.fromCharCode(r)).map((ch) => ch == ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase()).join());
        return;
      case 'trimstart':
        c.need(1);
        final t = c.target(0);
        c.write(0, _get(t).replaceFirst(RegExp(r'^\s+'), ''));
        return;
      case 'trimend':
        c.need(1);
        final t = c.target(0);
        c.write(0, _get(t).replaceFirst(RegExp(r'\s+$'), ''));
        return;
      case 'nospaces':
        c.need(1);
        final t = c.target(0);
        c.write(0, _get(t).replaceAll(RegExp(r'\s+'), ''));
        return;
      case 'removeaccents':
        c.need(1);
        final t = c.target(0);
        c.write(0, _stripAccents(_get(t)));
        return;
      case 'slugify':
        c.need(1);
        final t = c.target(0);
        c.write(0, _stripAccents(_get(t)).toLowerCase().replaceAll(RegExp(r'[^a-z0-9]+'), '-').replaceAll(RegExp(r'^-+|-+$'), ''));
        return;
      case 'wordcount':
        c.need(2);
        final t = c.value(0).trim();
        c.write(1, (t.isEmpty ? 0 : t.split(RegExp(r'\s+')).length).toString());
        return;
      case 'linecount':
        c.need(2);
        final t = c.value(0);
        c.write(1, (t.trim().isEmpty ? 0 : t.split(RegExp(r'\r\n|\r|\n')).length).toString());
        return;
      case 'lastindexof':
        c.need(3);
        c.write(2, (c.value(0).toLowerCase().lastIndexOf(c.text(1).toLowerCase()) + 1).toString());
        return;
      case 'before':
        c.need(3);
        final sep = c.text(1);
        if (sep.isEmpty) c.fail('Le séparateur est vide.');
        final s = c.value(0);
        final i = s.indexOf(sep);
        c.write(2, i < 0 ? '' : s.substring(0, i));
        return;
      case 'after':
        c.need(3);
        final sep = c.text(1);
        if (sep.isEmpty) c.fail('Le séparateur est vide.');
        final s = c.value(0);
        final i = s.indexOf(sep);
        c.write(2, i < 0 ? '' : s.substring(i + sep.length));
        return;
      case 'between':
        c.need(4);
        final from = c.text(1);
        final to = c.text(2);
        if (from.isEmpty || to.isEmpty) c.fail('Les repères ne peuvent pas être vides.');
        final s = c.value(0);
        final i = s.indexOf(from);
        if (i < 0) {
          c.write(3, '');
          return;
        }
        final j = s.indexOf(to, i + from.length);
        c.write(3, j < 0 ? '' : s.substring(i + from.length, j));
        return;
      case 'removetext':
        c.need(2);
        final t = c.target(0);
        final p = c.text(1);
        if (p.isEmpty) c.fail('Le texte à supprimer est vide.');
        c.write(0, _get(t).replaceAll(p, ''));
        return;
      case 'insertat':
        c.need(3);
        final t = c.target(0);
        final pos = c.number(1, 'position').truncate();
        final chars = _get(t).runes.map((r) => String.fromCharCode(r)).toList();
        final at = pos - 1 < 0 ? 0 : (pos - 1 > chars.length ? chars.length : pos - 1);
        c.write(0, chars.sublist(0, at).join() + c.text(2) + chars.sublist(at).join());
        return;
      case 'charat':
        c.need(3);
        final n = c.number(1, 'n').truncate();
        final chars = c.value(0).runes.map((r) => String.fromCharCode(r)).toList();
        c.write(2, n >= 1 && n <= chars.length ? chars[n - 1] : '');
        return;
      case 'charcode':
        c.need(2);
        final s = c.value(0);
        if (s.isEmpty) c.fail('Le texte est vide.');
        c.write(1, s.runes.first.toString());
        return;
      case 'fromcharcode':
        c.need(2);
        final code = c.number(1, 'code').truncate();
        if (code < 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) c.fail('Code Unicode invalide.');
        c.write(0, String.fromCharCode(code));
        return;
      case 'initials':
        c.need(2);
        c.write(1, c.value(0).split(RegExp(r'''[\s'’-]+''')).where((w) => w.isNotEmpty).map((w) => String.fromCharCode(w.runes.first).toUpperCase()).join());
        return;
      case 'sign':
        c.need(1);
        final x = c.number(0);
        c.write(0, x > 0 ? '1' : (x < 0 ? '-1' : '0'));
        return;
      case 'cbrt':
        c.need(1);
        final x = c.number(0);
        final ax = x.abs();
        final guess = math.pow(ax, 1 / 3).toDouble();
        final near = guess.roundToDouble();
        c.write(0, c.format((x < 0 ? -1 : 1) * (near * near * near == ax ? near : guess)));
        return;
      case 'exp':
        c.need(1);
        final r = math.exp(c.number(0));
        if (!r.isFinite) c.fail('Résultat non défini.');
        c.write(0, c.format(r));
        return;
      case 'ln':
        c.need(1);
        final x = c.number(0);
        if (x <= 0) c.fail('Le logarithme exige un nombre strictement positif.');
        c.write(0, c.format(math.log(x)));
        return;
      case 'log10':
        c.need(1);
        final x = c.number(0);
        if (x <= 0) c.fail('Le logarithme exige un nombre strictement positif.');
        c.write(0, c.format(math.log(x) / math.ln10));
        return;
      case 'sin':
        c.need(1);
        c.write(0, c.format(math.sin(c.number(0) * math.pi / 180)));
        return;
      case 'cos':
        c.need(1);
        c.write(0, c.format(math.cos(c.number(0) * math.pi / 180)));
        return;
      case 'tan':
        c.need(1);
        final angle = c.number(0) * math.pi / 180;
        if (math.cos(angle).abs() < 1e-12) c.fail('Tangente non définie pour cet angle.');
        c.write(0, c.format(math.tan(angle)));
        return;
      case 'hypot':
        c.need(3);
        final x = c.number(1, 'A');
        final y = c.number(2, 'B');
        c.write(0, c.format(math.sqrt(x * x + y * y)));
        return;
      case 'lcm':
        c.need(3);
        final v = _numbersOf(c, c.values(1), 'ppcm');
        var r = 1;
        for (final x in v) {
          if (!_isIntegerValue(x) || x == 0) c.fail('Le PPCM exige des entiers non nuls.');
          final ax = x.abs().toInt();
          r = r ~/ _gcd(r, ax) * ax;
          if (r > 9000000000000000) c.fail('Résultat trop grand.');
        }
        c.write(0, r.toString());
        return;
      case 'fibonacci':
        c.need(2);
        final n = c.number(1, 'n').truncate();
        if (n < 0 || n > 78) c.fail('n doit être compris entre 0 et 78.');
        var x = 0;
        var y = 1;
        for (var i = 0; i < n; i++) {
          final next = x + y;
          x = y;
          y = next;
        }
        c.write(0, x.toString());
        return;
      case 'median':
        c.need(2);
        c.write(0, c.format(_medianOf(_numbersOf(c, c.values(1), 'médiane'))));
        return;
      case 'stddev':
        c.need(2);
        c.write(0, c.format(math.sqrt(_varianceOf(_numbersOf(c, c.values(1), 'écart type')))));
        return;
      case 'variance':
        c.need(2);
        c.write(0, c.format(_varianceOf(_numbersOf(c, c.values(1), 'variance'))));
        return;
      case 'roundto':
        c.need(2);
        final step = c.number(1, 'pas');
        if (step <= 0) c.fail('Le pas doit être strictement positif.');
        c.write(0, c.format(_rnd(c.number(0) / step) * step));
        return;
      case 'lerp':
        c.need(4);
        final x = c.number(1, 'A');
        final y = c.number(2, 'B');
        final t = c.number(3, 't');
        c.write(0, c.format(x + (y - x) * t));
        return;
      case 'pctchange':
        c.need(3);
        final old = c.number(1, 'ancienne valeur');
        if (old == 0) c.fail('Division par zéro');
        final d = a.length > 3 ? c.number(3).truncate() : 2;
        c.write(0, c.format(_rndTo((c.number(2, 'nouvelle valeur') - old) / old.abs() * 100, d)));
        return;
      case 'discount':
        c.need(3);
        final p = c.number(2, 'pourcentage');
        if (p < 0 || p > 100) c.fail('Le pourcentage doit être compris entre 0 et 100.');
        c.write(0, c.format(_rndTo(c.number(1, 'prix') * (1 - p / 100), 2)));
        return;
      case 'addtax':
        c.need(3);
        c.write(0, c.format(_rndTo(c.number(1, 'prix HT') * (1 + c.number(2, 'taux') / 100), 2)));
        return;
      case 'removetax':
        c.need(3);
        final rate = c.number(2, 'taux');
        if (rate <= -100) c.fail('Taux invalide.');
        c.write(0, c.format(_rndTo(c.number(1, 'prix TTC') / (1 + rate / 100), 2)));
        return;
      case 'compound':
        c.need(4);
        final m = a.length > 4 ? c.number(4, 'périodes').truncate() : 1;
        if (m < 1) c.fail('Le nombre de périodes par an doit être au moins 1.');
        final r = c.number(2, 'taux');
        c.write(0, c.format(_rndTo(c.number(1, 'capital') * math.pow(1 + r / 100 / m, m * c.number(3, 'années')).toDouble(), 2)));
        return;
      case 'payment':
        c.need(4);
        final principal = c.number(1, 'capital');
        final r = c.number(2, 'taux') / 100 / 12;
        final n = c.number(3, 'mois').truncate();
        if (n < 1) c.fail('La durée doit être d\'au moins 1 mois.');
        c.write(0, c.format(_rndTo(r == 0 ? principal / n : principal * r / (1 - math.pow(1 + r, -n).toDouble()), 2)));
        return;
      case 'changebase':
        c.need(4);
        final from = c.number(2, 'base source').truncate();
        final to = c.number(3, 'base cible').truncate();
        if (from < 2 || from > 36 || to < 2 || to > 36) c.fail('Les bases doivent être comprises entre 2 et 36.');
        final text = c.value(1);
        final n = _parseInBase(text, from);
        if (n == null) c.fail('« ' + text + ' » n\'est pas un entier valide en base ' + from.toString() + '.');
        c.write(0, n.toRadixString(to));
        return;
      case 'toroman':
        c.need(2);
        final n = c.number(1, 'n').truncate();
        if (n < 1 || n > 3999) c.fail('Le nombre doit être compris entre 1 et 3999.');
        c.write(0, _toRoman(n));
        return;
      case 'listindex':
        c.need(3);
        c.write(2, (_itemIndex(_splitList(c.value(0)), _listItem(c.text(1))) + 1).toString());
        return;
      case 'listinsert':
        c.need(3);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final item = _listItem(c.text(2));
        if (item.isEmpty) c.fail('L\'élément est vide.');
        final at = c.number(1, 'n').truncate() - 1;
        items.insert(at < 0 ? 0 : (at > items.length ? items.length : at), item);
        c.write(0, _joinList(items));
        return;
      case 'listset':
        c.need(3);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final n = c.number(1, 'n').truncate();
        final item = _listItem(c.text(2));
        if (item.isEmpty) c.fail('L\'élément est vide.');
        if (n < 1 || n > items.length) c.fail('Position hors de la liste.');
        items[n - 1] = item;
        c.write(0, _joinList(items));
        return;
      case 'listremoveat':
        c.need(2);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final n = c.number(1, 'n').truncate();
        if (n < 1 || n > items.length) c.fail('Position hors de la liste.');
        items.removeAt(n - 1);
        c.write(0, _joinList(items));
        return;
      case 'listfirst':
        c.need(2);
        final items = _splitList(c.value(0));
        c.write(1, items.isEmpty ? '' : items.first);
        return;
      case 'listlast':
        c.need(2);
        final items = _splitList(c.value(0));
        c.write(1, items.isEmpty ? '' : items.last);
        return;
      case 'listslice':
        c.need(3);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final raw = c.number(1, 'début').truncate() - 1;
        final start = (raw < 0 ? 0 : raw).clamp(0, items.length).toInt();
        final count = c.number(2, 'nombre').truncate();
        final end = (start + (count < 0 ? 0 : count)).clamp(0, items.length).toInt();
        c.write(0, _joinList(items.sublist(start, end)));
        return;
      case 'listtake':
        c.need(2);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final n = c.number(1, 'n').truncate();
        c.write(0, _joinList(items.sublist(0, (n < 0 ? 0 : n).clamp(0, items.length).toInt())));
        return;
      case 'listskip':
        c.need(2);
        final t = c.target(0);
        final items = _splitList(_get(t));
        final n = c.number(1, 'n').truncate();
        c.write(0, _joinList(items.sublist((n < 0 ? 0 : n).clamp(0, items.length).toInt())));
        return;
      case 'listavg':
        c.need(2);
        final v = _numbersOf(c, _splitList(c.value(0)), 'liste-moyenne');
        if (v.isEmpty) c.fail('La liste est vide.');
        c.write(1, c.format(v.fold<double>(0, (x, y) => x + y) / v.length));
        return;
      case 'listkeep':
        c.need(2);
        final t = c.target(0);
        final needle = c.text(1).toLowerCase();
        c.write(0, _joinList(_splitList(_get(t)).where((x) => x.toLowerCase().contains(needle)).toList()));
        return;
      case 'listdrop':
        c.need(2);
        final t = c.target(0);
        final needle = c.text(1).toLowerCase();
        c.write(0, _joinList(_splitList(_get(t)).where((x) => !x.toLowerCase().contains(needle)).toList()));
        return;
      case 'listmerge':
        c.need(2);
        final t = c.target(0);
        c.write(0, _joinList(<String>[..._splitList(_get(t)), ..._splitList(c.value(1))]));
        return;
      case 'listcommon':
        c.need(2);
        final t = c.target(0);
        final other = _splitList(c.value(1));
        c.write(0, _joinList(_splitList(_get(t)).where((x) => _itemIndex(other, x) >= 0).toList()));
        return;
      case 'listdiff':
        c.need(2);
        final t = c.target(0);
        final other = _splitList(c.value(1));
        c.write(0, _joinList(_splitList(_get(t)).where((x) => _itemIndex(other, x) < 0).toList()));
        return;
      case 'listcountof':
        c.need(3);
        final wanted = _listItem(c.text(1)).toLowerCase();
        c.write(2, _splitList(c.value(0)).where((x) => x.toLowerCase() == wanted).length.toString());
        return;
      case 'addyears':
        c.need(2);
        final t = c.target(0);
        final p = _dateOf(c, _get(t));
        final y = p.y + c.number(1, 'années').truncate();
        final dim = _daysInMonthOf(y, p.m);
        c.write(0, _isoDate(y, p.m, p.d < dim ? p.d : dim));
        return;
      case 'startofmonth':
        c.need(1);
        final t = c.target(0);
        final p = _dateOf(c, _get(t));
        c.write(0, _isoDate(p.y, p.m, 1));
        return;
      case 'endofmonth':
        c.need(1);
        final t = c.target(0);
        final p = _dateOf(c, _get(t));
        c.write(0, _isoDate(p.y, p.m, _daysInMonthOf(p.y, p.m)));
        return;
      case 'startofweek':
        c.need(1);
        final t = c.target(0);
        final day = _utcDay(_dateOf(c, _get(t)));
        c.write(0, _dateFromDay(day - (_isoWeekday(day) - 1)));
        return;
      case 'daysinmonth':
        c.need(2);
        final p = _dateOf(c, c.value(0));
        c.write(1, _daysInMonthOf(p.y, p.m).toString());
        return;
      case 'weeknumber':
        c.need(2);
        c.write(1, _isoWeek(_utcDay(_dateOf(c, c.value(0)))).toString());
        return;
      case 'dayofyear':
        c.need(2);
        final p = _dateOf(c, c.value(0));
        c.write(1, (_utcDay(p) - _dayOfUtc(p.y, 1, 1) + 1).toString());
        return;
      case 'quarter':
        c.need(2);
        c.write(1, ((_dateOf(c, c.value(0)).m + 2) ~/ 3).toString());
        return;
      case 'monthname':
        c.need(2);
        final p = _dateOf(c, c.value(0));
        final english = a.length > 2 && <String>['en', 'english', 'anglais'].contains(a[2].toLowerCase());
        c.write(1, english ? _monthsEn[p.m - 1] : _monthsFr[p.m - 1]);
        return;
      case 'diffmonths':
        c.need(3);
        final x = _dateOf(c, c.value(0));
        final y = _dateOf(c, c.value(1));
        var n = (y.y - x.y) * 12 + (y.m - x.m);
        if (n > 0 && y.d < x.d) {
          n--;
        } else if (n < 0 && y.d > x.d) {
          n++;
        }
        c.write(2, n.toString());
        return;
      case 'addbusinessdays':
        c.need(2);
        final t = c.target(0);
        final p = _dateOf(c, _get(t));
        final n = c.number(1, 'jours').truncate();
        if (n.abs() > 10000) c.fail('Au plus 10 000 jours ouvrés.');
        c.write(0, _dateFromDay(_addBusinessDays(_utcDay(p), n)));
        return;
      case 'nextweekday':
        c.need(2);
        final t = c.target(0);
        final p = _dateOf(c, _get(t));
        final name = c.text(1).trim().toLowerCase();
        var want = _daysFr.indexOf(name);
        if (want < 0) want = _daysEn.indexOf(name);
        if (want < 0) c.fail('Jour inconnu « ' + name + ' » (lundi … dimanche).');
        final day = _utcDay(p);
        c.write(0, _dateFromDay(day + ((want - (_isoWeekday(day) % 7) + 6) % 7) + 1));
        return;
      case 'isinteger':
        c.need(2);
        c.write(1, _boolText(RegExp(r'^[+-]?\d+$').hasMatch(c.value(0).trim())));
        return;
      case 'iseven':
        c.need(2);
        final n = parseNumber(c.value(0));
        c.write(1, _boolText(_isIntegerValue(n) && n % 2 == 0));
        return;
      case 'isodd':
        c.need(2);
        final n = parseNumber(c.value(0));
        c.write(1, _boolText(_isIntegerValue(n) && (n % 2).abs() == 1));
        return;
      case 'isprime':
        c.need(2);
        final n = parseNumber(c.value(0));
        if (_isIntegerValue(n) && n > 1e12) c.fail('Nombre trop grand (10¹² maximum).');
        c.write(1, _boolText(_isIntegerValue(n) && _isPrimeNumber(n.toInt())));
        return;
      case 'isalpha':
        c.need(2);
        c.write(1, _boolText(RegExp(r'^\p{L}+$', unicode: true).hasMatch(c.value(0))));
        return;
      case 'isphone':
        c.need(2);
        c.write(1, _boolText(RegExp(r'^\+?\d{8,15}$').hasMatch(c.value(0).replaceAll(RegExp(r'[\s.\-()]'), ''))));
        return;
      case 'isip':
        c.need(2);
        c.write(1, _boolText(_ipv4Re.hasMatch(c.value(0).trim())));
        return;
      case 'ishexcolor':
        c.need(2);
        c.write(1, _boolText(RegExp(r'^#([0-9a-f]{3}|[0-9a-f]{6})$', caseSensitive: false).hasMatch(c.value(0).trim())));
        return;
      case 'isleap':
        c.need(2);
        final s = c.value(0).trim();
        final isYear = RegExp(r'^\d{1,4}$').hasMatch(s);
        final p = isYear ? null : _parseDateParts(s);
        if (p == null && !isYear) c.fail('Année ou date invalide.');
        c.write(1, _boolText(_isLeapYear(p != null ? p.y : int.parse(s))));
        return;
      case 'isweekend':
        c.need(2);
        c.write(1, _boolText(_isoWeekday(_utcDay(_dateOf(c, c.value(0)))) >= 6));
        return;
      case 'rgb2hex':
        c.need(4);
        final v = <double>[for (var i = 1; i <= 3; i++) _rnd(c.number(i, 'composante')).truncateToDouble()];
        if (v.any((x) => x < 0 || x > 255)) c.fail('Les composantes doivent être comprises entre 0 et 255.');
        c.write(0, _toHexColor(v[0], v[1], v[2]));
        return;
      case 'hex2rgb':
        c.need(2);
        final rgb = _colorOf(c, c.value(0));
        c.write(1, rgb[0].toString() + ', ' + rgb[1].toString() + ', ' + rgb[2].toString());
        return;
      case 'lighten':
        c.need(2);
        final t = c.target(0);
        final rgb = _colorOf(c, _get(t));
        final p = c.number(1, 'pourcentage').clamp(0, 100).toDouble();
        double f(int x) => _rnd(x + (255 - x) * p / 100);
        c.write(0, _toHexColor(f(rgb[0]), f(rgb[1]), f(rgb[2])));
        return;
      case 'darken':
        c.need(2);
        final t = c.target(0);
        final rgb = _colorOf(c, _get(t));
        final p = c.number(1, 'pourcentage').clamp(0, 100).toDouble();
        double f(int x) => _rnd(x * (1 - p / 100));
        c.write(0, _toHexColor(f(rgb[0]), f(rgb[1]), f(rgb[2])));
        return;
      case 'mixcolors':
        c.need(3);
        final x = _colorOf(c, c.value(1));
        final y = _colorOf(c, c.value(2));
        final w = (a.length > 3 ? c.number(3, 'pourcentage').clamp(0, 100).toDouble() : 50.0) / 100;
        double f(int i) => _rnd(x[i] * (1 - w) + y[i] * w);
        c.write(0, _toHexColor(f(0), f(1), f(2)));
        return;
      case 'contrasttext':
        c.need(2);
        final rgb = _colorOf(c, c.value(0));
        c.write(1, 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2] > 150 ? '#000000' : '#ffffff');
        return;
      case 'negate':
        c.need(1);
        final t = c.target(0);
        final flipped = _flipBoolean(_get(t).trim());
        if (flipped == null) c.fail('Valeur booléenne attendue (true ou false).');
        c.write(0, flipped);
        return;
      case 'coalesce':
        c.need(2);
        c.write(0, c.values(1).firstWhere((v) => v.trim().isNotEmpty, orElse: () => ''));
        return;
      case 'compare':
        c.need(3);
        final x = c.value(0);
        final y = c.value(1);
        int r;
        if (_isNum(x) && _isNum(y)) {
          final d = parseNumber(x) - parseNumber(y);
          r = d > 0 ? 1 : (d < 0 ? -1 : 0);
        } else {
          final p = x.toLowerCase();
          final q = y.toLowerCase();
          r = p.compareTo(q).sign;
        }
        c.write(2, r.toString());
        return;
      case 'lookup':
        c.need(3);
        final key = c.value(1).trim().toLowerCase();
        String? found;
        for (final pair in c.text(2).split(',')) {
          final at = pair.indexOf('=');
          if (at >= 0 && pair.substring(0, at).trim().toLowerCase() == key) {
            found = pair.substring(at + 1).trim();
            break;
          }
        }
        c.write(0, found ?? (a.length > 3 ? c.text(3) : ''));
        return;
      case 'incrementmod':
        c.need(3);
        final m = c.number(2, 'modulo');
        if (!_isIntegerValue(m) || m < 1) c.fail('Le modulo doit être un entier positif.');
        c.write(0, c.format((((c.number(0) + c.number(1, 'pas')) % m) + m) % m));
        return;
      case 'htmlenc':
        c.need(1);
        final t = c.target(0);
        c.write(0, _get(t).replaceAllMapped(RegExp(r'''[&<>"']'''), (m) => _htmlEncode[m.group(0)]!));
        return;
      case 'htmldec':
        c.need(1);
        final t = c.target(0);
        c.write(0, _get(t).replaceAllMapped(RegExp(r'&(amp|lt|gt|quot|apos|#39|#([0-9]{1,7}));'), (m) {
          final digits = m.group(2);
          if (digits != null) {
            final code = int.parse(digits);
            return code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCharCode(code) : m.group(0)!;
          }
          return _htmlDecode[m.group(1)]!;
        }));
        return;
      case 'rot13':
        c.need(1);
        final t = c.target(0);
        c.write(0, _shiftLetters(_get(t), 13));
        return;
      case 'crc32':
        c.need(2);
        c.write(1, _crc32Hex(c.value(0)));
        return;
      case 'caesar':
        c.need(2);
        final t = c.target(0);
        c.write(0, _shiftLetters(_get(t), c.number(1, 'décalage').truncate()));
        return;
      default:
        throw ScriptError('Commande non prise en charge : ' + id, c.st.line);
    }
  }
  // </extras>
}
