import assert from "node:assert/strict";
import { industries, proficiencyLevels, type RoleTaxonomyConceptKind } from "../src/lib/contracts";
import { allLibraryCounts, libraryRoleProfiles, librarySkills } from "../src/lib/demo-library";
import { libraryCounts } from "../src/lib/demo-library/counts";
import { isRoleTaxonomyEdgeAllowed } from "../src/lib/role-taxonomy";

function signature(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function checkPublicLibrary() {
  assert.ok(allLibraryCounts.skills >= 400, "Publish at least 400 distinct skills.");
  assert.ok(allLibraryCounts.topics > allLibraryCounts.behaviors, "Publish more distinct topics than behavior entries.");
  assert.equal(allLibraryCounts.skills, librarySkills.length, "Skill IDs must be globally unique.");

  const titles = new Set<string>();
  const behaviorDescriptions = new Map<string, string>();
  const duplicateBehaviors: string[] = [];
  const roleIds = new Set(libraryRoleProfiles.map(({ id }) => id));
  for (const industry of Object.keys(industries)) {
    assert.ok(libraryCounts(librarySkills.filter((skill) => skill.industry === industry)).skills >= 100, `${industry} needs 100 distinct skills.`);
  }
  for (const skill of librarySkills) {
    const titleKey = `${skill.industry}:${signature(skill.title)}`;
    assert.ok(!titles.has(titleKey), `Duplicate normalized skill title: ${skill.title}`);
    titles.add(titleKey);
    assert.ok(skill.roles.length && skill.roles.every(({ id }) => roleIds.has(id)), `A role must use ${skill.id}`);
    assert.ok(skill.task.trim() && skill.evidence.trim(), `Missing task or evidence for ${skill.id}`);
    assert.deepEqual(skill.behaviors.map(({ proficiency }) => proficiency), [...proficiencyLevels], skill.id);
    assert.equal(new Set(skill.topics.map(({ id }) => id)).size, 6, skill.id);
    assert.equal(skill.topics.filter(({ description }) => description?.trim()).length, 2, skill.id);
    for (const behavior of skill.behaviors) {
      const key = signature(`${behavior.title} ${behavior.description}`);
      const previous = behaviorDescriptions.get(key);
      if (previous) duplicateBehaviors.push(`${previous} = ${behavior.id}`);
      else behaviorDescriptions.set(key, behavior.id);
    }
  }
  assert.deepEqual(duplicateBehaviors, [], "Duplicate observable behaviors");

  for (const role of libraryRoleProfiles) {
    assert.ok(role.taxonomy, `Missing ${role.id} taxonomy`);
    const kinds = new Map<string, RoleTaxonomyConceptKind>();
    for (const skill of role.requirements) {
      assert.ok(!kinds.has(skill.id), `Duplicate skill ID ${skill.id} in ${role.id}`);
      kinds.set(skill.id, "skill");
    }
    for (const node of role.taxonomy.nodes) {
      assert.ok(!kinds.has(node.id), `Duplicate node ID ${node.id} in ${role.id}`);
      assert.ok(/^[A-Za-z0-9_-]{1,120}$/.test(node.id), `Invalid node ID ${node.id}`);
      assert.ok(node.title.length <= 200, `Taxonomy node title too long for ${node.id}`);
      assert.equal(node.kind === "behavior", Boolean(node.proficiency), node.id);
      kinds.set(node.id, node.kind);
    }
    for (const { fromId, toId, type } of role.taxonomy.edges) {
      const from = kinds.get(fromId);
      const to = kinds.get(toId);
      assert.ok(from && to && isRoleTaxonomyEdgeAllowed(type, from, to), `Invalid ${type} edge ${fromId} → ${toId} in ${role.id}`);
    }
  }

  return allLibraryCounts;
}
