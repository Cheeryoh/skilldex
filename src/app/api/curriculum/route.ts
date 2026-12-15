import { CurriculumError } from "@/lib/curriculum-governance";
import { curriculumStore } from "@/lib/curriculum-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const responseOptions = { headers: { "Cache-Control": "no-store" } };
const maxBodyBytes = 384_000;
const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

function checkLocalRequest(request: Request) {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? url.host;
  const location = request.headers.get("sec-fetch-site");
  if (!loopbackHost.test(host) || (origin !== null && origin !== `${url.protocol}//${host}`) ||
      (location !== null && location !== "same-origin" && location !== "none")) {
    throw new CurriculumError(403, "Access curriculum from the local SkillDex workspace.");
  }
}

function curriculumErrorResponse(error: unknown) {
  if (error instanceof CurriculumError) {
    return Response.json({ error: error.message }, { ...responseOptions, status: error.status });
  }
  throw error;
}

async function readCommand(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    throw new CurriculumError(415, "Send curriculum changes as JSON.");
  }
  if (!request.body) throw new CurriculumError(400, "Send a curriculum request.");
  const reader = request.body.getReader();
  const output = new TextDecoder("utf-8", { fatal: true });
  let body = "";
  let bytes = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        throw new CurriculumError(413, "The curriculum request is too large.");
      }
      body += output.decode(part.value, { stream: true });
    }
    return JSON.parse(body + output.decode()) as unknown;
  } catch (error) {
    if (error instanceof CurriculumError) throw error;
    throw new CurriculumError(400, "The curriculum request is invalid JSON.");
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request: Request) {
  try {
    checkLocalRequest(request);
    return Response.json(await curriculumStore.read(), responseOptions);
  } catch (error) {
    return curriculumErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    checkLocalRequest(request);
    return Response.json(await curriculumStore.execute(await readCommand(request)), responseOptions);
  } catch (error) {
    return curriculumErrorResponse(error);
  }
}
