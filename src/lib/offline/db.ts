import Dexie, { type Table } from "dexie";
import { getActiveDatabase } from "./workspace";
import { MATERIALS, RNE_CARDS, SEED_VERSION, type Material, type RneCard } from "@/data/seed-rne";
import type {
  FeeQuoteInput,
  Milestone,
  PaymentInstallment,
  PaymentPreset,
} from "@/lib/calculators/fees";

export const SAMPLE_PROJECT_KEY = "project:sample";

export type SyncState = "local" | "pending" | "synced";
export type ProjectStatus = "activo" | "pausado" | "cerrado";

export interface Project {
  id: string;
  name: string;
  location: string;
  typology: string;
  client: string;
  /** Device-only link to the agenda. The project syncs only the client name. */
  clientId?: string;
  builtArea: number | null;
  status: ProjectStatus;
  updatedAt: string;
  syncState: SyncState;
}

export interface Client {
  id: string;
  name: string;
  document: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  syncState: SyncState;
}

export type TakeoffSource = "dosificacion" | "materiales" | "receta";

export interface Takeoff {
  id: string;
  projectId: string;
  partName: string;
  materialCode: string;
  length: number;
  width: number;
  height: number;
  quantity: number;
  wastePct: number;
  total: number;
  subtotalPen: number;
  unitPricePen?: number;
  source?: TakeoffSource;
  sourceRef?: string;
  updatedAt: string;
  syncState: SyncState;
}

export interface BudgetCrew {
  operario: number;
  oficial: number;
  peon: number;
}

export interface BudgetItem {
  /** Missing in legacy recipes or when a standalone row uses its takeoff quantity. */
  metrado?: number;
  unit?: string;
  yieldPerDay: number;
  crew: BudgetCrew;
  equipmentPen: number;
  chapter?: string;
  startWeek?: number;
  durationWeeks?: number;
}

export interface ProjectBudget {
  id: string;
  projectId: string;
  overheadPct: number;
  profitPct: number;
  igv: boolean;
  toolsPct: number;
  wages: BudgetCrew;
  items: Record<string, BudgetItem>;
  updatedAt: string;
  syncState: SyncState;
}

export interface ProjectChecklist {
  id: string;
  projectId: string;
  checked: Record<string, { at: string }>;
  notes?: Record<string, string>;
  updatedAt: string;
  syncState: SyncState;
}

export interface Meta {
  key: string;
  value: string;
}

export interface StudioProfile {
  id: "default";
  fullName: string;
  capNumber: string;
  studioName: string;
  ruc: string;
  address: string;
  brandPrimary: string;
  brandSecondary: string;
  logoDataUrl: string | null;
  /** Square JPEG data URL of the user's profile photo. */
  avatarDataUrl: string | null;
  updatedAt: string;
}

export type OutboxTable =
  | "projects"
  | "takeoffs"
  | "fee_quotes"
  | "clients"
  | "project_notes"
  | "project_photos"
  | "site_logs"
  | "budgets"
  | "checklists";
export type OutboxOperation = "upsert" | "delete";

export interface ContractTerms {
  clientAddress: string;
  professionalAddress: string;
  professionalDocument: string;
  startDate: string;
  revisionsIncluded: number;
  approvalDays: number;
  city: string;
  generatedAt?: string;
}

export interface FeeQuote {
  id: string;
  code: string;
  documentType?: "propuesta" | "cotizacion";
  projectName: string;
  clientName: string;
  clientId?: string;
  /** DNI or RUC of the client, shown under their signature. */
  clientDocument?: string;
  location: string;
  /** Signer overrides; empty means "take it from the studio profile". */
  signerName?: string;
  signerDocument?: string;
  input: FeeQuoteInput;
  deliverables: string[];
  schedule: Milestone[];
  payment: { presetId: PaymentPreset["id"]; installments: PaymentInstallment[] };
  conditions: string[];
  contract?: ContractTerms;
  totals: { subtotal: number; taxAmount: number; total: number };
  createdAt: string;
  updatedAt: string;
  syncState: SyncState;
}

export interface Outbox {
  id?: number;
  table: OutboxTable;
  op: OutboxOperation;
  payload: unknown;
  createdAt: string;
}

export interface ProjectNoteRow {
  label: string;
  value: string;
  status?: "ok" | "fail";
}

/** A calculator result kept with a project so it can be reviewed later. */
export interface ProjectNote {
  id: string;
  projectId: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  rows: ProjectNoteRow[];
  notes: string[];
  createdAt: string;
  updatedAt?: string;
  syncState?: SyncState;
}

export interface ProjectPhoto {
  id: string;
  projectId: string;
  /** JPEG data URL, longest side 1280 px. */
  dataUrl: string;
  caption: string;
  createdAt: string;
  updatedAt?: string;
  syncState?: SyncState;
}

export interface ProjectLink {
  quoteId: string;
  projectId: string;
}

export interface LocalDocument {
  id: string;
  name: string;
  mime: string;
  size: number;
  blob: Blob;
  scope: "library" | "project";
  projectId?: string;
  normCode?: string;
  tags: string[];
  createdAt: string;
  trashedAt?: string;
}

export type SiteVisitType = "apertura" | "visita" | "cierre";
export type SiteLogTopic =
  "linderos" | "suelos" | "estructuras" | "arquitectura" | "instalaciones" | "seguridad";
export interface SiteLogPhoto {
  id: string;
  dataUrl: string;
  caption: string;
  createdAt: string;
}
export interface SiteLog {
  id: string;
  projectId: string | null;
  visitType: SiteVisitType;
  visitDate: string;
  attendees: string;
  workStatus: string;
  findings: string;
  orders: string;
  followUp: string;
  topics: SiteLogTopic[];
  photos: SiteLogPhoto[];
  createdAt: string;
  updatedAt: string;
  syncState: SyncState;
}

export class TrazzoDB extends Dexie {
  rneCards!: Table<RneCard, string>;
  materials!: Table<Material, string>;
  projects!: Table<Project, string>;
  takeoffs!: Table<Takeoff, string>;
  meta!: Table<Meta, string>;
  outbox!: Table<Outbox, number>;
  fee_quotes!: Table<FeeQuote, string>;
  clients!: Table<Client, string>;
  studio_profile!: Table<StudioProfile, string>;

  library_activity!: Table<{ slug: string; favorite: boolean; visitedAt: string }, string>;
  /** Calculator results saved inside a project. */
  project_notes!: Table<ProjectNote, string>;
  /** Which project a fee quote belongs to. Kept on this device. */
  project_links!: Table<ProjectLink, string>;
  /** Site photos taken for a project. */
  project_photos!: Table<ProjectPhoto, string>;
  site_logs!: Table<SiteLog, string>;
  documents!: Table<LocalDocument, string>;
  budgets!: Table<ProjectBudget, string>;
  checklists!: Table<ProjectChecklist, string>;
  constructor(name = "TrazzoDB") {
    super(name);
    this.version(14).stores({ clients: "id,updatedAt,syncState" });
    this.version(13).stores({ checklists: "id,&projectId,updatedAt,syncState" });
    this.version(12).stores({ budgets: "id,&projectId,updatedAt,syncState" });
    this.version(11).stores({ documents: "id,scope,projectId,normCode,createdAt" });
    this.version(10)
      .stores({ project_options: null })
      .upgrade(async (transaction) => {
        const options = await transaction
          .table<{ projectId: string; area: number }>("project_options")
          .toArray();
        const areas = new Map(options.map(({ projectId, area }) => [projectId, area]));
        const projects = transaction.table<Project>("projects");
        const outbox = transaction.table<Outbox>("outbox");
        for (const project of await projects.toArray()) {
          const area = areas.get(project.id);
          const fromOptions = typeof area === "number" && Number.isFinite(area) && area > 0;
          const row: Project = {
            ...project,
            client: project.client ?? "",
            builtArea: fromOptions ? area : null,
            ...(fromOptions && {
              syncState: "pending",
              updatedAt: nextUpdatedAt(project.updatedAt),
            }),
          };
          await projects.put(row);
          if (fromOptions) {
            await outbox.add({
              table: "projects",
              op: "upsert",
              payload: row,
              createdAt: row.updatedAt,
            });
          }
        }
      });
    this.version(9).stores({ site_logs: "id,projectId,visitDate,updatedAt,syncState" });
    this.version(1).stores({
      rneCards: "slug,norm_code,category,*keywords",
      materials: "code,category",
      projects: "id,updatedAt,syncState",
      takeoffs: "id,projectId,updatedAt,syncState",
      meta: "key",
      outbox: "++id,table,createdAt",
    });
    this.version(2).stores({
      rneCards: "slug,norm_code,category,*keywords",
      materials: "code,category",
      projects: "id,updatedAt,syncState",
      takeoffs: "id,projectId,updatedAt,syncState",
      meta: "key",
      outbox: "++id,table,createdAt",
      fee_quotes: "id,code,updatedAt,syncState",
    });
    this.version(7).stores({ project_photos: "id,projectId,createdAt" });
    this.version(8)
      .stores({})
      .upgrade(async (transaction) => {
        const outbox = transaction.table<Outbox>("outbox");
        const pending = new Set(
          (await outbox.toArray()).map(
            (item) => item.table + ":" + (item.payload as { id?: string } | null)?.id,
          ),
        );
        for (const table of [
          "projects",
          "takeoffs",
          "fee_quotes",
          "project_notes",
          "project_photos",
        ] as const) {
          const rows = await transaction
            .table<Project | Takeoff | FeeQuote | ProjectNote | ProjectPhoto>(table)
            .toArray();
          await outbox.bulkAdd(
            rows
              .filter((row) => row.syncState !== "synced" && !pending.has(table + ":" + row.id))
              .map((row) => ({
                table,
                op: "upsert",
                payload: row,
                createdAt:
                  row.updatedAt ?? ("createdAt" in row ? row.createdAt : new Date().toISOString()),
              })),
          );
        }
      });
    this.version(6).stores({
      project_notes: "id,projectId,createdAt",
      project_links: "quoteId,projectId",
    });
    this.version(5).stores({ library_activity: "slug,visitedAt" });
    this.version(4).stores({
      project_options: "projectId",
    });
    this.version(3).stores({
      rneCards: "slug,norm_code,category,*keywords",
      materials: "code,category",
      projects: "id,updatedAt,syncState",
      takeoffs: "id,projectId,updatedAt,syncState",
      meta: "key",
      outbox: "++id,table,createdAt",
      fee_quotes: "id,code,updatedAt,syncState",
      studio_profile: "id",
    });
  }
}

export const db: TrazzoDB | null =
  typeof window === "undefined"
    ? null
    : new Proxy(Object.create(TrazzoDB.prototype) as TrazzoDB, {
        get(_target, property) {
          // Operations inside a transaction stay bound to its database across awaits.
          const transactionDb = Dexie.currentTransaction?.db;
          const local = transactionDb instanceof TrazzoDB ? transactionDb : getActiveDatabase();
          const value = Reflect.get(local, property);
          return typeof value === "function" ? value.bind(local) : value;
        },
      });

export function createLocalUuid(): string {
  return crypto.randomUUID();
}

/** Keep consecutive edits ordered even if they happen in the same millisecond. */
export function nextUpdatedAt(previous?: string): string {
  const time = previous ? Date.parse(previous) : 0;
  return new Date(Math.max(Date.now(), Number.isFinite(time) ? time + 1 : 0)).toISOString();
}

export async function ensureSeeded(local = db): Promise<void> {
  if (!local) return;
  await local.transaction("rw", [local.rneCards, local.materials, local.meta], async () => {
    const current = await local.meta.get("seedVersion");
    if (Number(current?.value ?? 0) >= SEED_VERSION) return;
    await local.rneCards.clear();
    await local.materials.clear();
    await local.rneCards.bulkPut(RNE_CARDS);
    await local.materials.bulkPut(MATERIALS);
    await local.meta.put({ key: "seedVersion", value: String(SEED_VERSION) });
  });
}
