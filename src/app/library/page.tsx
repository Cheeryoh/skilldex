import type { Metadata } from "next";
import { industries, type Industry } from "@/lib/contracts";
import { librarySkills } from "@/lib/demo-library";
import { LibraryExplorer } from "./library-explorer";

export const metadata: Metadata = { title: "Skill library" };

export default async function SkillLibraryPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const selected = first(query.industry);
  const industry = selected && Object.hasOwn(industries, selected) ? selected as Industry : "data-centers";
  return (
    <LibraryExplorer
      key={JSON.stringify(query)}
      industry={industry}
      skills={librarySkills.filter((skill) => skill.industry === industry)}
      skillId={first(query.skill)}
      topicId={first(query.topic)}
      competencyId={first(query.competency)}
    />
  );
}
