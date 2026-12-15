import Link from "next/link";
import { industries, type Industry, type RoleProfile } from "@/lib/contracts";
import styles from "./role-explorer.module.css";

const portalCopy: Record<Industry, { outcome: string; featured?: boolean }> = {
  "data-centers": {
    outcome: "Standardize shift-critical roles across sites and levels.",
    featured: true,
  },
  cybersecurity: {
    outcome: "Connect security work roles to observable readiness evidence.",
    featured: true,
  },
  technology: {
    outcome: "Clarify delivery expectations across engineering and operations.",
  },
  entertainment: {
    outcome: "Align production, media workflow, and audience operations.",
  },
};

export function IndustryLauncher({ roles, publicDemo = false }: { roles: RoleProfile[]; publicDemo?: boolean }) {
  const counts = Object.fromEntries(
    Object.keys(industries).map((industry) => [
      industry,
      roles.filter((role) => role.industry === industry).length,
    ]),
  ) as Record<Industry, number>;
  const orderedIndustries: Industry[] = [
    "data-centers",
    "cybersecurity",
    "technology",
    "entertainment",
  ];

  return (
    <div className={styles.launcher}>
      <header className={styles.launcherIntro}>
        <h1>Industry demos</h1>
        <p>
          Each workspace keeps its role standards, evidence coverage, and comparisons
          focused on one field. {publicDemo ? "Explore synthetic role examples and try curriculum review in your browser." : "Demo records remain fictional and locally managed."}
        </p>
      </header>

      <section className={styles.portalGrid} aria-label="Available industry workspaces">
        {orderedIndustries.map((industry) => {
          const copy = portalCopy[industry];
          return (
            <Link
              className={`${styles.portalTile} ${copy.featured ? styles.featuredPortal : ""}`}
              href={`/portals/${industry}`}
              key={industry}
            >
              <span className={styles.portalTileTopline}>
                <strong>{industries[industry]}</strong>
              </span>
              <span>{copy.outcome}</span>
              <span className={styles.portalTileFooter}>
                {counts[industry]} role template{counts[industry] === 1 ? "" : "s"}
                <b aria-hidden="true">→</b>
              </span>
            </Link>
          );
        })}
      </section>
    </div>
  );
}
