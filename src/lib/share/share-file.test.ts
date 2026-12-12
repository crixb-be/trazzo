import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shareOrDownloadFile } from "./share-file";

const blob = new Blob(["archivo"], { type: "application/example" });
const filename = "obra-metrados.xlsx";
const title = "Hoja de metrados";

describe("compartir o descargar un archivo", () => {
  const click = vi.fn();
  const createObjectURL = vi.fn(() => "blob:trazzo");
  const revokeObjectURL = vi.fn();
  const anchor = { href: "", download: "", click };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("document", { createElement: vi.fn(() => anchor) });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("envía un File con nombre, tipo y título cuando se puede compartir", async () => {
    const canShare = vi.fn(() => true);
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { canShare, share });

    await expect(shareOrDownloadFile(blob, filename, title)).resolves.toBe("shared");
    const files = [expect.objectContaining({ name: filename, type: blob.type, size: blob.size })];
    expect(canShare).toHaveBeenCalledWith({ files });
    expect(share).toHaveBeenCalledWith({ files, title });
    expect(click).not.toHaveBeenCalled();
  });

  it("respeta la cancelación sin descargar", async () => {
    vi.stubGlobal("navigator", {
      canShare: () => true,
      share: vi.fn().mockRejectedValue(new DOMException("Cancelado", "AbortError")),
    });

    await expect(shareOrDownloadFile(blob, filename, title)).resolves.toBe("cancelled");
    expect(click).not.toHaveBeenCalled();
  });

  it("descarga por un enlace y revoca la URL tras un segundo", async () => {
    await expect(shareOrDownloadFile(blob, filename, title)).resolves.toBe("downloaded");
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(document.createElement).toHaveBeenCalledWith("a");
    expect(anchor).toMatchObject({ href: "blob:trazzo", download: filename });
    expect(click).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(999);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:trazzo");
  });

  it("descarga si falla el diálogo de compartir por otro motivo", async () => {
    vi.stubGlobal("navigator", {
      canShare: () => true,
      share: vi.fn().mockRejectedValue(new Error("No disponible")),
    });
    await expect(shareOrDownloadFile(blob, filename, title)).resolves.toBe("downloaded");
    expect(click).toHaveBeenCalledOnce();
  });
});
