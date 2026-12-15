import type { Metadata } from "next";
import { industries, type Industry } from "@/lib/contracts";
import { CurriculumWorkspace } from "./curriculum-workspace";

export const metadata: Metadata = { title: "Curriculum review" };

export default async function CurriculumPage({ searchParams }: {
  searchParams: Promise<{ industry?: string | string[]; resource?: string | string[] }>;
}) {
  const query = await searchParams;
  const selected = Array.isArray(query.industry) ? query.industry[0] : query.industry;
  const resource = Array.isArray(query.resource) ? query.resource[0] : query.resource;
  const industry = selected && Object.hasOwn(industries, selected) ? selected as Industry : "data-centers";
  return <CurriculumWorkspace industry={industry} initialResourceId={resource} />;
}
