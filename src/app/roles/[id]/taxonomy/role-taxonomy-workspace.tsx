"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import {
  industries,
  type Proficiency,
  type Requirement,
  type RoleDetail,
  type RoleSeed,
  type RoleTaxonomy,
  type RoleTaxonomyEdge,
  type RoleTaxonomyNode,
} from "@/lib/contracts";
import { isRoleTaxonomyEdgeAllowed, proficiencyLabels, roleTaxonomyEdgeLabels, roleTaxonomyNodeLabels } from "@/lib/role-taxonomy";
import { TaxonomyGuide, type TaxonomyExample } from "./taxonomy-guide";
import styles from "./role-taxonomy.module.css";

type NodeKind = RoleTaxonomyNode["kind"];
type EdgeType = RoleTaxonomyEdge["type"];
type Entity = { id: string; kind: NodeKind | "skill"; title: string };
type NodeDraft = { id?: string; kind: NodeKind; title: string; description: string; proficiency: Proficiency };

const emptyTaxonomy: RoleTaxonomy = { nodes: [], edges: [] };
const newNode: NodeDraft = { kind: "competency", title: "", description: "", proficiency: "guided" };
const nodeKinds: NodeKind[] = ["competency", "behavior", "knowledge-area", "topic"];
const edgeTypes: EdgeType[] = ["includes", "demonstrates", "underpins", "covers", "draws-on"];
const proficiencyRank: Record<Proficiency, number> = { guided: 1, independent: 2, lead: 3 };

async function readRole(response: Response): Promise<RoleDetail> {
  if (response.ok) return response.json();
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? `Request failed (${response.status}).`);
}

function readError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function RoleTaxonomyWorkspace({ id, requestedVersion }: { id: string; requestedVersion?: string }) {
  const rolePath = `/roles/${encodeURIComponent(id)}`;
  const path = `${rolePath}/taxonomy`;
  const endpoint = `/api${rolePath}`;
  const [detail, setDetail] = useState<RoleDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const savingRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(readRole)
      .then((result) => { if (!controller.signal.aborted) setDetail(result); })
      .catch((error: unknown) => { if (!controller.signal.aborted) setLoadError(readError(error)); });
    return () => controller.abort();
  }, [endpoint, loadAttempt]);

  async function saveTaxonomy(taxonomy: RoleTaxonomy) {
    if (savingRef.current || !detail || detail.role.status !== "draft" || requestedVersion !== undefined) return false;
    savingRef.current = true;
    setSaving(true);
    setSaveError("");
    setNotice("");
    try {
      const updated = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save-taxonomy", expectedRevision: detail.role.revision, taxonomy }),
      }).then(readRole);
      setDetail(updated);
      setNotice(`Taxonomy saved at revision ${updated.role.revision}.`);
      return true;
    } catch (error) {
      setSaveError(readError(error));
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (loadError) {
    return (
      <section className={styles.panel}>
        <h1>Role taxonomy unavailable</h1>
        <p role="alert">{loadError}</p>
        <div className={styles.actions}>
          <button className={styles.secondary} onClick={() => { setLoadError(""); setLoadAttempt((attempt) => attempt + 1); }}>Try again</button>
          <Link href={rolePath}>Back to role workspace</Link>
        </div>
      </section>
    );
  }
  if (!detail) return <p role="status">Loading role taxonomy…</p>;

  const { role, releases } = detail;
  const release = requestedVersion === undefined ? undefined : releases.find((entry) => String(entry.version) === requestedVersion);
  const profile = requestedVersion === undefined ? role : release?.profile;
  const metadata = profile ?? role;
  const editable = requestedVersion === undefined && role.status === "draft";
  const status = release ? `Published version ${release.version} · Revision ${release.sourceRevision}` : `${role.status === "review" ? "In review" : role.status === "published" ? "Published" : "Draft"} · Revision ${role.revision}`;

  return (
    <div className={styles.workspace}>
      <header className={styles.header}>
        <Link href={rolePath}>← Back to role workspace</Link>
        <p className={styles.metadata}>{industries[metadata.industry]} · {metadata.site} · {metadata.level}</p>
        <h1>{metadata.title}</h1>
        <p className={styles.subtitle}>Role taxonomy</p>
        {profile && <p className={styles.status}>{status}</p>}
      </header>

      {(releases.length > 0 || requestedVersion !== undefined) && (
        <nav className={styles.versions} aria-label="Taxonomy versions">
          <Link aria-current={requestedVersion === undefined ? "page" : undefined} href={path}>Current workspace</Link>
          {releases.slice().sort((a, b) => b.version - a.version).map((entry) => (
            <Link key={entry.version} aria-current={entry === release ? "page" : undefined} href={`${path}?version=${entry.version}`}>Version {entry.version}</Link>
          ))}
        </nav>
      )}

      {profile ? (
        <>
          {editable && (
            <details className={styles.panel}>
              <summary className={styles.summary}>Edit role taxonomy</summary>
              <p className={styles.helper}>Add competencies, behaviors and knowledge topics here. Edit skills in the role workspace.</p>
              <p className={styles.feedback} role="status">{saving ? "Saving taxonomy…" : notice}</p>
              {saveError && <p className={styles.error} role="alert">{saveError} Your entries are still in the editor.</p>}
              <TaxonomyEditor
                taxonomy={role.taxonomy ?? emptyTaxonomy}
                skills={role.requirements}
                saving={saving}
                saveTaxonomy={saveTaxonomy}
              />
            </details>
          )}
          <TaxonomyOutline profile={profile} />
        </>
      ) : (
        <section className={styles.panel}>
          <h2>Taxonomy version unavailable</h2>
          <p>Choose a published version or return to the current workspace.</p>
        </section>
      )}
    </div>
  );
}

const knowledgePageSize = 12;
const ungroupedId = ':ungrouped';

type SkillGroup = { id: string; title: string; description?: string; skills: Requirement[] };

export function TaxonomyOutline({ profile, initialQuery = "" }: { profile: RoleSeed; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [groupFilter, setGroupFilter] = useState("");
  const [knowledgeLimit, setKnowledgeLimit] = useState(knowledgePageSize);
  const headingId = useId();
  const knowledgePanel = useRef<HTMLElement>(null);
  const skillsPanel = useRef<HTMLElement>(null);
  const { nodes, edges } = profile.taxonomy ?? emptyTaxonomy;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const skillById = new Map(profile.requirements.map((skill) => [skill.id, skill]));
  const edgesFrom = new Map<string, RoleTaxonomyEdge[]>();
  const edgesTo = new Map<string, RoleTaxonomyEdge[]>();

  for (const edge of edges) {
    const outgoing = edgesFrom.get(edge.fromId) ?? [];
    const incoming = edgesTo.get(edge.toId) ?? [];
    outgoing.push(edge);
    incoming.push(edge);
    edgesFrom.set(edge.fromId, outgoing);
    edgesTo.set(edge.toId, incoming);
  }

  const groups: SkillGroup[] = nodes.filter((node) => node.kind === "competency").map((node) => ({
    id: node.id,
    title: node.title,
    description: node.description,
    skills: (edgesFrom.get(node.id) ?? []).flatMap((edge) => edge.type === "includes" ? (skillById.get(edge.toId) ?? []) : []),
  }));
  const groupedSkillIds = new Set(groups.flatMap((group) => group.skills.map((skill) => skill.id)));
  const ungrouped = profile.requirements.filter((skill) => !groupedSkillIds.has(skill.id));
  if (ungrouped.length) groups.push({ id: ungroupedId, title: "Skills without a competency", skills: ungrouped });
  const activeGroup = groups.some((group) => group.id === groupFilter) ? groupFilter : "";

  const knowledge = nodes.filter((node) => node.kind === "knowledge-area" || node.kind === "topic");
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const searching = terms.length > 0;
  function matches(...values: (string | undefined)[]) {
    const corpus = values.join(" ").toLowerCase();
    return terms.every((term) => corpus.includes(term));
  }

  function getBehaviors(skillId: string) {
    return (edgesFrom.get(skillId) ?? [])
      .flatMap((edge) => edge.type === "demonstrates" ? (nodeById.get(edge.toId) ?? []) : [])
      .sort((a, b) => proficiencyRank[a.proficiency ?? "guided"] - proficiencyRank[b.proficiency ?? "guided"]);
  }

  function findExample(): TaxonomyExample | undefined {
    for (const edge of edges) {
      if (edge.type !== "covers" && edge.type !== "underpins") continue;
      const knowledge = nodeById.get(edge.fromId);
      const skill = skillById.get(edge.toId);
      if (!knowledge || !skill) continue;
      const competencyEdge = (edgesTo.get(skill.id) ?? []).find((relation) => relation.type === "includes");
      return {
        knowledge: knowledge.title,
        relation: edge.type,
        skill: skill.skill,
        competency: competencyEdge && nodeById.get(competencyEdge.fromId)?.title,
        behaviorCount: getBehaviors(skill.id).length,
      };
    }
  }

  const visibleGroups = groups
    .filter((group) => !activeGroup || group.id === activeGroup)
    .map((group) => ({
      ...group,
      skills: group.skills.filter((skill) => matches(
        group.title,
        group.description,
        skill.skill,
        skill.task,
        ...getBehaviors(skill.id).flatMap((node) => [node.title, node.description]),
        ...(edgesTo.get(skill.id) ?? []).flatMap((edge) => {
          const source = nodeById.get(edge.fromId);
          return source ? [source.title] : [];
        }),
      )),
    }))
    .filter((group) => group.skills.length > 0 || matches(group.title, group.description));
  const visibleSkillCount = new Set(visibleGroups.flatMap((group) => group.skills.map((skill) => skill.id))).size;
  const unlinkedBehaviors = nodes.filter((node) => (
    node.kind === "behavior" && !(edgesTo.get(node.id) ?? []).some((edge) => edge.type === "demonstrates") && matches(node.title, node.description)
  ));
  const visibleKnowledge = knowledge.slice().reverse().filter((node) => matches(
    node.title,
    node.description,
    roleTaxonomyNodeLabels[node.kind],
    ...(edgesFrom.get(node.id) ?? []).flatMap((edge) => [
      roleTaxonomyEdgeLabels[edge.type],
      skillById.get(edge.toId)?.skill ?? nodeById.get(edge.toId)?.title,
    ]),
  ));

  function goTo(section: HTMLElement | null) {
    section?.focus({ preventScroll: true });
    section?.scrollIntoView({ block: "start" });
  }

  function openRelationship(title: string, section: HTMLElement | null) {
    setGroupFilter("");
    setQuery(title);
    setKnowledgeLimit(knowledgePageSize);
    goTo(section);
  }

  return (
    <>
      <TaxonomyGuide example={findExample()} />
      <div className={styles.browseControls}>
        <label>Search role taxonomy
          <input
            type="search"
            placeholder="Skill, behavior, or topic"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setKnowledgeLimit(knowledgePageSize); }}
          />
        </label>
        <label>Competency group
          <select value={activeGroup} onChange={(event) => setGroupFilter(event.target.value)}>
            <option value="">All groups</option>
            {groups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}
          </select>
        </label>
        <div className={styles.browseActions}>
          <button className={styles.secondary} type="button" onClick={() => goTo(skillsPanel.current)}>Browse skills</button>
          <button className={styles.secondary} type="button" onClick={() => goTo(knowledgePanel.current)}>Browse knowledge links</button>
        </div>
      </div>

      <section className={styles.panel} ref={skillsPanel} tabIndex={-1} aria-labelledby={`${headingId}-skills`}>
        <div className={styles.sectionTitle}>
          <h2 id={`${headingId}-skills`}>Competencies and skills</h2>
          <span aria-live="polite">{visibleSkillCount} of {profile.requirements.length} skills</span>
        </div>
        <div className={styles.groupList}>
          {visibleGroups.map((group, index) => (
            <details key={`${group.id}-${searching || Boolean(activeGroup)}`} className={styles.group} open={searching || Boolean(activeGroup) || index === 0 || undefined}>
              <summary className={styles.groupSummary}>
                <strong>{group.title}</strong>
                <span>{group.skills.length} {group.skills.length === 1 ? "skill" : "skills"}</span>
              </summary>
              {group.description && <p className={styles.groupDescription}>{group.description}</p>}
              {group.skills.length ? (
                <ul className={styles.entries}>
                  {group.skills.map((skill) => (
                    <li key={skill.id}>
                      <details className={styles.skill} open={searching || undefined}>
                        <summary className={styles.skillSummary}>
                          <strong>{skill.skill}</strong>
                          <ProficiencyLabel level={skill.proficiency} />
                        </summary>
                        <div className={styles.skillDetails}>
                          <p>{skill.task}</p>
                          <BehaviorList skill={skill} behaviors={getBehaviors(skill.id)} />
                          <ul className={styles.relationships} aria-label={`Knowledge supporting ${skill.skill}`}>
                            {(edgesTo.get(skill.id) ?? []).map((edge) => {
                              const source = nodeById.get(edge.fromId);
                              if (source?.kind !== "knowledge-area" && source?.kind !== "topic") return null;
                              return <li key={`${edge.type}-${edge.fromId}`}>
                                <button className={styles.relationshipLink} type="button" onClick={() => openRelationship(source.title, knowledgePanel.current)}>{source.title}</button>
                                <span>{roleTaxonomyEdgeLabels[edge.type].toLowerCase()} this skill</span>
                              </li>;
                            })}
                          </ul>
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              ) : <p className={styles.groupDescription}>No skills linked.</p>}
            </details>
          ))}
          {!activeGroup && unlinkedBehaviors.length > 0 && (
            <details className={styles.group} open={searching || undefined}>
              <summary className={styles.groupSummary}>
                <strong>Behaviors without a skill</strong><span>{unlinkedBehaviors.length}</span>
              </summary>
              <ul className={styles.rungs}>
                {unlinkedBehaviors.map((node) => <li key={node.id}><NodeSummary node={node} /></li>)}
              </ul>
            </details>
          )}
          {!visibleGroups.length && (activeGroup || !unlinkedBehaviors.length) && (
            <p className={styles.helper}>{searching || activeGroup ? "No skills match the current filters." : "This role has no competencies, skills, or behaviors recorded."}</p>
          )}
        </div>
      </section>

      <section className={styles.panel} ref={knowledgePanel} tabIndex={-1} aria-labelledby={`${headingId}-knowledge`}>
        <div className={styles.sectionTitle}>
          <h2 id={`${headingId}-knowledge`}>Knowledge and topics</h2>
          <span aria-live="polite">{Math.min(visibleKnowledge.length, knowledgeLimit)} of {visibleKnowledge.length} entries</span>
        </div>
        {visibleKnowledge.length ? (
          <div className={styles.knowledge}>
            {visibleKnowledge.slice(0, knowledgeLimit).map((node) => {
              const related = edgesFrom.get(node.id) ?? [];
              return (
                <details className={styles.knowledgeItem} key={node.id} open={searching || undefined}>
                  <summary className={styles.knowledgeSummary}>
                    <strong>{node.title}</strong>
                    <span>{roleTaxonomyNodeLabels[node.kind]} · {related.length} {related.length === 1 ? "link" : "links"}</span>
                  </summary>
                  <div className={styles.knowledgeDetails}>
                    {node.description && <p>{node.description}</p>}
                    {related.length ? (
                      <ul className={styles.relationships}>
                        {related.map((edge) => {
                          const title = skillById.get(edge.toId)?.skill ?? nodeById.get(edge.toId)?.title;
                          return title && <li key={`${edge.type}-${edge.toId}`}>
                            <span>{roleTaxonomyEdgeLabels[edge.type]}</span>
                            <button className={styles.relationshipLink} type="button" onClick={() => openRelationship(title, skillsPanel.current)}>{title}</button>
                          </li>;
                        })}
                      </ul>
                    ) : <p className={styles.helper}>No relationships recorded.</p>}
                  </div>
                </details>
              );
            })}
          </div>
        ) : <p className={styles.helper}>{searching ? "No knowledge entries match this search." : "This role has no knowledge areas or topics recorded."}</p>}
        {visibleKnowledge.length > knowledgeLimit && (
          <button className={`${styles.secondary} ${styles.loadMore}`} type="button" onClick={() => setKnowledgeLimit((limit) => limit + knowledgePageSize)}>
            Show {Math.min(knowledgePageSize, visibleKnowledge.length - knowledgeLimit)} more entries
          </button>
        )}
      </section>
    </>
  );
}

function ProficiencyLabel({ level }: { level: Proficiency }) {
  return <span className={styles.proficiency}>{proficiencyLabels[level]}</span>;
}

function BehaviorList({ skill, behaviors }: { skill: Requirement; behaviors: RoleTaxonomyNode[] }) {
  if (!behaviors.length) return null;
  return (
    <ul className={styles.rungs} aria-label={`Behaviors for ${skill.skill}`}>
      {behaviors.map((node) => <li key={node.id}><NodeSummary node={node} /></li>)}
    </ul>
  );
}

function NodeSummary({ node }: { node: RoleTaxonomyNode }) {
  return (
    <>
      <div className={styles.entryTitle}>
        <strong>{node.title}</strong>
        {node.proficiency && <ProficiencyLabel level={node.proficiency} />}
      </div>
      {node.description && <p>{node.description}</p>}
    </>
  );
}

function TaxonomyEditor({ taxonomy, skills, saving, saveTaxonomy }: {
  taxonomy: RoleTaxonomy;
  skills: Requirement[];
  saving: boolean;
  saveTaxonomy: (value: RoleTaxonomy) => Promise<boolean>;
}) {
  const [node, setNode] = useState<NodeDraft>(newNode);
  const [type, setType] = useState<EdgeType>("includes");
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const entities: Entity[] = [...taxonomy.nodes, ...skills.map((skill) => ({ id: skill.id, kind: "skill" as const, title: skill.skill }))];
  const endpointsKey = (fromId: string, toId: string) => `${fromId}\u0000${toId}`;
  const existingPairs = new Set(taxonomy.edges.filter((edge) => edge.type === type).map((edge) => endpointsKey(edge.fromId, edge.toId)));
  const isAvailable = (from: Entity, to: Entity) => isRoleTaxonomyEdgeAllowed(type, from.kind, to.kind) &&
    !existingPairs.has(endpointsKey(from.id, to.id));
  const sources = entities.filter((from) => entities.some((to) => isAvailable(from, to)));
  const from = sources.find((entity) => entity.id === sourceId);
  const targets = from ? entities.filter((to) => isAvailable(from, to)) : [];
  const to = targets.find((entity) => entity.id === targetId);

  function chooseNode(id: string) {
    const existing = taxonomy.nodes.find((entry) => entry.id === id);
    setNode(existing ? { ...existing, proficiency: existing.proficiency ?? "guided" } : newNode);
  }

  async function saveNode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !node.title.trim()) return;
    const entry: RoleTaxonomyNode = {
      id: node.id ?? `tax-${crypto.randomUUID()}`,
      kind: node.kind,
      title: node.title.trim(),
      description: node.description.trim(),
      ...(node.kind === "behavior" ? { proficiency: node.proficiency } : {}),
    };
    const nodes = node.id ? taxonomy.nodes.map((item) => item.id === node.id ? entry : item) : [...taxonomy.nodes, entry];
    if (await saveTaxonomy({ ...taxonomy, nodes })) setNode(newNode);
  }

  async function saveEdge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !from || !to) return;
    const edge: RoleTaxonomyEdge = { fromId: from.id, toId: to.id, type };
    if (await saveTaxonomy({ ...taxonomy, edges: [...taxonomy.edges, edge] })) setTargetId("");
  }

  function entityOptions(entries: Entity[]) {
    return entries.map((entity) => (
      <option key={entity.id} value={entity.id}>{entity.title} ({roleTaxonomyNodeLabels[entity.kind]})</option>
    ));
  }

  return (
    <div className={styles.editor}>
      <form onSubmit={saveNode} aria-label="Taxonomy entry editor">
        <h3>Taxonomy entry</h3>
        <label>Entry to edit
          <select disabled={saving} value={node.id ?? ""} onChange={(event) => chooseNode(event.target.value)}>
            <option value="">New entry</option>
            {entityOptions(taxonomy.nodes)}
          </select>
        </label>
        <label>Entry type
          <select disabled={saving || Boolean(node.id)} value={node.kind} onChange={(event) => setNode({ ...node, kind: event.target.value as NodeKind })}>
            {nodeKinds.map((kind) => <option key={kind} value={kind}>{roleTaxonomyNodeLabels[kind]}</option>)}
          </select>
        </label>
        <label>Entry title
          <input required maxLength={200} disabled={saving} value={node.title} onChange={(event) => setNode({ ...node, title: event.target.value })} />
        </label>
        <label>Description
          <textarea rows={2} maxLength={3000} disabled={saving} value={node.description} onChange={(event) => setNode({ ...node, description: event.target.value })} />
        </label>
        {node.kind === "behavior" && (
          <label>Behavior proficiency
            <select disabled={saving} value={node.proficiency} onChange={(event) => setNode({ ...node, proficiency: event.target.value as Proficiency })}>
              {Object.entries(proficiencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        )}
        <button className={styles.primary} disabled={saving || !node.title.trim()}>{node.id ? "Save entry" : "Add entry"}</button>
      </form>
      <form onSubmit={saveEdge} aria-label="Taxonomy relationship editor">
        <h3>Taxonomy relationship</h3>
        <label>Relationship type
          <select disabled={saving} value={type} onChange={(event) => { setType(event.target.value as EdgeType); setSourceId(""); setTargetId(""); }}>
            {edgeTypes.map((edgeType) => <option key={edgeType} value={edgeType}>{roleTaxonomyEdgeLabels[edgeType]}</option>)}
          </select>
        </label>
        <label>From entry
          <select required disabled={saving || !sources.length} value={from?.id ?? ""} onChange={(event) => { setSourceId(event.target.value); setTargetId(""); }}>
            <option value="">Choose source</option>
            {entityOptions(sources)}
          </select>
        </label>
        <label>To entry
          <select required disabled={saving || !targets.length} value={to?.id ?? ""} onChange={(event) => setTargetId(event.target.value)}>
            <option value="">Choose target</option>
            {entityOptions(targets)}
          </select>
        </label>
        {!sources.length && <p className={styles.helper}>There are no available entries for this relationship type.</p>}
        <button className={styles.primary} disabled={saving || !from || !to}>Add relationship</button>
      </form>
    </div>
  );
}
