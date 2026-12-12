"use client";

import { Button } from "@/components/ui/Button";
import { RefreshCw, X } from "@/components/ui/icons";
import { applyUpdate, dismiss } from "@/lib/updates/update-manager";
import { useAppUpdate } from "@/lib/updates/useAppUpdate";

export function UpdateBanner() {
  const { status, dismissed, applying } = useAppUpdate();

  return (
    <div className="upd-notice" role="status" aria-live="polite">
      {status === "available" && !dismissed && (
        <div className="upd-banner">
          <span className="upd-icon upd-banner-icon">
            <RefreshCw size={20} aria-hidden="true" />
          </span>
          <strong>Nueva versión de TRAZZO lista</strong>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={applyUpdate}
            disabled={applying}
          >
            {applying ? "Actualizando…" : "Actualizar ahora"}
          </Button>
          <Button
            type="button"
            className="upd-banner-dismiss"
            variant="ghost"
            size="sm"
            aria-label="Más tarde"
            onClick={dismiss}
            disabled={applying}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        </div>
      )}
    </div>
  );
}
