import styles from "./role-taxonomy.module.css";

export interface TaxonomyExample {
  knowledge: string;
  relation: "covers" | "underpins";
  skill: string;
  competency?: string;
  behaviorCount: number;
}

const changeControlExample: TaxonomyExample = {
  knowledge: "Maintenance windows and change readiness",
  relation: "covers",
  skill: "Change control",
  competency: "Incident and change control",
  behaviorCount: 1,
};

export function TaxonomyGuide({ example }: { example?: TaxonomyExample }) {
  const scenario = example ?? changeControlExample;
  return (
    <aside className={styles.guide} aria-label="Guide to taxonomy and ontology">
      <div className={styles.guideGrid}>
        <section>
          <h2>Taxonomy</h2>
          <p>Organize what a role is expected to do. Browse from broad capabilities to specific, observable work.</p>
          <ol className={styles.path} aria-label="Taxonomy hierarchy">
            <li>Role</li><li>Competency</li><li>Skill</li><li>Behavior by level</li>
          </ol>
        </section>
        <section>
          <h2>Ontology</h2>
          <p>Trace what the work depends on. A knowledge area can underpin a skill, a topic can cover a skill, and either can inform a competency. The view follows recorded relationships.</p>
        </section>
      </div>
      <p className={styles.example}>
        <strong>{example ? "When knowledge changes." : "Data center example."}</strong>{" "}
        <b>{scenario.knowledge}</b> {scenario.relation} <b>{scenario.skill}</b>
        {scenario.competency && <> in <b>{scenario.competency}</b></>}. If that knowledge changes, review the linked skill
        {scenario.behaviorCount > 0 ? " and its behavior criteria before updating training." : " before updating training."}
      </p>
    </aside>
  );
}
