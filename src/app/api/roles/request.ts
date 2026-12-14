import { StoreError } from "../../../lib/store";

export async function readRoleInput(request: Request): Promise<unknown> {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  if (origin !== null && origin !== `${url.protocol}//${host}`) {
    throw new StoreError(403, "Use the application origin to edit role profiles.");
  }

  const contentType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/json") {
    throw new StoreError(415, "Send role changes as JSON.");
  }

  try {
    return await request.json();
  } catch {
    throw new StoreError(400, "The request body is invalid JSON.");
  }
}

export function roleErrorResponse(error: unknown) {
  if (error instanceof StoreError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  throw error;
}
