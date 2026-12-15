"use client";

import Link from "next/link";
import { useState } from "react";
import { industries, type Industry } from "@/lib/contracts";
import type { LibrarySkill } from "@/lib/demo-library";
import { libraryCounts } from "@/lib/demo-library/counts";
import { proficiencyLabels } from "@/lib/role-taxonomy";
import styles from "./library.module.css";

const industryOrder: Industry[] = ["data-centers", "cybersecurity", "technology", "entertainment"];
const formatter = new Intl.NumberFormat("en-US");
const pageSize = 24;

function libraryHref(industry: Industry, filters: Record<string, string> = {}) {
  return `/library?${new URLSearchParams({ industry, ...filters })}`;
}

export function LibraryMetrics({ counts }: { counts: ReturnType<typeof libraryCounts> }) {
  const metrics = [
    ["Distinct skills", counts.skills],
    ["Observable behaviors", counts.behaviors],
    ["Knowledge topics", counts.topics],
  ] as const;
  return (
    <dl className={styles.metrics}>
      {metrics.map(([label, value]) => (
        <div key={label}><dt>{label}</dt><dd>{formatter.format(value)}</dd></div>
      ))}
    </dl>
  );
}

function SkillDetail({ skill, publicDemo }: { skill: LibrarySkill; publicDemo: boolean }) {
  return (
    <section className={styles.detail} aria-labelledby="skill-detail-title">
      <Link className={styles.back} href={libraryHref(skill.industry)}>← Back to {industries[skill.industry].toLowerCase()} skills</Link>
      <h1 id="skill-detail-title">{skill.title}</h1>
      <p className={styles.lede}>{skill.task}</p>
      <dl className={styles.definition}>
        <div>
          <dt>Included in competency</dt>
          <dd><Link href={libraryHref(skill.industry, { competency: skill.competency.id })}>{skill.competency.title}</Link></dd>
        </div>
        <div>
          <dt>Underpinned by knowledge area</dt>
          <dd>{skill.knowledgeArea.title}</dd>
        </div>
        <div>
          <dt>Example evidence</dt>
          <dd>{skill.evidence}</dd>
        </div>
      </dl>
      <section className="surface">
        <h2>Observable behaviors</h2>
        <ol className={styles.behaviors}>
          {skill.behaviors.map((behavior) => (
            <li key={behavior.id}>
              <span className={styles.rung}>{proficiencyLabels[behavior.proficiency]}</span>
              <div><strong>{behavior.title}</strong><p>{behavior.description}</p></div>
            </li>
          ))}
        </ol>
      </section>
      <section className="surface">
        <h2>Topics that cover this skill</h2>
        <ul className={styles.linkList}>
          {skill.topics.map((topic) => (
            <li key={topic.id}><Link href={libraryHref(skill.industry, { topic: topic.id })}>{topic.title}</Link></li>
          ))}
        </ul>
      </section>
      <section className="surface">
        <h2>Example roles using this skill</h2>
        <ul className={styles.linkList}>
          {skill.roles.map(({ id, title, site }) => (
            <li key={id}>{publicDemo ? <Link href={`/roles/${id}/taxonomy?${new URLSearchParams({ skill: skill.title })}`}>{title} · {site}</Link> : <span>{title} · {site}</span>}</li>
          ))}
        </ul>
      </section>
    </section>
  );
}

export function LibraryExplorer({
  industry, skills, skillId, topicId, competencyId, publicDemo = false,
}: {
  industry: Industry;
  skills: LibrarySkill[];
  skillId?: string;
  topicId?: string;
  competencyId?: string;
  publicDemo?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [visibleRows, setVisibleRows] = useState(pageSize);
  const selected = skills.find(({ id }) => id === skillId);
  const topic = skills.flatMap(({ topics }) => topics).find(({ id }) => id === topicId);
  const competency = skills.find(({ competency }) => competency.id === competencyId)?.competency;
  const invalidFilter = (skillId && !selected) || (topicId && !topic) || (competencyId && !competency);
  if (selected) return <SkillDetail skill={selected} publicDemo={publicDemo} />;

  const normalizedQuery = query.trim().toLowerCase();
  const results = invalidFilter ? [] : skills.filter((skill) => {
    if (topic && !skill.topics.some(({ id }) => id === topic.id)) return false;
    if (competency && skill.competency.id !== competency.id) return false;
    return [skill.title, skill.task, skill.competency.title, ...skill.topics.map(({ title }) => title)]
      .some((value) => value.toLowerCase().includes(normalizedQuery));
  }).sort((left, right) => left.title.localeCompare(right.title));

  return (
    <>
      <header className="section-intro">
        <div className={styles.breadcrumbs}>
          <Link href={`/portals/${industry}`}>← {industries[industry]} workspace</Link>
          <Link href="/how-it-works">How the model works</Link>
        </div>
        <h1>{topic?.title ?? competency?.title ?? "Skill library"}</h1>
        <p>{topic?.description ?? (topic ? "Skills linked to this topic, and the roles that use them." : competency ? "Skills grouped under this competency." : "Original synthetic skills with observable behaviors and linked knowledge. Search by skill, competency, or topic.")}</p>
      </header>
      <nav className={styles.nav} aria-label="Library industries">
        {industryOrder.map((entry) => (
          <Link key={entry} href={libraryHref(entry)} aria-current={entry === industry ? "page" : undefined}>{industries[entry]}</Link>
        ))}
      </nav>
      <LibraryMetrics counts={libraryCounts(skills)} />
      <section className="surface" aria-label="Searchable skill library">
        {(topic || competency || invalidFilter) && <Link href={libraryHref(industry)}>Clear selection</Link>}
        <label className={styles.search}>
          <span>Search {industries[industry].toLowerCase()} skills</span>
          <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setVisibleRows(pageSize); }} />
        </label>
        <p className={styles.resultCount} aria-live="polite">{formatter.format(results.length)} skills found</p>
        <ul className={styles.results}>
          {results.slice(0, visibleRows).map((skill) => (
            <li key={skill.id}>
              <Link href={libraryHref(industry, { skill: skill.id })}>
                <span><strong>{skill.title}</strong><small>{skill.competency.title}</small></span>
                <span className={styles.roleCount}>{skill.roles.length} {skill.roles.length === 1 ? "role" : "roles"}</span>
              </Link>
            </li>
          ))}
        </ul>
        {results.length > visibleRows && (
          <button className={styles.more} type="button" onClick={() => setVisibleRows((count) => count + pageSize)}>Show more skills</button>
        )}
      </section>
    </>
  );
}
