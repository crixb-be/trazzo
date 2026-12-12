"use client";

import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { ChevronDown, Search } from "@/components/ui/icons";
import definitions from "@/data/rne/definitions.json";
import { searchA130, type A130Article } from "@/lib/normativa/a130-index";

export function A130Index() {
  const [query, setQuery] = useState("");
  const [articles, setArticles] = useState<readonly A130Article[]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function load() {
    if (articles || loading) return;
    setLoading(true);
    setFailed(false);
    try {
      setArticles((await import("@/data/rne/a130-articles.json")).default);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  const results = articles && searchA130(articles, query);
  return (
    <details
      className="norm-reference-index"
      onToggle={(event) => {
        if (event.currentTarget.open) void load();
      }}
    >
      <summary>
        Índice de artículos (218)
        <span>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </summary>
      <div className="norm-reference-content">
        <p className="muted small">
          El texto extraído puede omitir tablas gráficas y ecuaciones. Consulta la página del PDF
          para revisar las figuras y el formato. Este índice corresponde al PDF contrastado y no
          consolida modificatorias posteriores.
        </p>
        {loading && (
          <p className="muted small" role="status">
            Cargando artículos…
          </p>
        )}
        {failed && (
          <div>
            <p role="alert">No se pudo cargar el índice de artículos.</p>
            <Button size="sm" onClick={() => void load()}>
              Reintentar
            </Button>
          </div>
        )}
        {results && (
          <>
            <div className="search-box">
              <Search size={16} aria-hidden="true" />
              <Input
                type="search"
                aria-label="Buscar artículo por número o término"
                placeholder="Número de artículo o término"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <p className="muted small" role="status">
              {results.length === 1 ? "1 artículo" : results.length + " artículos"}
            </p>
            {results.map(({ article, page, text }) => (
              <details className="norm-reference-item" key={article}>
                <summary>
                  Artículo {article} · página PDF {page}
                  <span>
                    <ChevronDown size={16} aria-hidden="true" />
                  </span>
                </summary>
                <p className="norm-reference-text">{text}</p>
              </details>
            ))}
          </>
        )}
      </div>
    </details>
  );
}

export function G040Definitions() {
  return (
    <details className="norm-reference-index">
      <summary>
        Definiciones ({definitions.length})
        <span>
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </summary>
      <div className="norm-reference-content">
        {definitions.map(({ term, page, text }) => (
          <details className="norm-reference-item" key={term}>
            <summary>
              {term} · página PDF {page}
              <span>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </summary>
            <p className="norm-reference-text">{text}</p>
          </details>
        ))}
      </div>
    </details>
  );
}
