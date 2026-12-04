"use client";

import { Check, Copy, Plus, Trash2 } from "@/components/ui/icons";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, confirmDialog, PaywallModal } from "@/components/ui";
import {
  calculateFeeQuote,
  createDefaultFeeInput,
  defaultDeliverables,
  defaultSchedule,
  defaultTaxForRuc,
  DEFAULT_CONDITIONS,
  DEFAULT_FEE_RATES,
  formatPen,
  validatePaymentPlan,
  type TaxMode,
} from "@/lib/calculators/fees";

import { defaultSigner } from "@/lib/pdf/signatures";
import { canExportCleanProposal } from "@/lib/plans/plans";
import { useCurrentPlan } from "@/lib/plans/use-current-plan";
import {
  duplicateFeeQuote,
  deleteFeeQuote,
  saveFeeQuote,
  type FeeQuoteDraft,
} from "@/lib/offline/fee-quotes";
import { useActiveProject } from "@/lib/projects/active-project";
import { QuoteProjectLink } from "./QuoteProjectLink";
import { useFeeQuotes, useStudioProfile } from "@/lib/offline/hooks";
import { loadCustomFeeRates, saveCustomFeeRates } from "@/lib/offline/fee-rates";
import type { FeeQuote } from "@/lib/offline/db";
import { ContractDialog } from "./ContractDialog";
import { findQuoteClient } from "@/lib/offline/clients";
import { ProposalPreview } from "./ProposalPreview";
import { ShareProposal } from "./ShareProposal";
import { QuoteForm } from "./QuoteForm";
import { QuoteSummary } from "./QuoteSummary";

function initialDraft(tax: TaxMode): FeeQuoteDraft {
  const input = { ...createDefaultFeeInput(), tax };
  return {
    documentType: "propuesta",
    projectName: "",
    clientName: "",
    clientDocument: "",
    location: "",
    signerName: "",
    signerDocument: "",
    input,
    deliverables: defaultDeliverables(input),
    schedule: defaultSchedule(input),
    payment: {
      presetId: "50-50",
      installments: [
        { label: "Inicio", pct: 50 },
        { label: "Entrega", pct: 50 },
      ],
    },
    conditions: [...DEFAULT_CONDITIONS],
  };
}
function draftFromQuote(quote: FeeQuote): FeeQuoteDraft {
  return {
    documentType: quote.documentType ?? "propuesta",
    projectName: quote.projectName,
    clientName: quote.clientName,
    clientId: quote.clientId,
    clientDocument: quote.clientDocument ?? "",
    location: quote.location,
    signerName: quote.signerName ?? "",
    signerDocument: quote.signerDocument ?? "",
    input: quote.input,
    deliverables: [...quote.deliverables],
    schedule: [...quote.schedule],
    payment: {
      presetId: quote.payment.presetId,
      installments: quote.payment.installments.map((item) => ({ ...item })),
    },
    conditions: [...quote.conditions],
  };
}

export function FeeQuoteWorkspace() {
  const quotes = useFeeQuotes();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("quote");
  const activeQuote = quotes.find((quote) => quote.id === selectedId) ?? null;
  const studio = useStudioProfile();
  const studioTax = defaultTaxForRuc(studio.ruc);
  const activeProject = useActiveProject();
  const [projectChoice, setProjectChoice] = useState<string>();
  const draftProjectId = projectChoice ?? activeProject?.id ?? "";
  const currentPlan = useCurrentPlan();
  const [draft, setDraft] = useState<FeeQuoteDraft>(() => initialDraft(studioTax));
  const [touched, setTouched] = useState({ deliverables: false, schedule: false });
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState<{ id: string; updatedAt: string }>();
  const [changingQuote, setChangingQuote] = useState(false);
  const [customRates, setCustomRates] = useState<typeof DEFAULT_FEE_RATES>();
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [contractClient, setContractClient] = useState<{ quoteId: string; address?: string }>();
  const [paywall, setPaywall] = useState(false);
  const [ratesLoaded, setRatesLoaded] = useState(false);
  const [hasCustomRates, setHasCustomRates] = useState(false);
  const skipRateSave = useRef(true);
  const taxChosen = useRef(false);
  const customRatesApplied = useRef(false);
  const quoteNavigation = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    void loadCustomFeeRates().then((rates) => {
      setHasCustomRates(Boolean(rates));
      if (rates) setCustomRates(rates);
      setRatesLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!ratesLoaded) return;
    if (skipRateSave.current) {
      skipRateSave.current = false;
      return;
    }
    setHasCustomRates(true);
    setCustomRates(draft.input.rates);
    const timer = window.setTimeout(() => void saveCustomFeeRates(draft.input.rates), 400);
    return () => window.clearTimeout(timer);
  }, [draft.input.rates, ratesLoaded]);

  // Apply the saved studio rates to a fresh draft once, when they first load.
  // Later edits flow draft → customRates only; syncing both ways made the two
  // effects swap stale references forever.
  useEffect(() => {
    if (customRatesApplied.current || !customRates) return;
    customRatesApplied.current = true;
    if (selectedId || dirty) return;
    setDraft((current) =>
      current.input.rates === customRates
        ? current
        : {
            ...current,
            input: { ...current.input, rates: customRates },
          },
    );
  }, [customRates, selectedId, dirty]);

  useEffect(() => {
    if (selectedId || loaded || taxChosen.current) return;
    setDraft((current) =>
      current.input.tax === studioTax
        ? current
        : { ...current, input: { ...current.input, tax: studioTax } },
    );
  }, [loaded, selectedId, studioTax]);

  const newerQuote = Boolean(
    activeQuote &&
    activeQuote.id === loaded?.id &&
    Date.parse(activeQuote.updatedAt) > Date.parse(loaded.updatedAt),
  );
  useEffect(() => {
    if (quoteNavigation.current !== undefined) {
      if (selectedId !== quoteNavigation.current) return;
      quoteNavigation.current = undefined;
    }
    if (!activeQuote || (activeQuote.id === loaded?.id && (dirty || !newerQuote))) return;
    setDraft(draftFromQuote(activeQuote));
    setLoaded({ id: activeQuote.id, updatedAt: activeQuote.updatedAt });
    setTouched({ deliverables: true, schedule: true });
    setDirty(false);
  }, [selectedId, activeQuote, loaded, dirty, newerQuote]);

  function editDraft(update: React.SetStateAction<FeeQuoteDraft>) {
    setDirty(true);
    setDraft(update);
  }

  const regenerationKey = JSON.stringify({
    typology: draft.input.typology,
    areaM2: draft.input.areaM2,
    weeks: draft.input.weeks,
    scope: draft.input.scope,
  });
  useEffect(() => {
    if (touched.deliverables && touched.schedule) return;
    setDraft((current) => ({
      ...current,
      deliverables: touched.deliverables
        ? current.deliverables
        : defaultDeliverables(current.input),
      schedule: touched.schedule ? current.schedule : defaultSchedule(current.input),
    }));
  }, [regenerationKey, touched.deliverables, touched.schedule]);
  const result = useMemo(() => calculateFeeQuote(draft.input), [draft.input]);
  const paymentValidation = validatePaymentPlan(draft.payment.installments);
  const watermarked = !canExportCleanProposal(currentPlan.plan);

  const quoteForPdf = (): FeeQuote => ({
    id: activeQuote?.id ?? "preview",
    code: activeQuote?.code ?? "COT-PREVIA",
    documentType: draft.documentType,
    projectName: draft.projectName || "Propuesta sin nombre",
    clientName: draft.clientName,
    clientId: draft.clientId,
    clientDocument: draft.clientDocument,
    location: draft.location,
    signerName: draft.signerName,
    signerDocument: draft.signerDocument,
    input: draft.input,
    deliverables: draft.deliverables,
    schedule: draft.schedule,
    payment: draft.payment,
    conditions: draft.conditions,
    totals: { subtotal: result.subtotal, taxAmount: result.taxAmount, total: result.total },
    createdAt: activeQuote?.createdAt ?? "",
    updatedAt: activeQuote?.updatedAt ?? "",
    syncState: "local",
  });
  async function openContract(quote: FeeQuote) {
    const client = await findQuoteClient(quote).catch(() => undefined);
    setContractClient({ quoteId: quote.id, address: client?.address });
  }

  function selectQuote(id: string | null) {
    // Next updates useSearchParams in a transition after replaceState.
    quoteNavigation.current = id;
    const params = new URLSearchParams(window.location.search);
    if (id) params.set("quote", id);
    else params.delete("quote");
    window.history.replaceState(null, "", "/honorarios" + (params.size ? "?" + params : ""));
  }

  function resetQuote() {
    const fresh = initialDraft(studioTax);
    taxChosen.current = false;
    setDraft(customRates ? { ...fresh, input: { ...fresh.input, rates: customRates } } : fresh);
    setLoaded(undefined);
    setProjectChoice(undefined);
    setDirty(false);
    setTouched({ deliverables: false, schedule: false });
    setNotice("");
    selectQuote(null);
  }

  async function save(selectSaved = true): Promise<boolean> {
    if (saving) return false;
    if (!draft.projectName.trim()) {
      setNotice("Agrega un nombre de proyecto antes de guardar.");
      return false;
    }
    if (!draft.payment.installments.length || !paymentValidation.ok) {
      setNotice("Corrige la forma de pago: la suma debe ser 100%.");
      return false;
    }
    setSaving(true);
    try {
      const saved = await saveFeeQuote(
        draft,
        activeQuote
          ? { id: activeQuote.id, code: activeQuote.code, createdAt: activeQuote.createdAt }
          : { projectId: draftProjectId || undefined },
      );
      if (selectSaved) {
        setLoaded({ id: saved.id, updatedAt: saved.updatedAt });
        setTouched({ deliverables: true, schedule: true });
        setDirty(false);
        selectQuote(saved.id);
      }
      setNotice("Cotización guardada localmente.");
      return true;
    } catch {
      setNotice("No se pudo guardar la cotización.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function changeQuote(id: string | null, copy = false) {
    if (saving || changingQuote || (id && id === selectedId && !copy)) return;
    setChangingQuote(true);
    try {
      if (dirty) {
        const choice = await confirmDialog({
          title: "¿Guardar los cambios de la cotización?",
          confirmLabel: "Guardar",
          alternateLabel: "Descartar",
        });
        if (choice === false || (choice === true && !(await save(false)))) return;
      }
      if (copy && activeQuote) {
        const duplicate = await duplicateFeeQuote(activeQuote.id);
        selectQuote(duplicate.id);
        setNotice("Cotización duplicada.");
      } else if (id) {
        selectQuote(id);
        setNotice("");
      } else {
        resetQuote();
      }
    } catch {
      setNotice("No se pudo cambiar de cotización.");
    } finally {
      setChangingQuote(false);
    }
  }

  const remove = async (): Promise<void> => {
    if (!activeQuote) return;
    const confirmed = await confirmDialog({
      title: "¿Eliminar " + activeQuote.code + "?",
      message: "La cotización se borrará de este dispositivo y de tu cuenta.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!confirmed) return;
    await deleteFeeQuote(activeQuote.id);
    resetQuote();
    setNotice("Cotización eliminada.");
  };
  const download = async (): Promise<void> => {
    if (canExportCleanProposal(currentPlan.plan)) {
      const { exportProposalPdf } = await import("@/lib/pdf/export-proposal");
      exportProposalPdf(quoteForPdf(), result, { studio, watermark: false });
      return;
    }
    setPaywall(true);
  };
  const downloadWatermarked = async (): Promise<void> => {
    const { exportProposalPdf } = await import("@/lib/pdf/export-proposal");
    exportProposalPdf(quoteForPdf(), result, { studio, watermark: true });
    setPaywall(false);
  };

  return (
    <div className="fees-page">
      <div className="page-heading-row page-intro">
        <div>
          <div className="eyebrow">Proyectos / Honorarios</div>
          <h1 className="page-title" id="fee-quote-heading">
            Honorarios y propuestas
          </h1>
          <p className="lead">
            Cotiza con claridad, guarda tus condiciones y entrega una propuesta lista para
            conversar.
          </p>
        </div>
        {quotes.length > 0 && (
          <span className="chip">
            {quotes.length} {quotes.length === 1 ? "guardada" : "guardadas"}
          </span>
        )}
      </div>
      <div className="fees-layout">
        <aside className="quote-sidebar">
          <div className="sidebar-heading">
            <div className="eyebrow">Cotizaciones</div>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => void changeQuote(null)}
            >
              <Plus size={15} /> Nueva
            </button>
          </div>
          <div className="saved-quotes-list">
            {quotes.length === 0 && (
              <p className="muted small">Tus cotizaciones guardadas aparecerán aquí.</p>
            )}
            {quotes.map((quote) => (
              <button
                className={quote.id === selectedId ? "saved-quote active" : "saved-quote"}
                key={quote.id}
                type="button"
                aria-current={quote.id === selectedId || undefined}
                onClick={() => void changeQuote(quote.id)}
              >
                <strong>
                  {quote.id === selectedId && <Check size={14} aria-hidden="true" />}
                  {quote.code}
                </strong>
                <span>{quote.projectName || "Sin proyecto"}</span>
                <small>{quote.clientName || "Sin cliente"}</small>
                <b className="mono">{formatPen(quote.totals.total)}</b>
              </button>
            ))}
          </div>
          <QuoteProjectLink
            quoteId={activeQuote?.id ?? null}
            defaultId={draftProjectId}
            onSelect={setProjectChoice}
          />
          {activeQuote && (
            <div className="sidebar-actions">
              <Button variant="secondary" onClick={() => void changeQuote(activeQuote.id, true)}>
                <Copy size={15} /> Duplicar
              </Button>
              <Button variant="danger" onClick={() => void remove()}>
                <Trash2 size={15} /> Eliminar
              </Button>
            </div>
          )}
        </aside>
        <section className="quote-editor" aria-labelledby="fee-quote-heading">
          {dirty && newerQuote && (
            <p className="notice-banner" role="status">
              Hay una versión más reciente de esta cotización. Tus cambios siguen en el formulario.
            </p>
          )}
          <QuoteForm
            quoteId={selectedId}
            draft={draft}
            result={result}
            onChange={editDraft}
            onTouchDeliverables={() =>
              setTouched((current) => ({ ...current, deliverables: true }))
            }
            onTouchSchedule={() => setTouched((current) => ({ ...current, schedule: true }))}
            hasCustomRates={hasCustomRates}
            signerDefaults={defaultSigner(studio)}
            onResetRates={() => {
              void import("@/lib/offline/fee-rates").then(({ clearCustomFeeRates }) =>
                clearCustomFeeRates(),
              );
              setHasCustomRates(false);
              setCustomRates(undefined);
              editDraft((current) => ({
                ...current,
                input: { ...current.input, rates: DEFAULT_FEE_RATES },
              }));
            }}
          />
        </section>
        <QuoteSummary
          result={result}
          tax={draft.input.tax}
          onTaxChange={(tax) => {
            taxChosen.current = true;
            editDraft((current) => ({ ...current, input: { ...current.input, tax } }));
          }}
          onSave={() => void save()}
          onPreview={() => setPreview(true)}
          onContract={activeQuote ? () => void openContract(activeQuote) : undefined}
          shareActions={
            <ShareProposal
              quote={quoteForPdf()}
              result={result}
              studio={studio}
              watermark={watermarked}
              onDownload={() => void download()}
            />
          }
          saving={saving}
          paymentValid={paymentValidation.ok}
          notice={notice}
        />
      </div>
      {studio.fullName === "" && (
        <p className="profile-hint">
          Agrega tu nombre y N° CAP en <a href="/cuenta">Cuenta</a> para personalizar la propuesta.
        </p>
      )}
      {preview && (
        <ProposalPreview
          quote={quoteForPdf()}
          result={result}
          studio={studio}
          watermark={watermarked}
          onClose={() => setPreview(false)}
        />
      )}
      {activeQuote && activeQuote.id === contractClient?.quoteId && (
        <ContractDialog
          key={activeQuote.id}
          quote={activeQuote}
          studio={studio}
          watermark={watermarked}
          hasUnsavedChanges={dirty}
          clientAddress={contractClient.address}
          onClose={() => setContractClient(undefined)}
          onSaved={(previous, saved) => {
            setLoaded((current) =>
              current?.id === previous.id && current.updatedAt === previous.updatedAt
                ? { id: saved.id, updatedAt: saved.updatedAt }
                : current,
            );
          }}
        />
      )}
      {paywall && (
        <PaywallModal
          title="Descarga la propuesta sin marca de agua"
          onClose={() => setPaywall(false)}
        >
          <p>
            La vista previa está completa. En el plan Gratis, el PDF se descarga con una marca de
            agua.
          </p>
          <Button variant="secondary" onClick={downloadWatermarked}>
            Descargar con marca de agua
          </Button>
        </PaywallModal>
      )}
    </div>
  );
}
