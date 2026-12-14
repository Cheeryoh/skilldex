export type ReferenceFamily =
  | "technology"
  | "cybersecurity"
  | "data-centers"
  | "entertainment";

export type OccupationReference = {
  id: string;
  title: string;
  family: ReferenceFamily;
  source: "O*NET";
  release: string;
  href: string;
};

export type FrameworkReference = {
  id: string;
  title: string;
  family: ReferenceFamily;
  source: "NICE" | "Skills England";
  release: string;
  href: string;
};

const onetRelease = "O*NET 31.0";

/** A bounded reference slice, not a local copy of the O*NET database. */
export const occupationReferences: OccupationReference[] = [
  {
    id: "15-1252.00",
    title: "Software Developers",
    family: "technology",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/15-1252.00",
  },
  {
    id: "15-1231.00",
    title: "Computer Network Support Specialists",
    family: "technology",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/15-1231.00",
  },
  {
    id: "15-1244.00",
    title: "Network and Computer Systems Administrators",
    family: "technology",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/15-1244.00",
  },
  {
    id: "15-1212.00",
    title: "Information Security Analysts",
    family: "cybersecurity",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/15-1212.00",
  },
  {
    id: "15-1299.04",
    title: "Penetration Testers",
    family: "cybersecurity",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/15-1299.04",
  },
  {
    id: "15-1299.05",
    title: "Information Security Engineers",
    family: "cybersecurity",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/15-1299.05",
  },
  {
    id: "49-9021.00",
    title: "Heating, Air Conditioning, and Refrigeration Mechanics and Installers",
    family: "data-centers",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/49-9021.00",
  },
  {
    id: "49-2094.00",
    title: "Electrical and Electronics Repairers, Commercial and Industrial Equipment",
    family: "data-centers",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/49-2094.00",
  },
  {
    id: "17-2071.00",
    title: "Electrical Engineers",
    family: "data-centers",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/17-2071.00",
  },
  {
    id: "27-4032.00",
    title: "Film and Video Editors",
    family: "entertainment",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/27-4032.00",
  },
  {
    id: "27-2012.00",
    title: "Producers and Directors",
    family: "entertainment",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/27-2012.00",
  },
  {
    id: "27-4011.00",
    title: "Audio and Video Technicians",
    family: "entertainment",
    source: "O*NET",
    release: onetRelease,
    href: "https://www.onetonline.org/link/summary/27-4011.00",
  },
];

export const frameworkReferences: FrameworkReference[] = [
  {
    id: "PD-WRL-003",
    title: "Incident Response",
    family: "cybersecurity",
    source: "NICE",
    release: "NICE Framework Components 2.2.0 · April 2026",
    href: "https://www.nist.gov/itl/applied-cybersecurity/nice/nice-framework-resource-center/nice-framework-current-versions",
  },
  {
    id: "OCC0425",
    title: "Broadcast and media systems technician",
    family: "entertainment",
    source: "Skills England",
    release: "Skills England live occupational map",
    href: "https://occupational-maps.skillsengland.education.gov.uk/maps/occupation/OCC0425",
  },
  {
    id: "OCC0696",
    title: "Post production technical operator",
    family: "entertainment",
    source: "Skills England",
    release: "Skills England live occupational map",
    href: "https://occupational-maps.skillsengland.education.gov.uk/maps/occupation/OCC0696",
  },
];

export const referenceFamilies: ReadonlyArray<{
  id: ReferenceFamily;
  label: string;
}> = [
  { id: "technology", label: "Technology" },
  { id: "cybersecurity", label: "Cybersecurity" },
  { id: "data-centers", label: "Data centers" },
  { id: "entertainment", label: "Entertainment" },
];
