"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { buildBlueprint } from "@/lib/blueprint";
import { frameworkReferences, occupationReferences } from "@/lib/occupation-references";
import { industries, type Coverage, type Proficiency, type Requirement, type RoleDetail, type RoleEvent } from "@/lib/contracts";
import styles from "./workspace.module.css";

type Transition = "submit" | "return" | "publish" | "reopen";
type RequestIssue = { message: string; conflict: boolean };

const coverageLabels: Record<Coverage, string> = {
  covered: "Covered",
  gap: "Gap",
  unverified: "Unverified",
};

const proficiencyLabels: Record<Proficiency, string> = {
  guided: "Guided",
  independent: "Independent",
  lead: "Lead",
};

const statusLabels = { draft: "Draft", review: "In review", published: "Published" };

const eventLabels: Record<RoleEvent["action"], string> = {
  seeded: "Created demo draft",
  saved: "Saved draft",
  submitted: "Submitted for review",
  returned: "Returned to draft",
  published: "Published release",
  reopened: "Reopened draft",
};

const transitionEvents: Record<Transition, RoleEvent["action"]> = {
  submit: "submitted",
  return: "returned",
  publish: "published",
  reopen: "reopened",
};

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

function missingRequirementText(row: Pick<Requirement, "skill" | "task">) {
  return !row.skill.trim() || !row.task.trim();
}

const publishedReferences = [...occupationReferences, ...frameworkReferences];

class RoleRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function readDetail(response: Response): Promise<RoleDetail> {
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: unknown };
    const message = typeof body.error === "string" ? body.error : `Request failed (${response.status}).`;
    throw new RoleRequestError(message, response.status);
  }
  return response.json();
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function requestIssue(error: unknown): RequestIssue {
  return { message: errorMessage(error), conflict: error instanceof RoleRequestError && error.status === 409 };
}

export default function RoleWorkspace({ id }: { id: string }) {
  const router = useRouter();
  const endpoint = `/api/roles/${encodeURIComponent(id)}`;
  const [detail, setDetail] = useState<RoleDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saveError, setSaveError] = useState<RequestIssue | null>(null);
  const [actionError, setActionError] = useState<RequestIssue | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [transition, setTransition] = useState<Transition | null>(null);
  const [newRequirement, setNewRequirement] = useState({ skill: "", task: "" });
  const latest = useRef<RoleDetail | null>(null);
  const editCount = useRef(0);
  const savedCount = useRef(0);
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const transitionInFlight = useRef(false);

  const updateDetail = useCallback((value: RoleDetail) => {
    latest.current = value;
    setDetail(value);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: "no-store", signal: controller.signal })
      .then(readDetail)
      .then((result) => {
        if (!controller.signal.aborted) updateDetail(result);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error));
      });
    return () => controller.abort();
  }, [endpoint, loadAttempt, updateDetail]);

  const flush = useCallback((keepalive = false): Promise<boolean> => {
    clearTimeout(timer.current);
    if (saveInFlight.current) return saveInFlight.current;
    if (editCount.current === savedCount.current) return Promise.resolve(true);

    setSaving(true);
    setSaveError(null);
    const promise = (async () => {
      while (latest.current && editCount.current !== savedCount.current) {
        const sentEdits = editCount.current;
        const { revision, requirements } = latest.current.role;
        if (requirements.some(missingRequirementText)) return false;
        const result = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "save", expectedRevision: revision, requirements }),
          keepalive,
        }).then(readDetail);
        savedCount.current = sentEdits;
        // Refresh the revision without replacing active input or trimming a space mid-typing.
        updateDetail({ ...result, role: { ...result.role, requirements: latest.current.role.requirements } });
        setPending(editCount.current !== sentEdits);
      }
      return true;
    })().catch((error: unknown) => {
      setSaveError(requestIssue(error));
      return false;
    }).finally(() => {
      saveInFlight.current = null;
      setSaving(false);
    });
    saveInFlight.current = promise;
    return promise;
  }, [endpoint, updateDetail]);

  useEffect(() => {
    const saveOnHide = () => {
      if (document.visibilityState === "hidden") void flush(true);
    };
    const saveOnPageHide = () => { void flush(true); };
    document.addEventListener("visibilitychange", saveOnHide);
    window.addEventListener("pagehide", saveOnPageHide);
    return () => {
      document.removeEventListener("visibilitychange", saveOnHide);
      window.removeEventListener("pagehide", saveOnPageHide);
      void flush(true);
    };
  }, [flush]);

  function editRequirements(change: (rows: Requirement[]) => Requirement[]) {
    const current = latest.current;
    if (!current || current.role.status !== "draft" || transitionInFlight.current) return;
    const requirements = change(current.role.requirements);
    editCount.current += 1;
    setPending(true);
    setSaveError(null);
    setActionError(null);
    setNotice("");
    updateDetail({ ...current, role: { ...current.role, requirements } });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 550);
  }

  function editRow(id: string, changes: Partial<Requirement>) {
    editRequirements((rows) => rows.map((row) => {
      if (row.id !== id) return row;
      const next = { ...row, ...changes };
      if (!next.evidence.trim() && next.coverage === "covered") next.coverage = "unverified";
      return next;
    }));
  }

  function markEligibleCovered() {
    editRequirements((rows) => rows.map((row) => row.coverage === "unverified" && row.evidence.trim()
      ? { ...row, coverage: "covered" }
      : row));
  }

  function addRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const count = latest.current?.role.requirements.length ?? 0;
    if (missingRequirementText(newRequirement) || count >= 100 || transitionInFlight.current) return;

    const row: Requirement = {
      id: `req-${crypto.randomUUID()}`,
      skill: newRequirement.skill.trim(),
      task: newRequirement.task.trim(),
      proficiency: "guided",
      coverage: "unverified",
      evidence: "",
    };
    editRequirements((rows) => [...rows, row]);
    setNewRequirement({ skill: "", task: "" });
  }

  async function act(action: Transition) {
    if (transitionInFlight.current) return;
    transitionInFlight.current = true;
    setTransition(action);
    setActionError(null);
    setNotice("");
    try {
      if (!(await flush()) || !latest.current) return;
      const updated = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedRevision: latest.current.role.revision }),
      }).then(readDetail);
      updateDetail(updated);
      setNotice(`${eventLabels[transitionEvents[action]]}.`);
    } catch (error) {
      setActionError(requestIssue(error));
    } finally {
      transitionInFlight.current = false;
      setTransition(null);
    }
  }

  if (loadError) {
    return (
      <section className={styles.empty}>
        <h1>Role workspace unavailable</h1>
        <p role="alert">{loadError}</p>
        <div className={styles.actions}>
          <button className={styles.secondary} onClick={() => { setLoadError(""); setLoadAttempt((attempt) => attempt + 1); }}>Try again</button>
          <Link href="/">Back to role library</Link>
        </div>
      </section>
    );
  }

  if (!detail) return <p role="status" className={styles.empty}>Loading role workspace…</p>;

  const { role, history, releases } = detail;
  const draft = role.status === "draft";
  const review = role.status === "review";
  const editing = draft && transition === null;
  const hasIncompleteRows = draft && role.requirements.some(missingRequirementText);
  const encodedId = encodeURIComponent(role.id);
  const taxonomyPath = `/roles/${encodedId}/taxonomy`;
  const exportUrl = (format: "csv" | "json", version: number) =>
    `${endpoint}/export?${new URLSearchParams({ format, version: String(version) })}`;
  const totals = { covered: 0, gap: 0, unverified: 0 };
  for (const row of role.requirements) totals[row.coverage] += 1;
  const eligible = role.requirements.filter((row) => row.coverage === "unverified" && row.evidence.trim()).length;
  const blueprint = buildBlueprint(role.requirements);
  const orderedReleases = releases.slice().sort((a, b) => b.sourceRevision - a.sourceRevision);
  const orderedHistory = history.slice().sort((a, b) => b.revision - a.revision);

  return (
    <div className={styles.workspace}>
      <header className={styles.hero}>
        <div>
          <Link href={`/portals/${role.industry}`} className={styles.back}>← {industries[role.industry]} portal</Link>
          <div className={styles.metadata}>
            <span>{industries[role.industry]}</span>
            <span>{role.level}</span>
            <span>{role.site}</span>
          </div>
          <h1>{role.title}</h1>
          <p className={styles.summary}>{role.summary}</p>
          {role.occupationRefs.length > 0 && (
            <p className={styles.references}>External references{" "}
              {role.occupationRefs.map((label, index) => {
                const match = publishedReferences.find(({ id }) => label === id || label.endsWith(` ${id}`));
                const taxon = label.match(/^O\*NET (\d{2}-\d{4}\.\d{2})$/)?.[1];
                const href = taxon ? `/taxonomy?source=onet&selected=${encodeURIComponent(taxon)}#concept`
                  : match?.source === "NICE" ? `/taxonomy?source=nice&selected=${encodeURIComponent(match.id)}#concept`
                  : match ? `/occupations#${match.id}` : null;
                return <span key={label}>{index > 0 && " · "}{href
                  ? <Link href={href}>{label}</Link>
                  : <strong>{label}</strong>}</span>;
              })}
            </p>
          )}
        </div>
        <div className={styles.workflow}>
          <div className={styles.revision}>
            <span className={`${styles.status} ${styles[role.status]}`}>{statusLabels[role.status]}</span>
            <span>Revision {role.revision}</span>
          </div>
          <div className={styles.actions}>
            <Link href={taxonomyPath} className={styles.secondary} onClick={(event) => {
              if (!draft || !pending || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              void flush().then((saved) => { if (saved) router.push(taxonomyPath); });
            }}>Role taxonomy</Link>
            <Link href={`/compare?industry=${role.industry}&left=${encodedId}`} className={styles.secondary}>Compare role</Link>
            {draft && <button className={styles.primary} disabled={!editing || hasIncompleteRows || role.requirements.length === 0} onClick={() => void act("submit")}>{transition === "submit" ? "Submitting…" : "Submit for review"}</button>}
            {review && <button className={styles.primary} disabled={transition !== null} onClick={() => void act("publish")}>{transition === "publish" ? "Publishing…" : "Publish release"}</button>}
            {role.status === "published" && <button className={styles.secondary} disabled={transition !== null} onClick={() => void act("reopen")}>{transition === "reopen" ? "Reopening…" : "Reopen draft"}</button>}
          </div>
          {review && <button className={styles.textButton} disabled={transition !== null} onClick={() => void act("return")}>{transition === "return" ? "Returning…" : "Return to draft"}</button>}
          <p role="status" className={styles.feedback}>{notice}</p>
          {actionError && (
            <div className={styles.error}>
              <p role="alert">{actionError.message}</p>
              {actionError.conflict && <button className={styles.secondary} onClick={() => window.location.reload()}>Load saved revision</button>}
            </div>
          )}
        </div>
      </header>

      <div className={styles.metrics} aria-label="Training coverage">
        <Metric label="Covered" count={totals.covered} tone="covered" />
        <Metric label="Gaps" count={totals.gap} tone="gap" />
        <Metric label="Unverified" count={totals.unverified} tone="unverified" />
        <Metric label="Evaluation objectives" count={blueprint.objectives.length} />
      </div>

      <section className={styles.panel} aria-labelledby="requirements-heading">
        <div className={styles.panelHeader}>
          <div>
            <h2 id="requirements-heading">Role requirements</h2>
            <p>{draft ? "Changes save automatically. Add evidence before marking a requirement covered." : "The requirements are read-only in this state."} Demo evidence is synthetic.</p>
          </div>
          <div className={styles.actions}>
            {draft && <span className={styles.saveState} role="status">{hasIncompleteRows ? "Complete required fields to save" : saving ? "Saving…" : saveError ? "Unsaved changes" : pending ? "Changes pending" : "All changes saved"}</span>}
            {draft && <button className={styles.secondary} disabled={!editing || eligible === 0} onClick={markEligibleCovered}>Mark eligible covered{eligible > 0 && ` (${eligible})`}</button>}
          </div>
        </div>
        {saveError && (
          <div className={styles.saveError} role="alert">
            <p>{saveError.message} Your edits are still in this workspace.</p>
            {saveError.conflict
              ? <a className={styles.secondary} href={`/roles/${encodedId}`} target="_blank" rel="noreferrer">Open saved revision in a new tab</a>
              : <button className={styles.secondary} onClick={() => void flush()} disabled={saving || transition !== null}>Retry save</button>}
          </div>
        )}
        <div className={styles.tableWrap} tabIndex={0} aria-label="Role requirements table" role="region">
          <table className={styles.table}>
            <thead><tr><th scope="col">Skill</th><th scope="col">Work task</th><th scope="col">Proficiency</th><th scope="col">Training coverage</th><th scope="col">Evidence</th></tr></thead>
            <tbody>
              {role.requirements.map((row, index) => (
                <tr key={row.id}>
                  <th scope="row">
                    {draft ? (
                      <textarea
                        aria-invalid={!row.skill.trim()}
                        aria-label={`Skill name for requirement ${index + 1}`}
                        disabled={!editing}
                        maxLength={200}
                        rows={2}
                        value={row.skill}
                        onChange={(event) => editRow(row.id, { skill: event.target.value })}
                      />
                    ) : row.skill}
                  </th>
                  <td>
                    {draft ? (
                      <textarea
                        aria-invalid={!row.task.trim()}
                        aria-label={`Work task for ${row.skill.trim() || `requirement ${index + 1}`}`}
                        disabled={!editing}
                        maxLength={1000}
                        rows={2}
                        value={row.task}
                        onChange={(event) => editRow(row.id, { task: event.target.value })}
                      />
                    ) : row.task}
                  </td>
                  <td>
                    {draft ? (
                      <select aria-label={`Proficiency for ${row.skill}`} value={row.proficiency} disabled={!editing} onChange={(event) => editRow(row.id, { proficiency: event.target.value as Proficiency })}>
                        {Object.entries(proficiencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    ) : proficiencyLabels[row.proficiency]}
                  </td>
                  <td>
                    {draft ? (
                      <select className={styles[row.coverage]} aria-label={`Training coverage for ${row.skill}`} value={row.coverage} disabled={!editing} onChange={(event) => editRow(row.id, { coverage: event.target.value as Coverage })}>
                        {Object.entries(coverageLabels).map(([value, label]) => <option key={value} value={value} disabled={value === "covered" && !row.evidence.trim()}>{label}</option>)}
                      </select>
                    ) : <span className={`${styles.status} ${styles[row.coverage]}`}>{coverageLabels[row.coverage]}</span>}
                  </td>
                  <td>
                    {draft ? (
                      <textarea
                        aria-label={`Evidence for ${row.skill}`}
                        disabled={!editing}
                        maxLength={3000}
                        placeholder="Add training evidence"
                        rows={2}
                        value={row.evidence}
                        onChange={(event) => editRow(row.id, { evidence: event.target.value })}
                      />
                    ) : (row.evidence || "No evidence recorded")}
                  </td>
                </tr>
              ))}
              {role.requirements.length === 0 && <tr><td colSpan={5}>No requirements are recorded.</td></tr>}
            </tbody>
          </table>
        </div>
        {draft && role.requirements.length < 100 && (
          <form className={styles.addRequirement} onSubmit={addRequirement} aria-label="Add requirement">
            <label>
              <span>New skill name</span>
              <input
                disabled={!editing}
                maxLength={200}
                required
                value={newRequirement.skill}
                onChange={(event) => setNewRequirement({ ...newRequirement, skill: event.target.value })}
              />
            </label>
            <label>
              <span>New work task</span>
              <input
                disabled={!editing}
                maxLength={1000}
                required
                value={newRequirement.task}
                onChange={(event) => setNewRequirement({ ...newRequirement, task: event.target.value })}
              />
            </label>
            <button className={styles.secondary} type="submit" disabled={!editing || missingRequirementText(newRequirement)}>Add requirement</button>
          </form>
        )}
      </section>

      <section className={styles.panel} aria-labelledby="blueprint-heading">
        <div className={styles.panelHeader}>
          <div>
            <h2 id="blueprint-heading">Evaluation blueprint</h2>
            <p>{blueprint.totalItems} planned items across {blueprint.objectives.length} objectives. Proficiency determines each objective’s share.</p>
          </div>
        </div>
        <div className={styles.blueprint}>
          {blueprint.objectives.map((objective) => (
            <div className={styles.objective} key={objective.requirementId}>
              <div><strong>{objective.skill}</strong><span>{proficiencyLabels[objective.proficiency]}</span></div>
              <span>{objective.itemCount} {objective.itemCount === 1 ? "item" : "items"}</span>
            </div>
          ))}
        </div>
      </section>

      <div className={styles.records}>
        <section className={styles.panel} aria-labelledby="releases-heading">
          <div className={styles.panelHeader}>
            <div><h2 id="releases-heading">Published releases</h2><p>Each release preserves the requirements at publication.</p></div>
          </div>
          {orderedReleases.length ? (
            <ol className={styles.recordList}>
              {orderedReleases.map((release) => (
                <li key={release.version}>
                  <div><strong>Version {release.version}</strong><span>Revision {release.sourceRevision} · {release.profile.requirements.length} requirements</span><span>{dateFormat.format(new Date(release.publishedAt))} · {release.actor}</span></div>
                  <div className={styles.actions}>
                    {release.profile.taxonomy && <Link className={styles.secondary} href={`${taxonomyPath}?version=${release.version}`} aria-label={`View taxonomy for version ${release.version}`}>Taxonomy</Link>}
                    <a className={styles.secondary} href={exportUrl("csv", release.version)} aria-label={`Download version ${release.version} as CSV`}>CSV</a>
                    <a className={styles.secondary} href={exportUrl("json", release.version)} aria-label={`Download version ${release.version} as JSON`}>JSON</a>
                  </div>
                </li>
              ))}
            </ol>
          ) : <p className={styles.recordEmpty}>This role has no published releases yet.</p>}
        </section>
        <section className={styles.panel} aria-labelledby="history-heading">
          <div className={styles.panelHeader}><h2 id="history-heading">Revision history</h2></div>
          {orderedHistory.length ? (
            <ol className={styles.recordList}>
              {orderedHistory.map((entry) => (
                <li key={`${entry.revision}-${entry.action}`}>
                  <div><strong>{eventLabels[entry.action]}</strong><span>{dateFormat.format(new Date(entry.at))} · {entry.actor}</span></div>
                  <span>Revision {entry.revision}</span>
                </li>
              ))}
            </ol>
          ) : <p className={styles.recordEmpty}>No revisions recorded.</p>}
        </section>
      </div>
    </div>
  );
}

function Metric({ label, count, tone }: { label: string; count: number; tone?: Coverage }) {
  return <div className={styles.metric}><span>{label}</span><strong className={tone ? styles[`${tone}Text`] : undefined}>{count}</strong></div>;
}
