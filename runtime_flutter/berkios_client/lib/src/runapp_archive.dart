/// Extraction contrôlée d'un package .runapp vers le stockage privé de l'application.
import 'dart:convert';
import 'dart:io';

import 'package:archive/archive.dart';
import 'package:path/path.dart' as p;

class RunAppArchive {
  static Future<Map<String, dynamic>> extract(File source, Directory destination) async {
    final bytes = await source.readAsBytes();
    final archive = ZipDecoder().decodeBytes(bytes);
    final root = p.normalize(destination.absolute.path);
    await destination.create(recursive: true);
    for (final entry in archive) {
      final name = entry.name.replaceAll('\\', '/');
      final normalizedName = name.endsWith('/') ? name.substring(0, name.length - 1) : name;
      if (normalizedName.isEmpty || normalizedName.startsWith('/') ||
          normalizedName.split('/').any((part) => part == '..' || part.isEmpty)) {
        throw const FormatException('Chemin interdit dans le package RunApp');
      }
      if (entry.isSymbolicLink) throw const FormatException('Lien symbolique interdit dans le package RunApp');
      final outputPath = p.normalize(p.join(root, normalizedName));
      if (!outputPath.startsWith('$root${p.separator}') && outputPath != root) {
        throw const FormatException('Chemin hors du dossier RunApp');
      }
      if (entry.isFile) {
        final output = File(outputPath);
        await output.parent.create(recursive: true);
        await output.writeAsBytes(entry.content as List<int>, flush: true);
      } else {
        await Directory(outputPath).create(recursive: true);
      }
    }
    final manifestFile = File(p.join(root, 'runtime-manifest.json'));
    final fallback = File(p.join(root, 'manifest.json'));
    final selected = await manifestFile.exists() ? manifestFile : fallback;
    if (!await selected.exists()) throw const FormatException('Manifeste RunApp manquant');
    final manifest = jsonDecode(await selected.readAsString());
    if (manifest is! Map<String, dynamic> || (manifest['format'] != 'berkios.runapp' && manifest['format'] != null)) {
      throw const FormatException('Format RunApp incompatible');
    }
    final workbook = manifest['workbook'] ?? (manifest['execution'] as Map?)?['workbook'];
    if (workbook is! String || p.basename(workbook) != workbook) {
      throw const FormatException('Classeur source invalide dans le manifeste');
    }
    if (!await File(p.join(root, workbook)).exists()) {
      throw const FormatException('Classeur source absent du package RunApp');
    }
    return {'root': root, 'manifest': manifest, 'workbook_path': p.join(root, workbook)};
  }
}
