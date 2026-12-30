// golib — moteur de chemins : comparaison avec CPython 3.12 (pathlib + os.path), vecteurs générés par
// scripts/gen-path-reference.py.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PurePath, PathDomainError, abspath, commonpath, normpath, relpath, splitPath, splitext, detectStyle, type PathStyle } from "../src/model/path-engine.ts";

const ref = JSON.parse(readFileSync(new URL("./fixtures/path-engine-reference.json", import.meta.url), "utf8"));
const attempt = <T>(f: () => T): T | "ERR" => { try { return f(); } catch (e) { if (e instanceof PathDomainError) return "ERR"; throw e; } };

for (const style of ["posix", "windows"] as PathStyle[]) {
  test(`propriétés pathlib (${style}) identiques à CPython ${ref.python}`, () => {
    const bad: string[] = [];
    for (const [p, want] of Object.entries<any>(ref[style])) {
      const x = PurePath.of(style, p);
      const got = {
        str: x.toString(), posix: x.asPosix(), drive: x.drive, root: x.root, anchor: x.anchor, parts: x.parts, name: x.name, stem: x.stem,
        suffix: x.suffix, suffixes: x.suffixes, parent: x.parent.toString(), parents: x.parents.map(String), abs: x.isAbsolute(), reserved: x.isReserved(),
        uri: attempt(() => x.asUri()),
      };
      for (const k of Object.keys(want)) if (JSON.stringify((got as any)[k]) !== JSON.stringify(want[k])) bad.push(`${style} ${JSON.stringify(p)} .${k} : attendu ${JSON.stringify(want[k])}, obtenu ${JSON.stringify((got as any)[k])}`);
    }
    assert.deepEqual(bad, [], bad.slice(0, 15).join("\n"));
  });

  test(`opérations (${style}) identiques à CPython`, () => {
    const bad: string[] = [];
    for (const o of ref.ops.filter((x: any) => x.style === style)) {
      const [a, b, c] = o.args;
      let got: unknown;
      switch (o.op) {
        case "with_name": got = attempt(() => PurePath.of(style, a).withName(b).toString()); break;
        case "with_stem": got = attempt(() => PurePath.of(style, a).withStem(b).toString()); break;
        case "with_suffix": got = attempt(() => PurePath.of(style, a).withSuffix(b).toString()); break;
        case "joinpath": got = attempt(() => PurePath.of(style, a).joinpath(...o.args.slice(1)).toString()); break;
        case "ctor": got = attempt(() => PurePath.of(style, ...o.args).toString()); break;
        case "relative_to": got = attempt(() => PurePath.of(style, a).relativeTo(PurePath.of(style, b), c).toString()); break;
        case "is_relative_to": got = PurePath.of(style, a).isRelativeTo(PurePath.of(style, b)); break;
        case "eq": got = PurePath.of(style, a).equals(PurePath.of(style, b)); break;
        case "match": got = attempt(() => PurePath.of(style, a).match(b)); break;
        case "normpath": got = normpath(style, a); break;
        case "splitext": got = splitext(style, a); break;
        case "split": got = splitPath(style, a); break;
        case "commonpath": got = attempt(() => commonpath(style, o.args)); break;
        case "relpath": got = attempt(() => relpath(style, a, b, style === "posix" ? "/" : "C:\\")); break;
        default: assert.fail(`opération inconnue ${o.op}`);
      }
      if (JSON.stringify(got) !== JSON.stringify(o.res)) bad.push(`${style} ${o.op}(${JSON.stringify(o.args)}) : attendu ${JSON.stringify(o.res)}, obtenu ${JSON.stringify(got)}`);
    }
    assert.deepEqual(bad, [], `${bad.length} écarts\n` + bad.slice(0, 25).join("\n"));
  });
}

test("full_match (Python 3.13) : ** = zéro ou plusieurs éléments", () => {
  const p = (s: string) => PurePath.of("posix", s);
  assert.equal(p("a/b/c.py").fullMatch("**/*.py"), true);
  assert.equal(p("c.py").fullMatch("**/*.py"), true);
  assert.equal(p("a/b/c.py").fullMatch("*.py"), false);
  assert.equal(p("/a/b/c.py").fullMatch("/a/**"), true);
  assert.equal(p("/a/b/c.py").fullMatch("a/**"), false);
  assert.equal(p("a/b/c.py").fullMatch("a/*/c.py"), true);
  assert.equal(PurePath.of("windows", "C:\\a\\B.PY").fullMatch("c:\\**\\*.py"), true);
});

test("abspath et détection du style", () => {
  assert.equal(abspath("posix", "../x/./y", "/home/ana"), "/home/x/y");
  assert.equal(abspath("posix", "/etc//hosts", "/home"), "/etc/hosts");
  assert.equal(abspath("windows", "..\\x", "C:\\Users\\ana"), "C:\\Users\\x");
  assert.equal(detectStyle("C:\\a"), "windows"); assert.equal(detectStyle("\\\\s\\h"), "windows");
  assert.equal(detectStyle("a\\b"), "windows"); assert.equal(detectStyle("a/b"), "posix"); assert.equal(detectStyle("a/b\\c"), "posix");
});
