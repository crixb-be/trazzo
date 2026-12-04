import { describe, expect, it, vi } from "vitest";
import {
  NATIVE_APP_CLASS,
  NO_FLASH_DISPLAY_SCRIPT,
  nextTheme,
  parseTextSize,
  parseTheme,
  parseUsageProfile,
  USAGE_PROFILE_KEY,
  readDisplay,
  THEME_KEY,
  TEXT_SIZE_OPTIONS,
  themeLabel,
} from "./display";

describe("display preferences", () => {
  it("falls back to the dark theme and normal text for unknown values", () => {
    expect(parseTheme(null)).toBe("dark");
    expect(parseTheme("sepia")).toBe("dark");
    expect(parseTextSize(undefined)).toBe("normal");
    expect(parseTextSize("enorme")).toBe("normal");
    expect(parseTextSize("muy-grande")).toBe("muy-grande");
  });

  it("lee el perfil guardado y usa Profesional por defecto", () => {
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => (key === USAGE_PROFILE_KEY ? "estudiante" : null),
    });
    try {
      expect(readDisplay().usageProfile).toBe("estudiante");
      expect(parseUsageProfile(undefined)).toBe("profesional");
      expect(parseUsageProfile("pro")).toBe("profesional");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("alterna entre Oscuro y Claro", () => {
    expect(nextTheme("dark")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(themeLabel("light")).toBe("Claro");
  });

  it("migra el tema heredado a Claro aunque la escritura esté bloqueada", () => {
    const getItem = vi.fn((key: string) => (key === THEME_KEY ? "obra" : "grande"));
    const setItem = vi.fn();
    vi.stubGlobal("localStorage", { getItem, setItem });
    try {
      expect(parseTheme("obra")).toBe("light");
      expect(readDisplay()).toEqual({
        theme: "light",
        textSize: "grande",
        usageProfile: "profesional",
      });
      expect(setItem).toHaveBeenCalledWith(THEME_KEY, "light");
      setItem.mockImplementationOnce(() => {
        throw new Error("Almacenamiento bloqueado");
      });
      expect(readDisplay()).toEqual({
        theme: "light",
        textSize: "grande",
        usageProfile: "profesional",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("only grows the text", () => {
    expect(TEXT_SIZE_OPTIONS.map((option) => option.scale)).toEqual([1, 1.15, 1.3]);
  });
});

describe("no-flash script", () => {
  function run(capacitor?: unknown) {
    const classes = new Set<string>();
    const root = {
      classList: {
        add: (name: string) => classes.add(name),
        remove: (name: string) => classes.delete(name),
        toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
      },
      dataset: {} as Record<string, string>,
    };
    const storage = { getItem: () => null };
    new Function("document", "localStorage", "window", NO_FLASH_DISPLAY_SCRIPT)(
      { documentElement: root },
      storage,
      { Capacitor: capacitor },
    );
    return { classes, dataset: root.dataset };
  }

  it("marks the Android/iOS shell so the tab bar can use glass", () => {
    const { classes, dataset } = run({ isNativePlatform: () => true, getPlatform: () => "ios" });
    expect(classes.has(NATIVE_APP_CLASS)).toBe(true);
    expect(dataset.platform).toBe("ios");
  });

  it("leaves the browser and the PWA untouched", () => {
    expect(run().classes.has(NATIVE_APP_CLASS)).toBe(false);
    const web = run({ isNativePlatform: () => false, getPlatform: () => "web" });
    expect(web.classes.has(NATIVE_APP_CLASS)).toBe(false);
    expect(web.dataset.platform).toBeUndefined();
  });
});
