const plistStrings = {
  NSMicrophoneUsageDescription: "TRAZZO usa el micrófono para dictar notas de obra en la Bitácora.",
  NSSpeechRecognitionUsageDescription: "TRAZZO convierte tu voz en texto para llenar la Bitácora.",
  NSCameraUsageDescription: "TRAZZO usa la cámara para tomar fotos de obra y de tu perfil.",
  NSPhotoLibraryUsageDescription:
    "TRAZZO accede a tus fotos para adjuntarlas a la Bitácora y a tu perfil.",
  NSPhotoLibraryAddUsageDescription: "TRAZZO guarda en tu galería las imágenes que exportas.",
  CFBundleShortVersionString: "$(MARKETING_VERSION)",
};

export function configureInfoPlist(plist) {
  const newline = plist.includes("\r\n") ? "\r\n" : "\n";
  const indent = plist.match(/^([ \t]*)<key>/m)?.[1] ?? "\t";
  const missing = [];
  let updated = plist;
  for (const [key, value] of Object.entries(plistStrings)) {
    const entry = new RegExp(
      "(<key>\\s*" + key + "\\s*</key>\\s*)<string\\s*(?:/>|>[\\s\\S]*?</string>)",
    );
    const string = "<string>" + value + "</string>";
    if (entry.test(updated)) {
      updated = updated.replace(entry, (_, label) => label + string);
    } else {
      missing.push(indent + "<key>" + key + "</key>", indent + string);
    }
  }
  if (!missing.length) return updated;
  const closing = /<\/dict>(?=\s*<\/plist>\s*$)/;
  if (!closing.test(updated)) throw new Error("Info.plist no contiene el diccionario raíz.");
  return updated.replace(closing, () => missing.join(newline) + newline + "</dict>");
}

export function configureXcodeProject(project, version, buildNumber) {
  return project
    .replace(/(\bMARKETING_VERSION\s*=\s*)[^;\r\n]+(?=;)/g, (_, setting) => setting + version)
    .replace(
      /(\bCURRENT_PROJECT_VERSION\s*=\s*)[^;\r\n]+(?=;)/g,
      (_, setting) => setting + buildNumber,
    );
}
