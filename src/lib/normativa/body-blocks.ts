import { tokenize } from "@/lib/search/normalize";

type BodyRow = { label: string; value: string };
type BodyBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "table"; headers: [string, string]; rows: BodyRow[] };

const occupancyValue = /^([+-]?\d+(?:[.,]\d+)?)\s*m[²2]\s+por\s+persona\.?$/i;

export function parseBodyBlocks(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];
  let rows: BodyRow[] = [];

  function finishTable() {
    if (!rows.length) return;
    const occupancy = rows.every(({ value }) => occupancyValue.test(value));
    blocks.push({
      kind: "table",
      headers: occupancy ? ["Uso", "m² por persona"] : ["Concepto", "Valor"],
      rows: occupancy
        ? rows.map(({ label, value }) => ({ label, value: value.replace(occupancyValue, "$1") }))
        : rows,
    });
    rows = [];
  }

  for (const line of body.split(/\r?\n/)) {
    const text = line.trim();
    const row = /^·\s*([^\s:][^:]*):\s*(\S.*)$/.exec(text);
    if (row) {
      rows.push({ label: row[1].trim(), value: row[2] });
    } else {
      finishTable();
      if (text) blocks.push({ kind: "paragraph", text });
    }
  }
  finishTable();
  return blocks;
}

export function isSummaryRedundant(summary: string, firstParagraph: string): boolean {
  const words = (text: string) =>
    new Set(
      tokenize(text.replace(/[.,](?=\s|$)/g, ""), true).map((word) =>
        word.replace(/([a-z]{4,})s$/, "$1"),
      ),
    );
  const summaryWords = [...words(summary)];
  const paragraphWords = words(firstParagraph);
  return (
    summaryWords.length > 0 &&
    summaryWords.filter((word) => paragraphWords.has(word)).length / summaryWords.length >= 0.6
  );
}
