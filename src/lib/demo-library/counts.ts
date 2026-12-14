import type { LibrarySkill } from "./index";

export function libraryCounts(skills: LibrarySkill[]) {
  return {
    skills: new Set(skills.map(({ id }) => id)).size,
    behaviors: new Set(skills.flatMap(({ behaviors }) => behaviors.map(({ id }) => id))).size,
    topics: new Set(skills.flatMap(({ topics }) => topics.map(({ id }) => id))).size,
  };
}
