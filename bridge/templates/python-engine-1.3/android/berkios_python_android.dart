// Flutter Android MethodChannel adapter. The MainActivity fragment and Chaquopy
// Gradle setup are required; do not compile this adapter for Web.
import 'dart:convert';
import 'package:flutter/services.dart';

const _channel = MethodChannel('berkios/python');

Future<Map<String, dynamic>> runBerkiosPythonAndroid(String code) async {
  try {
    final raw = await _channel.invokeMethod<String>('run', {'code': code});
    final decoded = jsonDecode(raw ?? '{}');
    if (decoded is Map<String, dynamic>) return decoded;
    throw StateError('Réponse Chaquopy invalide.');
  } on PlatformException catch (error) {
    return <String, dynamic>{
      'ok': false, 'stdout': '', 'stderr': '',
      'error': error.message ?? error.code,
    };
  }
}
