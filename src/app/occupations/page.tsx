import type { Metadata } from "next";
import {
  frameworkReferences,
  occupationReferences,
  referenceFamilies,
} from "@/lib/occupation-references";
import styles from "./occupations.module.css";

export const metadata: Metadata = { title: "Occupation references" };

export default function OccupationsPage() {
  return (
    <>
      <header className="section-intro">
        <h1>Occupation references</h1>
        <p>
          Look up published occupation and work-role definitions used in the demo workspace.
        </p>
      </header>

      <section className={styles.explainer} aria-labelledby="reference-types">
        <h2 id="reference-types">Occupations, work roles, and employer templates</h2>
        <div className={styles.layerGrid}>
          <div>
            <strong>O*NET occupations</strong>
            <span>Official US occupational taxonomy entries and canonical titles.</span>
          </div>
          <div>
            <strong>NICE work roles</strong>
            <span>Cybersecurity work roles that can cut across occupation titles.</span>
          </div>
          <div>
            <strong>Employer templates</strong>
            <span>SkillDex role records are fictional, local designs mapped to references.</span>
          </div>
        </div>
      </section>

      <div className={styles.familyGrid}>
        {referenceFamilies.map((family) => {
          const occupations = occupationReferences.filter(
            (reference) => reference.family === family.id,
          );
          const frameworks = frameworkReferences.filter(
            (reference) => reference.family === family.id,
          );

          return (
            <section className={styles.family} key={family.id} aria-labelledby={family.id}>
              <div className={styles.familyHeading}>
                <h2 id={family.id}>{family.label}</h2>
                <span>{occupations.length} O*NET references</span>
              </div>

              <div className={styles.rows}>
                {occupations.map((reference) => (
                  <a className={styles.referenceRow} href={reference.href} id={reference.id} key={reference.id}>
                    <span className={styles.code}>{reference.id}</span>
                    <span className={styles.referenceName}>
                      <strong>{reference.title}</strong>
                      <small>{reference.release}</small>
                    </span>
                    <span className={styles.source}>{reference.source}</span>
                    <span className={styles.arrow} aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>

              {frameworks.length > 0 && (
                <div className={styles.related}>
                  <h3>Related framework references</h3>
                  {frameworks.map((reference) => (
                    <a href={reference.href} id={reference.id} key={`${reference.source}-${reference.id}`}>
                      <span className={styles.code}>{reference.id}</span>
                      <span>
                        <strong>{reference.title}</strong>
                        <small>{reference.source} · {reference.release}</small>
                      </span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <footer className={styles.note}>
        O*NET 31.0 data is provided by the U.S. Department of Labor, Employment and Training Administration
        under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        SkillDex groups the references by sector. Each entry links to its publisher.
      </footer>
    </>
  );
}
