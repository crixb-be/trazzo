import { normalize } from "@/lib/search/normalize";

export interface A130Article {
  article: number;
  page: number;
  text: string;
}

export function searchA130(
  articles: readonly A130Article[],
  query: string,
): readonly A130Article[] {
  const term = normalize(query);
  if (!term) return articles;
  if (/^\d+$/.test(query.trim())) {
    return articles.filter(({ article }) => article === Number(query));
  }
  return articles.filter(({ text }) => normalize(text).includes(term));
}
