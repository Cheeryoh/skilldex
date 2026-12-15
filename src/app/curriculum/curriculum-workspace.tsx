"use client";

import Link from "next/link";
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";
import { industries, type Industry } from "@/lib/contracts";
import {
  curriculumKinds as kindLabels,
  curriculumLimits as limits,
  getProposalStatus,
  type CurriculumCommand,
  type CurriculumDecision,
  type CurriculumInput,
  type CurriculumProposal,
  type CurriculumRepository,
  type CurriculumResource,
  type CurriculumState,
} from "@/lib/curriculum-contracts";
import { curriculumExamples } from "@/lib/curriculum-examples";
import { readCurriculumFile } from "@/lib/curriculum-text";
import { librarySkills, type LibrarySkill } from "@/lib/demo-library";
import styles from "./curriculum.module.css";

type DecisionAction = CurriculumDecision["action"];
type ProposalStatus = ReturnType<typeof getProposalStatus>["status"];
type Execute = (build: (revision: number) => CurriculumCommand, message: string) => Promise<CurriculumState | null>;
type WorkspaceProps = { industry: Industry; repository?: CurriculumRepository; publicDemo?: boolean; initialResourceId?: string };

const statusLabels: Record<ProposalStatus, string> = { pending: "Pending", approved: "Approved", rejected: "Rejected", revoked: "Revoked" };
const actionLabels: Record<DecisionAction, string> = { approve: "Approve tag", amend: "Amend proposal", reject: "Reject proposal", revoke: "Revoke tag" };
const pastActionLabels: Record<DecisionAction, string> = { approve: "Approved", amend: "Amended", reject: "Rejected", revoke: "Revoked" };
const allowedActions: Record<ProposalStatus, DecisionAction[]> = {
  pending: ["approve", "amend", "reject"], approved: ["revoke"], rejected: ["amend"], revoked: ["amend"],
};
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

function requestError(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}

async function readResponse(response: Response): Promise<CurriculumState> {
  if (response.ok) return response.json();
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? `Curriculum request failed (${response.status}).`);
}

export const httpRepository: CurriculumRepository = {
  read: () => fetch("/api/curriculum", { cache: "no-store" }).then(readResponse),
  execute: (command) => fetch("/api/curriculum", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(command),
  }).then(readResponse),
};

function asDraft(industry: Industry): CurriculumInput {
  return { industry, kind: "course", title: "", text: "" };
}

function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

function sourceOffset(text: string, textareaOffset: number) {
  // A textarea displays each CRLF pair as one newline, even for read-only text.
  let rawOffset = 0;
  for (let displayed = 0; displayed < textareaOffset; displayed += 1) {
    rawOffset += text[rawOffset] === "\r" && text[rawOffset + 1] === "\n" ? 2 : 1;
  }
  return rawOffset;
}

function matchExcerpt(text: string, value: string) {
  const quote = value.trim();
  if (!quote) return "";
  if (text.includes(quote)) return quote;
  const normalized = quote.replace(/\r\n?/g, "\n");
  const index = text.replace(/\r\n?/g, "\n").indexOf(normalized);
  return index < 0 ? "" : text.slice(sourceOffset(text, index), sourceOffset(text, index + normalized.length));
}

export function CurriculumWorkspace({ industry, repository = httpRepository, publicDemo = false, initialResourceId = "" }: WorkspaceProps) {
  return <CurriculumScope key={`${industry}:${initialResourceId}`} industry={industry} repository={repository} publicDemo={publicDemo} initialResourceId={initialResourceId} />;
}

function CurriculumScope({ industry, repository, publicDemo, initialResourceId }: Required<WorkspaceProps>) {
  const [data, setData] = useState<CurriculumState | null>(null);
  const [draft, setDraft] = useState<CurriculumInput>(() => asDraft(industry));
  const [resourceId, setResourceId] = useState(initialResourceId);
  const [actor, setActor] = useState("");
  const [refreshAttempt, setRefreshAttempt] = useState(0);
  const [error, setError] = useState("");
  const [fileMessage, setFileMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [intakeOpen, setIntakeOpen] = useState(!initialResourceId);
  const latest = useRef<CurriculumState | null>(null);
  const commandInFlight = useRef(false);
  const skills = librarySkills.filter((skill) => skill.industry === industry);
  const skillsById = new Map(skills.map((skill) => [skill.id, skill]));

  useEffect(() => {
    let current = true;
    setRefreshing(true);
    repository.read()
      .then((result) => {
        if (!current) return;
        latest.current = result;
        setData(result);
      })
      .catch((issue: unknown) => { if (current) setError(requestError(issue)); })
      .finally(() => { if (current) setRefreshing(false); });
    return () => { current = false; };
  }, [repository, refreshAttempt]);

  const execute: Execute = async (build, message) => {
    if (!latest.current || refreshing || commandInFlight.current) return null;
    commandInFlight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await repository.execute(build(latest.current.revision));
      latest.current = result;
      setData(result);
      setNotice(message);
      return result;
    } catch (issue) {
      setError(requestError(issue));
      return null;
    } finally {
      commandInFlight.current = false;
      setBusy(false);
    }
  };

  async function receiveFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setReadingFile(true);
    setFileMessage("");
    try {
      const text = await readCurriculumFile(file);
      setDraft((previous) => ({ ...previous, title: previous.title || file.name.slice(0, limits.title), text }));
      setFileMessage(`Loaded ${file.name}.`);
    } catch (issue) {
      setFileMessage(requestError(issue));
    } finally {
      setReadingFile(false);
    }
  }

  async function intake(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const oldIds = new Set(latest.current?.resources.map((resource) => resource.id));
    const result = await execute((expectedRevision) => ({ action: "intake", expectedRevision, resource: draft }), "Source added to the review queue.");
    if (!result) return;
    const created = result.resources.find((resource) => !oldIds.has(resource.id) && resource.industry === industry);
    if (created) setResourceId(created.id);
    setDraft(asDraft(industry));
    setFileMessage("");
    setIntakeOpen(false);
  }

  const decisions = data?.decisions ?? [];
  const resources = (data?.resources ?? []).filter((item) => item.industry === industry);
  const ordered = resources.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const selected = resources.find((item) => item.id === resourceId) ?? ordered[0];
  const processing = busy || refreshing;
  const reviewer = actor.trim();
  const reviewed = new Set(decisions.map((decision) => `${decision.resourceId}\u0000${decision.proposalId}`));
  const getOpenCount = (item: CurriculumResource) => item.proposals.filter((proposal) => getProposalStatus(proposal, item.id, decisions).status === "pending").length;
  const getBulkCount = (item: CurriculumResource) => item.proposals.filter((proposal) => !reviewed.has(`${item.id}\u0000${proposal.id}`)).length;
  const bulkCount = resources.reduce((total, item) => total + getBulkCount(item), 0);
  const approvedTags = resources.flatMap((item) => item.proposals.flatMap((proposal) => {
    const status = getProposalStatus(proposal, item.id, decisions);
    if (status.status !== "approved") return [];
    const approval = decisions.filter((entry) => entry.resourceId === item.id && entry.proposalId === proposal.id && entry.action === "approve").at(-1);
    return [{
      resourceId: item.id,
      resourceTitle: item.title,
      sourceKind: item.kind,
      proposalId: proposal.id,
      skillId: status.skillId,
      skillTitle: skillsById.get(status.skillId)?.title ?? status.skillId,
      quote: proposal.quote,
      ...(approval && { approvedBy: approval.actor, approvedAt: approval.at, approvalReason: approval.reason }),
    }];
  }));

  function approvePending(count: number, scopedId?: string) {
    if (!reviewer || count < 1) return;
    void execute((expectedRevision) => ({
      action: "approve-pending", expectedRevision, industry, actor: reviewer, ...(scopedId && { resourceId: scopedId }),
    }), `Approved ${count} ${count === 1 ? "proposal" : "proposals"}.`);
  }

  return (
    <div className={styles.workspace}>
      <header className="section-intro">
        <h1>Curriculum intake and review</h1>
        <p>{industries[industry]} workspace. Match source excerpts to skills, record SME decisions, and export approved tags.</p>
        {publicDemo && <p className={styles.helper}>Use synthetic examples here. This demo stores source text, proposals, and entered reviewer names in this browser.</p>}
        <Link href={`/governance?industry=${industry}`}>Governance and decision history</Link>
      </header>

      <div className={styles.feedback} role="status">{busy ? "Saving curriculum changes…" : refreshing ? "Loading curriculum…" : notice}</div>
      {error && (
        <div className={styles.error} role="alert">
          <p>{error}</p>
          <button className={styles.secondary} disabled={processing} onClick={() => { setError(""); setNotice(""); setRefreshAttempt((attempt) => attempt + 1); }}>Refresh review queue</button>
        </div>
      )}

      <details className={styles.panel} open={intakeOpen} onToggle={(event) => setIntakeOpen(event.currentTarget.open)}>
        <summary className={styles.disclosure}>Add a curriculum source</summary>
        <form className={styles.intake} onSubmit={intake} aria-label="Curriculum intake">
          <div className={styles.intakeFields}>
            <label>Source title
              <input required maxLength={limits.title} disabled={busy || readingFile} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
            </label>
            <label>Source type
              <select aria-label="Source type" disabled={busy || readingFile} value={draft.kind} onChange={(event) => setDraft({ ...draft, kind: event.target.value as CurriculumInput["kind"] })}>
                {Object.entries(kindLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
          <label>Source text
            <textarea required rows={6} spellCheck={false} maxLength={limits.text} disabled={busy || readingFile} placeholder="Paste a course outline, learning plan, job description, or document." value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} />
          </label>
          <div className={styles.intakeOptions}>
            <label>Load a text file
              <input type="file" accept=".txt,.csv,.md,.markdown" disabled={busy || readingFile} onChange={(event) => void receiveFile(event)} />
            </label>
            <button className={styles.secondary} type="button" disabled={busy || readingFile} onClick={() => { setDraft({ ...curriculumExamples[industry] }); setFileMessage(""); }}>Fill with fictional example</button>
          </div>
          {fileMessage && <p className={styles.helper} role="status">{fileMessage}</p>}
          <button className={styles.primary} type="submit" disabled={!data || processing || readingFile || !draft.title.trim() || !draft.text.trim()}>Add source to review</button>
        </form>
      </details>

      {data && (
        <>
          {initialResourceId && !resources.some(({ id }) => id === initialResourceId) &&
            <p className={styles.helper} role="status">The linked source is unavailable in this workspace.</p>}
          <section className={styles.panel} aria-labelledby="curriculum-review-heading">
            <div className={styles.reviewHeader}>
              <div>
                <h2 id="curriculum-review-heading">SME review queue</h2>
                <p className={styles.helper}>{resources.length} {resources.length === 1 ? "source" : "sources"} · {approvedTags.length} approved {approvedTags.length === 1 ? "tag" : "tags"}</p>
              </div>
              <div className={styles.actions}>
                <button className={styles.secondary} disabled={!approvedTags.length} onClick={() => downloadJson(`skilldex-${industry}-approved-tags.json`, { industry, tags: approvedTags })}>Export approved tags</button>
                <button className={styles.secondary} disabled={processing || !reviewer || !bulkCount} onClick={() => approvePending(bulkCount)}>Approve all pending ({bulkCount})</button>
              </div>
            </div>
            {resources.length > 0 && (
              <label className={styles.reviewer}>SME reviewer name
                <input autoComplete="name" maxLength={limits.actor} value={actor} onChange={(event) => setActor(event.target.value)} />
              </label>
            )}
            {bulkCount > 0 && <p className={styles.helper}>Bulk approval applies to proposals with no prior decisions. Amendments require individual review.</p>}
            {ordered.length ? (
              <ul className={styles.resources} aria-label="Curriculum sources">
                {ordered.map((item) => (
                  <li key={item.id}>
                    <button type="button" className={styles.resourceButton} aria-label={`Open decisions for ${item.title}`} aria-pressed={selected?.id === item.id} onClick={() => setResourceId(item.id)}>
                      <strong>{item.title}</strong><span>{kindLabels[item.kind]} · {getOpenCount(item)} pending</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className={styles.empty}>Add a source to start the review queue.</p>}
          </section>
          {selected && (
            <ResourceReview
              key={selected.id}
              resource={selected}
              decisions={decisions.filter((decision) => decision.resourceId === selected.id)}
              skills={skills}
              skillsById={skillsById}
              reviewer={reviewer}
              processing={processing}
              execute={execute}
              bulkCount={getBulkCount(selected)}
              approvePending={() => approvePending(getBulkCount(selected), selected.id)}
            />
          )}
        </>
      )}
    </div>
  );
}

function ResourceReview({ resource, decisions, skills, skillsById, reviewer, processing, execute, bulkCount, approvePending }: {
  resource: CurriculumResource;
  decisions: CurriculumDecision[];
  skills: LibrarySkill[];
  skillsById: Map<string, LibrarySkill>;
  reviewer: string;
  processing: boolean;
  execute: Execute;
  bulkCount: number;
  approvePending: () => void;
}) {
  const [quote, setQuote] = useState("");
  const [rationale, setRationale] = useState("");
  const [skillId, setSkillId] = useState("");
  const [selectionIssue, setSelectionIssue] = useState("");
  const source = useRef<HTMLTextAreaElement>(null);
  const exactQuote = matchExcerpt(resource.text, quote);
  const quoteMatches = Boolean(exactQuote && exactQuote.length <= limits.quote);
  const occupiedSkills = new Set(resource.proposals.flatMap((proposal) => {
    const effective = getProposalStatus(proposal, resource.id, decisions);
    return effective.status === "approved" || effective.status === "pending" ? [effective.skillId] : [];
  }));
  const availableSkills = skills.filter((skill) => !occupiedSkills.has(skill.id));
  const effectiveSkills = new Map(resource.proposals.map((proposal) => [proposal.id, proposal.skillId]));
  const auditEntries = decisions.map((decision) => {
    if (decision.replacementSkillId && decision.action === "amend") effectiveSkills.set(decision.proposalId, decision.replacementSkillId);
    return { decision, skillId: effectiveSkills.get(decision.proposalId) };
  }).reverse();

  function useExcerpt() {
    if (!source.current) return;
    const start = sourceOffset(resource.text, source.current.selectionStart);
    const end = sourceOffset(resource.text, source.current.selectionEnd);
    const excerpt = resource.text.slice(start, end).trim();
    if (!excerpt || excerpt.length > limits.quote) {
      setSelectionIssue(`Select source text of up to ${limits.quote} characters.`);
      return;
    }
    setQuote(excerpt);
    setSelectionIssue("");
  }

  async function addProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quoteMatches || !skillId || occupiedSkills.has(skillId) || !rationale.trim()) return;
    const updated = await execute((expectedRevision) => ({
      action: "propose", expectedRevision, resourceId: resource.id, proposal: { skillId, quote: exactQuote, rationale },
    }), "Manual skill proposal added for review.");
    if (updated) { setQuote(""); setSkillId(""); setRationale(""); }
  }

  return (
    <section className={styles.panel} aria-label={`Decisions for ${resource.title}`}>
      <div className={styles.reviewHeader}>
        <div>
          <h2>{resource.title}</h2>
          <p className={styles.helper}>{kindLabels[resource.kind]} · {resource.proposals.length} {resource.proposals.length === 1 ? "proposal" : "proposals"}</p>
        </div>
        <button className={styles.secondary} disabled={!reviewer || processing || !bulkCount} onClick={approvePending}>Approve pending for this source ({bulkCount})</button>
      </div>

      <details className={styles.sourceDetails}>
        <summary className={styles.disclosure}>Source text and manual proposal</summary>
        <div className={styles.sourceTools}>
          <div className={styles.sourcePane}>
            <label>Original source text
              <textarea readOnly rows={10} spellCheck={false} value={resource.text} ref={source} />
            </label>
            <button className={styles.secondary} disabled={processing} type="button" onClick={useExcerpt}>Use selected source text</button>
            {selectionIssue && <p className={styles.helper} role="status">{selectionIssue}</p>}
          </div>
          <form className={styles.form} onSubmit={addProposal} aria-label="Manual skill proposal">
            <SkillPicker skills={availableSkills} label="Proposed skill" value={skillId} onChange={setSkillId} disabled={processing} />
            <label>Exact source excerpt
              <textarea required rows={2} maxLength={limits.quote} aria-invalid={Boolean(quote.trim()) && !quoteMatches} disabled={processing} value={quote} onChange={(event) => { setQuote(event.target.value); setSelectionIssue(""); }} />
            </label>
            {quote.trim() && !quoteMatches && <p className={styles.helper}>Use an exact excerpt of up to {limits.quote} characters from the original source text.</p>}
            <label>Match rationale
              <textarea required rows={2} maxLength={limits.rationale} disabled={processing} value={rationale} onChange={(event) => setRationale(event.target.value)} />
            </label>
            <button className={styles.primary} type="submit" disabled={processing || !quoteMatches || !rationale.trim() || !skillId || occupiedSkills.has(skillId)}>Add manual proposal</button>
          </form>
        </div>
      </details>

      {resource.proposals.length ? (
        <ul className={styles.proposals} aria-label="Skill-tag proposals">
          {resource.proposals.map((proposal) => (
            <li key={proposal.id}>
              <ProposalReview proposal={proposal} resource={resource} decisions={decisions} skills={availableSkills} skillsById={skillsById} reviewer={reviewer} processing={processing} execute={execute} />
            </li>
          ))}
        </ul>
      ) : <p className={styles.empty}>No skill tags were suggested. Select an excerpt to add a manual proposal.</p>}

      <details className={styles.audit}>
        <summary className={styles.disclosure}>Decision audit history ({decisions.length})</summary>
        {decisions.length ? (
          <ol>
            {auditEntries.map(({ decision, skillId }) => (
              <li key={decision.id}>
                <strong>{pastActionLabels[decision.action]}</strong> {skillId && (skillsById.get(skillId)?.title ?? skillId)}
                <span>{decision.actor} · {dateFormat.format(new Date(decision.at))}</span>
                {decision.reason && <p>{decision.reason}</p>}
              </li>
            ))}
          </ol>
        ) : <p className={styles.helper}>No review decisions recorded.</p>}
      </details>
    </section>
  );
}

function ProposalReview({ proposal, resource, decisions, skills, skillsById, reviewer, processing, execute }: {
  proposal: CurriculumProposal;
  resource: CurriculumResource;
  decisions: CurriculumDecision[];
  skills: LibrarySkill[];
  skillsById: Map<string, LibrarySkill>;
  reviewer: string;
  processing: boolean;
  execute: Execute;
}) {
  const [action, setAction] = useState<DecisionAction>("approve");
  const [reason, setReason] = useState("");
  const [replacementSkillId, setReplacement] = useState("");
  const status = getProposalStatus(proposal, resource.id, decisions);
  const skillTitle = skillsById.get(status.skillId)?.title ?? status.skillId;
  const amendment = decisions.filter((entry) => entry.proposalId === proposal.id && entry.action === "amend").at(-1);
  const options = allowedActions[status.status];
  const selectedAction = options.includes(action) ? action : options[0];
  const needsReason = selectedAction !== "approve";
  const isAmend = selectedAction === "amend";
  const validReplacement = skills.some((skill) => skill.id === replacementSkillId && skill.id !== status.skillId);

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewer || (needsReason && !reason.trim()) || (isAmend && !validReplacement)) return;
    const updated = await execute((expectedRevision) => ({
      action: "decide", expectedRevision, resourceId: resource.id, proposalId: proposal.id,
      decision: { action: selectedAction, actor: reviewer, reason, ...(isAmend && { replacementSkillId }) },
    }), isAmend ? "Proposal amended and returned to individual review." : "Review decision recorded.");
    if (updated) { setReason(""); setReplacement(""); setAction("approve"); }
  }

  return (
    <article className={styles.proposal}>
      <div className={styles.proposalHeader}>
        <h3>{skillTitle}</h3>
        <span className={styles.badge} data-status={status.status}>{statusLabels[status.status]}</span>
      </div>
      <blockquote>{proposal.quote}</blockquote>
      <p className={styles.helper}><strong>{amendment ? "SME amendment rationale" : "Match rationale"}</strong> {amendment?.reason ?? proposal.rationale}</p>
      {amendment && status.status === "pending" && <p className={styles.helper}>The amended skill requires individual approval.</p>}
      <details className={styles.decisionForm}>
        <summary className={styles.disclosure}>{status.status === "pending" ? "Review" : "Manage"} tag for {skillTitle}</summary>
        <form className={styles.form} onSubmit={decide} aria-label={`Review decision for ${skillTitle}`}>
          <label>Decision
            <select aria-label="Decision" value={selectedAction} disabled={processing} onChange={(event) => setAction(event.target.value as DecisionAction)}>
              {options.map((option) => <option key={option} value={option}>{actionLabels[option]}</option>)}
            </select>
          </label>
          {isAmend && <SkillPicker skills={skills.filter((skill) => skill.id !== status.skillId)} label="Replacement skill" value={replacementSkillId} onChange={setReplacement} disabled={processing} />}
          <label>{needsReason ? "Decision reason" : "Decision reason (optional)"}
            <textarea rows={2} required={needsReason} maxLength={limits.rationale} disabled={processing} value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          {!reviewer && <p className={styles.helper}>Enter your SME reviewer name above to record a decision.</p>}
          <button className={styles.primary} type="submit" disabled={!reviewer || processing || (needsReason && !reason.trim()) || (isAmend && !validReplacement)}>{actionLabels[selectedAction]}</button>
        </form>
      </details>
    </article>
  );
}

function SkillPicker({ skills, label, value, disabled, onChange }: {
  skills: LibrarySkill[];
  label: string;
  value: string;
  disabled: boolean;
  onChange: (skillId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const matching = skills.filter((skill) => skill.id === value || `${skill.title} ${skill.id} ${skill.competency.title}`.toLowerCase().includes(normalized));
  return (
    <div className={styles.skillPicker}>
      <label>Find {label.toLowerCase()}
        <input type="search" value={query} disabled={disabled} placeholder="Skill title, ID, or competency" onChange={(event) => setQuery(event.target.value)} />
      </label>
      <label>{label}
        <select aria-label={label} required value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
          <option value="">{matching.length ? "Choose a skill" : "No matching skills"}</option>
          {matching.map((skill) => <option key={skill.id} value={skill.id}>{skill.title} · {skill.competency.title}</option>)}
        </select>
      </label>
    </div>
  );
}
