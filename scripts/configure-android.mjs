import { existsSync, readFileSync, writeFileSync } from "node:fs";
import {
  androidVersionCode,
  configureAndroidGradle,
  configureAndroidManifest,
} from "./android-config.mjs";

const android = new URL("../android/", import.meta.url);

try {
  if (!existsSync(android))
    throw new Error("No existe android/. Ejecuta npx cap add android y npx cap sync android.");
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const manifestFile = new URL("app/src/main/AndroidManifest.xml", android);
  const gradleFile = new URL("app/build.gradle", android);
  const code = androidVersionCode(version, process.env.ANDROID_VERSION_CODE);
  writeFileSync(manifestFile, configureAndroidManifest(readFileSync(manifestFile, "utf8")));
  writeFileSync(
    gradleFile,
    configureAndroidGradle(readFileSync(gradleFile, "utf8"), version, code),
  );
  console.log("Permisos de Android y versión " + version + " (" + code + ") configurados.");
} catch (error) {
  console.error("No se pudo configurar Android.", error.message);
  process.exitCode = 1;
}
