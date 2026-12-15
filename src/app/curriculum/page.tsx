import type { Metadata } from "next";
import { industries, type Industry } from "@/lib/contracts";
import { CurriculumWorkspace } from "./curriculum-workspace";

export const metadata: Metadata = { title: "Curriculum review" };

export default async function CurriculumPage({ searchParams }: {
  searchParams: Promise<{ industry?: string | string[] }>;
}) {
  const query = (await searchParams).industry;
  const selected = Array.isArray(query) ? query[0] : query;
  const industry = selected && Object.hasOwn(industries, selected) ? selected as Industry : "data-centers";
  return <CurriculumWorkspace key={industry} industry={industry} />;
}
