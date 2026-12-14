import type { Metadata } from "next";

export const metadata: Metadata = { title: "Data sources" };

const sources = [
  { name: "O*NET Database", coverage: "US occupational codes, tasks, skills, and work activities.", state: "Versioned library", href: "https://www.onetcenter.org/database.html", terms: "https://www.onetcenter.org/license_db.html" },
  { name: "NIST NICE Framework", coverage: "Cybersecurity work roles and task, knowledge, and skill statements.", state: "Versioned library", href: "https://www.nist.gov/itl/applied-cybersecurity/nice/nice-framework-resource-center/nice-framework-current-versions", terms: "https://www.nist.gov/copyrights-disclaimers" },
  { name: "BLS Occupational Employment and Wage Statistics", coverage: "US employment and wage statistics by occupation, with industry-specific releases.", state: "Planned enrichment", href: "https://www.bls.gov/oes/tables.htm", terms: "https://www.bls.gov/bls/linksite.htm" },
  { name: "Skills England Occupational Maps", coverage: "Occupational standards for media, VFX, and technical trades.", state: "Links from the demo", href: "https://occupational-maps.skillsengland.education.gov.uk/public-api/", terms: "https://occupational-maps.skillsengland.education.gov.uk/public-api/" },
  { name: "ESCO", coverage: "European occupations, skills, and multilingual mappings.", state: "Planned enrichment", href: "https://esco.ec.europa.eu/en/use-esco/download", terms: "https://esco.ec.europa.eu/en/use-esco/download/privacy-statement" },
] as const;

export default function SourcesPage() {
  return (
    <>
      <header className="section-intro">
        <h1>Data sources</h1>
        <p>The <a href="/taxonomy">public taxonomy library</a> opens the installed source snapshots. Industry roles use their own competencies, skills, behaviors, and topics.</p>
      </header>
      {sources.map((source) => (
        <article className="surface" key={source.name}>
          <h2>{source.name}</h2>
          <p>{source.coverage}</p>
          <p><strong>{source.state}</strong></p>
          <a href={source.href}>Publisher and access</a>
          {source.terms !== source.href && <> · <a href={source.terms}>Reuse terms</a></>}
        </article>
      ))}
    </>
  );
}
