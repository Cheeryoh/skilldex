import type { Proficiency, Requirement } from "./contracts";

// The legacy 1:2:3 ratio becomes 2:4:6, preserving its allocations and tie order.
const proficiencyWeights: Record<Proficiency, number> = {
  aware: 1, guided: 2, independent: 4, advanced: 5, lead: 6,
};

function allocate(total: number, weights: number[]): number[] {
  const denominator = weights.reduce((sum, weight) => sum + weight, 0);
  if (denominator === 0) return [];
  const shares = weights.map((weight, index) => {
    const numerator = total * weight;
    return { index, whole: Math.floor(numerator / denominator), remainder: numerator % denominator };
  });
  let remaining = total - shares.reduce((sum, share) => sum + share.whole, 0);
  const ordered = [...shares].sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const share of ordered) {
    if (remaining === 0) break;
    share.whole += 1;
    remaining -= 1;
  }
  return shares.map((share) => share.whole);
}

export function buildBlueprint(requirements: Requirement[], totalItems = 20) {
  if (!Number.isSafeInteger(totalItems) || totalItems < 1 || totalItems > 500) {
    throw new RangeError("Blueprint item count must be between 1 and 500.");
  }
  const ordered = [...requirements].sort((a, b) => a.id < b.id ? -1 : a.id === b.id ? 0 : 1);
  const weights = ordered.map((requirement) => proficiencyWeights[requirement.proficiency]);
  const percentages = allocate(10_000, weights);
  const itemCounts = allocate(totalItems, weights);

  return {
    algorithmVersion: ordered.some(({ proficiency }) => proficiency === "aware" || proficiency === "advanced")
      ? "v2" as const : "v1" as const,
    totalItems: ordered.length ? totalItems : 0,
    objectives: ordered.map((requirement, index) => ({
      requirementId: requirement.id,
      skill: requirement.skill,
      task: requirement.task,
      proficiency: requirement.proficiency,
      evidence: requirement.evidence,
      weightBasisPoints: percentages[index],
      itemCount: itemCounts[index],
    })),
    unverifiedCount: ordered.filter((requirement) => requirement.coverage === "unverified").length,
  };
}
