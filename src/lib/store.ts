import { PGlite } from "@electric-sql/pglite";
import type { Transaction } from "@electric-sql/pglite";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import type {
  Requirement,
  RoleCommand,
  RoleDetail,
  RoleEvent,
  RoleProfile,
  RoleRelease,
  RoleSeed,
  RoleTaxonomy,
} from "./contracts";
import { seedRoleTaxonomy } from "./role-taxonomy-seed";
import { parseRoleTaxonomy, RoleTaxonomyValidationError, taxonomyWithRequirements } from "./role-taxonomy-validation";
import { isProficiency } from "./role-taxonomy";
import { seedRoles } from "./seed";

const actor = "Demo reviewer";

const transitions = {
  save: { from: "draft", to: "draft", event: "saved" },
  "save-taxonomy": { from: "draft", to: "draft", event: "saved" },
  submit: { from: "draft", to: "review", event: "submitted" },
  return: { from: "review", to: "draft", event: "returned" },
  publish: { from: "review", to: "published", event: "published" },
  reopen: { from: "published", to: "draft", event: "reopened" },
} as const;

type RoleRow = {
  profile: RoleSeed;
  revision: number;
  status: RoleProfile["status"];
  updatedAt: Date;
};

type EventRow = Omit<RoleEvent, "at"> & { at: Date };
type ReleaseRow = Omit<RoleRelease, "publishedAt"> & { publishedAt: Date };
type UnvalidatedRoleCommand = Exclude<RoleCommand, { action: "save-taxonomy" }>
  | { action: "save-taxonomy"; expectedRevision: number; taxonomy: unknown };

declare global {
  var skilldexDatabase: Promise<PGlite> | undefined;
}

export class StoreError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "StoreError";
  }
}

async function insertRole(tx: Transaction, role: RoleSeed) {
  const { rows } = await tx.query<RoleRow>(
    `WITH inserted AS (
       INSERT INTO roles (id, profile, revision, status)
       VALUES ($1, $2::jsonb, 1, 'draft')
       ON CONFLICT (id) DO NOTHING
       RETURNING id, profile, revision, status, updated_at
     ), recorded AS (
       INSERT INTO role_events (role_id, revision, action, actor, at)
       SELECT id, revision, 'seeded', $3, updated_at FROM inserted
     )
     SELECT profile, revision, status, updated_at AS "updatedAt" FROM inserted`,
    [role.id, JSON.stringify(workingTaxonomy(role)), actor],
  );
  return rows[0];
}

async function openDatabase() {
  // Workspace data opens at runtime and is never part of a build or deployment bundle.
  const dataDir = resolve(/*turbopackIgnore: true*/ process.env.SKILLDEX_DATA_DIR || ".skilldex/pgdata");
  await mkdir(dataDir, { recursive: true });
  const db = new PGlite(dataDir);

  try {
    await db.transaction(async (tx) => {
      await tx.exec(`
        CREATE TABLE IF NOT EXISTS roles (
          id TEXT PRIMARY KEY,
          profile JSONB NOT NULL,
          revision INTEGER NOT NULL CHECK (revision > 0),
          status TEXT NOT NULL CHECK (status IN ('draft', 'review', 'published')),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE TABLE IF NOT EXISTS role_events (
          role_id TEXT NOT NULL REFERENCES roles(id),
          revision INTEGER NOT NULL,
          action TEXT NOT NULL CHECK (
            action IN ('seeded', 'saved', 'submitted', 'returned', 'published', 'reopened')
          ),
          actor TEXT NOT NULL,
          at TIMESTAMPTZ NOT NULL,
          PRIMARY KEY (role_id, revision)
        );
        CREATE TABLE IF NOT EXISTS role_releases (
          role_id TEXT NOT NULL REFERENCES roles(id),
          version INTEGER NOT NULL CHECK (version > 0),
          source_revision INTEGER NOT NULL,
          published_at TIMESTAMPTZ NOT NULL,
          actor TEXT NOT NULL,
          profile JSONB NOT NULL,
          PRIMARY KEY (role_id, version),
          FOREIGN KEY (role_id, source_revision) REFERENCES role_events(role_id, revision)
        );
      `);

      for (const role of seedRoles) {
        await insertRole(tx, role);
      }
    });
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }

  return db;
}

function database() {
  globalThis.skilldexDatabase ??= openDatabase().catch((error: unknown) => {
    globalThis.skilldexDatabase = undefined;
    throw error;
  });
  return globalThis.skilldexDatabase;
}

export { database as workspaceDatabase };

function roleProfile(row: RoleRow): RoleProfile {
  return {
    ...workingTaxonomy(row.profile),
    revision: row.revision,
    status: row.status,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function workingTaxonomy(profile: RoleSeed): RoleSeed & { taxonomy: RoleTaxonomy } {
  return { ...profile, taxonomy: profile.taxonomy ?? seedRoleTaxonomy(profile) };
}

function roleRelease(row: ReleaseRow): RoleRelease {
  return { ...row, publishedAt: row.publishedAt.toISOString() };
}

async function fetchRole(tx: Transaction, id: string) {
  const { rows } = await tx.query<RoleRow>(
    `SELECT profile, revision, status, updated_at AS "updatedAt" FROM roles WHERE id = $1`,
    [id],
  );
  if (!rows[0]) throw new StoreError(404, "Role profile not found.");
  return rows[0];
}

async function fetchDetail(tx: Transaction, id: string, role: RoleRow): Promise<RoleDetail> {
  const events = await tx.query<EventRow>(
    `SELECT revision, action, actor, at FROM role_events WHERE role_id = $1 ORDER BY revision`,
    [id],
  );
  const releases = await tx.query<ReleaseRow>(
    `SELECT version, source_revision AS "sourceRevision", published_at AS "publishedAt", actor, profile
     FROM role_releases WHERE role_id = $1 ORDER BY version`,
    [id],
  );
  return {
    role: roleProfile(role),
    history: events.rows.map((event) => ({ ...event, at: event.at.toISOString() })),
    releases: releases.rows.map(roleRelease),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function readText(value: unknown, field: string, maxLength: number, allowEmpty = false) {
  if (typeof value !== "string" || value.length > maxLength) {
    throw new StoreError(400, `Enter a ${field} of at most ${maxLength} characters.`);
  }
  if (/[\u0000\uD800-\uDFFF]/u.test(value)) {
    throw new StoreError(400, `Enter valid text for the ${field}.`);
  }
  const trimmed = value.trim();
  if (!allowEmpty && !trimmed) throw new StoreError(400, `Enter a ${field}.`);
  return trimmed;
}

function readRequirements(value: unknown): Requirement[] {
  if (!Array.isArray(value) || value.length > 100) {
    throw new StoreError(400, "Provide up to 100 requirements.");
  }

  const usedIds = new Set<string>();
  return value.map((item: unknown): Requirement => {
    if (!isRecord(item)) throw new StoreError(400, "Each requirement must be an object.");

    const { proficiency, coverage } = item;
    if (!isProficiency(proficiency)) {
      throw new StoreError(400, "Choose a valid proficiency for each requirement.");
    }
    if (coverage !== "covered" && coverage !== "gap" && coverage !== "unverified") {
      throw new StoreError(400, "Choose a valid coverage status for each requirement.");
    }

    const id = readText(item.id, "requirement ID", 120);
    if (!/^[A-Za-z0-9_-]+$/.test(id) || usedIds.has(id)) {
      throw new StoreError(400, "Requirement IDs must be unique and use letters, digits, hyphens, or underscores.");
    }
    usedIds.add(id);

    return {
      id,
      skill: readText(item.skill, "skill", 200),
      task: readText(item.task, "task", 1000),
      proficiency,
      coverage,
      evidence: readText(item.evidence, "documented evidence", 3000, coverage !== "covered"),
    };
  });
}

function readCommand(value: unknown): UnvalidatedRoleCommand {
  if (!isRecord(value)) throw new StoreError(400, "Provide a role command.");
  const { action, expectedRevision } = value;
  if (typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
    throw new StoreError(400, "Provide the last known role revision.");
  }

  switch (action) {
    case "save":
      return { action, expectedRevision, requirements: readRequirements(value.requirements) };
    case "save-taxonomy":
      return { action, expectedRevision, taxonomy: value.taxonomy };
    case "submit":
    case "return":
    case "publish":
    case "reopen":
      return { action, expectedRevision };
    default:
      throw new StoreError(400, "Choose a valid role action.");
  }
}

function applyCommand(current: RoleSeed, command: UnvalidatedRoleCommand): RoleSeed {
  const profile = workingTaxonomy(current);
  try {
    if (command.action === "save") {
      const requirements = command.requirements;
      return { ...profile, requirements, taxonomy: taxonomyWithRequirements(profile.taxonomy, requirements) };
    }
    if (command.action === "save-taxonomy") {
      return { ...profile, taxonomy: parseRoleTaxonomy(command.taxonomy, profile.requirements) };
    }
    return profile;
  } catch (error) {
    if (error instanceof RoleTaxonomyValidationError) throw new StoreError(400, error.message);
    throw error;
  }
}

export async function listRoles(): Promise<RoleProfile[]> {
  const db = await database();
  const { rows } = await db.query<RoleRow>(
    `SELECT profile, revision, status, updated_at AS "updatedAt"
     FROM roles ORDER BY profile->>'industry', profile->>'title', id`,
  );
  return rows.map(roleProfile);
}

export async function getRole(id: string): Promise<RoleDetail> {
  const db = await database();
  return db.transaction(async (tx) => fetchDetail(tx, id, await fetchRole(tx, id)));
}

export async function createRole(input: unknown): Promise<RoleDetail> {
  if (!isRecord(input)) throw new StoreError(400, "Provide the new role details.");

  const template = seedRoles.find((role) => role.id === input.templateId);
  if (!template) throw new StoreError(400, "Choose a demo role template.");

  const title = readText(input.title, "role title", 120);
  const slug = title.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-/, "").slice(0, 64).replace(/-$/, "");
  const profile: RoleSeed = {
    id: `${slug || "role"}-${randomBytes(8).toString("hex")}`,
    industry: template.industry,
    title,
    level: readText(input.level, "role level", 80),
    site: readText(input.site, "site", 120),
    summary: readText(input.summary, "summary", 1200),
    occupationRefs: template.occupationRefs,
    requirements: template.requirements.map((requirement) => ({
      ...requirement,
      coverage: "unverified",
      evidence: "",
    })),
    taxonomy: seedRoleTaxonomy(template),
  };

  const db = await database();
  return db.transaction(async (tx) => {
    const role = await insertRole(tx, profile);
    if (!role) throw new StoreError(409, "A role ID collision occurred. Try creating the role again.");
    return fetchDetail(tx, profile.id, role);
  });
}

export async function updateRole(id: string, input: unknown): Promise<RoleDetail> {
  const command = readCommand(input);
  const db = await database();

  return db.transaction(async (tx) => {
    const current = await fetchRole(tx, id);
    if (current.revision !== command.expectedRevision) {
      throw new StoreError(409, "The role has changed. Load the latest revision and try again.");
    }

    const transition = transitions[command.action];
    if (current.status !== transition.from) {
      throw new StoreError(409, `This action is unavailable while the role is ${current.status}.`);
    }
    if (command.action === "submit" && current.profile.requirements.length === 0) {
      throw new StoreError(400, "Add a requirement before submitting this role for review.");
    }

    const profile = applyCommand(current.profile, command);
    const { rows } = await tx.query<RoleRow>(
      `UPDATE roles SET profile = $2::jsonb, status = $3, revision = revision + 1, updated_at = clock_timestamp()
       WHERE id = $1 AND revision = $4
       RETURNING profile, revision, status, updated_at AS "updatedAt"`,
      [id, JSON.stringify(profile), transition.to, command.expectedRevision],
    );
    const updated = rows[0];
    if (!updated) throw new StoreError(409, "The role has changed. Load the latest revision and try again.");

    await tx.query(
      `INSERT INTO role_events (role_id, revision, action, actor, at) VALUES ($1, $2, $3, $4, $5)`,
      [id, updated.revision, transition.event, actor, updated.updatedAt],
    );

    if (command.action === "publish") {
      await tx.query(
        `INSERT INTO role_releases (role_id, version, source_revision, published_at, actor, profile)
         SELECT $1, COALESCE(MAX(version), 0) + 1, $2, $3, $4, $5::jsonb
         FROM role_releases WHERE role_id = $1`,
        [id, updated.revision, updated.updatedAt, actor, JSON.stringify(updated.profile)],
      );
    }

    return fetchDetail(tx, id, updated);
  });
}

export async function getRelease(id: string, version?: number): Promise<RoleRelease> {
  const db = await database();
  const { rows } = await db.query<ReleaseRow>(
    `SELECT version, source_revision AS "sourceRevision", published_at AS "publishedAt", actor, profile
     FROM role_releases WHERE role_id = $1 AND ($2::integer IS NULL OR version = $2)
     ORDER BY version DESC LIMIT 1`,
    [id, version ?? null],
  );
  if (!rows[0]) throw new StoreError(404, "Published role release not found.");
  return roleRelease(rows[0]);
}
