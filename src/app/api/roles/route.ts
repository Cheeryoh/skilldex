import { createRole, listRoles } from "../../../lib/store";
import { readRoleInput, roleErrorResponse } from "./request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ roles: await listRoles() }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const detail = await createRole(await readRoleInput(request));
    return Response.json(detail, {
      status: 201,
      headers: { "Cache-Control": "no-store", Location: `/api/roles/${detail.role.id}` },
    });
  } catch (error) {
    return roleErrorResponse(error);
  }
}
