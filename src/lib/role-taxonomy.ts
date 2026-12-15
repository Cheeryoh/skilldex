import { proficiencyLevels, type Proficiency, type RoleTaxonomyConceptKind, type RoleTaxonomyEdgeType } from "./contracts";

export const roleTaxonomyNodeLabels: Record<RoleTaxonomyConceptKind, string> = {
  competency: "Competency",
  skill: "Skill",
  behavior: "Behavior",
  "knowledge-area": "Knowledge area",
  topic: "Topic",
};

export const roleTaxonomyEdgeLabels: Record<RoleTaxonomyEdgeType, string> = {
  includes: "Includes",
  demonstrates: "Is demonstrated by",
  underpins: "Underpins",
  covers: "Covers",
  "draws-on": "Informs competency",
};

export const proficiencyLabels: Record<Proficiency, string> = {
  aware: "Aware",
  guided: "Developing",
  independent: "Proficient",
  advanced: "Advanced",
  lead: "Expert",
};

export function isProficiency(value: unknown): value is Proficiency {
  return proficiencyLevels.some((level) => level === value);
}

export function isRoleTaxonomyEdgeAllowed(
  type: RoleTaxonomyEdgeType,
  fromKind: RoleTaxonomyConceptKind,
  toKind: RoleTaxonomyConceptKind,
): boolean {
  switch (type) {
    case "includes":
      return fromKind === "competency" && toKind === "skill";
    case "demonstrates":
      return fromKind === "skill" && toKind === "behavior";
    case "underpins":
      return fromKind === "knowledge-area" && toKind === "skill";
    case "covers":
      return fromKind === "topic" && toKind === "skill";
    case "draws-on":
      return (fromKind === "knowledge-area" || fromKind === "topic") && toKind === "competency";
  }
}
