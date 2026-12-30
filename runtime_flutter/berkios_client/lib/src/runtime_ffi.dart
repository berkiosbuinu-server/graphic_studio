/// Accès FFI au même moteur Rust pour le mode hors connexion Android/Desktop.
import 'dart:convert';
import 'dart:ffi';
import 'dart:io';

import 'package:ffi/ffi.dart';

typedef _ExecuteNative = Pointer<Utf8> Function(Pointer<Utf8>);
typedef _ExecuteDart = Pointer<Utf8> Function(Pointer<Utf8>);
typedef _FreeNative = Void Function(Pointer<Utf8>);
typedef _FreeDart = void Function(Pointer<Utf8>);

class BerkiosNativeRuntime {
  BerkiosNativeRuntime._(this._library)
      : _execute = _library.lookupFunction<_ExecuteNative, _ExecuteDart>('berkios_runtime_execute_json'),
        _free = _library.lookupFunction<_FreeNative, _FreeDart>('berkios_runtime_free_string');

  final DynamicLibrary _library;
  final _ExecuteDart _execute;
  final _FreeDart _free;

  factory BerkiosNativeRuntime.open({String? libraryPath}) {
    final lib = libraryPath == null
        ? DynamicLibrary.open(_defaultLibraryName)
        : DynamicLibrary.open(libraryPath);
    return BerkiosNativeRuntime._(lib);
  }

  static String get _defaultLibraryName {
    if (Platform.isAndroid) return 'libberkios_excel_runtime.so';
    if (Platform.isWindows) return 'berkios_excel_runtime.dll';
    if (Platform.isMacOS || Platform.isIOS) return 'libberkios_excel_runtime.dylib';
    return 'libberkios_excel_runtime.so';
  }

  Map<String, dynamic> execute(Map<String, dynamic> request) {
    final input = jsonEncode(request).toNativeUtf8();
    try {
      final output = _execute(input);
      if (output == nullptr) throw StateError('Le runtime Rust a retourné une réponse nulle.');
      try {
        final decoded = jsonDecode(output.toDartString());
        if (decoded is! Map<String, dynamic>) throw const FormatException('Réponse runtime non objet');
        return decoded;
      } finally {
        _free(output);
      }
    } finally {
      malloc.free(input);
    }
  }

  String get version {
    final result = execute({'command': 'version'});
    return '${result['runtime'] ?? 'unknown'}';
  }
}
