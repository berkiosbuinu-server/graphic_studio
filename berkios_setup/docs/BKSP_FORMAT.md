# BKSP/1 binary format

All integers are little-endian. The fixed header is 52 bytes.

| Offset | Size | Field |
|---:|---:|---|
| 0 | 4 | ASCII magic `BKSP` |
| 4 | 2 | Format version (`1`) |
| 6 | 2 | Flags (reserved; must be zero in v1) |
| 8 | 4 | Manifest byte length |
| 12 | 8 | Compressed payload byte length |
| 20 | 32 | SHA-256 of `manifest_bytes || compressed_payload` |

The header is followed by UTF-8 JSON manifest bytes and a Zstandard-compressed TAR archive. The manifest lists each regular file's normalized relative path, size and SHA-256. The package digest detects accidental corruption; it is **not a digital signature** and does not prove publisher identity.

The reader must enforce size limits, verify the package digest, validate every path, reject duplicate/non-regular entries, and verify each extracted file against the manifest. Symlinks are not supported in BKSP/1.
