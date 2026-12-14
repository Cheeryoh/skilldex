"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { industries, type Industry, type Requirement, type RoleProfile } from "@/lib/contracts";
import styles from "./compare.module.css";

const levels = { guided: "Guided", independent: "Independent", lead: "Can lead" } as const;
const defaults: Record<Industry, [string, string]> = {
  "data-centers": ["dc-ops-i-north", "dc-ops-ii-north"],
  cybersecurity: ["security-operations-analyst", "identity-security-engineer"],
  technology: ["software-platform-engineer", "technology-support-lead"],
  entertainment: ["production-coordinator", "media-workflow-specialist"],
};

function renderRequirement(value?: Requirement) {
  if (!value) return <span className={styles.missing}>Outside this role</span>;
  return (
    <div>
      <strong>{levels[value.proficiency]}</strong>
      <span className={`${styles.coverage} ${styles[value.coverage]}`}>
        {value.coverage === "gap" ? "Training gap" : value.coverage}
      </span>
      <p>{value.task}</p>
      {value.evidence && <small>{value.evidence}</small>}
    </div>
  );
}

function roleLabel(role: RoleProfile) {
  return `${role.title} · ${role.site}`;
}

export function RoleComparison({
  roles,
  industry,
  requestedLeft,
  requestedRight,
  onCompare,
}: {
  roles: RoleProfile[];
  industry: Industry;
  requestedLeft?: string;
  requestedRight?: string;
  onCompare?: (left: string, right: string) => void;
}) {
  if (roles.length < 2) {
    return (
      <section className="surface">
        <h1>Compare {industries[industry]} roles</h1>
        <p>Add two role drafts in this workspace to compare their requirements.</p>
        <Link href={`/roles/new?industry=${industry}`}>New role draft</Link>
      </section>
    );
  }

  const [defaultLeft, defaultRight] = defaults[industry];
  const left = roles.find((role) => role.id === requestedLeft)
    ?? roles.find((role) => role.id === defaultLeft)
    ?? roles[0];
  const right = roles.find((role) => role.id === requestedRight)
    ?? roles.find((role) => role.id === defaultRight && role.id !== left.id)
    ?? roles.find((role) => role.id !== left.id)!;

  const leftRows = new Map(left.requirements.map((item) => [item.id, item]));
  const rightRows = new Map(right.requirements.map((item) => [item.id, item]));
  const ids = [...new Set([...leftRows.keys(), ...rightRows.keys()])];
  const rows = ids.map((id) => {
    const a = leftRows.get(id);
    const b = rightRows.get(id);
    const state = !a || !b ? "Role-specific" :
      a.skill !== b.skill || a.proficiency !== b.proficiency || a.task !== b.task ||
      a.coverage !== b.coverage || a.evidence !== b.evidence
        ? "Different"
        : "Shared";
    return { id, a, b, state };
  });
  const sameRole = left.id === right.id;
  const summary = {
    shared: rows.filter((row) => row.state === "Shared").length,
    different: rows.filter((row) => row.state === "Different").length,
    roleSpecific: rows.filter((row) => row.state === "Role-specific").length,
  };

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    if (!onCompare) return;
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextLeft = formData.get("left");
    const nextRight = formData.get("right");
    if (typeof nextLeft !== "string" || typeof nextRight !== "string") return;
    const availableIds = new Set(roles.map((role) => role.id));
    if (!availableIds.has(nextLeft) || !availableIds.has(nextRight)) return;
    onCompare(nextLeft, nextRight);
  }

  return (
    <>
      <header className="section-intro">
        <h1>Compare {industries[industry]} roles</h1>
        <p>
          See how responsibilities, proficiency, and training coverage differ inside this
          industry workspace.
        </p>
        <Link className={styles.portalLink} href={`/portals/${industry}`}>
          Back to {industries[industry].toLocaleLowerCase()} workspace
        </Link>
      </header>
      <section className="surface">
        <form
          className={styles.form}
          action="/compare"
          aria-label={`Compare two ${industries[industry]} roles`}
          onSubmit={onCompare ? handleSubmit : undefined}
        >
          <input type="hidden" name="industry" value={industry} />
          <label>First role
            <select name="left" defaultValue={left.id}>
              {roles.map((role) => <option key={role.id} value={role.id}>{roleLabel(role)}</option>)}
            </select>
          </label>
          <label>Second role
            <select name="right" defaultValue={right.id}>
              {roles.map((role) => <option key={role.id} value={role.id}>{roleLabel(role)}</option>)}
            </select>
          </label>
          <button type="submit">Compare</button>
        </form>
      </section>
      {sameRole ? (
        <section className="surface"><p role="status">Choose two different roles to see their differences.</p></section>
      ) : (
        <>
          <div className={styles.summary} aria-label="Comparison totals">
            <span><strong>{summary.shared}</strong> shared</span>
            <span><strong>{summary.different}</strong> different</span>
            <span><strong>{summary.roleSpecific}</strong> role-specific</span>
          </div>
          <section className={`surface ${styles.tableSurface}`} aria-label="Requirements comparison">
            <div className={styles.scroll} tabIndex={0} aria-label="Scrollable role comparison table">
              <table className={styles.table}>
                <thead><tr>
                  <th scope="col">Requirement</th>
                  <th scope="col"><Link href={`/roles/${left.id}?industry=${industry}`}>{left.title}</Link><small>{left.site} · revision {left.revision}</small></th>
                  <th scope="col"><Link href={`/roles/${right.id}?industry=${industry}`}>{right.title}</Link><small>{right.site} · revision {right.revision}</small></th>
                </tr></thead>
                <tbody>
                  {rows.map(({ id, a, b, state }) => <tr key={id}>
                    <th scope="row">{a?.skill ?? b?.skill}<small data-different={state !== "Shared"}>{state}</small></th>
                    <td>{renderRequirement(a)}</td>
                    <td>{renderRequirement(b)}</td>
                  </tr>)}
                </tbody>
              </table>
              {rows.length === 0 && <p className={styles.empty}>Neither role has requirements yet.</p>}
            </div>
          </section>
        </>
      )}
    </>
  );
}
