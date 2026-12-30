# Release Notes — BERKIOS GRAPHIC STUDIO 0.7.335
## BERKIOS PYTHON ENGINE 1.4 — Automatic Platform Integration

### Android
- Automatic Chaquopy 17.2.0 Gradle integration.
- Automatic Android minSdk 24 and ABI configuration.
- Automatic Python package installation block generation.
- Automatic Python source copying and MainActivity MethodChannel wiring.
- Dart runPython host connected to Chaquopy.

### Web
- Automatic Pyodide runtime injection into Flutter web/index.html.
- Dart runPython host connected through conditional JS interop.
- Conditional SQLite adapters for native and Web targets.
- Automatic sqflite_common_ffi_web dependency and WASM/worker setup before Web build.
- Browser-safe guards for Platform.is* checks.

### Preserved
- Windows, Linux and macOS PyInstaller runtime from Python Engine 1.2.
- Platform planning and unsupported-import diagnostics.

### Validation
- Focused Bridge tests and Node syntax checks pass.
- Android Gradle and Flutter Web native builds were not run in the preparation environment.
- Web file-system/workspace features still need browser-native adapters.
- iOS remains out of scope.
