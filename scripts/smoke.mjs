import assert from "node:assert/strict";

const base = new URL(process.env.SKILLDEX_URL || "http://127.0.0.1:4387");
const screens = [
  "/", "/portals/data-centers", "/portals/cybersecurity", "/compare?industry=data-centers",
  "/taxonomy", "/taxonomy?source=nice", "/occupations", "/sources", "/roles/dc-ops-i-north",
  "/roles/dc-ops-i-north/taxonomy", "/roles/new?industry=cybersecurity",
  "/library?industry=data-centers", "/how-it-works", "/curriculum?industry=data-centers", "/governance?industry=data-centers",
];
for (const path of screens) {
  const result = await fetch(new URL(path, base));
  assert.equal(result.status, 200, path);
}
const result = await fetch(new URL("/api/roles", base));
assert.equal(result.status, 200);
const { roles } = await result.json();
assert.deepEqual([...new Set(roles.map(({ industry }) => industry))].sort(),
  ["cybersecurity", "data-centers", "entertainment", "technology"]);
assert.ok(roles.every((role) => role.requirements.length > 0));
const detail = await fetch(new URL("/api/roles/dc-ops-i-north", base));
assert.equal(detail.status, 200);
const { role } = await detail.json();
assert.ok(role.taxonomy.nodes.some(({ kind }) => kind === "competency"));
assert.ok(role.taxonomy.edges.some(({ type }) => type === "covers"));
console.log(`Verified ${screens.length} routes, ${roles.length} role profiles and the native technician taxonomy.`);
