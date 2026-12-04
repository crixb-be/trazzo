import { describe, expect, it } from "vitest";
import {
  androidVersionCode,
  configureAndroidGradle,
  configureAndroidManifest,
} from "../../../scripts/android-config.mjs";

const manifest = [
  '<?xml version="1.0" encoding="utf-8" ?>',
  '<manifest xmlns:android="http://schemas.android.com/apk/res/android">',
  "    <application />",
  "    <!-- Permissions -->",
  "",
  '    <uses-permission android:name="android.permission.INTERNET" />',
  "</manifest>",
  "",
].join("\n");

describe("configuración de Android", () => {
  it("agrega los permisos de micrófono una sola vez", () => {
    const updated = configureAndroidManifest(manifest);
    for (const name of ["RECORD_AUDIO", "MODIFY_AUDIO_SETTINGS", "INTERNET"]) {
      expect(updated.split('android:name="android.permission.' + name + '"')).toHaveLength(2);
    }
    expect(updated.trimEnd().endsWith("</manifest>")).toBe(true);
    expect(configureAndroidManifest(updated)).toBe(updated);
  });

  it("rechaza un manifiesto sin cierre", () => {
    expect(() => configureAndroidManifest("<manifest>")).toThrow();
  });

  it("deriva el versionCode de la versión o usa el valor indicado", () => {
    expect(androidVersionCode("1.1.0")).toBe(10100);
    expect(androidVersionCode("1.0.0")).toBeLessThan(androidVersionCode("1.1.0"));
    expect(androidVersionCode("1.1.0", "42")).toBe(42);
    expect(() => androidVersionCode("1.1.0", "0")).toThrow();
    expect(() => androidVersionCode("beta")).toThrow();
  });

  it("actualiza versionCode y versionName en build.gradle", () => {
    const gradle = 'defaultConfig {\n  versionCode 1\n  versionName "1.0"\n}\n';
    const updated = configureAndroidGradle(gradle, "1.1.0", 10100);
    expect(updated).toContain("versionCode 10100");
    expect(updated).toContain('versionName "1.1.0"');
    expect(() => configureAndroidGradle("defaultConfig {}", "1.1.0", 1)).toThrow();
  });
});
