"use client";

import { useId, useState, type FormEvent } from "react";
import { Button, Card, confirmDialog, Input, toast } from "@/components/ui";
import { Edit3, IdCard, Plus, Search, Trash2 } from "@/components/ui/icons";
import { Modal } from "@/components/ui/Modal";
import { clientsMatching, sameClientName } from "@/lib/clients/matching";
import type { ClientFields } from "@/lib/offline/client-schema";
import { deleteClient, EMPTY_CLIENT, saveClient } from "@/lib/offline/clients";
import type { Client, Project } from "@/lib/offline/db";
import { useClients, useFeeQuotes } from "@/lib/offline/hooks";

const fields = [
  { key: "name", label: "Nombre", type: "text" },
  { key: "document", label: "DNI / RUC", type: "text", inputMode: "numeric" },
  { key: "email", label: "Correo electrónico", type: "email" },
  { key: "phone", label: "Teléfono", type: "tel" },
  { key: "address", label: "Domicilio", type: "text" },
] as const;

function ClientDialog({
  client,
  onClose,
  onSaved,
}: {
  client: Client | null;
  onClose: () => void;
  onSaved: (client: Client) => void;
}) {
  const [draft, setDraft] = useState<ClientFields>(client ?? EMPTY_CLIENT);
  const [saving, setSaving] = useState(false);
  const id = useId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!draft.name.trim()) {
      toast("Ingresa el nombre del cliente.", "error");
      return;
    }
    setSaving(true);
    try {
      const saved = await saveClient({ ...draft, id: client?.id });
      onSaved(saved);
      toast("Cliente guardado.", "ok");
    } catch {
      toast("No se pudo guardar el cliente. Inténtalo de nuevo.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={client ? "Editar cliente" : "Nuevo cliente"} onClose={onClose}>
      <form className="client-dialog-form" onSubmit={(event) => void submit(event)}>
        {fields.map((field) => (
          <div className="field" key={field.key}>
            <label htmlFor={id + "-" + field.key}>{field.label}</label>
            <Input
              id={id + "-" + field.key}
              type={field.type}
              inputMode={"inputMode" in field ? field.inputMode : undefined}
              value={draft[field.key]}
              required={field.key === "name"}
              data-initial-focus={field.key === "name" ? "" : undefined}
              onChange={(event) => setDraft({ ...draft, [field.key]: event.target.value })}
            />
          </div>
        ))}
        <div className="field">
          <label htmlFor={id + "-notes"}>Notas</label>
          <textarea
            id={id + "-notes"}
            className="input"
            rows={3}
            value={draft.notes}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
          />
        </div>
        <div className="dialog-actions">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? "Guardando…" : "Guardar cliente"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ClientAgenda({
  initialQuery,
  projects,
}: {
  initialQuery: string;
  projects: Project[] | undefined;
}) {
  const clients = useClients();
  const quotes = useFeeQuotes();
  const [query, setQuery] = useState(initialQuery);
  const [editing, setEditing] = useState<Client | null>();
  const matches = clientsMatching(clients ?? [], query);

  async function remove(client: Client) {
    const confirmed = await confirmDialog({
      title: "Eliminar cliente",
      message: `¿Eliminar a ${client.name} de la agenda? Sus proyectos y cotizaciones se conservan.`,
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (confirmed !== true) return;
    try {
      await deleteClient(client.id);
      toast("Cliente eliminado.", "ok");
    } catch {
      toast("No se pudo eliminar el cliente. Inténtalo de nuevo.", "error");
    }
  }

  return (
    <Card
      className="surface-card studio-card studio-clients"
      id="clientes"
      aria-labelledby="studio-clients-title"
    >
      <div className="studio-clients-header">
        <div className="studio-card-heading" data-family="arena">
          <span className="tile-icon" aria-hidden="true">
            <IdCard size={20} weight="duotone" />
          </span>
          <h2 id="studio-clients-title">Clientes</h2>
        </div>
        <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(null)}>
          <Plus size={16} aria-hidden="true" /> Nuevo cliente
        </Button>
      </div>
      <div className="client-agenda-search">
        <Search size={17} aria-hidden="true" />
        <Input
          type="search"
          aria-label="Buscar clientes"
          placeholder="Buscar por nombre o DNI / RUC"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {clients === undefined ? (
        <p className="muted small" role="status">
          Cargando clientes…
        </p>
      ) : matches.length === 0 ? (
        <p className="muted" role="status">
          {query.trim() ? "No se encontraron clientes." : "Aún no tienes clientes guardados."}
        </p>
      ) : (
        <ul className="client-agenda-list">
          {matches.map((client) => {
            const isLinked = (id: string | undefined, name: string) =>
              id ? id === client.id : sameClientName(name, client.name);
            const projectCount =
              projects?.filter((project) => isLinked(project.clientId, project.client)).length ?? 0;
            const quoteCount = quotes.filter((quote) =>
              isLinked(quote.clientId, quote.clientName),
            ).length;
            return (
              <li key={client.id}>
                <div className="client-agenda-info">
                  <strong>{client.name}</strong>
                  {[client.document, client.email, client.phone].some(Boolean) && (
                    <span className="muted small">
                      {[client.document, client.email, client.phone].filter(Boolean).join(" · ")}
                    </span>
                  )}
                  <span className="muted small">
                    {projectCount} {projectCount === 1 ? "proyecto" : "proyectos"} · {quoteCount}{" "}
                    {quoteCount === 1 ? "cotización" : "cotizaciones"}
                  </span>
                </div>
                <div className="client-agenda-actions">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={"Editar " + client.name}
                    onClick={() => setEditing(client)}
                  >
                    <Edit3 size={16} aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={"Eliminar " + client.name}
                    onClick={() => void remove(client)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editing !== undefined && (
        <ClientDialog
          client={editing}
          onClose={() => setEditing(undefined)}
          onSaved={(client) => {
            if (!clientsMatching([client], query).length) setQuery(client.name);
            setEditing(undefined);
          }}
        />
      )}
    </Card>
  );
}
