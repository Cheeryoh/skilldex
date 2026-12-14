import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import definitions from "./taxonomy-sources.json";

export interface TaxonomyNode {
  id: string;
  kind: string;
  label: string;
  description?: string;
}

interface TaxonomyEdge {
  fromId: string;
  toId: string;
  type: string;
}

export interface TaxonomySource {
  id: string;
  label: string;
  version: string;
  url: string;
  licenseLabel: string;
  licenseUrl: string;
  nodeCount: number;
  edgeCount: number;
}

export interface TaxonomyQuery {
  source?: string;
  kind?: string;
  q?: string;
  selected?: string;
  page?: number;
}

type RelatedNode = { type: string; direction: "incoming" | "outgoing"; node: TaxonomyNode };
type Definition = (typeof definitions)[number];

interface Snapshot {
  schemaVersion: number;
  source: string;
  version: string;
  inputSha256: string;
  nodes: TaxonomyNode[];
  edges: TaxonomyEdge[];
}

interface Library {
  nodes: TaxonomyNode[];
  index: Map<string, TaxonomyNode>;
  edges: TaxonomyEdge[];
  kinds: Array<{id: string; count: number}>;
  related: Map<string, RelatedNode[]>;
}

const pageSize = 30;
const maxRelations = 120;
const snapshots = new Map<string, { key: string; pending: Promise<Library> }>();
const alphabetic = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

function indexSnapshot(data: Snapshot, definition: Definition): Library {
  if (
    data?.schemaVersion !== 1 || data.source !== definition.id ||
    data.version !== definition.version || data.inputSha256 !== definition.sha256 ||
    !Array.isArray(data.nodes) || !Array.isArray(data.edges)
  ) {
    throw new Error(`The ${definition.label} snapshot did not match the pinned registry.`);
  }
  const nodes = data.nodes.sort((a, b) => alphabetic.compare(a.label, b.label) || a.id.localeCompare(b.id, "en"));
  const index = new Map(nodes.map((node) => [node.id, node]));
  const counts = new Map<string, number>();
  for (const { kind } of nodes) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const kinds = [...counts].map(([id, count]) => ({ id, count }))
    .sort((a, b) => a.id === definition.initialKind ? -1 : b.id === definition.initialKind ? 1 : a.id.localeCompare(b.id));
  const related = new Map<string, RelatedNode[]>();
  for (const edge of data.edges) {
    const from = index.get(edge.fromId);
    const to = index.get(edge.toId);
    if (!from || !to) throw new Error(`The ${definition.label} snapshot has an unresolved relationship.`);
    const outgoing = related.get(from.id) ?? [];
    outgoing.push({ type: edge.type, direction: "outgoing", node: to });
    related.set(from.id, outgoing);
    const incoming = related.get(to.id) ?? [];
    incoming.push({ type: edge.type, direction: "incoming", node: from });
    related.set(to.id, incoming);
  }
  return { nodes, index, edges: data.edges, kinds, related };
}

async function loadLibrary(definition: Definition): Promise<Library | null> {
  const directory = resolve(/*turbopackIgnore: true*/ process.env.SKILLDEX_TAXONOMY_DIR || ".skilldex/taxonomy");
  const path = join(directory, "snapshots", `${definition.id}-${definition.version}.json`);
  const stats = await stat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!stats) return null;
  const key = `${stats.mtimeMs}:${stats.size}`;
  const previous = snapshots.get(path);
  if (previous?.key === key) return previous.pending;

  const pending = readFile(path, "utf8")
    .then((raw) => indexSnapshot(JSON.parse(raw) as Snapshot, definition));
  snapshots.set(path, { key, pending });
  try {
    return await pending;
  } catch (error) {
    if (snapshots.get(path)?.pending === pending) snapshots.delete(path);
    throw error;
  }
}

export async function getTaxonomyView(input: TaxonomyQuery) {
  const sourceIndex = Math.max(0, definitions.findIndex((source) => source.id === input.source));
  const definition = definitions[sourceIndex];
  const libraries = await Promise.all(definitions.map(loadLibrary));
  const library = libraries[sourceIndex];
  const sources: TaxonomySource[] = definitions.map(({ id, label, version, url, licenseLabel, licenseUrl }, index) => ({
    id, label, version, url, licenseLabel, licenseUrl,
    nodeCount: libraries[index]?.nodes.length ?? 0,
    edgeCount: libraries[index]?.edges.length ?? 0,
  }));
  const kinds = library?.kinds ?? [];
  const kind = input.kind && (input.kind === "all" || kinds.some(({ id }) => id === input.kind))
    ? input.kind
    : definition.initialKind;
  const query = input.q?.trim().slice(0, 120) ?? "";
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = library?.nodes.filter((node) => {
    if (kind !== "all" && node.kind !== kind) return false;
    const text = `${node.id} ${node.label}`.toLowerCase();
    return terms.every((term) => text.includes(term));
  }) ?? [];
  const exactMatch = results.findIndex((node) => node.id.toLowerCase() === query.toLowerCase());
  if (exactMatch > 0) results.unshift(...results.splice(exactMatch, 1));
  const lastPage = Math.max(1, Math.ceil(results.length / pageSize));
  const page = input.page && Number.isSafeInteger(input.page) ? Math.min(lastPage, Math.max(1, input.page)) : 1;
  const selected = input.selected ? library?.index.get(input.selected) ?? null : null;
  const related = selected ? library?.related.get(selected.id) ?? [] : [];
  const displayRelations = [...related].sort((a, b) =>
    a.direction.localeCompare(b.direction) || a.type.localeCompare(b.type) ||
    alphabetic.compare(a.node.label, b.node.label),
  );
  return {
    sources, available: library !== null, source: definition.id, kind, query,
    total: results.length, page, pageSize, kinds,
    items: results.slice((page - 1) * pageSize, page * pageSize),
    selected, related: displayRelations.slice(0, maxRelations), relatedCount: related.length,
  };
}
