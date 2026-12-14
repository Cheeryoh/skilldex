import { buildBlueprint } from "../../../../../lib/blueprint";
import type { RoleRelease } from "../../../../../lib/contracts";
import { getRelease } from "../../../../../lib/store";
import { roleErrorResponse } from "../../request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(value: string | number) {
  const text = String(value);
  const protectedText = /^[\t\r\n]/.test(text) || /^[=+\-@＝＋－＠]/u.test(text.trimStart())
    ? `'${text}`
    : text;
  return `"${protectedText.replaceAll('"', '""')}"`;
}

function toCsv(release: RoleRelease) {
  const { profile } = release;
  const rows = [
    [
      "Role ID", "Role", "Industry", "Level", "Site", "Summary", "Occupation references",
      "Release", "Source revision", "Published at", "Reviewer", "Requirement ID", "Skill", "Task",
      "Proficiency", "Coverage", "Evidence",
    ],
    ...profile.requirements.map((requirement) => [
      profile.id, profile.title, profile.industry, profile.level, profile.site, profile.summary,
      profile.occupationRefs.join("; "), release.version, release.sourceRevision, release.publishedAt,
      release.actor, requirement.id, requirement.skill, requirement.task, requirement.proficiency,
      requirement.coverage, requirement.evidence,
    ]),
  ];
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format");
  const requestedVersion = searchParams.get("version");
  if (format !== "csv" && format !== "json") {
    return Response.json({ error: "Choose csv or json as the export format." }, { status: 400 });
  }

  if (requestedVersion !== null && (!/^[1-9][0-9]*$/.test(requestedVersion) || Number(requestedVersion) > 2_147_483_647)) {
    return Response.json({ error: "Provide a positive integer release version." }, { status: 400 });
  }
  const version = requestedVersion === null ? undefined : Number(requestedVersion);

  const { id } = await params;
  try {
    const release = await getRelease(id, version);
    const safeId = release.profile.id.replace(/[^a-zA-Z0-9_-]/g, "-");
    const headers = {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="skilldex-${safeId}-v${release.version}.${format}"`,
      "X-Content-Type-Options": "nosniff",
    };
    if (format === "csv") {
      return new Response(toCsv(release), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" } });
    }
    return Response.json(
      { roleId: release.profile.id, ...release, blueprint: buildBlueprint(release.profile.requirements) },
      { headers },
    );
  } catch (error) {
    return roleErrorResponse(error);
  }
}
