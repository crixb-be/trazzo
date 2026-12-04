"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "./Button";
import { Input } from "./Input";
import { toast } from "./Feedback";
import { Check, Plus, UserRound } from "./icons";
import { clientsMatching, sameClientName } from "@/lib/clients/matching";
import { EMPTY_CLIENT, saveClient } from "@/lib/offline/clients";
import type { Client } from "@/lib/offline/db";
import { useClients } from "@/lib/offline/hooks";

export function ClientPicker({
  id,
  value,
  clientId,
  onChange,
  onSelect,
  saveDocument,
}: {
  id: string;
  value: string;
  clientId?: string;
  onChange: (name: string) => void;
  onSelect: (client: Client) => void;
  /** Enables inline saving and supplies the document currently in the form. */
  saveDocument?: string;
}) {
  const listId = useId();
  const highlighted = useRef<HTMLLIElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const clients = useClients();
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(-1);
  const [saving, setSaving] = useState(false);
  const matches = value.trim() ? clientsMatching(clients ?? [], value).slice(0, 8) : [];
  const expanded = open && matches.length > 0;
  const activeIndex = expanded ? Math.min(index, matches.length - 1) : -1;
  const canSave =
    saveDocument !== undefined &&
    !!value.trim() &&
    !!clients &&
    !clients.some((client) => sameClientName(client.name, value));

  useEffect(() => {
    highlighted.current?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function select(client: Client) {
    setOpen(false);
    setIndex(-1);
    onSelect(client);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setIndex(-1);
    }
    if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      select(matches[activeIndex]);
    }
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && matches.length) {
      event.preventDefault();
      setOpen(true);
      setIndex(
        event.key === "ArrowDown"
          ? (activeIndex + 1) % matches.length
          : activeIndex <= 0
            ? matches.length - 1
            : activeIndex - 1,
      );
    }
  }

  async function save() {
    if (!canSave || saving) return;
    setSaving(true);
    setOpen(false);
    setIndex(-1);
    try {
      const client = await saveClient(
        { ...EMPTY_CLIENT, name: value, document: saveDocument ?? "" },
        { reuseByName: true },
      );
      if (mounted.current) select(client);
      toast("Cliente guardado en la agenda.", "ok");
    } catch {
      toast("No se pudo guardar el cliente. Inténtalo de nuevo.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="field client-picker">
      <label htmlFor={id}>Cliente</label>
      <Input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={activeIndex >= 0 ? listId + "-" + activeIndex : undefined}
        autoComplete="off"
        placeholder="Nombre del cliente"
        value={value}
        readOnly={saving}
        onChange={(event) => {
          onChange(event.target.value);
          setIndex(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setIndex(-1);
        }}
        onKeyDown={onKeyDown}
      />
      <ul
        className="client-picker-options"
        id={listId}
        role="listbox"
        aria-label="Clientes guardados"
        hidden={!expanded}
      >
        {expanded &&
          matches.map((client, position) => {
            const Icon = client.id === clientId ? Check : UserRound;
            return (
              <li
                key={client.id}
                id={listId + "-" + position}
                role="option"
                ref={position === activeIndex ? highlighted : undefined}
                aria-selected={position === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onMouseMove={() => setIndex(position)}
                onClick={() => select(client)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>
                  <strong>{client.name}</strong>
                  {client.document && <small>{client.document}</small>}
                </span>
              </li>
            );
          })}
      </ul>
      {(canSave || saving) && (
        <Button
          type="button"
          size="sm"
          className="client-picker-save"
          disabled={saving}
          onClick={() => void save()}
        >
          <Plus size={14} aria-hidden="true" />
          {saving ? "Guardando…" : "Guardar en clientes"}
        </Button>
      )}
    </div>
  );
}
