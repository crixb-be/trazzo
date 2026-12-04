"use client";

import { useState, type FormEvent } from "react";
import { renameDocument } from "@/lib/offline/documents";
import type { LocalDocument } from "@/lib/offline/db";
import { Button, Input } from "@/components/ui";
import { Modal } from "@/components/ui/Modal";

export function DocumentRenameDialog({
  document,
  onClose,
}: {
  document: LocalDocument;
  onClose: () => void;
}) {
  const [name, setName] = useState(document.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      await renameDocument(document.id, name);
      onClose();
    } catch {
      setError(
        name.trim() ? "No se pudo renombrar el documento." : "Escribe un nombre para el documento.",
      );
      setSaving(false);
    }
  }

  return (
    <Modal
      title="Renombrar documento"
      onClose={() => {
        if (!saving) onClose();
      }}
    >
      <form onSubmit={save}>
        <label className="field">
          <span>Nombre del documento</span>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            data-initial-focus
          />
        </label>
        {error && (
          <p className="small" role="alert">
            {error}
          </p>
        )}
        <div className="confirm-actions">
          <Button type="button" disabled={saving} onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            Guardar nombre
          </Button>
        </div>
      </form>
    </Modal>
  );
}
