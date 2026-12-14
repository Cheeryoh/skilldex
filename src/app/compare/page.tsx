import type { Metadata } from "next";
import { industries, type Industry } from "@/lib/contracts";
import { listRoles } from "@/lib/store";
import { RoleComparison } from "./comparison";

export const metadata: Metadata = { title: "Compare roles" };
export const dynamic = "force-dynamic";

function first(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function isIndustry(value?: string): value is Industry {
  return Boolean(value && Object.prototype.hasOwnProperty.call(industries, value));
}

export default async function ComparePage({ searchParams }: {
  searchParams: Promise<{
    industry?: string | string[];
    left?: string | string[];
    right?: string | string[];
  }>;
}) {
  const query = await searchParams;
  const requestedIndustry = first(query.industry);
  const industry: Industry = isIndustry(requestedIndustry) ? requestedIndustry : "data-centers";
  const roles = (await listRoles()).filter((role) => role.industry === industry);

  return (
    <RoleComparison
      roles={roles}
      industry={industry}
      requestedLeft={first(query.left)}
      requestedRight={first(query.right)}
    />
  );
}
