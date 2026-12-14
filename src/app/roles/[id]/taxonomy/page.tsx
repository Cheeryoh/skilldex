import type { Metadata } from "next";
import RoleTaxonomyWorkspace from "./role-taxonomy-workspace";

export const metadata: Metadata = { title: "Role taxonomy" };

export default async function RoleTaxonomyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string | string[] }>;
}) {
  const [{ id }, { version }] = await Promise.all([params, searchParams]);
  const requestedVersion = Array.isArray(version) ? version[0] : version;
  return <RoleTaxonomyWorkspace key={id} id={id} requestedVersion={requestedVersion} />;
}
