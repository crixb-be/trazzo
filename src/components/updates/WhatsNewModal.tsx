"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Check } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import {
  APP_VERSION,
  formatReleaseDate,
  formatVersion,
  type ChangelogEntry,
} from "@/lib/changelog";
import {
  decideWhatsNew,
  isReturningUser,
  markVersionSeen,
  readLastSeenVersion,
} from "@/lib/whats-new";

export function WhatsNewModal() {
  const [releases, setReleases] = useState<readonly ChangelogEntry[]>([]);

  useEffect(() => {
    if (navigator.webdriver || new URLSearchParams(window.location.search).get("e2e") === "1")
      return;

    try {
      const storage = window.localStorage;
      const decision = decideWhatsNew({
        current: APP_VERSION,
        lastSeen: readLastSeenVersion(storage),
        returningUser: isReturningUser(storage),
      });

      if (decision.action === "show") setReleases(decision.releases);
      else if (decision.action === "store-silently") markVersionSeen(storage, APP_VERSION);
    } catch {
      // Accessing localStorage can fail if storage is disabled.
    }
  }, []);

  function close(): void {
    try {
      markVersionSeen(window.localStorage, APP_VERSION);
    } catch {
      // Closing is always possible, even if storage is unavailable.
    }
    setReleases([]);
  }

  const [release, ...older] = releases;
  if (!release) return null;

  return (
    <Modal className="upd-modal" title="Novedades de TRAZZO" onClose={close}>
      <div className="upd-release-meta">
        <Badge>
          <span className="mono">{formatVersion(release.version)}</span>
        </Badge>
        <time dateTime={release.date}>{formatReleaseDate(release.date)}</time>
      </div>
      <h3>{release.title}</h3>
      <p>{release.summary}</p>
      <ul className="upd-highlights">
        {release.highlights.map((text) => (
          <li key={text}>
            <span className="upd-icon">
              <Check size={14} aria-hidden="true" />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      {older.length > 0 && (
        <ul className="upd-older">
          {older.map(({ version, title }) => (
            <li key={version}>
              También en {formatVersion(version)}: {title}
            </li>
          ))}
        </ul>
      )}
      <div className="upd-actions upd-modal-actions">
        <Button type="button" variant="primary" onClick={close} data-initial-focus>
          Entendido
        </Button>
        <Link href="/cuenta#novedades" className="btn btn-secondary" onClick={close}>
          Ver historial completo
        </Link>
      </div>
    </Modal>
  );
}
