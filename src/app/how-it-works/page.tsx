import type { Metadata } from "next";
import Link from "next/link";
import { TaxonomyGuide } from "@/app/roles/[id]/taxonomy/taxonomy-guide";

export const metadata: Metadata = { title: "How SkillDex works" };

export default function HowItWorksPage() {
  return (
    <>
      <header className="section-intro">
        <h1>How SkillDex works</h1>
        <p>See how role standards connect to the work people do and the knowledge they need.</p>
      </header>
      <TaxonomyGuide />
      <section className="surface" aria-labelledby="model-decisions">
        <h2 id="model-decisions">What each layer lets you do</h2>
        <dl className="model-decisions">
          <div><dt>Role and competency</dt><dd>A role sets expectations for a job or level. Competencies group related capabilities so teams can compare what changes across roles.</dd></div>
          <div><dt>Skill and observable behavior</dt><dd>A skill describes a capability people can demonstrate. Each behavior gives reviewers concrete evidence to look for at a proficiency level.</dd></div>
          <div><dt>Knowledge area and topic</dt><dd>Knowledge areas record foundations. Topics describe specific subject matter. Each can link to the work it supports. Proficiency belongs to what a person can demonstrate.</dd></div>
        </dl>
        <p>The taxonomy gives teams a shared vocabulary. The ontology adds typed relationships so they can follow the impact of a knowledge change across skills, roles, and training reviews. SkillDex shows the impact indicated by recorded links.</p>
        <Link className="button-link" href="/library?industry=data-centers">Explore the skill library</Link>
      </section>
    </>
  );
}
