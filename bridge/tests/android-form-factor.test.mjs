import test from "node:test";
import assert from "node:assert/strict";
import { adaptManifest, adaptGradle } from "../android-form-factor.mjs";

const base = `<manifest>
    <application android:label="x">
        <activity><intent-filter><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity>
    </application>
</manifest>`;

test("chaque catégorie déclare son appareil, sans doublon", () => {
  for (const [factor, marker] of [["wear", "type.watch"], ["tv", "LEANBACK_LAUNCHER"], ["car", "type.automotive"], ["xr", "HOME_SPACE"]]) {
    const once = adaptManifest(base, factor);
    assert.ok(once.includes(marker), factor);
    assert.equal(adaptManifest(once, factor), once, factor);
  }
  assert.equal(adaptManifest(base, "phone"), base);
  assert.equal(adaptGradle("minSdk = flutter.minSdkVersion", "wear"), "minSdk = 30");
});
