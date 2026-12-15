"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { industries, type Industry, type RoleProfile } from "@/lib/contracts";
import styles from "./role-explorer.module.css";

const portalCopy: Record<Industry, { heading: string; lede: string; workflow: string; search: string }> = {
  "data-centers": {
    heading: "Data center workspace",
    lede: "Keep every shift ready for the next handoff. Compare facility operations expectations across sites and levels, then close training and evidence gaps before they affect coverage.",
    workflow: "Start with Technician I and II at one site, align shared requirement IDs, then review site-specific evidence.",
    search: "Search role, facility skill, or site",
  },
  cybersecurity: {
    heading: "Cybersecurity workspace",
    lede: "Turn security work into role-ready evidence. Make response, identity, and cloud-security expectations visible so leaders can separate demonstrated capability from unverified readiness.",
    workflow: "Compare adjacent security roles, confirm ownership boundaries, then target the gaps with the highest operational risk.",
    search: "Search role, security skill, or team",
  },
  technology: {
    heading: "Technology workspace",
    lede: "Align teams on what reliable delivery requires. Connect platform, support, and product-operations responsibilities to clear proficiency and evidence expectations.",
    workflow: "Review the handoffs between build, support, and operations, then assign evidence owners for shared capabilities.",
    search: "Search role, delivery skill, or site",
  },
  entertainment: {
    heading: "Entertainment workspace",
    lede: "Keep creative operations moving from brief to delivery. Clarify production, media workflow, and audience-insight responsibilities without flattening distinct craft and technical roles.",
    workflow: "Map the production chain, compare neighboring roles, then verify the controls that protect schedule and delivery quality.",
    search: "Search role, production skill, or studio",
  },
};

function coverageFor(role: RoleProfile) {
  return role.requirements.reduce(
    (totals, requirement) => {
      totals[requirement.coverage] += 1;
      return totals;
    },
    { covered: 0, gap: 0, unverified: 0 },
  );
}

export function RoleExplorer({ roles, industry, publicDemo = false }: { roles: RoleProfile[]; industry: Industry; publicDemo?: boolean }) {
  const [query, setQuery] = useState("");
  const copy = portalCopy[industry];
  const visibleRoles = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return roles;
    return roles.filter((role) =>
      [role.title, role.site, ...role.requirements.map((requirement) => requirement.skill)]
        .join(" ")
        .toLocaleLowerCase()
        .includes(normalizedQuery),
    );
  }, [query, roles]);

  const totals = useMemo(
    () => visibleRoles.reduce(
      (summary, role) => {
        const coverage = coverageFor(role);
        summary.requirements += role.requirements.length;
        summary.covered += coverage.covered;
        summary.gaps += coverage.gap;
        summary.unverified += coverage.unverified;
        return summary;
      },
      { requirements: 0, covered: 0, gaps: 0, unverified: 0 },
    ),
    [visibleRoles],
  );
  const coveredPercent = totals.requirements
    ? Math.round((totals.covered / totals.requirements) * 100)
    : 0;

  return (
    <div className={styles.page}>
      <section className={styles.intro} aria-labelledby="explorer-title">
        <div>
          <h1 id="explorer-title">{copy.heading}</h1>
          <p className={styles.lede}>{copy.lede}</p>
        </div>
        <div className={styles.actions}>
          {publicDemo ? (
            <Link className={styles.newRoleButton} href={`/library?industry=${industry}`}>Browse skill library</Link>
          ) : (
            <Link className={styles.newRoleButton} href={`/roles/new?industry=${industry}`}>
              New role draft
            </Link>
          )}
          <Link className={styles.compareButton} href={`/compare?industry=${industry}`}>
            Compare roles
          </Link>
        </div>
      </section>

      <aside className={styles.pilotNote}>
        <strong>Suggested workflow</strong>
        <span>{copy.workflow}</span>
        {publicDemo && <Link href="/how-it-works">How the model works</Link>}
        <Link href={`/curriculum?industry=${industry}`}>Review curriculum</Link>
        <Link href={`/governance?industry=${industry}`}>Governance</Link>
      </aside>

      <section className={styles.workspace} aria-label={`${industries[industry]} role catalog`}>
        <div className={styles.controls}>
          <label className={styles.searchLabel}>
            <span className={styles.srOnly}>Search roles, skills, or sites</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={copy.search} />
          </label>
          <p className={styles.scopeNote}>Showing {industries[industry].toLocaleLowerCase()} roles only</p>
        </div>

        <div className={styles.summary} aria-live="polite">
          <div><strong>{visibleRoles.length}</strong><span>roles shown</span></div>
          <div><strong>{coveredPercent}%</strong><span>requirements covered</span></div>
          <div><strong>{totals.gaps}</strong><span>gaps</span></div>
          <div><strong>{totals.unverified}</strong><span>unverified</span></div>
        </div>

        <div className={styles.tableHeader} aria-hidden="true">
          <span>Role</span><span>Requirements</span><span>Coverage</span>
        </div>

        <div className={styles.rows}>
          {visibleRoles.map((role) => {
            const coverage = coverageFor(role);
            const percent = role.requirements.length
              ? Math.round((coverage.covered / role.requirements.length) * 100)
              : 0;
            return (
              <Link className={styles.roleRow} href={`/roles/${role.id}`} key={role.id}>
                <span className={styles.roleIdentity}>
                  <span className={styles.roleTopline}><strong>{role.title}</strong><span>{role.level}</span></span>
                  <span className={styles.roleMeta}>{role.site}</span>
                </span>
                <span className={styles.requirementCount}><strong>{role.requirements.length}</strong><span>mapped</span></span>
                <span className={styles.coverageCell}>
                  <span className={styles.coverageLine}>
                    <strong>{percent}%</strong>
                    <span>{coverage.gap} gap{coverage.gap === 1 ? "" : "s"} · {coverage.unverified} unverified</span>
                  </span>
                  <span className={styles.track}><span style={{ width: `${percent}%` }} /></span>
                </span>
                <span className={styles.arrow} aria-hidden="true">→</span>
              </Link>
            );
          })}
          {visibleRoles.length === 0 && (
            <div className={styles.empty}>
              <strong>No roles match this workspace search.</strong>
              <span>Try a role title, skill, or site used in this industry.</span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
