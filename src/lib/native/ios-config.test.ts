import { describe, expect, it } from "vitest";
import { configureInfoPlist, configureXcodeProject } from "../../../scripts/ios-config.mjs";

describe("configuración de iOS", () => {
  it("agrega los permisos al diccionario raíz y actualiza los valores existentes", () => {
    const source = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<plist version="1.0">',
      "<dict>",
      "\t<key>NSCameraUsageDescription</key>",
      "\t<string>Descripción anterior</string>",
      "\t<key>NSMicrophoneUsageDescription</key>",
      "\t<string/>",
      "\t<key>CFBundleShortVersionString</key>",
      "\t<string>1.0</string>",
      "\t<key>Nested</key>",
      "\t<dict>",
      "\t</dict>",
      "</dict>",
      "</plist>",
    ].join("\r\n");

    const updated = configureInfoPlist(source);
    const descriptions = {
      NSMicrophoneUsageDescription:
        "TRAZZO usa el micrófono para dictar notas de obra en la Bitácora.",
      NSSpeechRecognitionUsageDescription:
        "TRAZZO convierte tu voz en texto para llenar la Bitácora.",
      NSCameraUsageDescription: "TRAZZO usa la cámara para tomar fotos de obra y de tu perfil.",
      NSPhotoLibraryUsageDescription:
        "TRAZZO accede a tus fotos para adjuntarlas a la Bitácora y a tu perfil.",
      NSPhotoLibraryAddUsageDescription: "TRAZZO guarda en tu galería las imágenes que exportas.",
      CFBundleShortVersionString: "$(MARKETING_VERSION)",
    };
    for (const [key, value] of Object.entries(descriptions)) {
      expect(updated).toContain("<key>" + key + "</key>\r\n\t<string>" + value + "</string>");
      expect(updated.split("<key>" + key + "</key>")).toHaveLength(2);
    }
    expect(updated).toContain("\t<dict>\r\n\t</dict>\r\n\t<key>");
    expect(configureInfoPlist(updated)).toBe(updated);
  });

  it("actualiza las versiones de todas las configuraciones de Xcode", () => {
    const project = [
      "MARKETING_VERSION = 1.0;",
      "CURRENT_PROJECT_VERSION = 1;",
      'MARKETING_VERSION = "1.0";',
      "CURRENT_PROJECT_VERSION = 5;",
      "OTHER_SETTING = unchanged;",
    ].join("\n");
    const updated = configureXcodeProject(project, "1.1.0", "17");
    expect(updated.match(/MARKETING_VERSION = 1\.1\.0;/g)).toHaveLength(2);
    expect(updated.match(/CURRENT_PROJECT_VERSION = 17;/g)).toHaveLength(2);
    expect(updated).toContain("OTHER_SETTING = unchanged;");
  });
});
