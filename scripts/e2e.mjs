import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const port = Number(process.env.SKILLDEX_TEST_PORT ?? 4386);

if (!Number.isInteger(port) || port < 1024 || port > 65535) {
  throw new Error("SKILLDEX_TEST_PORT must be between 1024 and 65535.");
}

const check = createServer();
await new Promise((resolve, reject) => {
  check.once("error", reject);
  check.listen(port, host, () => check.close(resolve));
});

const runDir = await mkdtemp(join(tmpdir(), "skilldex-e2e-"));
const taxonomy = join(runDir, "taxonomy");
const snapshotDir = join(taxonomy, "snapshots");
await mkdir(snapshotDir, { recursive: true });
const definitions = JSON.parse(await readFile(new URL("../src/lib/taxonomy-sources.json", import.meta.url), "utf8"));
const fixtures = {
  onet: {
    nodes: [
      { id: "15-1252.00", kind: "occupation", label: "Software Developers" },
      { id: "task:fixture", kind: "task", label: "Fixture task statement" },
    ],
    edges: [{ fromId: "15-1252.00", toId: "task:fixture", type: "Has task" }],
  },
  nice: {
    nodes: [
      { id: "PD-WRL-003", kind: "work-role", label: "Incident Response" },
      { id: "S-FIXTURE", kind: "skill", label: "Fixture skill statement" },
    ],
    edges: [{ fromId: "PD-WRL-003", toId: "S-FIXTURE", type: "Projection" }],
  },
};
for (const { id, version, sha256 } of definitions) {
  await writeFile(join(snapshotDir, `${id}-${version}.json`), JSON.stringify({
    schemaVersion: 1, source: id, version, inputSha256: sha256, ...fixtures[id],
  }));
}
const env = {
  ...process.env,
  SKILLDEX_TEST_PORT: String(port),
  SKILLDEX_DATA_DIR: join(runDir, "pgdata"),
  SKILLDEX_TAXONOMY_DIR: taxonomy,
  NEXT_TELEMETRY_DISABLED: "1",
};

function start(args) {
  const child = spawn(process.execPath, args, { stdio: "inherit", env, windowsHide: true });
  const finished = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0)));
  });
  // Observe early exit immediately, then wait again when the caller needs the result.
  finished.catch(() => undefined);
  return { child, finished };
}

const { child: server, finished: serverFinished } = start([
  "node_modules/next/dist/bin/next", "start", "--hostname", host, "--port", String(port),
]);

try {
  const readiness = (async () => {
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`http://${host}:${port}/api/roles`, { signal: AbortSignal.timeout(1_000) });
        if (response.ok) {
          await response.body?.cancel();
          return;
        }
      } catch {
        // A newly started server may not accept requests yet.
      }
      await delay(200);
    }
    throw new Error("SkillDex did not start within 60 seconds. Run npm run build first.");
  })();
  await Promise.race([
    readiness,
    serverFinished.then((code) => { throw new Error(`SkillDex server exited during startup (${code}).`); }),
  ]);
  const testRun = start(["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)]);
  process.exitCode = await testRun.finished;
} finally {
  if (server.exitCode === null && server.signalCode === null) {
    server.kill();
    await Promise.race([serverFinished, delay(5_000, null, { ref: false })]);
    if (server.exitCode === null && server.signalCode === null) server.kill("SIGKILL");
  }
}
