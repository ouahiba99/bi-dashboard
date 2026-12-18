import { useMemo } from "react";
import { buildCatalogInsightBrief } from "../domain/insights";
import type { Product, Source } from "../services/catalog";

export function DecisionBrief({ products, source, loading }: { products: Product[]; source: Source; loading: boolean }) {
  const brief = useMemo(() => buildCatalogInsightBrief(products, source), [products, source]);

  return (
    <section className="decision-brief" aria-labelledby="decision-brief-title">
      <div className="decision-brief-header">
        <div>
          <p className="eyebrow">Decision support · current filtered sample</p>
          <h2 id="decision-brief-title">What the data is telling you</h2>
          <p className="decision-brief-context">{loading ? "Refreshing the current sample…" : brief.context}</p>
        </div>
        <span className="brief-source">{source.replace(/([a-z])([A-Z])/g, "$1 $2")}</span>
      </div>
      {loading ? (
        <div className="brief-skeleton" role="status">Updating the insight brief…</div>
      ) : products.length === 0 ? (
        <p className="brief-empty">{brief.headline}</p>
      ) : (
        <>
          <h3 className="brief-headline">{brief.headline}</h3>
          <div className="brief-cards">
            {brief.cards.map((card) => (
              <article className={`brief-card ${card.tone}`} key={card.label}>
                <span>{card.label}</span>
                <strong>{card.value}</strong>
                <p>{card.detail}</p>
              </article>
            ))}
          </div>
          <p className="brief-caveat"><strong>Interpretation note</strong> {brief.caveat}</p>
        </>
      )}
    </section>
  );
}
