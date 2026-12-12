import { createDiagramScale, DiagramFrame, finiteOr } from "./DiagramFrame";
import { Dimension } from "./Dimension";

export interface StairStepProps {
  risers?: number;
  risersPerFlight?: readonly number[];
  riserHeight?: number;
  cp?: number;
  tread?: number;
  p?: number;
  width?: number;
  highlight?: "height" | "width" | "tread" | "";
}

const LANDING = 0.6;
const HANDRAIL_HEIGHT = 0.85;

export function StairStep({
  risers = 7,
  risersPerFlight,
  riserHeight,
  cp,
  tread,
  p,
  width = 0.9,
  highlight = "",
}: StairStepProps) {
  const flights = risersPerFlight?.length
    ? risersPerFlight
    : [Math.round(Math.min(40, Math.max(2, finiteOr(risers, 7))))];
  const safeRisers = flights.reduce((total, count) => total + count, 0);
  const safeCp = Math.max(0.05, finiteOr(riserHeight ?? cp, 0.17));
  const safeTread = Math.max(0.2, finiteOr(tread ?? p, 0.29));
  const safeWidth = Math.max(0.6, finiteOr(width, 0.9));
  const landingLength = Math.max(safeWidth, 1.2);
  const blondel = 2 * safeCp + safeTread;
  const totalRise = safeRisers * safeCp;
  const treadCount = safeRisers - flights.length;
  const flightRun = treadCount * safeTread;
  const totalRun = flightRun + (flights.length - 1) * landingLength;
  const frameWidth = LANDING * 2 + totalRun;
  const frameHeight = totalRise + HANDRAIL_HEIGHT + 0.1;
  const scale = createDiagramScale(frameWidth, frameHeight);
  const base = frameHeight;
  const start = LANDING;
  const end = frameWidth;
  const top = base - totalRise;
  const heightHighlighted = highlight === "height";
  const hasLandings = flights.length > 1;
  const profile = [`M 0 ${scale(base)}`, `L ${scale(start)} ${scale(base)}`];
  let flightStart = start;
  let risersDrawn = 0;

  const flightGeometry = flights.map((count, flightIndex) => {
    const firstX = flightStart;
    const lastX = firstX + (count - 1) * safeTread;
    const firstY = base - (risersDrawn + 1) * safeCp;
    const lastY = base - (risersDrawn + count) * safeCp;
    const hasLanding = flightIndex < flights.length - 1;
    const landingEnd = hasLanding ? lastX + landingLength : end;
    const riserPoints = Array.from({ length: count }, (_, index) => {
      const x = firstX + index * safeTread;
      const y = firstY - index * safeCp;
      profile.push(`L ${scale(x)} ${scale(y)}`);
      profile.push(`L ${scale(index < count - 1 ? x + safeTread : landingEnd)} ${scale(y)}`);
      return { x, y };
    });
    risersDrawn += count;
    flightStart = landingEnd;
    return { firstX, firstY, lastX, lastY, hasLanding, landingEnd, riserPoints };
  });
  profile.push(`L ${scale(end)} ${scale(base)} Z`);

  const insetWidth = 140 / (scale(1) || 1);
  const insetHeight = 64 / (scale(1) || 1);
  const insetTone = highlight === "width" ? "var(--highlight)" : "var(--muted)";

  return (
    <DiagramFrame
      widthMeters={frameWidth}
      heightMeters={frameHeight}
      scale={scale}
      title="ESCALERA / 2cp+p"
      normReference="A.010-2021 · art.23.2"
      ariaLabel={`Sección de escalera con ${safeRisers} contrapasos de ${safeCp.toFixed(3)} m y ${treadCount} pasos de ${safeTread.toFixed(2)} m${hasLandings ? `, en ${flights.length} tramos` : ""}`}
      annotationSpace={hasLandings || heightHighlighted ? 36 : 0}
      notes={[
        `${safeRisers} CONTRAPASOS · ANCHO ${safeWidth.toFixed(2)} m`,
        ...(hasLandings ? [`${flights.length} tramos`] : []),
        `cp ${safeCp.toFixed(3)} · p ${safeTread.toFixed(2)} · 2cp+p = ${blondel.toFixed(3)} m`,
      ]}
    >
      <path
        d={profile.join(" ")}
        fill="var(--accent)"
        fillOpacity="0.12"
        stroke="var(--text)"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {flightGeometry.map(
        ({ firstX, firstY, lastX, lastY, hasLanding, landingEnd, riserPoints }) => {
          const railStartY = scale(firstY - HANDRAIL_HEIGHT);
          const railEndY = scale(lastY - HANDRAIL_HEIGHT);
          return (
            <g key={firstX}>
              {heightHighlighted &&
                riserPoints.map(({ x, y }) => (
                  <line
                    key={x}
                    x1={scale(x)}
                    y1={scale(y + safeCp)}
                    x2={scale(x)}
                    y2={scale(y)}
                    stroke="var(--highlight)"
                    strokeWidth="2.5"
                  />
                ))}
              <path
                d={[
                  `M ${scale(firstX - 0.3)} ${railStartY}`,
                  `L ${scale(firstX)} ${railStartY}`,
                  `L ${scale(lastX)} ${railEndY}`,
                  `L ${scale(lastX + 0.3)} ${railEndY}`,
                ].join(" ")}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
              />
              <path
                d={`M ${scale(firstX)} ${scale(firstY)} V ${railStartY} M ${scale(lastX)} ${scale(lastY)} V ${railEndY}`}
                fill="none"
                stroke="var(--text)"
                strokeWidth="1"
              />
              {hasLanding && (
                <g className="stair-landing">
                  <line
                    x1={scale(lastX)}
                    x2={scale(landingEnd)}
                    y1={scale(lastY)}
                    y2={scale(lastY)}
                    stroke="var(--accent)"
                    strokeWidth="2"
                  />
                  <text
                    x={scale((lastX + landingEnd) / 2)}
                    y={scale(lastY) + 14}
                    dominantBaseline="hanging"
                    textAnchor="middle"
                    className="diagram-mono"
                  >
                    Descanso
                  </text>
                </g>
              )}
            </g>
          );
        },
      )}
      <Dimension
        x1={start}
        y1={base}
        x2={start + totalRun}
        y2={base}
        label={
          hasLandings
            ? `Desarrollo con descansos = ${totalRun.toFixed(2)} m`
            : `${treadCount} × ${safeTread.toFixed(2)} = ${flightRun.toFixed(2)} m`
        }
      />
      <Dimension
        x1={end}
        y1={base}
        x2={end}
        y2={top}
        label={
          highlight === "height"
            ? `Altura piso a piso = ${totalRise.toFixed(2)} m`
            : `${totalRise.toFixed(2)} m`
        }
        orientation="vertical"
        tone={highlight === "height" ? "highlight" : "default"}
      />
      <Dimension
        x1={start}
        y1={base}
        x2={start}
        y2={base - safeCp}
        label={heightHighlighted ? "" : `cp ${safeCp.toFixed(2)}`}
        offset={-18}
        orientation="vertical"
        tone={heightHighlighted ? "highlight" : "default"}
      />
      {heightHighlighted && (
        <text x="0" y={scale(base) + 52} className="diagram-mono diagram-highlight-label">
          {`Contrapaso (cp) = ${safeCp.toFixed(3)} m`}
        </text>
      )}
      {highlight === "tread" && (
        <Dimension
          x1={start + safeTread}
          y1={base - safeCp}
          x2={start + 2 * safeTread}
          y2={base - safeCp}
          label={`Paso (p) = ${safeTread.toFixed(2)} m`}
          offset={-18}
          tone="highlight"
        />
      )}
      <g transform={`translate(6 6)`}>
        <rect
          width={scale(insetWidth)}
          height={scale(insetHeight)}
          fill="var(--surface)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text x="6" y="13" className="diagram-reference">
          PLANTA
        </text>
        <line
          x1="10"
          y1="24"
          x2={scale(insetWidth) - 10}
          y2="24"
          stroke={insetTone}
          strokeWidth="1.5"
        />
        <line
          x1="10"
          y1={scale(insetHeight) - 14}
          x2={scale(insetWidth) - 10}
          y2={scale(insetHeight) - 14}
          stroke={insetTone}
          strokeWidth="1.5"
        />
        {[0, 1, 2, 3].map((index) => (
          <line
            key={index}
            x1={22 + index * 20}
            y1="28"
            x2={22 + index * 20}
            y2={scale(insetHeight) - 18}
            stroke="var(--border)"
            strokeWidth="1"
          />
        ))}
        <Dimension
          x1={insetWidth - 0.12}
          y1={0.12}
          x2={insetWidth - 0.12}
          y2={insetHeight - 0.12}
          label=""
          orientation="vertical"
          tone={highlight === "width" ? "highlight" : "default"}
          offset={-10}
        />
        {/* Horizontal label under the inset: a rotated one overflowed the small box. */}
        <text
          x="0"
          y={scale(insetHeight) + 14}
          className={
            highlight === "width" ? "diagram-mono diagram-highlight-label" : "diagram-mono"
          }
        >
          {`Ancho libre = ${safeWidth.toFixed(2)} m`}
        </text>
      </g>
    </DiagramFrame>
  );
}
