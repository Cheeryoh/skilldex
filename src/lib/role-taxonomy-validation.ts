import type {
  Requirement, RoleTaxonomy, RoleTaxonomyConceptKind, RoleTaxonomyEdge, RoleTaxonomyEdgeType, RoleTaxonomyNode,
} from "./contracts";
import { isRoleTaxonomyEdgeAllowed, roleTaxonomyEdgeLabels } from "./role-taxonomy";

export class RoleTaxonomyValidationError extends Error {}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, field: string, maxLength: number, allowEmpty = false) {
  if (typeof value !== "string" || value.length > maxLength || /[\u0000\uD800-\uDFFF]/u.test(value)) {
    throw new RoleTaxonomyValidationError(`Enter valid ${field} text of at most ${maxLength} characters.`);
  }
  const display = value.trim();
  if (!display && !allowEmpty) throw new RoleTaxonomyValidationError(`Enter a ${field}.`);
  return display;
}

function id(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 120 || /[^A-Za-z0-9_-]/.test(value)) {
    throw new RoleTaxonomyValidationError("Taxonomy IDs must use letters, digits, hyphens, or underscores.");
  }
  return value;
}

function readNode(value: unknown): RoleTaxonomyNode {
  if (!isObject(value)) throw new RoleTaxonomyValidationError("Each taxonomy node must be an object.");
  const { kind, proficiency } = value;
  if (kind !== "competency" && kind !== "behavior" && kind !== "knowledge-area" && kind !== "topic") {
    throw new RoleTaxonomyValidationError("Choose a valid taxonomy node kind. Skills come from the role requirements.");
  }

  const node = {
    id: id(value.id),
    title: text(value.title, "taxonomy node title", 200),
    description: text(value.description, "description", 3000, true),
  };
  if (kind === "behavior") {
    if (proficiency !== "guided" && proficiency !== "independent" && proficiency !== "lead") {
      throw new RoleTaxonomyValidationError("Choose a valid proficiency for each behavior.");
    }
    return { ...node, kind, proficiency };
  }
  if (proficiency !== undefined) {
    throw new RoleTaxonomyValidationError("Only behavior nodes can have a proficiency.");
  }
  return { ...node, kind };
}

function isEdgeType(value: unknown): value is RoleTaxonomyEdgeType {
  return typeof value === "string" && Object.hasOwn(roleTaxonomyEdgeLabels, value);
}

export function parseRoleTaxonomy(value: unknown, requirements: Requirement[]): RoleTaxonomy {
  if (!isObject(value) || !Array.isArray(value.nodes) || !Array.isArray(value.edges)) {
    throw new RoleTaxonomyValidationError("Provide a taxonomy with node and relationship lists.");
  }
  if (value.nodes.length > 400 || value.edges.length > 1600) {
    throw new RoleTaxonomyValidationError("A role taxonomy can have up to 400 nodes and 1,600 relationships.");
  }

  const kinds = new Map<string, RoleTaxonomyConceptKind>(requirements.map((requirement) => [requirement.id, "skill"]));
  const nodes = value.nodes.map((item: unknown) => {
    const node = readNode(item);
    if (kinds.has(node.id)) {
      throw new RoleTaxonomyValidationError(`The ID ${node.id} is already in use by another taxonomy node or skill.`);
    }
    kinds.set(node.id, node.kind);
    return node;
  });

  const seen = new Set<string>();
  const edges = value.edges.map((item: unknown): RoleTaxonomyEdge => {
    if (!isObject(item)) throw new RoleTaxonomyValidationError("Each taxonomy relationship must be an object.");
    const fromId = id(item.fromId);
    const toId = id(item.toId);
    const from = kinds.get(fromId);
    const to = kinds.get(toId);
    if (!from || !to) throw new RoleTaxonomyValidationError("Each relationship must connect existing taxonomy nodes or skills.");

    const { type } = item;
    if (!isEdgeType(type) || !isRoleTaxonomyEdgeAllowed(type, from, to)) {
      throw new RoleTaxonomyValidationError("This relationship type or direction is invalid for the selected node kinds.");
    }
    const key = `${fromId}:${toId}:${type}`;
    if (seen.has(key)) throw new RoleTaxonomyValidationError("Taxonomy relationships must be unique.");
    seen.add(key);
    return { fromId, toId, type };
  });

  return { nodes, edges };
}

export function taxonomyWithRequirements(taxonomy: RoleTaxonomy, requirements: Requirement[]): RoleTaxonomy {
  const ids = new Set(requirements.map((requirement) => requirement.id));
  for (const node of taxonomy.nodes) {
    if (ids.has(node.id)) {
      throw new RoleTaxonomyValidationError(`The skill ID ${node.id} is already in use by a taxonomy node.`);
    }
    ids.add(node.id);
  }
  return { nodes: taxonomy.nodes, edges: taxonomy.edges.filter((edge) => ids.has(edge.fromId) && ids.has(edge.toId)) };
}
