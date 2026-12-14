import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoleExplorer } from "@/app/role-explorer";
import { industries, type Industry } from "@/lib/contracts";
import { listRoles } from "@/lib/store";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ industry: string }> };

function isIndustry(value: string): value is Industry {
  return Object.prototype.hasOwnProperty.call(industries, value);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { industry } = await params;
  return { title: isIndustry(industry) ? `${industries[industry]} workspace` : "Workspace" };
}

export default async function IndustryPortalPage({ params }: Props) {
  const { industry } = await params;
  if (!isIndustry(industry)) notFound();
  const roles = (await listRoles()).filter((role) => role.industry === industry);
  return <RoleExplorer industry={industry} roles={roles} />;
}
