#!/usr/bin/env python3
"""Génère studio/tests/fixtures/numlib-reference.json : résultats de NumPy (version notée dans le fichier) pour chaque commande numLib.
Usage : python3 scripts/gen-numlib-reference.py   (nécessite numpy)"""
import json, os, warnings
import numpy as np
warnings.filterwarnings("ignore")
def A(s):
    try: return np.array(json.loads(s), dtype=float)
    except Exception: return s
cases = []
def conv(x):
    if isinstance(x, (bool, np.bool_)): return "true" if x else "false"
    a = np.asarray(x)
    if a.dtype == bool: a = a.astype(float)
    return a.astype(float).tolist()
def C(cmd, args, fn, outs=1, bool_scalar=False):
    r = fn(*[A(a) for a in args])
    cases.append({"cmd": cmd, "args": args, "outs": outs, "expected": ([conv(v) for v in r] if outs > 1 else conv(r))})

M23 = "[[1,2,3],[4,5,6]]"; M32 = "[[1,2],[3,4],[5,6]]"; V = "[3,1,4,1,5,9,2,6]"; SQ = "[[4,7],[2,6]]"; SQ3 = "[[2,-1,0],[-1,2,-1],[0,-1,2]]"
T3 = "[[[1,2],[3,4]],[[5,6],[7,8]]]"; NAN = "[1,NaN,3,4]"
# création
for cmd, args, fn in [
 ("zeros", ["2,3"], lambda s: np.zeros((2, 3))), ("ones", ["4"], lambda s: np.ones(4)), ("full", ["2,2", "7"], lambda s, v: np.full((2, 2), 7.0)),
 ("eye", ["3"], lambda n: np.eye(3)), ("eye", ["2", "3", "k=1"], lambda *a: np.eye(2, 3, 1)),
 ("arange", ["5"], lambda n: np.arange(5.0)), ("arange", ["2", "10", "3"], lambda *a: np.arange(2.0, 10.0, 3.0)), ("arange", ["1", "0", "-0.25"], lambda *a: np.arange(1.0, 0.0, -0.25)),
 ("linspace", ["0", "1", "5"], lambda *a: np.linspace(0, 1, 5)), ("linspace", ["0", "10"], lambda *a: np.linspace(0, 10)), ("linspace", ["0", "1", "4", "endpoint=false"], lambda *a: np.linspace(0, 1, 4, endpoint=False)),
 ("logspace", ["0", "3", "4"], lambda *a: np.logspace(0, 3, 4)),
]: cases.append({"cmd": cmd, "args": args, "outs": 1, "expected": conv(fn(*[A(x) for x in args]))})
C("diag", ["[1,2,3]"], lambda a: np.diag(a)); C("diag", ["[1,2]", "k=-1"], lambda a, k: np.diag(a, -1)); C("diag", [M23, "k=1"], lambda a, k: np.diag(a, 1))
C("tril", [SQ3], lambda a: np.tril(a)); C("triu", [SQ3, "k=1"], lambda a, k: np.triu(a, 1))
C("zeros_like", [M23], lambda a: np.zeros_like(a)); C("ones_like", [M23], lambda a: np.ones_like(a))
# forme
C("shape", [T3], lambda a: np.array(a.shape, dtype=float)); C("ndim", [T3], lambda a: a.ndim); C("size", [T3], lambda a: a.size)
C("reshape", [M23, "3,2"], lambda a, s: a.reshape(3, 2)); C("reshape", [M23, "-1"], lambda a, s: a.reshape(-1)); C("reshape", [V, "2,-1"], lambda a, s: a.reshape(2, -1)); C("reshape", [V, "2,2,2"], lambda a, s: a.reshape(2, 2, 2))
C("ravel", [T3], lambda a: a.ravel()); C("transpose", [M23], lambda a: a.T); C("transpose", [T3], lambda a: a.T); C("transpose", [T3, "1,0,2"], lambda a, p: a.transpose(1, 0, 2))
C("swapaxes", [T3, "0", "2"], lambda a, x, y: np.swapaxes(a, 0, 2)); C("expand_dims", [V, "0"], lambda a, x: np.expand_dims(a, 0)); C("expand_dims", [V, "-1"], lambda a, x: np.expand_dims(a, -1))
C("squeeze", ["[[[1,2,3]]]"], lambda a: np.squeeze(a)); C("squeeze", ["[[[1,2,3]]]", "axis=0"], lambda a, x: np.squeeze(a, 0))
C("concatenate", [M23, "[[7,8,9]]"], lambda a, b: np.concatenate([a, b])); C("concatenate", [M23, "[[7],[8]]", "axis=1"], lambda a, b, x: np.concatenate([a, b], 1)); C("concatenate", [M23, M23, "axis=none"], lambda a, b, x: np.concatenate([a, b], None))
C("concatenate", [T3, T3, "axis=-1"], lambda a, b, x: np.concatenate([a, b], -1)); C("stack", ["[1,2]", "[3,4]"], lambda a, b: np.stack([a, b])); C("stack", ["[1,2]", "[3,4]", "axis=1"], lambda a, b, x: np.stack([a, b], 1))
C("vstack", ["[1,2]", "[3,4]"], lambda a, b: np.vstack([a, b])); C("hstack", ["[1,2]", "[3]"], lambda a, b: np.hstack([a, b])); C("hstack", [M32, "[[9],[8],[7]]"], lambda a, b: np.hstack([a, b]))
C("flip", [M23], lambda a: np.flip(a)); C("flip", [M23, "axis=1"], lambda a, x: np.flip(a, 1)); C("roll", [V, "3"], lambda a, s: np.roll(a, 3)); C("roll", [V, "-2"], lambda a, s: np.roll(a, -2)); C("roll", [M23, "1", "axis=1"], lambda a, s, x: np.roll(a, 1, 1)); C("roll", [M23, "1"], lambda a, s: np.roll(a, 1))
C("repeat", ["[1,2,3]", "2"], lambda a, n: np.repeat(a, 2)); C("repeat", [M23, "2", "axis=0"], lambda a, n, x: np.repeat(a, 2, 0)); C("repeat", ["[1,2,3]", "[1,0,2]"], lambda a, n: np.repeat(a, [1, 0, 2]))
C("tile", ["[1,2]", "3"], lambda a, n: np.tile(a, 3)); C("tile", ["[[1,2],[3,4]]", "2,2"], lambda a, n: np.tile(a, (2, 2))); C("tile", ["[1,2]", "2,3"], lambda a, n: np.tile(a, (2, 3)))
C("delete", [V, "[0,-1]"], lambda a, i: np.delete(a, [0, -1])); C("delete", [M23, "1", "axis=1"], lambda a, i, x: np.delete(a, 1, 1))
# indexation
C("item", [M23, "1", "-1"], lambda a, i, j: a[1, -1]); C("slice", [M23, "::-1, 0:2"], lambda a, s: a[::-1, 0:2]); C("slice", [V, "1:7:2"], lambda a, s: a[1:7:2]); C("slice", [V, "::-3"], lambda a, s: a[::-3])
C("slice", [V, "-3:"], lambda a, s: a[-3:]); C("slice", [T3, "..., 0"], lambda a, s: a[..., 0]); C("slice", [T3, "1"], lambda a, s: a[1]); C("slice", [M23, "newaxis, :, 1"], lambda a, s: a[None, :, 1]); C("slice", [V, "6:2:-2"], lambda a, s: a[6:2:-2]); C("slice", [V, "100:"], lambda a, s: a[100:])
C("take", [V, "[0,2,-1]"], lambda a, i: np.take(a, [0, 2, -1])); C("take", [M23, "[2,0]", "axis=1"], lambda a, i, x: np.take(a, [2, 0], 1)); C("take", [M23, "[5,0]"], lambda a, i: np.take(a, [5, 0]))
C("mask", [V, "[1,0,1,0,0,1,0,0]"], lambda a, m: a[m.astype(bool)]); C("mask", [M23, "[0,1]"], lambda a, m: a[m.astype(bool)]); C("mask", [M23, "[[1,0,1],[0,1,0]]"], lambda a, m: a[m.astype(bool)])
C("where", ["[1,0,1]", "[10,20,30]", "[-1,-2,-3]"], lambda c, x, y: np.where(c.astype(bool), x, y)); C("where", ["[[1],[0]]", "[1,2,3]", "0"], lambda c, x, y: np.where(c.astype(bool), x, 0.0))
C("argwhere", ["[[0,1],[2,0]]"], lambda a: np.argwhere(a)); C("argwhere", ["[0,3,0,4]"], lambda a: np.argwhere(a))
# terme à terme
U_IN = {"abs": "[-2.5,0,3]", "sqrt": "[0,2,9.5]", "cbrt": "[-8,27,2]", "square": "[-3,0.5]", "exp": "[0,1,-2,10]", "expm1": "[0,1e-5,1]", "log": "[1,2.718281828459045,10]", "log2": "[1,8,10]", "log10": "[1,1000,2]", "log1p": "[0,1e-5,3]",
  "sin": "[0,1,3.14159,-2]", "cos": "[0,1,3.14159,-2]", "tan": "[0,0.5,1]", "arcsin": "[-1,0,0.5]", "arccos": "[-1,0,0.5]", "arctan": "[-5,0,1]", "sinh": "[-1,0,2]", "cosh": "[-1,0,2]", "tanh": "[-1,0,2]",
  "floor": "[-1.5,2.5,3]", "ceil": "[-1.5,2.5,3]", "trunc": "[-1.5,2.5,3.9]", "sign": "[-3,0,4]", "negative": "[1,-2,0]", "reciprocal": "[2,-4,0.5]", "radians": "[0,90,180]", "degrees": "[0,1.5707963267948966,3.141592653589793]",
  "isnan": NAN, "isinf": "[1,Infinity,-Infinity]", "isfinite": "[1,NaN,Infinity]", "logical_not": "[0,1,2]"}
for name, lit in U_IN.items():
    if "NaN" in lit or "Infinity" in lit: continue
    C(name, [lit], getattr(np, name))
cases.append({"cmd": "isnan", "args": ["[1,nan,3,4]"], "outs": 1, "expected": [0, 1, 0, 0]}); cases.append({"cmd": "isinf", "args": ["[1,inf,-inf]"], "outs": 1, "expected": [0, 1, 1]}); cases.append({"cmd": "isfinite", "args": ["[1,nan,inf]"], "outs": 1, "expected": [1, 0, 0]})
C("round", ["[0.5,1.5,2.5,-0.5,-1.5,2.675]"], lambda a: np.round(a)); C("round", ["[1.234,5.678,2.675,-1.005]", "2"], lambda a, d: np.round(a, 2)); C("round", ["[1234.5,1250,1350]", "decimals=-2"], lambda a, d: np.round(a, -2))
C("clip", [V, "2", "5"], lambda a, lo, hi: np.clip(a, 2, 5)); C("clip", [V, "none", "4"], lambda a, lo, hi: np.minimum(a, 4)); C("clip", [V, "[1,1,1,1,6,6,6,6]", "[2,2,2,2,8,8,8,8]"], lambda a, lo, hi: np.clip(a, lo, hi))
cases.append({"cmd": "nan_to_num", "args": ["[1,nan,inf,-inf]", "0", "posinf=99", "neginf=-99"], "outs": 1, "expected": [1, 0, 99, -99]}); cases.append({"cmd": "nan_to_num", "args": ["[1,nan]", "7"], "outs": 1, "expected": [1, 7]})
BIN = ["add", "subtract", "multiply", "divide", "floor_divide", "mod", "power", "maximum", "minimum", "arctan2", "hypot", "equal", "not_equal", "greater", "greater_equal", "less", "less_equal", "logical_and", "logical_or", "logical_xor"]
for n in BIN:
    f = getattr(np, n)
    C(n, ["[[1,-2,3],[4,0,-6]]", "[2,2,-3]"], lambda a, b, f=f: f(a, b)); C(n, ["[7,-7,5.5]", "[[2],[-2]]"], lambda a, b, f=f: f(a, b)); C(n, ["[1,2,3]", "2"], lambda a, b, f=f: f(a, b))
C("gcd", ["[12,18,0,-7]", "[8,27,5,21]"], lambda a, b: np.gcd(a.astype(int), b.astype(int)).astype(float)); C("lcm", ["[4,6,0]", "[6,8,5]"], lambda a, b: np.lcm(a.astype(int), b.astype(int)).astype(float))
cases.append({"cmd": "divide", "args": ["[1,-1,0]", "0"], "outs": 1, "expected": [float("inf"), float("-inf"), float("nan")]})
C("isclose", ["[1,1.00001,2]", "[1,1.1,2.0000000001]"], lambda a, b: np.isclose(a, b)); C("allclose", ["[1,2]", "[1,2.000001]"], lambda a, b: np.allclose(a, b)); C("array_equal", [M23, M23], lambda a, b: np.array_equal(a, b)); C("array_equal", [M23, M32], lambda a, b: np.array_equal(a, b))
# réductions
RED = ["sum", "prod", "mean", "median", "std", "var", "min", "max", "ptp", "argmin", "argmax", "count_nonzero"]
for n in RED:
    f = getattr(np, n)
    C(n, [M23], lambda a, f=f: f(a)); C(n, [M23, "axis=0"], lambda a, x, f=f: f(a, axis=0)); C(n, [M23, "axis=-1"], lambda a, x, f=f: f(a, axis=-1)); C(n, [T3, "axis=1"], lambda a, x, f=f: f(a, axis=1)); C(n, [V], lambda a, f=f: f(a))
C("std", [V, "ddof=1"], lambda a, d: np.std(a, ddof=1)); C("var", [M23, "axis=1", "ddof=1"], lambda a, x, d: np.var(a, axis=1, ddof=1))
C("any", ["[0,0,1]"], lambda a: np.any(a)); C("all", ["[0,0,1]"], lambda a: np.all(a)); C("all", ["[1,2,3]"], lambda a: np.all(a)); C("any", ["[[0,0],[1,0]]", "axis=0"], lambda a, x: np.any(a, axis=0)); C("all", ["[[1,0],[1,1]]", "axis=1"], lambda a, x: np.all(a, axis=1))
for n in ["nansum", "nanmean", "nanmin", "nanmax"]: cases.append({"cmd": n, "args": ["[1,nan,3,4]"], "outs": 1, "expected": conv(getattr(np, n)(np.array([1, np.nan, 3, 4])))})
C("percentile", [V, "30"], lambda a, q: np.percentile(a, 30)); C("percentile", [M23, "75", "axis=0"], lambda a, q, x: np.percentile(a, 75, axis=0)); C("quantile", [V, "0.9"], lambda a, q: np.quantile(a, 0.9)); C("quantile", [M23, "0.5", "axis=1"], lambda a, q, x: np.quantile(a, 0.5, axis=1))
C("average", [V, "[1,2,3,4,5,6,7,8]"], lambda a, w: np.average(a, weights=w)); C("average", [M23, "[1,3]", "axis=0"], lambda a, w, x: np.average(a, axis=0, weights=w)); C("average", [M23, "[3,1,0]", "axis=1"], lambda a, w, x: np.average(a, axis=1, weights=w)); C("average", [M23], lambda a: np.average(a))
C("cumsum", [M23], lambda a: np.cumsum(a)); C("cumsum", [M23, "axis=1"], lambda a, x: np.cumsum(a, axis=1)); C("cumprod", [M23, "axis=0"], lambda a, x: np.cumprod(a, axis=0)); C("cumprod", [V], lambda a: np.cumprod(a))
C("diff", [V], lambda a: np.diff(a)); C("diff", [V, "2"], lambda a, n: np.diff(a, 2)); C("diff", [M23, "axis=0"], lambda a, x: np.diff(a, axis=0)); C("diff", [M23], lambda a: np.diff(a))
C("cov", ["[[1,2,3,4],[2,4,5,9]]"], lambda a: np.cov(a)); C("cov", ["[1,2,3,4]", "[2,4,5,9]"], lambda a, b: np.cov(a, b)); C("cov", ["[1,2,3,4]"], lambda a: np.cov(a)); C("cov", ["[[1,2,3,4],[2,4,5,9]]", "ddof=0"], lambda a, d: np.cov(a, ddof=0))
C("corrcoef", ["[[1,2,3,4],[2,4,5,9],[9,7,3,1]]"], lambda a: np.corrcoef(a)); C("corrcoef", ["[1,2,3,4]", "[2,4,5,9]"], lambda a, b: np.corrcoef(a, b))
# tri, ensembles
C("sort", [V], lambda a: np.sort(a)); C("sort", [M23.replace("1,2,3", "3,1,2")], lambda a: np.sort(a)); C("sort", ["[[3,1,2],[9,8,7]]", "axis=0"], lambda a, x: np.sort(a, axis=0)); C("sort", ["[[3,1,2],[9,8,7]]", "axis=none"], lambda a, x: np.sort(a, axis=None))
cases.append({"cmd": "sort", "args": ["[3,nan,1]"], "outs": 1, "expected": [1, 3, float("nan")]})
C("argsort", ["[3,1,2,1]"], lambda a: np.argsort(a, kind="stable")); C("argsort", ["[[3,1,2],[9,8,7]]", "axis=0"], lambda a, x: np.argsort(a, axis=0, kind="stable"))
C("unique", [V], lambda a: np.unique(a)); C("unique", [M23 + "", ], lambda a: np.unique(a)); C("unique_counts", [V], lambda a: np.unique(a, return_counts=True), outs=2)
C("searchsorted", ["[1,3,5,7]", "[0,3,4,8]"], lambda a, v: np.searchsorted(a, v)); C("searchsorted", ["[1,3,5,7]", "[0,3,4,8]", "side=right"], lambda a, v, s: np.searchsorted(a, v, side="right"))
C("isin", [V, "[1,9]"], lambda a, b: np.isin(a, b)); C("union1d", ["[3,1,2]", "[2,5]"], lambda a, b: np.union1d(a, b)); C("intersect1d", ["[3,1,2,2]", "[2,3,5]"], lambda a, b: np.intersect1d(a, b)); C("setdiff1d", ["[3,1,2,2]", "[2,5]"], lambda a, b: np.setdiff1d(a, b))
C("bincount", ["[0,1,1,3,3,3]"], lambda a: np.bincount(a.astype(int)).astype(float)); C("bincount", ["[1,1]", "minlength=4"], lambda a, m: np.bincount(a.astype(int), minlength=4).astype(float))
C("histogram", ["[1,2,1,2,3,4,4,5,9]", "4"], lambda a, b: tuple(np.histogram(a, 4)), outs=2); C("histogram", [V, "3", "0", "10"], lambda a, b, lo, hi: tuple(np.histogram(a, 3, (0, 10))), outs=2)
# algèbre linéaire
C("dot", ["[1,2,3]", "[4,5,6]"], lambda a, b: np.dot(a, b)); C("dot", [M23, M32], lambda a, b: np.dot(a, b)); C("dot", [M23, "[1,0,2]"], lambda a, b: np.dot(a, b)); C("dot", [T3, "[[1,0],[0,1]]"], lambda a, b: np.dot(a, b)); C("dot", ["3", "[1,2]"], lambda a, b: np.dot(a, b))
C("matmul", [M23, M32], lambda a, b: np.matmul(a, b)); C("matmul", [T3, "[[1,2],[3,4]]"], lambda a, b: np.matmul(a, b)); C("matmul", ["[1,2]", SQ], lambda a, b: np.matmul(a, b)); C("matmul", [SQ, "[1,2]"], lambda a, b: np.matmul(a, b)); C("matmul", ["[1,2,3]", "[1,2,3]"], lambda a, b: np.matmul(a, b))
C("inner", [M23, M23], lambda a, b: np.inner(a, b)); C("outer", ["[1,2,3]", "[4,5]"], lambda a, b: np.outer(a, b)); C("cross", ["[1,2,3]", "[4,5,6]"], lambda a, b: np.cross(a, b)); C("cross", ["[[1,0,0],[0,1,0]]", "[0,0,1]"], lambda a, b: np.cross(a, b))
C("kron", ["[[1,2],[3,4]]", "[[0,1],[1,0]]"], lambda a, b: np.kron(a, b)); C("kron", ["[1,2]", "[1,10]"], lambda a, b: np.kron(a, b)); C("trace", [SQ3], lambda a: np.trace(a)); C("trace", [M23, "k=1"], lambda a, k: np.trace(a, 1))
C("det", [SQ], lambda a: np.linalg.det(a)); C("det", [SQ3], lambda a: np.linalg.det(a)); C("det", ["[[0,1],[1,0]]"], lambda a: np.linalg.det(a)); C("inv", [SQ], lambda a: np.linalg.inv(a)); C("inv", [SQ3], lambda a: np.linalg.inv(a))
C("solve", [SQ3, "[1,0,1]"], lambda a, b: np.linalg.solve(a, b)); C("solve", [SQ, "[[1,2],[3,4]]"], lambda a, b: np.linalg.solve(a, b))
C("matrix_power", [SQ, "5"], lambda a, n: np.linalg.matrix_power(a, 5)); C("matrix_power", [SQ, "-2"], lambda a, n: np.linalg.matrix_power(a, -2)); C("matrix_power", [SQ, "0"], lambda a, n: np.linalg.matrix_power(a, 0))
C("matrix_rank", ["[[1,2],[2,4]]"], lambda a: np.linalg.matrix_rank(a)); C("matrix_rank", [M23], lambda a: np.linalg.matrix_rank(a)); C("matrix_rank", ["[[1,2,3],[4,5,6],[7,8,9]]"], lambda a: np.linalg.matrix_rank(a))
C("norm", ["[3,4]"], lambda a: np.linalg.norm(a)); C("norm", ["[3,-4,1]", "ord=1"], lambda a, o: np.linalg.norm(a, 1)); C("norm", ["[3,-4,1]", "ord=inf"], lambda a, o: np.linalg.norm(a, np.inf)); C("norm", ["[3,-4,1]", "ord=-inf"], lambda a, o: np.linalg.norm(a, -np.inf)); C("norm", ["[3,-4,1]", "ord=3"], lambda a, o: np.linalg.norm(a, 3)); C("norm", ["[3,0,1]", "ord=0"], lambda a, o: np.linalg.norm(a, 0))
for o in ["fro", "nuc", "1", "-1", "2", "-2", "inf", "-inf"]: C("norm", [SQ3, f"ord={o}"], lambda a, x, o=o: np.linalg.norm(a, {"fro": "fro", "nuc": "nuc", "inf": np.inf, "-inf": -np.inf}.get(o, None) if o in ("fro", "nuc", "inf", "-inf") else float(o)))
C("norm", [M23], lambda a: np.linalg.norm(a)); C("norm", [M23, "axis=1"], lambda a, x: np.linalg.norm(a, axis=1)); C("norm", [M23, "axis=0", "ord=1"], lambda a, x, o: np.linalg.norm(a, 1, axis=0))
C("cholesky", [SQ3], lambda a: np.linalg.cholesky(a)); C("cholesky", ["[[4,2],[2,3]]"], lambda a: np.linalg.cholesky(a))
C("qr", ["[[1,2],[3,4],[5,6]]"], lambda a: tuple(np.linalg.qr(a)), outs=2); C("qr", ["[[2,-1,0],[-1,2,-1],[0,-1,2]]"], lambda a: tuple(np.linalg.qr(a)), outs=2); C("qr", [M23], lambda a: tuple(np.linalg.qr(a)), outs=2)
C("pinv", [M23], lambda a: np.linalg.pinv(a)); C("pinv", ["[[1,2],[2,4]]"], lambda a: np.linalg.pinv(a)); C("lstsq", ["[[1,1],[1,2],[1,3],[1,4]]", "[6,5,7,10]"], lambda a, b: np.linalg.lstsq(a, b, rcond=None)[0]); C("lstsq", [M32, "[[1,0],[0,1],[1,1]]"], lambda a, b: np.linalg.lstsq(a, b, rcond=None)[0])
# polynômes, analyse
C("polyfit", ["[0,1,2,3,4]", "[1,3,7,13,21]", "2"], lambda x, y, d: np.polyfit(x, y, 2)); C("polyfit", ["[1,2,3,4]", "[2,4.1,5.9,8.2]", "1"], lambda x, y, d: np.polyfit(x, y, 1)); C("polyfit", ["[10,20,30,40,50]", "[1,4,9,16,25]", "2"], lambda x, y, d: np.polyfit(x, y, 2))
C("polyval", ["[2,-1,3]", "[0,1,2,-1]"], lambda p, x: np.polyval(p, x)); C("interp", ["[0,1.5,2.5,5,-1]", "[0,1,2,3]", "[10,20,15,30]"], lambda x, xp, fp: np.interp(x, xp, fp))
C("trapezoid", ["[1,2,3,4]"], lambda y: np.trapezoid(y)); C("trapezoid", ["[1,4,9,16]", "[0,1,2,4]"], lambda y, x: np.trapezoid(y, x)); C("trapezoid", ["[1,2,3]", "dx=0.5"], lambda y, d: np.trapezoid(y, dx=0.5)); C("trapezoid", [M23], lambda y: np.trapezoid(y))
C("gradient", ["[1,4,9,16,25]"], lambda f: np.gradient(f)); C("gradient", ["[1,4,9,16,25]", "0.5"], lambda f, h: np.gradient(f, 0.5))
for mode in ["full", "same", "valid"]:
    C("convolve", ["[1,2,3,4,5]", "[1,0,-1]", f"mode={mode}"], lambda a, v, m, mode=mode: np.convolve(a, v, mode)); C("convolve", ["[1,2,3]", "[0,1,0.5,2]", f"mode={mode}"], lambda a, v, m, mode=mode: np.convolve(a, v, mode))
out = os.path.join(os.path.dirname(__file__), "..", "studio", "tests", "fixtures", "numlib-reference.json")
import math
def enc(x):
    if isinstance(x, float):
        return "nan" if math.isnan(x) else "inf" if x == math.inf else "-inf" if x == -math.inf else x
    if isinstance(x, list): return [enc(v) for v in x]
    return x
for c in cases: c["expected"] = enc(c["expected"])
json.dump({"numpy": np.__version__, "cases": cases}, open(out, "w"), allow_nan=False)
print(len(cases), "cas écrits avec NumPy", np.__version__)
