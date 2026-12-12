"use client";

import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Check, ChevronDown, RefreshCw, WifiOff } from "@/components/ui/icons";
import {
  APP_VERSION,
  CHANGE_KIND_LABELS,
  CHANGELOG,
  formatReleaseDate,
  formatVersion,
  type ChangeKind,
} from "@/lib/changelog";
import { applyUpdate, checkForUpdates } from "@/lib/updates/update-manager";
import { updateStatusLabel } from "@/lib/updates/update-state";
import { useAppUpdate } from "@/lib/updates/useAppUpdate";

const CHANGE_KINDS: readonly ChangeKind[] = ["nuevo", "mejora", "correccion"];

export function ReleaseNotesSection() {
  const section = useRef<HTMLElement>(null);
  const { applying, status, lastCheckedAt } = useAppUpdate();
  const checking = status === "checking";
  const StatusIcon = status === "offline" ? WifiOff : status === "up-to-date" ? Check : RefreshCw;

  useEffect(() => {
    if (window.location.hash !== "#novedades") return;
    const frame = window.requestAnimationFrame(() => section.current?.scrollIntoView());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <section
      className="account-section upd-section"
      id="novedades"
      aria-labelledby="novedades-title"
      ref={section}
    >
      <div className="section-heading">
        <div>
          <p className="eyebrow">Aplicación</p>
          <h2 id="novedades-title">Novedades y versiones</h2>
        </div>
      </div>
      <div className="upd-status">
        <div className="upd-status-info">
          <div className="upd-release-meta">
            <strong>Versión instalada</strong>
            <Badge>
              <span className="mono">{formatVersion(APP_VERSION)}</span>
            </Badge>
          </div>
          <p className="upd-status-message" role="status">
            <StatusIcon size={15} aria-hidden="true" />
            {updateStatusLabel(status, lastCheckedAt)}
          </p>
        </div>
        <div className="upd-actions">
          <Button
            type="button"
            size="sm"
            onClick={() => void checkForUpdates()}
            disabled={checking || applying}
          >
            <span className={checking ? "upd-spin" : "upd-check-icon"} aria-hidden="true">
              <RefreshCw size={16} />
            </span>
            Buscar actualizaciones
          </Button>
          {status === "available" && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={applyUpdate}
              disabled={applying}
            >
              {applying ? "Actualizando…" : "Actualizar ahora"}
            </Button>
          )}
        </div>
      </div>
      <div className="upd-history">
        {CHANGELOG.map((release, index) => (
          <details key={release.version} className="upd-release" open={index === 0}>
            <summary className="upd-release-heading">
              <Badge>
                <span className="mono">{formatVersion(release.version)}</span>
              </Badge>
              <span className="upd-release-title">
                <strong>{release.title}</strong>
                <time dateTime={release.date}>{formatReleaseDate(release.date)}</time>
              </span>
              <span className="upd-icon upd-disclosure-icon">
                <ChevronDown size={14} aria-hidden="true" />
              </span>
            </summary>
            <div className="upd-release-body">
              {CHANGE_KINDS.map((kind) => {
                const changes = release.changes.filter((change) => change.kind === kind);
                if (!changes.length) return null;
                return (
                  <div className="upd-change-group" key={kind}>
                    <h3>
                      <Badge>{CHANGE_KIND_LABELS[kind]}</Badge>
                    </h3>
                    <ul>
                      {changes.map(({ text }) => (
                        <li key={text}>{text}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
