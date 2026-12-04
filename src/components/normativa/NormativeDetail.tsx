"use client";

import Link from "next/link";
import {
  Calculator,
  ChevronDown,
  FileText,
  Lock,
  MessageSquare,
  SlidersHorizontal,
} from "@/components/ui/icons";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Button, Card, NumberField, PaywallModal } from "@/components/ui";
import { toast } from "@/components/ui/Feedback";
import { ShareResult } from "@/components/ui/ShareResult";
import { RneDiagram, type DiagramOverrides } from "@/components/svg-diagrams";
import { isVerifiedSource } from "@/data/rne/verification";
import { RNE_CARDS } from "@/data/seed-rne";
import { useCard, useCards, useLibraryDocuments } from "@/lib/offline/hooks";
import { openDocument } from "@/lib/offline/documents";
import { getLibraryNorm } from "@/lib/normativa/library";
import { OfficialSourceLinks } from "./OfficialSourceLinks";
import { canUseProCards } from "@/lib/plans/plans";
import { cardSheet } from "@/lib/share/result-sheet";
import { calculatorForCard } from "@/lib/normativa/calculator-links";
import { isSummaryRedundant, parseBodyBlocks } from "@/lib/normativa/body-blocks";
import { displayCardTitle } from "@/lib/normativa/card-title";
import { formatNormValue } from "@/lib/ui/format";
import { paramMeta } from "@/lib/ui/param-labels";
import { useCurrentPlan } from "@/lib/plans/use-current-plan";

import { useLibraryActivity, recordVisit, toggleFavorite } from "@/lib/offline/library";

const legalDisclaimer =
  "Valores referenciales según la edición indicada del RNE. Verifica la versión vigente publicada por el MVCS antes de usar en expedientes.";

export function NormativeDetail({ slug }: { slug: string }) {
  const localCard = useCard(slug);
  const allCards = useCards();
  const card = localCard ?? RNE_CARDS.find((candidate) => candidate.slug === slug);
  const documents = useLibraryDocuments(card?.norm_code, Boolean(card));
  const [overrides, setOverrides] = useState<DiagramOverrides>({});
  const [showParameters, setShowParameters] = useState(false);
  const [showLegal, setShowLegal] = useState(false);
  const { plan } = useCurrentPlan();
  const router = useRouter();
  const [paywall, setPaywall] = useState(false);

  const activity = useLibraryActivity();
  useEffect(() => {
    void recordVisit(slug).catch(() => {});
  }, [slug]);
  if (!card) return <DetailState message="No encontramos esta ficha normativa." />;

  const norm = getLibraryNorm(card.norm_code);
  const verified = isVerifiedSource(card);
  const taggedDocuments = documents?.rows.filter(({ normCode }) => normCode === card.norm_code);
  const myDocument =
    taggedDocuments?.find(({ mime }) => mime === "application/pdf") ?? taggedDocuments?.[0];
  const body = parseBodyBlocks(card.body);
  const firstParagraph = body.find((block) => block.kind === "paragraph")?.text ?? "";
  const calculatorTab = calculatorForCard(card.slug);
  const hasAccess = canUseProCards(plan);
  const locked = card.is_pro && !hasAccess;
  const related = (allCards.length ? allCards : RNE_CARDS)
    .filter((candidate) => candidate.category === card.category && candidate.slug !== card.slug)
    .slice(0, 3);
  const numericParams = Object.entries(card.params).filter(
    (entry): entry is [string, number] => typeof entry[1] === "number",
  );

  function updateParameter(name: string, value: number): void {
    setOverrides((current) => ({ ...current, [name]: value }));
  }

  return (
    <div className="detail-page">
      <Link href="/normativa" className="back-link">
        ← Volver a normativa
      </Link>

      <div className="detail-layout">
        {card.svg_type !== "reference" && (
          <section className="detail-visual">
            <div className="diagram-plate">
              <RneDiagram card={card} overrides={overrides} />
            </div>
            <Card className="parameter-card">
              <button
                className="parameter-toggle"
                type="button"
                onClick={() => setShowParameters((visible) => !visible)}
                aria-expanded={showParameters}
              >
                <span>
                  <SlidersHorizontal size={15} /> Parámetros de lámina
                </span>
                <ChevronDown size={16} className={showParameters ? "rotate" : ""} />
              </button>
              {showParameters && (
                <div className="parameter-grid">
                  {numericParams.length === 0 ? (
                    <p className="muted small">Esta lámina no tiene parámetros editables.</p>
                  ) : (
                    numericParams.map(([name, value]) => {
                      const meta = paramMeta(name);
                      return (
                        <NumberField
                          key={name}
                          label={meta.label}
                          unit={meta.unit || undefined}
                          value={Number(overrides[name] ?? value)}
                          step={0.01}
                          onValueChange={(next) => updateParameter(name, next ?? 0)}
                        />
                      );
                    })
                  )}
                </div>
              )}
            </Card>
          </section>
        )}

        <section className={"detail-copy " + (locked ? "detail-locked" : "")}>
          <div className="eyebrow">{card.category}</div>
          <div className="detail-reference mono">
            <span>{card.norm_code}</span>
            <span>{card.article}</span>
          </div>
          <h1 className="page-title">{card.title}</h1>
          <Button onClick={() => void toggleFavorite(slug)}>
            {activity.find((a) => a.slug === slug)?.favorite
              ? "Quitar favorito"
              : "Guardar favorito"}
          </Button>
          <section className="norm-detail-source">
            <div className="norm-source-heading">
              <h2>Fuente</h2>
              <span className={"norm-source-status" + (verified ? " is-verified" : "")}>
                {verified ? "Fuente verificada" : "Por verificar"}
              </span>
            </div>
            <dl className="norm-source-metadata small">
              <div>
                <dt>Edición</dt>
                <dd>{card.edition}</dd>
              </div>
              <div>
                <dt>Resolución</dt>
                <dd>{card.source_resolution || "Por confirmar"}</dd>
              </div>
            </dl>
            {norm && <OfficialSourceLinks links={norm.officialLinks} />}
            {myDocument && (
              <div className="norm-library-actions">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    try {
                      openDocument(myDocument);
                    } catch (error) {
                      toast(
                        error instanceof Error ? error.message : "No se pudo abrir el documento.",
                        "error",
                      );
                    }
                  }}
                >
                  <FileText size={16} aria-hidden="true" /> Abrir mi PDF
                </Button>
                <span className="muted small norm-source-filename">{myDocument.name}</span>
              </div>
            )}
          </section>
          {card.is_pro && (
            <div className="card-badges">
              <Badge variant="pro">
                <Lock size={12} /> Contenido Pro
              </Badge>
            </div>
          )}

          <Card className="highlight-value">
            <span className="eyebrow">Valor mínimo referencial</span>
            <strong className="mono">
              {locked || card.min_value === null ? "—" : formatNormValue(card.min_value, card.unit)}
            </strong>
          </Card>

          {locked ? (
            <p className="muted">
              El criterio completo de esta ficha está disponible en los planes Estudiante y Pro.
            </p>
          ) : (
            <>
              {!isSummaryRedundant(card.summary, firstParagraph) && (
                <p className="detail-summary">{card.summary}</p>
              )}
              <div className="detail-body">
                {body.map((block, index) =>
                  block.kind === "paragraph" ? (
                    <p key={index}>{block.text}</p>
                  ) : (
                    <table className="norm-body-table" key={index}>
                      <thead>
                        <tr>
                          {block.headers.map((header) => (
                            <th key={header} scope="col">
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {block.rows.map(({ label, value }, rowIndex) => (
                          <tr key={rowIndex}>
                            <th scope="row">{label}</th>
                            <td>{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ),
                )}
              </div>

              <div className="legal-disclosure">
                <button
                  type="button"
                  aria-expanded={showLegal}
                  onClick={() => setShowLegal((visible) => !visible)}
                >
                  <span>
                    <ChevronDown size={16} className={showLegal ? "rotate" : ""} /> Nota normativa
                  </span>
                  <span className="mono small">{card.norm_code}</span>
                </button>
                {showLegal && (
                  <div>
                    <p>{card.legal_note}</p>
                    {!verified && <p className="legal">{legalDisclaimer}</p>}
                  </div>
                )}
              </div>
            </>
          )}

          <div className="detail-actions">
            {calculatorTab && (
              <Link href={"/calculadoras?tab=" + calculatorTab} className="btn btn-primary">
                <Calculator size={16} aria-hidden="true" /> Calcular con esta norma
              </Link>
            )}
            <Button
              variant={calculatorTab ? "secondary" : "primary"}
              onClick={() =>
                router.push(
                  "/asistente?q=" +
                    encodeURIComponent("Explícame " + card.title + " según " + card.norm_code),
                )
              }
            >
              <MessageSquare size={16} /> Preguntar al asistente
            </Button>
            {!locked && <ShareResult sheet={cardSheet(card)} diagramScope=".detail-layout" />}
          </div>

          {related.length > 0 && (
            <section className="related-section">
              <div className="eyebrow">Misma disciplina</div>
              <div className="related-grid">
                {related.map((relatedCard) => (
                  <Link
                    href={"/normativa/" + relatedCard.slug}
                    className="related-card"
                    key={relatedCard.slug}
                  >
                    <span className="mono">{relatedCard.norm_code}</span>
                    <strong>{displayCardTitle(relatedCard.title, relatedCard.category)}</strong>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </section>
      </div>

      {locked && (
        <div className="pro-overlay">
          <div className="pro-overlay-card">
            <Lock size={20} className="text-accent" />
            <strong>Esta ficha es parte de TRAZZO Pro</strong>
            <p>Activa Estudiante o Pro para consultar el criterio completo.</p>
            <Button variant="primary" onClick={() => setPaywall(true)}>
              Ver planes
            </Button>
          </div>
        </div>
      )}
      {paywall && <PaywallModal onClose={() => setPaywall(false)} />}
    </div>
  );
}

function DetailState({ message }: { message: string }) {
  return (
    <div className="state-panel">
      <p>{message}</p>
      <Link className="btn" href="/normativa">
        Volver a normativa
      </Link>
    </div>
  );
}
