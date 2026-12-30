import test from "node:test";
import assert from "node:assert/strict";
import {
  EMPTY_USAGE, FREE_DAILY_LIMIT_MS, FREE_WINDOW_MS, MAX_STEP_MS, formatRetryTime, isLimitReached, limitMessage, parseUsage,
  recordTick, remainingMs, unlockAt,
} from "../src/free-usage.ts";

const T0 = new Date(2026, 11, 6, 8, 0, 0).getTime();

function work(ms: number, start = T0, active = true) {
  let s = { ...EMPTY_USAGE }; let now = start;
  for (let i = 0; i < ms / 15_000; i++) { s = recordTick(s, now, active); now += 15_000; }
  return { s, now };
}

test("le temps actif s'accumule et bloque à 2 h", () => {
  const { s, now } = work(FREE_DAILY_LIMIT_MS - 60_000);
  assert.equal(isLimitReached(s, now), false);
  assert.ok(remainingMs(s, now) > 0 && remainingMs(s, now) <= 90_000);
  const done = work(FREE_DAILY_LIMIT_MS + 60_000);
  assert.equal(isLimitReached(done.s, done.now), true);
  assert.equal(done.s.usedMs, FREE_DAILY_LIMIT_MS);
});

test("l'inactivité n'est pas comptée", () => {
  const { s } = work(60 * 60_000, T0, false);
  assert.equal(s.usedMs, 0);
});

test("une longue absence (veille) n'est comptée que pour un pas maximal", () => {
  let s = recordTick(EMPTY_USAGE, T0, true);
  const before = s.usedMs;
  s = recordTick(s, T0 + 3 * 60 * 60_000, true);
  assert.ok(s.usedMs - before <= MAX_STEP_MS);
});

test("deux onglets ne comptent pas deux fois le même temps", () => {
  let s = recordTick(EMPTY_USAGE, T0, true);
  s = recordTick(s, T0 + 15_000, true);
  const again = recordTick(s, T0 + 15_000, true); // second onglet au même instant
  assert.ok(again.usedMs - s.usedMs <= MAX_STEP_MS / 2);
});

test("le quota se renouvelle à la fin de la fenêtre de 24 h", () => {
  const done = work(FREE_DAILY_LIMIT_MS + 60_000);
  const unlock = unlockAt(done.s);
  assert.equal(unlock, T0 + FREE_WINDOW_MS);
  assert.equal(isLimitReached(done.s, unlock - 1), true);
  assert.equal(isLimitReached(done.s, unlock), false);
  const fresh = recordTick(done.s, unlock + 1000, true);
  assert.ok(fresh.usedMs < 60_000);
  assert.equal(fresh.windowStart, unlock + 1000);
});

test("message : demain à l'heure de déblocage", () => {
  const done = work(FREE_DAILY_LIMIT_MS + 60_000);
  const msg = limitMessage(unlockAt(done.s), done.now);
  assert.match(msg, /Vous avez atteint votre limite d’offre Free/);
  assert.match(msg, /mettre à niveau ou réessayez demain à \d{2}[:h]\d{2}/);
  assert.match(formatRetryTime(T0 + 3_600_000, T0), /^aujourd’hui à/);
});

test("données locales corrompues ou falsifiées sont neutralisées", () => {
  assert.deepEqual(parseUsage("pas du json"), EMPTY_USAGE);
  assert.deepEqual(parseUsage(JSON.stringify({ windowStart: -5, usedMs: "x", lastTick: null })), EMPTY_USAGE);
  assert.equal(parseUsage(JSON.stringify({ windowStart: T0, usedMs: 9e15, lastTick: T0 })).usedMs, FREE_DAILY_LIMIT_MS);
});
