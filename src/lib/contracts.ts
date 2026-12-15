export const industries = {
  technology: "Technology",
  cybersecurity: "Cybersecurity",
  "data-centers": "Data centers",
  entertainment: "Entertainment",
} as const;

export type Industry = keyof typeof industries;
export type Coverage = "covered" | "gap" | "unverified";
// Keep the existing persistence and export codes for Developing, Proficient, and Expert.
export const proficiencyLevels = ["aware", "guided", "independent", "advanced", "lead"] as const;
export type Proficiency = (typeof proficiencyLevels)[number];
export type RoleStatus = "draft" | "review" | "published";

export interface Requirement {
  id: string;
  skill: string;
  task: string;
  proficiency: Proficiency;
  coverage: Coverage;
  evidence: string;
}

export type RoleTaxonomyNodeKind = "competency" | "behavior" | "knowledge-area" | "topic";
export type RoleTaxonomyConceptKind = RoleTaxonomyNodeKind | "skill";
export type RoleTaxonomyEdgeType = "includes" | "demonstrates" | "underpins" | "covers" | "draws-on";

// Role requirement IDs are the skill IDs. Other concepts are stored in the graph.
export interface RoleTaxonomyNode {
  id: string;
  kind: RoleTaxonomyNodeKind;
  title: string;
  description: string;
  proficiency?: Proficiency;
}

export interface RoleTaxonomyEdge {
  fromId: string;
  toId: string;
  type: RoleTaxonomyEdgeType;
}

export interface RoleTaxonomy {
  nodes: RoleTaxonomyNode[];
  edges: RoleTaxonomyEdge[];
}

export interface RoleSeed {
  id: string;
  industry: Industry;
  title: string;
  level: string;
  site: string;
  summary: string;
  occupationRefs: string[];
  requirements: Requirement[];
  taxonomy?: RoleTaxonomy;
}

export interface RoleProfile extends RoleSeed {
  revision: number;
  status: RoleStatus;
  updatedAt: string;
}

export interface RoleEvent {
  revision: number;
  action: "seeded" | "saved" | "submitted" | "returned" | "published" | "reopened";
  actor: string;
  at: string;
}

export interface RoleRelease {
  version: number;
  sourceRevision: number;
  publishedAt: string;
  actor: string;
  profile: RoleSeed;
}

export interface RoleDetail {
  role: RoleProfile;
  history: RoleEvent[];
  releases: RoleRelease[];
}

export type RoleCommand =
  | { action: "save"; expectedRevision: number; requirements: Requirement[] }
  | { action: "save-taxonomy"; expectedRevision: number; taxonomy: RoleTaxonomy }
  | { action: "submit" | "return" | "publish" | "reopen"; expectedRevision: number };
