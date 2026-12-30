import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canBuildTarget, canUseStudioMode } from "./plan-access.ts";

describe("annual plan access matrix", () => {
  it("allows only Excel and website creation on Pro/Premium", () => {
    for (const plan of ["free", "starter"] as const) { assert.equal(canUseStudioMode(plan, "excel"), false); assert.equal(canUseStudioMode(plan, "website"), false); }
    for (const plan of ["pro", "premium"] as const) { assert.equal(canUseStudioMode(plan, "excel"), true); assert.equal(canUseStudioMode(plan, "website"), true); }
  });
  it("reserves client-server development for Pro and Premium", () => {
    for (const plan of ["free", "starter"] as const) assert.equal(canUseStudioMode(plan, "client-server"), false);
    for (const plan of ["pro", "premium"] as const) assert.equal(canUseStudioMode(plan, "client-server"), true);
  });
  it("keeps standalone and CLI available on every plan", () => {
    for (const plan of ["free", "starter", "pro", "premium"] as const) { assert.equal(canUseStudioMode(plan, "standalone"), true); assert.equal(canUseStudioMode(plan, "cli"), true); }
  });
  it("enforces mobile, web and desktop build entitlements", () => {
    assert.equal(canBuildTarget("free", "android-apk"), false);
    assert.equal(canBuildTarget("starter", "android-apk"), true);
    assert.equal(canBuildTarget("starter", "web"), false);
    assert.equal(canBuildTarget("pro", "web"), true);
    assert.equal(canBuildTarget("premium", "windows"), true);
  });
});
