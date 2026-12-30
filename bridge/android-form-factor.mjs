// Adapte le projet Android généré à la catégorie « Application mobile » (Wear OS, TV, Car, XR).
// Fonctions pures et idempotentes : relancer une compilation ne duplique rien.

const feature = (xml, name, required) => xml.includes(`android:name="${name}"`) ? xml
  : xml.replace(/<application\b/, `<uses-feature android:name="${name}" android:required="${required}"/>\n    <application`);

const inApplication = (xml, name, element) => xml.includes(`android:name="${name}"`) ? xml
  : xml.replace(/<\/application>/, `    ${element}\n    </application>`);

export function adaptManifest(xml, factor) {
  if (factor === "wear") {
    xml = feature(xml, "android.hardware.type.watch", true);
    xml = inApplication(xml, "com.google.android.wearable.standalone",
      '<meta-data android:name="com.google.android.wearable.standalone" android:value="true"/>');
  } else if (factor === "tv") {
    xml = feature(xml, "android.software.leanback", true);
    xml = feature(xml, "android.hardware.touchscreen", false);
    xml = feature(xml, "android.hardware.microphone", false);
    if (!xml.includes("android.intent.category.LEANBACK_LAUNCHER")) {
      xml = xml.replace(/<category android:name="android\.intent\.category\.LAUNCHER"\s*\/>/,
        m => `${m}\n                <category android:name="android.intent.category.LEANBACK_LAUNCHER"/>`);
    }
    if (!xml.includes("android:banner=")) xml = xml.replace(/<application\b/, '<application\n        android:banner="@drawable/tv_banner"');
  } else if (factor === "car") {
    // Android Automotive OS (système intégré au véhicule), pas Android Auto.
    xml = feature(xml, "android.hardware.type.automotive", true);
    xml = feature(xml, "android.hardware.touchscreen", false);
  } else if (factor === "xr") {
    // Application Flutter 2D dans le « Home Space » : publiable sur la piste mobile.
    xml = feature(xml, "android.software.xr.api.spatial", false);
    xml = inApplication(xml, "android.window.PROPERTY_XR_ACTIVITY_START_MODE",
      '<property android:name="android.window.PROPERTY_XR_ACTIVITY_START_MODE" android:value="XR_ACTIVITY_START_MODE_HOME_SPACE"/>');
  }
  return xml;
}

/** Wear OS 3 minimum (API 30). */
export function adaptGradle(gradle, factor) {
  if (factor !== "wear") return gradle;
  return gradle.replace(/(minSdk(?:Version)?)(\s*=\s*|\s+)flutter\.minSdkVersion/, "$1$2" + "30");
}

export const TV_BANNER = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
    <item android:width="320dp" android:height="180dp">
        <shape><solid android:color="#FFFFFF"/></shape>
    </item>
    <item android:width="96dp" android:height="96dp" android:gravity="center">
        <bitmap android:src="@mipmap/ic_launcher"/>
    </item>
</layer-list>
`;
