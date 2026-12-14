import { getRole, updateRole } from "../../../../lib/store";
import { readRoleInput, roleErrorResponse } from "../request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  try {
    return Response.json(await getRole(id), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return roleErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  try {
    return Response.json(await updateRole(id, await readRoleInput(request)), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return roleErrorResponse(error);
  }
}
