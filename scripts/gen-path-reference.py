#!/usr/bin/env python3
"""Génère studio/tests/fixtures/path-engine-reference.json avec le vrai pathlib/os.path de CPython 3.12.
Usage : python3 scripts/gen-path-reference.py   (les résultats servent de référence à path-engine.test.ts)"""
import json, os, sys, ntpath, posixpath
from pathlib import PurePosixPath as PP, PureWindowsPath as PW

os.chdir("/")
POSIX = ["", ".", "..", "/", "//", "///", "//a", "///a//b", "a", "a/", "a//b/./c", "a/b/c.txt", "/a/b/c.tar.gz", ".bashrc", ".bashrc.bak",
         "a/.hidden", "a/b.", "a/..", "../a/b", "/..", "/../a", "a/b/../c", "file.", "a.b.c", "...", "..a", "a b/c d.txt", "é/ü.txt",
         "/usr/lib/python3/dist-packages", "x/y.tar.bz2", "archive.tar.gz/", "a/./b", "/tmp/", "a%20b/c#d"]
WIN = ["", ".", "..", "C:", "C:\\", "C:/", "c:\\Windows\\System32", "C:Windows", "C:a\\b", "\\", "\\a", "\\\\server\\share", "\\\\server\\share\\", "\\\\server\\share\\dir\\f.txt",
       "//server/share/x", "\\\\?\\C:\\x", "\\\\.\\COM1", "a\\b/c", "a/b\\c.txt", "D:\\Projets\\app\\main.py", "d:\\PROJETS\\App", "C:\\a\\..\\b", "C:\\a\\.\\b\\", "NUL", "nul.txt", "COM1", "con", "aux.tar.gz",
       "a\\b\\LPT3.txt", "C:\\x\\PRN", "C:\\x\\foo.", "C:\\x\\.gitignore", "Z:\\é\\ü.txt", "C:\\a b\\c d.txt", "\\\\server\\share\\COM1", "a:b", "C:\\.", "C:\\..", "..\\x"]

def err(f):
    try: return f()
    except Exception as e: return "ERR"

def props(cls, p):
    x = cls(p)
    return {
        "str": str(x), "posix": x.as_posix(), "drive": x.drive, "root": x.root, "anchor": x.anchor, "parts": list(x.parts),
        "name": x.name, "stem": x.stem, "suffix": x.suffix, "suffixes": list(x.suffixes), "parent": str(x.parent),
        "parents": [str(q) for q in x.parents], "abs": x.is_absolute(), "reserved": x.is_reserved(),
        "uri": err(lambda: x.as_uri()),
    }

out = {"posix": {}, "windows": {}, "ops": {}}
for p in POSIX: out["posix"][p] = props(PP, p)
for p in WIN: out["windows"][p] = props(PW, p)

ops = []
def add(style, op, args, res): ops.append({"style": style, "op": op, "args": args, "res": res})

for style, cls, paths in (("posix", PP, POSIX), ("windows", PW, WIN)):
    for p in paths:
        for nm in ["x.py", "y", "", ".", "..", "a/b", "a\\b", "C:x", "é.txt", ".hidden"]:
            add(style, "with_name", [p, nm], err(lambda: str(cls(p).with_name(nm))))
            add(style, "with_stem", [p, nm], err(lambda: str(cls(p).with_stem(nm))))
        for sfx in [".md", "", ".", "md", ".tar.gz", "/x", ".a/b"]:
            add(style, "with_suffix", [p, sfx], err(lambda: str(cls(p).with_suffix(sfx))))
JOIN = {"posix": [("a", "b"), ("a/", "b"), ("/a", "b"), ("a", "/b"), ("", "b"), ("a", ""), ("/", "x"), ("//", "x"), ("a", "../b"), (".", "b"), ("a/b", "c/d", "e")],
        "windows": [("a", "b"), ("C:\\a", "b"), ("C:\\a", "D:\\b"), ("C:\\a", "\\b"), ("C:", "b"), ("C:a", "b"), ("c:\\a", "C:b"), ("c:\\a", "D:b"), ("\\\\s\\h", "x"), ("\\\\s\\h\\a", "..\\b"), ("a/b", "c\\d"), ("C:\\a", "C:\\b", "c"), ("a", "C:\\b")]}
for style, cls in (("posix", PP), ("windows", PW)):
    for args in JOIN[style]:
        add(style, "joinpath", list(args), err(lambda: str(cls(args[0]).joinpath(*args[1:]))))
        add(style, "ctor", list(args), err(lambda: str(cls(*args))))
REL = {"posix": [("/a/b/c", "/a"), ("/a/b/c", "/a/b/c"), ("/a/b", "/a/b/c"), ("/a/b", "/x"), ("a/b", "a"), ("a", "/a"), ("/a/b/c", "/"), ("a/b/c", ""), ("a/b", "a/c"), ("/a/b", "/a/../c"), ("a/b", ".")],
       "windows": [("C:\\a\\b", "C:\\a"), ("C:\\a\\b", "c:\\A"), ("C:\\a\\b", "D:\\a"), ("C:\\a", "C:\\a\\b"), ("a\\b", "a"), ("\\\\s\\h\\x\\y", "\\\\s\\h\\x"), ("C:\\a", "C:\\b")]}
for style, cls in (("posix", PP), ("windows", PW)):
    for a, b in REL[style]:
        for walk in (False, True):
            add(style, "relative_to", [a, b, walk], err(lambda: str(cls(a).relative_to(b, walk_up=walk))))
        add(style, "is_relative_to", [a, b], cls(a).is_relative_to(b))
        add(style, "eq", [a, b], cls(a) == cls(b))
MATCH = {"posix": [("a/b/c.txt", "*.txt"), ("a/b/c.txt", "b/*.txt"), ("a/b/c.txt", "/a/b/*.txt"), ("/a/b/c.txt", "/a/b/*.txt"), ("/a/b/c.txt", "a/*/c.txt"), ("/a/b/c.txt", "/*.txt"),
                  ("a.TXT", "*.txt"), ("a.txt", "?.txt"), ("ab.txt", "?.txt"), ("a1.txt", "a[0-9].txt"), ("ab.txt", "a[!0-9].txt"), ("a/b/c.txt", "**/c.txt"), ("a/b/c.txt", "*"), ("a", "a/b"), (".x", "[.]x"), ("a]", "a[]]")],
         "windows": [("C:\\a\\b.TXT", "*.txt"), ("C:\\a\\b.txt", "C:\\a\\*.txt"), ("C:\\a\\b.txt", "c:\\a\\*.TXT"), ("C:\\a\\b.txt", "\\a\\*.txt"), ("a\\b\\c", "B/C"), ("\\\\s\\h\\f", "\\\\s\\h\\*")]}
for style, cls in (("posix", PP), ("windows", PW)):
    for p, pat in MATCH[style]:
        add(style, "match", [p, pat], err(lambda: cls(p).match(pat)))
NORM = {"posix": POSIX + ["a/b/../../..", "/a/b/../..", "//a/../b", "./a", "a/./b/../c/", "a//b///c", "/..//..", "../../a"],
        "windows": WIN + ["C:\\a\\..\\..\\b", "C:/a//b/./c/../d", "\\\\s\\h\\a\\..\\..\\b", "C:a\\..\\..\\b", "a\\..\\..\\b", "\\a\\..", "C:\\\\a"]}
for style, mod in (("posix", posixpath), ("windows", ntpath)):
    for p in NORM[style]:
        add(style, "normpath", [p], mod.normpath(p))
        add(style, "splitext", [p], list(mod.splitext(p)))
        add(style, "split", [p], list(mod.split(p)))
COMMON = {"posix": [["/a/b/c", "/a/b/d"], ["/a/b", "/a/b"], ["/a", "/b"], ["a/b", "a/c"], ["a", "b"], ["/a/b", "a/b"], ["/a/b/c"], ["/a/./b", "/a//b/c"], ["/", "/a"]],
          "windows": [["C:\\a\\b", "C:\\a\\c"], ["C:\\a\\b", "c:\\A\\B\\d"], ["C:\\a", "D:\\a"], ["C:\\a", "C:a"], ["a\\b", "a\\c"], ["\\\\s\\h\\a", "\\\\s\\h\\b"]]}
for style, mod in (("posix", posixpath), ("windows", ntpath)):
    for ps in COMMON[style]:
        add(style, "commonpath", ps, err(lambda: mod.commonpath(ps)))
RELP = {"posix": [("/a/b/c", "/a"), ("/a", "/a/b/c"), ("/a/b", "/a/c"), ("a/b", "a"), ("a", "a/b/c"), ("x", "/y"), ("/a", "/a"), ("/", "/a/b")],
        "windows": [("C:\\a\\b\\c", "C:\\a"), ("C:\\a", "C:\\a\\b\\c"), ("C:\\a\\b", "C:\\a\\c"), ("C:\\a\\b", "c:\\A"), ("C:\\a", "D:\\a")]}
for style, mod in (("posix", posixpath), ("windows", ntpath)):
    for a, b in RELP[style]:
        add(style, "relpath", [a, b], err(lambda: mod.relpath(a, b)))
out["ops"] = ops
dst = os.path.join(os.path.dirname(__file__), "..", "studio", "tests", "fixtures", "path-engine-reference.json")
json.dump({"python": sys.version.split()[0], **out}, open(dst, "w", encoding="utf8"), ensure_ascii=False)
print("écrit", dst, len(ops), "opérations")
