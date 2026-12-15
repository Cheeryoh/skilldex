import type { Metadata } from "next";
import { industries, type Industry } from "@/lib/contracts";
import { GovernanceWorkspace } from "./governance-workspace";

export const metadata: Metadata = { title: "Governance" };

export default async function GovernancePage({ searchParams }: {
  searchParams: Promise<{ industry?: string | string[] }>;
}) {
  const query = (await searchParams).industry;
  const selected = Array.isArray(query) ? query[0] : query;
  const industry = selected && Object.hasOwn(industries, selected) ? selected as Industry : "data-centers";
  return <GovernanceWorkspace key={industry} industry={industry} />;
}
