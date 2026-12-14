import type { Metadata } from "next";
import { industries, type Industry } from "@/lib/contracts";
import { seedRoles } from "@/lib/seed";
import { NewRole } from "./new-role";

export const metadata: Metadata = { title: "New role draft" };
export default async function NewRolePage({ searchParams }: {
  searchParams: Promise<{ industry?: string | string[] }>;
}) {
  const { industry: requested } = await searchParams;
  const industry = typeof requested === "string" && Object.hasOwn(industries, requested)
    ? requested as Industry : "data-centers";
  return (
    <>
      <header className="section-intro">
        <h1>New role draft</h1>
        <p>Start from a {industries[industry].toLowerCase()} role template and document the evidence for your team.</p>
      </header>
      <NewRole roles={seedRoles.filter((role) => role.industry === industry)} industry={industry} />
    </>
  );
}
