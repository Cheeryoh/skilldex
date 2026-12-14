import type { Metadata } from "next";
import Link from "next/link";
import { getTaxonomyView } from "@/lib/taxonomy-store";
import styles from "./taxonomy.module.css";

export const metadata: Metadata = { title: "Public taxonomies" };

type Query = NonNullable<Parameters<typeof getTaxonomyView>[0]>;
type View = Awaited<ReturnType<typeof getTaxonomyView>>;
type SearchParams = Record<string, string | string[] | undefined>;

const numberFormat = new Intl.NumberFormat("en-US");
const directionLabels = { incoming: "Incoming", outgoing: "Outgoing" };

function first(value: SearchParams[string]) {
  return Array.isArray(value) ? value[0] : value;
}

function readQuery(params: SearchParams): Query {
  const page = Number(first(params.page));
  return {
    source: first(params.source),
    kind: first(params.kind),
    q: first(params.q),
    selected: first(params.selected),
    page: Number.isSafeInteger(page) && page > 0 ? page : undefined,
  };
}

function browseLink(query: Query, fragment?: string) {
  const params = new URLSearchParams();
  if (query.source) params.set("source", query.source);
  if (query.kind) params.set("kind", query.kind);
  if (query.q) params.set("q", query.q);
  if (query.selected) params.set("selected", query.selected);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  return `/taxonomy${params.size ? `?${params}` : ""}${fragment ? `#${fragment}` : ""}`;
}

function prettyLabel(value: string) {
  const spaced = value.replaceAll(/[-_]+/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const requested = readQuery(await searchParams);
  const view = await getTaxonomyView(requested);
  const selected = view.selected;
  const currentSource = view.sources.find((source) => source.id === view.source);
  const context = { source: view.source, kind: view.kind, q: view.query, page: view.page, selected: selected?.id };
  const pageCount = Math.max(1, Math.ceil(view.total / view.pageSize));
  const startIndex = (view.page - 1) * view.pageSize + 1;
  const endIndex = startIndex + view.items.length - 1;

  return (
    <div className={styles.library}>
      <header className="section-intro">
        <h1>Public taxonomies</h1>
        <p>Browse external O*NET occupations and NICE work roles. Open an industry role to work on its SkillDex taxonomy.</p>
      </header>

      {view.sources.length > 0 && (
        <nav className={styles.sources} aria-label="Taxonomy sources">
          {view.sources.map((source) => (
            <Link
              aria-current={source.id === view.source ? "page" : undefined}
              href={browseLink({ source: source.id })}
              key={source.id}
              prefetch={false}
            >
              {source.label}
            </Link>
          ))}
        </nav>
      )}

      {currentSource && (
        <div className={styles.attribution}>
          <p>
            {[currentSource.label, currentSource.version].filter(Boolean).join(" · ")}
            {view.available && ` · ${numberFormat.format(currentSource.nodeCount)} concepts · ${numberFormat.format(currentSource.edgeCount)} relationships`}
          </p>
          <div>
            <a href={currentSource.url}>Source publisher</a>
            <a href={currentSource.licenseUrl} title="Read source reuse terms">{currentSource.licenseLabel}</a>
          </div>
        </div>
      )}

      {view.available ? (
        <>
          <form className={styles.filters} action="/taxonomy" method="get" key={JSON.stringify([view.source, view.query, view.kind])}>
            <input type="hidden" name="source" value={view.source} />
            <label>
              <span>Search concepts</span>
              <input type="search" name="q" defaultValue={view.query} placeholder="Concept title or ID" />
            </label>
            <label>
              <span>Concept type</span>
              <select name="kind" defaultValue={view.kind}>
                <option value="all">All concept types</option>
                {view.kinds.filter((kind) => kind.id !== "all").map((kind) => (
                  <option value={kind.id} key={kind.id}>{prettyLabel(kind.id)} ({numberFormat.format(kind.count)})</option>
                ))}
              </select>
            </label>
            <button className={styles.searchButton} type="submit">Search</button>
            <Link href={browseLink({ source: view.source })} prefetch={false}>Reset filters</Link>
          </form>

          <div className={styles.content}>
            <section id="results" tabIndex={-1} className={styles.panel} aria-labelledby="taxonomy-results">
              <div className={styles.panelHeader}>
                <h2 id="taxonomy-results">Concepts</h2>
                {view.items.length > 0 && (
                  <span>{numberFormat.format(startIndex)}–{numberFormat.format(endIndex)} of {numberFormat.format(view.total)}</span>
                )}
              </div>
              {view.items.length ? (
                <ul className={styles.concepts}>
                  {view.items.map((item) => (
                    <li key={item.id}>
                      <Link
                        className={styles.conceptLink}
                        aria-current={item.id === selected?.id ? "true" : undefined}
                        href={browseLink({ ...context, selected: item.id }, "concept")}
                        prefetch={false}
                      >
                        <strong>{item.label}</strong>
                        <span>{prettyLabel(item.kind)} <span aria-hidden="true">·</span> <code>{item.id}</code></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className={styles.empty}>No concepts match the current filters.</p>}
              {pageCount > 1 && (
                <nav className={styles.pagination} aria-label="Concept result pages">
                  {view.page > 1 ? (
                    <Link href={browseLink({ ...context, page: view.page - 1 }, "results")} prefetch={false} rel="prev">Previous</Link>
                  ) : <span>Previous</span>}
                  <span>Page {numberFormat.format(view.page)} of {numberFormat.format(pageCount)}</span>
                  {view.page < pageCount ? (
                    <Link href={browseLink({ ...context, page: view.page + 1 }, "results")} prefetch={false} rel="next">Next</Link>
                  ) : <span>Next</span>}
                </nav>
              )}
            </section>

            {selected ? (
              <SelectedConcept view={view} context={context} selected={selected} />
            ) : (
              <section id="concept" className={`${styles.panel} ${styles.detail}`} aria-labelledby="taxonomy-detail">
                <div className={styles.detailIntro}>
                  <h2 id="taxonomy-detail">Concept details</h2>
                  <p className={styles.description}>{requested.selected ? "The requested concept is unavailable in this source." : "Select a concept to read its details and relationships."}</p>
                </div>
              </section>
            )}
          </div>
          <p className={styles.scope}>
            {view.source === "onet"
              ? "Source data from the U.S. Department of Labor, Employment and Training Administration. SkillDex groups selected O*NET tables as concepts and relationships. Rating links omit numeric scores."
              : "Source data from NIST NICE. Projection is the publisher’s relationship label. The browser shows it in the original direction."}
          </p>
        </>
      ) : (
        <section className={`${styles.panel} ${styles.unavailable}`} aria-labelledby="taxonomy-unavailable">
          <h2 id="taxonomy-unavailable">Taxonomy data is unavailable</h2>
          <p>Import the source data using the taxonomy setup steps in <code>README.md</code>, then refresh this page.</p>
          <Link href="/sources">View data sources</Link>
        </section>
      )}
    </div>
  );
}

function SelectedConcept({ view, context, selected }: { view: View; context: Query; selected: NonNullable<View["selected"]> }) {
  return (
    <section id="concept" tabIndex={-1} className={`${styles.panel} ${styles.detail}`} aria-labelledby="taxonomy-detail">
      <div className={styles.detailIntro}>
        <a className={styles.backToResults} href="#results">Back to results</a>
        <p className={styles.conceptType}>{prettyLabel(selected.kind)} <span aria-hidden="true">·</span> <code>{selected.id}</code></p>
        <h2 id="taxonomy-detail">{selected.label}</h2>
        {selected.description && <p className={styles.description}>{selected.description}</p>}
      </div>
      <div className={styles.relatedHeader}>
        <h3>Source relationships</h3>
        <span>{numberFormat.format(view.relatedCount)}</span>
      </div>
      {view.relatedCount > view.related.length && (
        <p className={styles.relatedNote}>Showing {numberFormat.format(view.related.length)} of {numberFormat.format(view.relatedCount)} relationships.</p>
      )}
      {view.related.length ? (
        <ul className={styles.concepts}>
          {view.related.map(({ node, type, direction }) => (
            <li key={JSON.stringify([node.id, type, direction])}>
              <Link className={styles.conceptLink} href={browseLink({ ...context, selected: node.id }, "concept")} prefetch={false}>
                <span className={styles.relationLabel}>{directionLabels[direction]} <span aria-hidden="true">·</span> {type}</span>
                <strong>{node.label}</strong>
                <span>{prettyLabel(node.kind)} <span aria-hidden="true">·</span> <code>{node.id}</code></span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>This concept has no relationships in the imported source.</p>}
    </section>
  );
}
