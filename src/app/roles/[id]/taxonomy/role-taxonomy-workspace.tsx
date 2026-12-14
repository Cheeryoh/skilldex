"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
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

export function TaxonomyOutline({ profile }: { profile: RoleSeed }) {
  const { nodes, edges } = profile.taxonomy ?? emptyTaxonomy;
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const skillById = new Map(profile.requirements.map((skill) => [skill.id, skill]));
  const competencies = nodes.filter((node) => node.kind === "competency");
  const knowledge = nodes.filter((node) => node.kind === "knowledge-area" || node.kind === "topic");
  const includedSkills = new Set(edges.filter((edge) => edge.type === "includes").map((edge) => edge.toId));
  const linkedBehaviors = new Set(edges.filter((edge) => edge.type === "demonstrates").map((edge) => edge.toId));
  const unlinkedSkills = profile.requirements.filter((skill) => !includedSkills.has(skill.id));
  const unlinkedBehaviors = nodes.filter((node) => node.kind === "behavior" && !linkedBehaviors.has(node.id));

  function renderSkill(skill: Requirement) {
    const behaviors = edges
      .filter((edge) => edge.type === "demonstrates" && edge.fromId === skill.id)
      .flatMap((edge) => nodeById.get(edge.toId) ?? [])
      .sort((a, b) => proficiencyRank[a.proficiency ?? "guided"] - proficiencyRank[b.proficiency ?? "guided"]);
    return (
      <li key={skill.id}>
        <div className={styles.entryTitle}><strong>{skill.skill}</strong><span>{proficiencyLabels[skill.proficiency]}</span></div>
        <p>{skill.task}</p>
        {behaviors.length > 0 && (
          <ul className={styles.rungs} aria-label={`Behaviors for ${skill.skill}`}>
            {behaviors.map((node) => <li key={node.id}><NodeSummary node={node} /></li>)}
          </ul>
        )}
      </li>
    );
  }

  return (
    <>
      <section className={styles.panel} aria-labelledby="competencies-heading">
        <div className={styles.sectionTitle}>
          <h2 id="competencies-heading">Competencies and skills</h2>
          <span>{competencies.length} competencies · {profile.requirements.length} skills</span>
        </div>
        {competencies.map((node) => {
          const skills = edges.filter((edge) => edge.fromId === node.id && edge.type === "includes");
          return (
            <article key={node.id} className={styles.branch}>
              <h3>{node.title}</h3>
              {node.description && <p>{node.description}</p>}
              {skills.length > 0 ? (
                <ul className={styles.entries}>
                  {skills.map((edge) => {
                    const skill = skillById.get(edge.toId);
                    return skill && renderSkill(skill);
                  })}
                </ul>
              ) : <p className={styles.helper}>No skills linked.</p>}
            </article>
          );
        })}
        {unlinkedSkills.length > 0 && (
          <article className={styles.branch}>
            <h3>Skills without a competency</h3>
            <ul className={styles.entries}>{unlinkedSkills.map(renderSkill)}</ul>
          </article>
        )}
        {unlinkedBehaviors.length > 0 && (
          <article className={styles.branch}>
            <h3>Behaviors without a skill</h3>
            <ul className={styles.entries}>{unlinkedBehaviors.map((node) => <li key={node.id}><NodeSummary node={node} /></li>)}</ul>
          </article>
        )}
        {!competencies.length && !profile.requirements.length && !unlinkedBehaviors.length && <p className={styles.helper}>This role has no competencies, skills, or behaviors recorded.</p>}
      </section>

      <section className={styles.panel} aria-labelledby="knowledge-heading">
        <div className={styles.sectionTitle}><h2 id="knowledge-heading">Knowledge and topics</h2><span>{knowledge.length} entries</span></div>
        {knowledge.length ? (
          <div className={styles.knowledge}>
            {knowledge.map((node) => {
              const related = edges.filter((edge) => edge.fromId === node.id);
              return (
                <article key={node.id} className={styles.branch}>
                  <p className={styles.nodeKind}>{roleTaxonomyNodeLabels[node.kind]}</p>
                  <h3>{node.title}</h3>
                  {node.description && <p>{node.description}</p>}
                  {related.length > 0 && (
                    <ul className={styles.relationships}>
                      {related.map((edge) => {
                        const title = skillById.get(edge.toId)?.skill ?? nodeById.get(edge.toId)?.title;
                        return title && <li key={`${edge.type}-${edge.toId}`}><span>{roleTaxonomyEdgeLabels[edge.type]}</span> {title}</li>;
                      })}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        ) : <p className={styles.helper}>This role has no knowledge areas or topics recorded.</p>}
      </section>
    </>
  );
}

function NodeSummary({ node }: { node: RoleTaxonomyNode }) {
  return (
    <>
      <div className={styles.entryTitle}><strong>{node.title}</strong>{node.proficiency && <span>{proficiencyLabels[node.proficiency]}</span>}</div>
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
