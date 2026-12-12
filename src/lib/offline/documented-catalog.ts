import { RNE_CARDS, type RneCard } from "@/data/seed-rne";

const documentedCards = new Map(
  RNE_CARDS.filter(({ source_sha256 }) => source_sha256).map((card) => [card.slug, card]),
);

export function documentedCatalog(remote: RneCard[]): RneCard[] {
  return remote.map((card) => documentedCards.get(card.slug) ?? card);
}

export function catalogRow(card: RneCard) {
  const { source_document, source_page, source_sha256, ...row } = card;
  if (source_document) {
    row.legal_note += `\nFuente: ${source_document}; página PDF ${source_page}; SHA-256 ${source_sha256}.`;
  }
  return row;
}
