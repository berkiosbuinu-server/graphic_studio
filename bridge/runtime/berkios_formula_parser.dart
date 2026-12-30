// BERKIOS — moteur de formules Dart, étape 2 : analyse syntaxique.
// Port de excel_engine/src/formula-parser.mjs (sans eval). Produit un AST ; lève FormulaException (SYNTAX) si invalide.
//
// Priorités (de la plus faible à la plus forte), comme Excel :
//   comparaison  <  &  <  + -  <  * /  <  ^  <  moins/plus unaire  <  %
// Conséquence connue : -2^2 vaut 4 dans Excel.

import 'berkios_formula_values.dart';

const int maxCol = 16384; // XFD
const int maxRow = 1048576;

int colNumber(String letters) {
  var n = 0;
  for (final unit in letters.toUpperCase().codeUnits) {
    n = n * 26 + unit - 64;
  }
  return n;
}

String colLetters(int n) {
  var s = '';
  while (n > 0) {
    final x = (n - 1) % 26;
    s = String.fromCharCode(65 + x) + s;
    n = (n - 1) ~/ 26;
  }
  return s;
}

final RegExp _cellRe = RegExp(r'^\$?([A-Za-z]{1,3})\$?(\d+)$');

/// « B12 » ou « $B$12 » -> [col, ligne], ou null si ce n'est pas une adresse valide.
List<int>? parseCellAddress(String text) {
  final m = _cellRe.firstMatch(text);
  if (m == null) return null;
  final col = colNumber(m.group(1)!);
  final row = int.parse(m.group(2)!);
  if (col < 1 || col > maxCol || row < 1 || row > maxRow) return null;
  return <int>[col, row];
}

/// Nœud d'AST (et jeton de référence). Un seul type, comme les objets JS d'origine.
/// t : num, str, bool, err, empty, paren, array, ref, name, un, pct, bin, call.
class Node {
  final String t;
  Object? v; // num (double), str, bool, err (FormulaError)
  String? op; // bin, un
  Node? l, r, x; // bin (l, r) ; un, pct, paren (x)
  String? name; // call (majuscules), name
  String? sheet;
  String? book; // classeur lié (non exécuté à ce palier)
  String kind = 'cell'; // ref : cell, range, col, row
  int c1 = 0, c2 = 0, r1 = 0, r2 = 0;
  List<Node> args = const <Node>[]; // call
  List<List<Node>> rows = const <List<Node>>[]; // array
  Node(this.t);

  Node copyAsRange({required int newC2, required int newR2}) {
    final n = Node('ref');
    n.sheet = sheet;
    n.book = book;
    n.kind = 'range';
    n.c1 = c1;
    n.c2 = newC2;
    n.r1 = r1;
    n.r2 = newR2;
    return n;
  }

  Node copyWithArgs(List<Node> newArgs) {
    final n = Node(t);
    n.name = name;
    n.args = newArgs;
    return n;
  }
}

class _Token {
  final String t; // num, str, err, ref, cell, name, fn, op
  Object? v;
  String? sheet;
  String? book;
  String kind = 'cell';
  int c1 = 0, c2 = 0, r1 = 0, r2 = 0, col = 0, row = 0;
  _Token(this.t, [this.v]);
}

// ── analyse lexicale ─────────────────────────────────────────────────────────
final RegExp _errorLiteral = RegExp(r'^#(?:N/A|DIV/0!|VALUE!|REF!|NAME\?|NUM!|NULL!)', caseSensitive: false);
final RegExp _number = RegExp(r'^(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?');
final RegExp _ident = RegExp(r'^[A-Za-z_\\][A-Za-z0-9_.]*');
final RegExp _cellToken = RegExp(r'^\$?[A-Za-z]{1,3}\$?\d+(?![A-Za-z0-9_.(])');
final RegExp _colRange = RegExp(r'^\$?[A-Za-z]{1,3}:\$?[A-Za-z]{1,3}(?![A-Za-z0-9_.(])');
final RegExp _rowRange = RegExp(r'^\$?\d+:\$?\d+(?![A-Za-z0-9_.])');
final RegExp _whitespace = RegExp(r'\s');
final RegExp _refStart = RegExp(r'^[$A-Za-z0-9_\\.]');
final RegExp _externalName = RegExp(r'^(.*)\[([^\]]+)\](.*)$');
final RegExp _bookSheet = RegExp(r'^\[([^\]]+)\]([A-Za-z_\u00C0-\uFFFF][A-Za-z0-9_.\u00C0-\uFFFF]*)!');
final RegExp _bookName = RegExp(r'^\[([^\]]+)\]!');
final RegExp _plainSheet = RegExp(r'^([A-Za-z_\u00C0-\uFFFF][A-Za-z0-9_.\u00C0-\uFFFF]*)!');

List<_Token> _tokenize(String src) {
  final out = <_Token>[];
  var i = 0;
  while (i < src.length) {
    final ch = src[i];
    if (_whitespace.hasMatch(ch)) {
      i++;
      continue;
    }
    RegExpMatch? m;
    if (ch == '"') {
      var j = i + 1;
      final text = StringBuffer();
      for (;;) {
        if (j >= src.length) throw formulaSyntax('Chaîne de texte non terminée.');
        if (src[j] == '"') {
          if (j + 1 < src.length && src[j + 1] == '"') {
            text.write('"');
            j += 2;
            continue;
          }
          break;
        }
        text.write(src[j++]);
      }
      out.add(_Token('str', text.toString()));
      i = j + 1;
      continue;
    }
    if (ch == '#') {
      m = _errorLiteral.firstMatch(src.substring(i));
      if (m != null) {
        out.add(_Token('err', m.group(0)!.toUpperCase()));
        i += m.group(0)!.length;
        continue;
      }
    }
    // Préfixe de feuille : 'Nom feuille'! ou Nom! ; classeur externe : [1]Feuil1! ou '[1]Nom feuille'!
    String? sheet;
    String? book;
    if (ch == "'") {
      var j = i + 1;
      final nameBuf = StringBuffer();
      for (;;) {
        if (j >= src.length) throw formulaSyntax('Nom de feuille non terminé.');
        if (src[j] == "'") {
          if (j + 1 < src.length && src[j + 1] == "'") {
            nameBuf.write("'");
            j += 2;
            continue;
          }
          break;
        }
        nameBuf.write(src[j++]);
      }
      if (j + 1 >= src.length || src[j + 1] != '!') throw formulaSyntax('Nom de feuille entre apostrophes sans « ! ».');
      final name = nameBuf.toString();
      final external = _externalName.firstMatch(name);
      if (external != null) {
        book = external.group(2);
        sheet = external.group(3);
        if (sheet == null || sheet.isEmpty) throw formulaSyntax('Référence externe sans nom de feuille.');
      } else {
        sheet = name;
      }
      i = j + 2;
    } else {
      final rest = src.substring(i);
      final bs = _bookSheet.firstMatch(rest);
      if (bs != null) {
        book = bs.group(1);
        sheet = bs.group(2);
        i += bs.group(0)!.length;
      } else {
        final bn = _bookName.firstMatch(rest);
        if (bn != null) {
          // Nom défini d'un classeur externe : [1]!Nom (non exécutable, signalé à l'évaluation).
          final id = _ident.firstMatch(src.substring(i + bn.group(0)!.length));
          if (id == null) throw formulaSyntax('Nom défini externe attendu après « ! ».');
          final tok = _Token('name', id.group(0));
          tok.book = bn.group(1) == '0' ? null : bn.group(1);
          out.add(tok);
          i += bn.group(0)!.length + id.group(0)!.length;
          continue;
        }
        final ps = _plainSheet.firstMatch(rest);
        if (ps != null) {
          sheet = ps.group(1);
          i += ps.group(0)!.length;
        }
      }
    }
    if (book == '0') book = null; // [0] désigne le classeur courant
    final at = src.substring(i);
    if (sheet != null || _refStart.hasMatch(at)) {
      m = _colRange.firstMatch(at);
      if (m != null) {
        final parts = m.group(0)!.split(':').map((s) => s.replaceFirst(r'$', '')).toList();
        final tok = _Token('ref');
        tok.sheet = sheet;
        tok.book = book;
        tok.kind = 'col';
        tok.c1 = colNumber(parts[0]);
        tok.c2 = colNumber(parts[1]);
        out.add(tok);
        i += m.group(0)!.length;
        continue;
      }
      m = _rowRange.firstMatch(at);
      if (m != null) {
        final parts = m.group(0)!.split(':').map((s) => int.parse(s.replaceFirst(r'$', ''))).toList();
        final tok = _Token('ref');
        tok.sheet = sheet;
        tok.book = book;
        tok.kind = 'row';
        tok.r1 = parts[0];
        tok.r2 = parts[1];
        out.add(tok);
        i += m.group(0)!.length;
        continue;
      }
      m = _cellToken.firstMatch(at);
      if (m != null) {
        final addr = parseCellAddress(m.group(0)!);
        if (addr != null) {
          final tok = _Token('cell');
          tok.sheet = sheet;
          tok.book = book;
          tok.col = addr[0];
          tok.row = addr[1];
          out.add(tok);
          i += m.group(0)!.length;
          continue;
        }
      }
    }
    if (sheet != null) throw formulaSyntax('Référence de feuille invalide.');
    m = _number.firstMatch(at);
    if (m != null) {
      out.add(_Token('num', parseDouble(m.group(0)!)));
      i += m.group(0)!.length;
      continue;
    }
    m = _ident.firstMatch(at);
    if (m != null) {
      final after = src.substring(i + m.group(0)!.length).trimLeft();
      out.add(_Token(after.isNotEmpty && after[0] == '(' ? 'fn' : 'name', m.group(0)));
      i += m.group(0)!.length;
      continue;
    }
    if (i + 1 < src.length) {
      final two = src.substring(i, i + 2);
      if (two == '<=' || two == '>=' || two == '<>') {
        out.add(_Token('op', two));
        i += 2;
        continue;
      }
    }
    if ('+-*/^&=<>(),;:%{}'.contains(ch)) {
      out.add(_Token('op', ch));
      i++;
      continue;
    }
    throw formulaSyntax('Caractère inattendu « $ch ».');
  }
  return out;
}

// ── analyse syntaxique ───────────────────────────────────────────────────────

Node _binary(String op, Node l, Node r) {
  final n = Node('bin');
  n.op = op;
  n.l = l;
  n.r = r;
  return n;
}

Node _refNode(_Token tok, String kind, int c1, int c2, int r1, int r2) {
  final n = Node('ref');
  n.sheet = tok.sheet;
  n.book = tok.book;
  n.kind = kind;
  n.c1 = c1;
  n.c2 = c2;
  n.r1 = r1;
  n.r2 = r2;
  return n;
}

Node parseFormula(String formula) {
  var src = formula.trim();
  if (src.startsWith('=')) src = src.substring(1);
  if (src.trim().isEmpty) throw formulaSyntax('Formule vide.');
  final tokens = _tokenize(src);
  var p = 0;

  _Token? peek() => p < tokens.length ? tokens[p] : null;
  bool isOp(String v) => p < tokens.length && tokens[p].t == 'op' && tokens[p].v == v;
  void expectOp(String v) {
    if (!isOp(v)) throw formulaSyntax('« $v » attendu.');
    p++;
  }

  late Node Function() comparison;

  Node primary() {
    if (p >= tokens.length) throw formulaSyntax('Expression incomplète.');
    final tok = tokens[p];
    p++;
    switch (tok.t) {
      case 'num':
        {
          final n = Node('num');
          n.v = tok.v;
          return n;
        }
      case 'str':
        {
          final n = Node('str');
          n.v = tok.v;
          return n;
        }
      case 'err':
        {
          final n = Node('err');
          n.v = errorFromCode(tok.v as String);
          return n;
        }
      case 'ref':
        return _refNode(tok, tok.kind, tok.c1, tok.c2, tok.r1, tok.r2);
      case 'cell':
        {
          if (isOp(':') && p + 1 < tokens.length && tokens[p + 1].t == 'cell') {
            p++;
            final b = tokens[p++];
            return _refNode(tok, 'range', tok.col < b.col ? tok.col : b.col, tok.col > b.col ? tok.col : b.col,
                tok.row < b.row ? tok.row : b.row, tok.row > b.row ? tok.row : b.row);
          }
          return _refNode(tok, 'cell', tok.col, tok.col, tok.row, tok.row);
        }
      case 'name':
        {
          final text = tok.v as String;
          if (tok.book == null && text.toUpperCase() == 'TRUE') {
            final n = Node('bool');
            n.v = true;
            return n;
          }
          if (tok.book == null && text.toUpperCase() == 'FALSE') {
            final n = Node('bool');
            n.v = false;
            return n;
          }
          final n = Node('name');
          n.name = text;
          n.book = tok.book;
          return n;
        }
      case 'fn':
        {
          expectOp('(');
          final args = <Node>[];
          final call = Node('call');
          call.name = (tok.v as String).toUpperCase();
          if (isOp(')')) {
            p++;
            call.args = args;
            return call;
          }
          for (;;) {
            if (isOp(',') || isOp(';') || isOp(')')) {
              args.add(Node('empty'));
            } else {
              args.add(comparison());
            }
            if (isOp(',') || isOp(';')) {
              p++;
              continue;
            }
            expectOp(')');
            break;
          }
          call.args = args;
          return call;
        }
      case 'op':
        {
          if (tok.v == '(') {
            final e = comparison();
            expectOp(')');
            final n = Node('paren');
            n.x = e;
            return n;
          }
          if (tok.v == '{') {
            final rows = <List<Node>>[<Node>[]];
            for (;;) {
              rows.last.add(comparison());
              if (isOp(',')) {
                p++;
                continue;
              }
              if (isOp(';')) {
                p++;
                rows.add(<Node>[]);
                continue;
              }
              expectOp('}');
              break;
            }
            final width = rows[0].length;
            if (rows.any((r) => r.length != width)) throw formulaSyntax('Constante matricielle irrégulière.');
            final n = Node('array');
            n.rows = rows;
            return n;
          }
          throw formulaSyntax('Opérateur inattendu « ${tok.v} ».');
        }
      default:
        throw formulaSyntax('Expression invalide.');
    }
  }

  Node postfix() {
    var x = primary();
    while (isOp('%')) {
      p++;
      final n = Node('pct');
      n.x = x;
      x = n;
    }
    return x;
  }

  Node unary() {
    if (isOp('-') || isOp('+')) {
      final op = tokens[p++].v as String;
      final n = Node('un');
      n.op = op;
      n.x = unary();
      return n;
    }
    return postfix();
  }

  Node power() {
    var l = unary();
    while (isOp('^')) {
      p++;
      l = _binary('^', l, unary());
    }
    return l;
  }

  Node multiplicative() {
    var l = power();
    while (isOp('*') || isOp('/')) {
      final op = tokens[p++].v as String;
      l = _binary(op, l, power());
    }
    return l;
  }

  Node additive() {
    var l = multiplicative();
    while (isOp('+') || isOp('-')) {
      final op = tokens[p++].v as String;
      l = _binary(op, l, multiplicative());
    }
    return l;
  }

  Node concat() {
    var l = additive();
    while (isOp('&')) {
      p++;
      l = _binary('&', l, additive());
    }
    return l;
  }

  comparison = () {
    var l = concat();
    while (peek() != null && peek()!.t == 'op' && const <String>['=', '<>', '<', '>', '<=', '>='].contains(peek()!.v)) {
      final op = tokens[p++].v as String;
      l = _binary(op, l, concat());
    }
    return l;
  };

  final ast = comparison();
  if (p < tokens.length) {
    final t = tokens[p];
    throw formulaSyntax('Expression non entièrement comprise près de « ${t.v ?? t.t} ».');
  }
  return ast;
}

/// Parcourt l'AST (utile pour lister fonctions et références).
void walk(Node? node, void Function(Node) visit) {
  if (node == null) return;
  visit(node);
  switch (node.t) {
    case 'call':
      for (final a in node.args) {
        walk(a, visit);
      }
      break;
    case 'bin':
      walk(node.l, visit);
      walk(node.r, visit);
      break;
    case 'un':
    case 'pct':
    case 'paren':
      walk(node.x, visit);
      break;
    case 'array':
      for (final row in node.rows) {
        for (final c in row) {
          walk(c, visit);
        }
      }
      break;
    default:
      break;
  }
}
