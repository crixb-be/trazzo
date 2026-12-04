/**
 * android/ is generated in CI (`npx cap add android`) and never committed, so the
 * permissions and the version have to be applied to the fresh project there.
 */
export const ANDROID_PERMISSIONS = [
  "android.permission.INTERNET",
  // The WebView asks Capacitor for the microphone; without these the Bitácora
  // dictation (getUserMedia) is denied before the user is ever prompted.
  "android.permission.RECORD_AUDIO",
  "android.permission.MODIFY_AUDIO_SETTINGS",
];

export function configureAndroidManifest(manifest) {
  const newline = manifest.includes("\r\n") ? "\r\n" : "\n";
  const missing = ANDROID_PERMISSIONS.filter(
    (name) =>
      !new RegExp('<uses-permission\\s+android:name="' + name.replace(/\./g, "\\.") + '"').test(
        manifest,
      ),
  );
  if (!missing.length) return manifest;
  const closing = /<\/manifest>\s*$/;
  if (!closing.test(manifest)) throw new Error("AndroidManifest.xml no contiene </manifest>.");
  const lines = missing.map((name) => '    <uses-permission android:name="' + name + '" />');
  return manifest.replace(closing, () => lines.join(newline) + newline + "</manifest>" + newline);
}

export function androidVersionCode(version, override) {
  if (override !== undefined && override !== "") {
    const code = Number(override);
    if (!Number.isSafeInteger(code) || code < 1)
      throw new Error("versionCode inválido: " + override);
    return code;
  }
  // 1.1.0 -> 10100: grows with every release without a counter to keep in sync.
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!match) throw new Error("Versión inválida en package.json: " + version);
  const [, major, minor, patch] = match.map(Number);
  return major * 10_000 + minor * 100 + patch;
}

export function configureAndroidGradle(gradle, version, versionCode) {
  if (!/\bversionCode\s+\d+/.test(gradle) || !/\bversionName\s+"[^"]*"/.test(gradle))
    throw new Error("build.gradle no define versionCode y versionName.");
  return gradle
    .replace(/(\bversionCode\s+)\d+/, (_, setting) => setting + versionCode)
    .replace(/(\bversionName\s+)"[^"]*"/, (_, setting) => setting + '"' + version + '"');
}
