"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { httpRepository } from "@/app/curriculum/curriculum-workspace";
import { industries, type Industry } from "@/lib/contracts";
import {
  curriculumKinds,
  getProposalStatus,
  type CurriculumDecision,
  type CurriculumRepository,
  type CurriculumResource,
  type CurriculumState,
} from "@/lib/curriculum-contracts";
import { librarySkills } from "@/lib/demo-library";
import styles from "./governance.module.css";

type GovernanceProps = { industry: Industry; repository?: Pick<CurriculumRepository, "read">; publicDemo?: boolean };
type DecisionAction = CurriculumDecision["action"];

const actionLabels: Record<DecisionAction, string> = { approve: "Approved", amend: "Amended", reject: "Rejected", revoke: "Revoked" };
const industryOrder: Industry[] = ["data-centers", "cybersecurity", "technology", "entertainment"];
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });
const pageSize = 15;

function curriculumLink(industry: Industry, resourceId?: string) {
  const query = new URLSearchParams({ industry });
  if (resourceId) query.set("resource", resourceId);
  return `/curriculum?${query}`;
}

export function GovernanceWorkspace({ industry, repository = httpRepository, publicDemo = false }: GovernanceProps) {
  return <GovernanceScope key={industry} industry={industry} repository={repository} publicDemo={publicDemo} />;
}

function GovernanceScope({ industry, repository, publicDemo }: Required<GovernanceProps>) {
  const [data, setData] = useState<CurriculumState | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    repository.read().then((result) => { if (active) setData(result); }).catch((issue: unknown) => {
      if (active) setError(issue instanceof Error ? issue.message : "The review queue could not be loaded.");
    });
    return () => { active = false; };
  }, [repository, attempt]);

  const resources = (data?.resources ?? []).filter((resource) => resource.industry === industry);

  return (
    <div className={styles.workspace}>
      <header className="section-intro">
        <h1>Governance</h1>
        <p>Find curriculum proposals that need review, trace decisions to their evidence, and see how role standards become published releases.</p>
      </header>

      <nav className={styles.industryTabs} aria-label="Governance industries">
        {industryOrder.map((option) => (
          <Link key={option} href={`/governance?industry=${option}`} aria-current={industry === option ? "page" : undefined}>{industries[option]}</Link>
        ))}
      </nav>

      {error ? (
        <div className={styles.error} role="alert">
          <p>{error}</p>
          <button className={styles.control} type="button" onClick={() => { setError(""); setAttempt((value) => value + 1); }}>Retry governance load</button>
        </div>
      ) : data ? (
        <>
          <PendingReview industry={industry} resources={resources} decisions={data.decisions} />
          <DecisionHistory industry={industry} resources={resources} decisions={data.decisions} />
        </>
      ) : <p role="status" className={styles.helper}>Loading governance records…</p>}

      <OperatingPolicy publicDemo={publicDemo} />
    </div>
  );
}

function PendingReview({ industry, resources, decisions }: { industry: Industry; resources: CurriculumResource[]; decisions: CurriculumDecision[] }) {
  const pending = resources.map((resource) => ({
    resource,
    count: resource.proposals.filter((proposal) => getProposalStatus(proposal, resource.id, decisions).status === "pending").length,
  })).filter(({ count }) => count > 0).sort((a, b) => b.count - a.count || a.resource.title.localeCompare(b.resource.title));
  const total = pending.reduce((count, entry) => count + entry.count, 0);

  return (
    <section className={styles.panel} aria-labelledby="governance-pending-heading">
      <div className={styles.sectionHeader}>
        <div>
          <h2 id="governance-pending-heading">Pending review</h2>
          <p className={styles.helper}>{total} pending {total === 1 ? "proposal" : "proposals"} across {pending.length} {pending.length === 1 ? "source" : "sources"}</p>
        </div>
        <Link className={styles.control} href={curriculumLink(industry)}>Open curriculum review</Link>
      </div>
      {pending.length ? (
        <ul className={styles.pendingList} aria-label="Sources waiting for review">
          {pending.map(({ resource, count }) => (
            <li key={resource.id}>
              <Link className={styles.pendingLink} href={curriculumLink(industry, resource.id)} aria-label={`Review ${resource.title}, ${count} pending ${count === 1 ? "proposal" : "proposals"}`}>
                <span><strong>{resource.title}</strong><span>{curriculumKinds[resource.kind]}</span></span>
                <span className={styles.pendingCount}>{count} pending</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>No curriculum proposals need review in this industry.</p>}
    </section>
  );
}

function DecisionHistory({ industry, resources, decisions }: { industry: Industry; resources: CurriculumResource[]; decisions: CurriculumDecision[] }) {
  const [query, setQuery] = useState("");
  const [action, setAction] = useState("all");
  const [order, setOrder] = useState("newest");
  const [limit, setLimit] = useState(pageSize);
  const resourceMap = new Map(resources.map((resource) => [resource.id, resource]));
  const skillsById = new Map(librarySkills.filter((skill) => skill.industry === industry).map((skill) => [skill.id, skill.title]));
  const effectiveSkills = new Map(resources.flatMap((resource) => resource.proposals.map((proposal) => [proposal.id, proposal.skillId] as const)));
  const searchTerms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  // The repository records decisions in append order. Apply amendments before any display sorting.
  const records = decisions.flatMap((decision, index) => {
    const resource = resourceMap.get(decision.resourceId);
    const proposal = resource?.proposals.find((entry) => entry.id === decision.proposalId);
    if (!resource || !proposal) return [];
    const before = effectiveSkills.get(proposal.id) ?? proposal.skillId;
    const after = decision.action === "amend" && decision.replacementSkillId ? decision.replacementSkillId : before;
    effectiveSkills.set(proposal.id, after);
    return [{ decision, index, resource, quote: proposal.quote, skill: skillsById.get(after) ?? after, before: skillsById.get(before) ?? before }];
  });
  const visible = records.filter(({ decision, resource, quote, skill, before }) => {
    if (action !== "all" && decision.action !== action) return false;
    const values = [actionLabels[decision.action], decision.actor, decision.reason, resource.title, quote, skill, before].join(" ").toLowerCase();
    return searchTerms.every((term) => values.includes(term));
  }).sort((a, b) => {
    const chronological = a.decision.at.localeCompare(b.decision.at) || a.index - b.index;
    return order === "oldest" ? chronological : -chronological;
  });

  return (
    <section className={styles.panel} aria-labelledby="governance-history-heading">
      <div className={styles.sectionHeader}>
        <h2 id="governance-history-heading">Decision history</h2>
        <p className={styles.helper} aria-live="polite">{visible.length} of {records.length} {records.length === 1 ? "decision" : "decisions"}</p>
      </div>
      {records.length > 0 && (
        <div className={styles.filters}>
          <label>Search decision history
            <input type="search" value={query} placeholder="Source, skill, reviewer, or reason" onChange={(event) => { setQuery(event.target.value); setLimit(pageSize); }} />
          </label>
          <label>Decision type
            <select aria-label="Decision type" value={action} onChange={(event) => { setAction(event.target.value); setLimit(pageSize); }}>
              <option value="all">All decisions</option>
              {Object.entries(actionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Decision order
            <select aria-label="Decision order" value={order} onChange={(event) => { setOrder(event.target.value); setLimit(pageSize); }}>
              <option value="newest">Newest first</option><option value="oldest">Oldest first</option>
            </select>
          </label>
        </div>
      )}
      {visible.length ? (
        <ol className={styles.decisionList} aria-label="Recorded SME decisions">
          {visible.slice(0, limit).map(({ decision, resource, quote, skill, before }) => (
            <li key={decision.id} className={styles.decision}>
              <div className={styles.recordHeader}>
                <h3><span className={styles.badge} data-action={decision.action}>{actionLabels[decision.action]}</span> {skill}</h3>
                <time dateTime={decision.at}>{dateFormat.format(new Date(decision.at))}</time>
              </div>
              <p className={styles.recordMeta}>Reviewed by <strong>{decision.actor}</strong> · <Link href={curriculumLink(industry, resource.id)}>{resource.title}</Link></p>
              {decision.action === "amend" && before !== skill && <p className={styles.recordMeta}>Previous skill <strong>{before}</strong></p>}
              <p className={styles.reason}>{decision.reason || "No reason recorded."}</p>
              <details>
                <summary>Original source evidence</summary>
                <blockquote>{quote}</blockquote>
              </details>
            </li>
          ))}
        </ol>
      ) : <p className={styles.empty}>{records.length ? "No decisions match these filters." : "No curriculum review decisions recorded in this industry."}</p>}
      {visible.length > limit && (
        <button className={`${styles.control} ${styles.more}`} type="button" onClick={() => setLimit((count) => count + pageSize)}>Show more decisions</button>
      )}
    </section>
  );
}

function OperatingPolicy({ publicDemo }: { publicDemo: boolean }) {
  return (
    <section className={styles.panel} aria-labelledby="operating-policy-heading">
      <h2 id="operating-policy-heading">Operating policy</h2>
      <dl className={styles.responsibilities}>
        <div><dt>Taxonomy steward</dt><dd>Maintain skill definitions and stable IDs, check for overlap, and identify affected roles before a change.</dd></div>
        <div><dt>Subject-matter expert</dt><dd>Check the excerpt against the skill and record the decision and its rationale.</dd></div>
        <div><dt>Publisher</dt><dd>Verify review is complete and publish a versioned role standard.</dd></div>
      </dl>
      <div className={styles.lifecycle}>
        <h3>Role release lifecycle</h3>
        <ol aria-label="Role release lifecycle"><li>Draft</li><li>In review</li><li>Published release</li></ol>
        <p className={styles.helper}>Reopen a role to revise its working draft. Each published version keeps its original requirements and taxonomy.</p>
      </div>
      <div className={styles.lifecycle}>
        <h3>Curriculum decision lifecycle</h3>
        <ol aria-label="Curriculum decision lifecycle"><li>Source and excerpt</li><li>Proposed tag</li><li>SME decision</li><li>Approved export</li></ol>
        <p className={styles.helper}>An amendment returns to review. Revoking an approval removes the tag from future exports and adds a decision to the history.</p>
      </div>
      <p className={styles.access}>Reviewer names are self-entered. {publicDemo ? "The public exercise keeps its review records in this browser." : "The local workspace records those names with review decisions."}</p>
      <details className={styles.safeguards}>
        <summary>Intake safeguards</summary>
        <p>Intake reads UTF-8 TXT, CSV, and Markdown as plain text and limits sources to 60,000 characters. The public demo blocks fetch and similar network connections. The local workspace accepts bounded JSON over its loopback API.</p>
        <p>Use synthetic sources and reviewer names in the public demo. Browser storage belongs to the site origin and browser profile.</p>
      </details>
    </section>
  );
}
