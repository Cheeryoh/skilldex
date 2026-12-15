import { seedRoles } from "../seed";
import { seedRoleTaxonomy } from "../role-taxonomy-seed";
import type { Industry, Proficiency, Requirement, RoleProfile, RoleSeed, RoleTaxonomy, RoleTaxonomyNode } from "../contracts";
import { cybersecurityCatalog } from "./cybersecurity";
import { dataCentersCatalog } from "./data-centers";
import { entertainmentCatalog } from "./entertainment";
import { technologyCatalog } from "./technology";
import { libraryCounts } from "./counts";

interface SkillRecord {
  id: string;
  title: string;
  task: string;
  evidence: string;
  topics: readonly string[];
}

interface CompetencyRecord {
  id: string;
  title: string;
  roleIds: readonly string[];
  knowledgeArea: string;
  skills: readonly SkillRecord[];
}

export interface LibrarySkill {
  id: string;
  title: string;
  task: string;
  evidence: string;
  industry: Industry;
  competency: { id: string; title: string };
  knowledgeArea: { id: string; title: string };
  roles: { id: string; title: string; site: string }[];
  behaviors: (RoleTaxonomyNode & { proficiency: Proficiency })[];
  topics: { id: string; title: string; description?: string }[];
}

const catalogs: Record<Industry, readonly CompetencyRecord[]> = {
  "data-centers": dataCentersCatalog,
  cybersecurity: cybersecurityCatalog,
  technology: technologyCatalog,
  entertainment: entertainmentCatalog,
};

function slug(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function statement(value: string) {
  return value.trim().replace(/[.!?]+$/, "");
}

function lowerInitial(value: string) {
  return value.length > 1 && /^[A-Z][a-z]/.test(value) ? value[0].toLowerCase() + value.slice(1) : value;
}

function skillTopics(skill: SkillRecord, industry: Industry): LibrarySkill["topics"] {
  const evidence = lowerInitial(statement(skill.evidence));
  const subject = lowerInitial(skill.topics[2]);
  const topics = [
    ...skill.topics.map((title) => ({ title })),
    {
      title: `Evidence review for ${lowerInitial(skill.topics[1])}`,
      description: `Check whether ${evidence} gives a reviewer enough information to verify the work and its source.`,
    },
    {
      title: `Exception decisions for ${subject}`,
      description: `Work through a case involving ${subject}. Identify the missing information, document the effect, and name the person responsible for resolving it.`,
    },
  ];
  return topics.map((topic) => ({ ...topic, id: `tp-library-${industry}-${slug(topic.title)}` }));
}

function behaviorLadder(skill: SkillRecord): LibrarySkill["behaviors"] {
  const task = statement(skill.task);
  const evidence = lowerInitial(statement(skill.evidence));
  const artifact = evidence.replace(/^an? /, "the ");
  const rows: [Proficiency, string, string][] = [
    ["aware", `Recognizes ${lowerInitial(skill.topics[0])} in a sample case.`, `Points to the relevant part of ${artifact} and explains what it records.`],
    ["guided", `Uses a worked example to ${lowerInitial(task)}.`, `Uses the example to identify the expected fields for ${artifact}.`],
    ["independent", `Produces ${evidence}.`, `Checks the result against the agreed criteria for ${lowerInitial(skill.topics[1])} before handoff.`],
    ["advanced", `Resolves an exception involving ${lowerInitial(skill.topics[2])}.`, `Uses ${artifact} to explain the discrepancy and records the follow-up owner.`],
    ["lead", `Sets the review standard for ${lowerInitial(skill.topics[3])}.`, `Uses ${artifact} to calibrate reviewers and checks that they apply the same criteria to an ambiguous case.`],
  ];
  return rows.map(([proficiency, title, description]) => ({
    id: `bh-${skill.id}-${proficiency}`,
    kind: "behavior",
    title,
    description,
    proficiency,
  }));
}

const demoRoleMap = new Map(seedRoles.map((role) => [role.id, role]));

export const librarySkills: LibrarySkill[] = Object.entries(catalogs).flatMap(([key, competencies]) => {
  const industry = key as Industry;
  return competencies.flatMap((competency) => {
    const roles = competency.roleIds.map((id) => {
      const role = demoRoleMap.get(id);
      if (!role || role.industry !== industry) throw new Error(`Invalid library role ${id} in ${industry}`);
      return { id, title: role.title, site: role.site };
    });
    return competency.skills.map((skill) => ({
      ...skill,
      industry,
      roles,
      competency: { id: `comp-library-${industry}-${competency.id}`, title: competency.title },
      knowledgeArea: { id: `ka-library-${industry}-${competency.id}`, title: competency.knowledgeArea },
      behaviors: behaviorLadder(skill),
      topics: skillTopics(skill, industry),
    }));
  });
});

export const allLibraryCounts = libraryCounts(librarySkills);

const skillsByRole = new Map<string, LibrarySkill[]>();
for (const skill of librarySkills) {
  for (const { id } of skill.roles) {
    const skills = skillsByRole.get(id);
    if (skills) skills.push(skill);
    else skillsByRole.set(id, [skill]);
  }
}

export function expandDemoRole(role: RoleSeed): RoleSeed {
  const scopedSkills = skillsByRole.get(role.id);
  if (!scopedSkills) return role;

  const roleProficiency = role.requirements[0]?.proficiency ?? "guided";
  const taxonomy = role.taxonomy ?? seedRoleTaxonomy(role);
  const nodes = new Map(taxonomy.nodes.map((node) => [node.id, node]));
  const edges = new Map<string, RoleTaxonomy["edges"][number]>();
  const addEdge = (edge: RoleTaxonomy["edges"][number]) => edges.set(`${edge.fromId}:${edge.type}:${edge.toId}`, edge);
  taxonomy.edges.forEach(addEdge);
  const requirements = new Map(role.requirements.map((requirement) => [requirement.id, requirement]));
  for (const skill of scopedSkills) {
    if (!requirements.has(skill.id)) {
      requirements.set(skill.id, {
        id: skill.id,
        skill: skill.title,
        task: skill.task,
        proficiency: roleProficiency,
        coverage: "unverified",
        evidence: "",
      } satisfies Requirement);
    }
    for (const node of [
      { ...skill.competency, kind: "competency", description: "" } as const,
      { ...skill.knowledgeArea, kind: "knowledge-area", description: "" } as const,
      ...skill.behaviors,
      ...skill.topics.map((topic) => ({ ...topic, kind: "topic", description: topic.description ?? "" } as const)),
    ]) {
      if (!nodes.has(node.id)) nodes.set(node.id, node);
    }
    addEdge({ fromId: skill.competency.id, type: "includes", toId: skill.id });
    addEdge({ fromId: skill.knowledgeArea.id, type: "underpins", toId: skill.id });
    skill.behaviors.forEach(({ id }) => addEdge({ fromId: skill.id, type: "demonstrates", toId: id }));
    skill.topics.forEach(({ id }) => addEdge({ fromId: id, type: "covers", toId: skill.id }));
  }
  return { ...role, requirements: [...requirements.values()], taxonomy: { nodes: [...nodes.values()], edges: [...edges.values()] } };
}

export const libraryRoleProfiles: RoleProfile[] = seedRoles.map((role) => ({
  ...expandDemoRole(role),
  revision: 1,
  status: "draft",
  updatedAt: "2026-01-01T00:00:00.000Z",
}));
