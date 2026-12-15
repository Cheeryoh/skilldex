import type { Transaction } from "@electric-sql/pglite";
import { type CurriculumDecision, type CurriculumProposal, type CurriculumRepository, type CurriculumResource, type CurriculumState } from "./curriculum-contracts";
import { applyCurriculumCommand } from "./curriculum-governance";
import { workspaceDatabase } from "./store";

async function initialize() {
  const db = await workspaceDatabase();
  await db.transaction(async (tx) => {
    await tx.exec(`
      CREATE TABLE IF NOT EXISTS curriculum_revision (
        singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
        revision INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO curriculum_revision DEFAULT VALUES ON CONFLICT DO NOTHING;
      CREATE TABLE IF NOT EXISTS curriculum_resources (
        seq BIGINT GENERATED ALWAYS AS IDENTITY,
        id TEXT PRIMARY KEY,
        record JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS curriculum_proposals (
        seq BIGINT GENERATED ALWAYS AS IDENTITY,
        id TEXT PRIMARY KEY,
        resource_id TEXT NOT NULL REFERENCES curriculum_resources(id),
        record JSONB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS curriculum_decisions (
        seq BIGINT GENERATED ALWAYS AS IDENTITY,
        id TEXT PRIMARY KEY,
        proposal_id TEXT NOT NULL REFERENCES curriculum_proposals(id),
        record JSONB NOT NULL
      );
    `);
  });
  return db;
}

let initialization: ReturnType<typeof initialize> | undefined;

function db() {
  initialization ??= initialize().catch((error: unknown) => {
    initialization = undefined;
    throw error;
  });
  return initialization;
}

async function readState(tx: Transaction): Promise<CurriculumState> {
  const revision = await tx.query<{ revision: number }>("SELECT revision FROM curriculum_revision WHERE singleton FOR UPDATE");
  const resources = await tx.query<{ record: Omit<CurriculumResource, "proposals"> }>(
    "SELECT record FROM curriculum_resources ORDER BY seq",
  );
  const proposals = await tx.query<{ resourceId: string; record: CurriculumProposal }>(
    'SELECT resource_id AS "resourceId", record FROM curriculum_proposals ORDER BY seq',
  );
  const decisions = await tx.query<{ record: CurriculumDecision }>(
    "SELECT record FROM curriculum_decisions ORDER BY seq",
  );
  const byResource = new Map<string, CurriculumProposal[]>();
  for (const { resourceId, record } of proposals.rows) {
    const entries = byResource.get(resourceId) ?? [];
    entries.push(record);
    byResource.set(resourceId, entries);
  }
  return {
    revision: revision.rows[0].revision,
    resources: resources.rows.map(({ record }) => ({ ...record, proposals: byResource.get(record.id) ?? [] })),
    decisions: decisions.rows.map(({ record }) => record),
  };
}

export const curriculumStore: CurriculumRepository & { execute(command: unknown): Promise<CurriculumState> } = {
  async read() {
    return (await db()).transaction(readState);
  },
  async execute(command: unknown) {
    return (await db()).transaction(async (tx) => {
      const current = await readState(tx);
      const next = applyCurriculumCommand(current, command);
      if (next === current) return current;

      const resources = new Set(current.resources.map(({ id }) => id));
      const proposals = new Set(current.resources.flatMap(({ proposals }) => proposals.map(({ id }) => id)));
      for (const { proposals: resourceProposals, ...resource } of next.resources) {
        if (!resources.has(resource.id)) {
          await tx.query("INSERT INTO curriculum_resources (id, record) VALUES ($1, $2::jsonb)", [resource.id, JSON.stringify(resource)]);
        }
        for (const proposal of resourceProposals) {
          if (!proposals.has(proposal.id)) {
            await tx.query("INSERT INTO curriculum_proposals (id, resource_id, record) VALUES ($1, $2, $3::jsonb)", [
              proposal.id, resource.id, JSON.stringify(proposal),
            ]);
          }
        }
      }
      for (const event of next.decisions.slice(current.decisions.length)) {
        await tx.query("INSERT INTO curriculum_decisions (id, proposal_id, record) VALUES ($1, $2, $3::jsonb)", [
          event.id, event.proposalId, JSON.stringify(event),
        ]);
      }
      await tx.query("UPDATE curriculum_revision SET revision = $1 WHERE singleton", [next.revision]);
      return next;
    });
  },
};
