import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { configureInfoPlist, configureXcodeProject } from "./ios-config.mjs";

const ios = new URL("../ios/", import.meta.url);

try {
  if (!existsSync(ios))
    throw new Error("No existe ios/. Ejecuta npx cap add ios y npx cap sync ios.");
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const plistFile = new URL("App/App/Info.plist", ios);
  const projectFile = new URL("App/App.xcodeproj/project.pbxproj", ios);
  const plist = configureInfoPlist(readFileSync(plistFile, "utf8"));
  const project = configureXcodeProject(
    readFileSync(projectFile, "utf8"),
    version,
    process.env.IOS_BUILD_NUMBER || "2",
  );
  writeFileSync(plistFile, plist);
  writeFileSync(projectFile, project);
  console.log("Permisos de iOS y versión " + version + " configurados.");
} catch (error) {
  console.error("No se pudo configurar iOS.", error.message);
  process.exitCode = 1;
}
