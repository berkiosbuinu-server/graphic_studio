/// Schéma partagé avec le Studio TypeScript (schémas 1.2, 1.1 et 1.0).
/// Pour un projet 1.2 à plusieurs interfaces, `canvas` et `widgets` de premier niveau
/// décrivent l'interface active : le runtime affiche pour l'instant uniquement celle-ci.
/// ATTENTION : ce fichier n'a pas été compilé ni testé (Flutter n'était pas disponible
/// lors de la préparation de la v0.2). Le rendu des composants viendra avec le runtime.
class BerkiosCanvas {
  final int width;
  final int height;
  final String background;

  const BerkiosCanvas({this.width = 1280, this.height = 720, this.background = '#ffffff'});

  factory BerkiosCanvas.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const BerkiosCanvas();
    return BerkiosCanvas(
      width: (json['width'] as num?)?.round() ?? 1280,
      height: (json['height'] as num?)?.round() ?? 720,
      background: json['background'] as String? ?? '#ffffff',
    );
  }
}

class BerkiosWidget {
  final String id;
  final String type; // label, button, input, checkbox, table, panel
  final String name;
  final String text;
  final double x;
  final double y;
  final double width;
  final double height;
  final bool visible;
  final bool locked;
  final Map<String, dynamic> style;
  final String? icon;
  final Map<String, dynamic> hoverStyle;

  const BerkiosWidget({
    required this.id,
    required this.type,
    required this.name,
    required this.text,
    required this.x,
    required this.y,
    required this.width,
    required this.height,
    this.visible = true,
    this.locked = false,
    this.style = const {},
    this.icon,
    this.hoverStyle = const {},
  });

  factory BerkiosWidget.fromJson(Map<String, dynamic> json) {
    double number(String key) {
      final value = json[key];
      if (value is! num) {
        throw FormatException('Le champ « $key » doit être un nombre.');
      }
      return value.toDouble();
    }

    return BerkiosWidget(
      id: json['id'] as String? ?? '',
      type: json['type'] as String? ?? 'label',
      name: json['name'] as String? ?? '',
      text: json['text'] as String? ?? '',
      x: number('x'),
      y: number('y'),
      width: number('width'),
      height: number('height'),
      visible: json['visible'] as bool? ?? true,
      locked: json['locked'] as bool? ?? false,
      style: (json['style'] as Map?)?.cast<String, dynamic>() ?? const {},
      icon: json['icon'] as String?,
      hoverStyle: (json['hoverStyle'] as Map?)?.cast<String, dynamic>() ?? const {},
    );
  }
}

class BerkiosProject {
  final String schemaVersion;
  final String mode; // excel ou standalone
  final String name;
  final String description;
  final String author;
  final List<String> targets;
  final String edition;
  final BerkiosCanvas canvas;
  final List<BerkiosWidget> widgets;

  const BerkiosProject({
    required this.schemaVersion,
    required this.mode,
    required this.name,
    required this.description,
    required this.author,
    required this.targets,
    required this.edition,
    required this.canvas,
    required this.widgets,
  });

  factory BerkiosProject.fromJson(Map<String, dynamic> json) {
    final version = json['schemaVersion'];
    if (version != '1.0' && version != '1.1' && version != '1.2' && version != '1.3') {
      throw const FormatException('Version de schéma BERKIOS non prise en charge.');
    }
    final rawWidgets = json['widgets'];
    if (rawWidgets is! List) {
      throw const FormatException('Le champ widgets doit être une liste.');
    }
    final targets = (json['targets'] as List?)?.whereType<String>().toList() ??
        (json['target'] == 'standalone'
            ? <String>['windows', 'macos', 'linux', 'android']
            : <String>['excel']);
    return BerkiosProject(
      schemaVersion: version == '1.3' ? '1.3' : (version == '1.2' ? '1.2' : '1.1'),
      mode: json['mode'] as String? ?? (json['target'] == 'standalone' ? 'standalone' : ((json['targets'] as List?)?.contains('excel') == false ? 'standalone' : 'excel')),
      name: json['name'] as String? ?? 'Application BERKIOS',
      description: json['description'] as String? ?? '',
      author: json['author'] as String? ?? '',
      targets: targets,
      edition: json['edition'] as String? ?? 'free',
      canvas: BerkiosCanvas.fromJson((json['canvas'] as Map?)?.cast<String, dynamic>()),
      widgets: rawWidgets
          .whereType<Map>()
          .map((w) => BerkiosWidget.fromJson(w.cast<String, dynamic>()))
          .toList(),
    );
  }
}
