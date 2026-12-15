import { expect, test } from "@playwright/test";
import type { RoleDetail, RoleProfile, RoleRelease } from "../src/lib/contracts";

test("keeps the demo in its industry and publishes a role taxonomy", async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Industry demos" })).toBeVisible();
  for (const industry of ["technology", "cybersecurity", "data-centers", "entertainment"]) {
    await expect(page.locator(`a[href="/portals/${industry}"]`)).toBeVisible();
  }
  await page.locator('a[href="/portals/cybersecurity"]').click();
  await expect(page.getByRole("heading", { name: "Cybersecurity workspace" })).toBeVisible();
  const securityCatalog = page.getByRole("region", { name: "Cybersecurity role catalog" });
  await expect(securityCatalog.getByRole("link", { name: /Security Operations Analyst/ })).toBeVisible();
  await expect(securityCatalog.getByRole("link", { name: /Data Center Operations Technician/ })).toHaveCount(0);

  await page.goto("/compare?industry=cybersecurity&left=dc-ops-i-north");
  const securityCompare = page.getByRole("form", { name: "Compare two Cybersecurity roles" });
  await expect(securityCompare.getByLabel("First role")).toHaveValue("security-operations-analyst");
  await expect(securityCompare.locator('option[value="dc-ops-i-north"]')).toHaveCount(0);

  await page.goto("/portals/data-centers");
  await expect(page.getByRole("heading", { name: "Data center workspace" })).toBeVisible();
  const catalog = page.getByRole("region", { name: "Data centers role catalog" });
  await expect(catalog.getByRole("link", { name: /Data Center Operations Technician/ }).first()).toBeVisible();
  await expect(catalog.getByRole("link", { name: /Security Operations Analyst/ })).toHaveCount(0);
  await catalog.getByRole("searchbox").fill("absent phrase 0173");
  await expect(catalog.getByRole("link")).toHaveCount(0);
  await catalog.getByRole("searchbox").clear();

  await page.getByRole("link", { name: "Compare roles" }).click();
  const compare = page.getByRole("form", { name: "Compare two Data centers roles" });
  await compare.getByLabel("First role").selectOption("dc-ops-i-north");
  await compare.getByLabel("Second role").selectOption("dc-ops-ii-south");
  await compare.getByRole("button", { name: "Compare" }).click();
  await expect(page).toHaveURL(/right=dc-ops-ii-south/);
  await expect(page.getByRole("table")).toBeVisible();
  await expect(page.getByText("Different", { exact: true }).first()).toBeVisible();

  await page.getByRole("link", { name: "Back to data centers workspace" }).click();
  await page.getByRole("link", { name: "New role draft" }).click();
  await page.getByLabel("Role template").selectOption("dc-ops-i-north");
  await page.getByLabel("Role title").fill("QA Technician I");
  await page.getByLabel("Level", { exact: true }).fill("I");
  await page.getByLabel("Site").fill("Demo QA site");
  await page.getByLabel("Role summary").fill("Synthetic browser test role.");
  await page.getByRole("button", { name: "Create draft" }).click();
  await expect(page.getByRole("heading", { name: "QA Technician I" })).toBeVisible();
  const rolePath = new URL(page.url()).pathname;
  const apiPath = `/api${rolePath}`;
  const readRole = async () => (await (await request.get(apiPath)).json() as RoleDetail).role;
  const initial = await readRole();
  expect(initial.requirements.every((row) => row.coverage === "unverified" && row.evidence === "")).toBe(true);
  expect(initial.taxonomy?.nodes.some(({ kind }) => kind === "behavior")).toBe(true);

  await page.getByRole("link", { name: "Role taxonomy" }).click();
  await expect(page.getByRole("heading", { name: "Competencies and skills" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Competencies and skills" })
    .getByText("Site readiness and safe operations", { exact: true })).toBeVisible();
  await page.getByText("Edit role taxonomy", { exact: true }).click();
  const entry = page.getByRole("form", { name: "Taxonomy entry editor" });
  const topicTitle = "After-hours escalation ownership";
  await entry.getByLabel("Entry type").selectOption("topic");
  await entry.getByLabel("Entry title").fill(topicTitle);
  await entry.getByRole("button", { name: "Add entry" }).click();
  const knowledgePanel = page.getByRole("region", { name: "Knowledge and topics" });
  await expect(knowledgePanel.getByText(topicTitle, { exact: true })).toBeVisible();
  const topic = (await readRole()).taxonomy?.nodes.find(({ title }) => title === topicTitle);
  expect(topic).toBeDefined();

  const relationship = page.getByRole("form", { name: "Taxonomy relationship editor" });
  await relationship.getByLabel("Relationship type").selectOption("covers");
  await relationship.getByLabel("From entry").selectOption(topic!.id);
  await relationship.getByLabel("To entry").selectOption("change-control");
  await relationship.getByRole("button", { name: "Add relationship" }).click();
  const expectedEdge = { fromId: topic!.id, toId: "change-control", type: "covers" };
  await expect.poll(async () => (await readRole()).taxonomy?.edges).toContainEqual(expectedEdge);

  await entry.getByLabel("Entry type").selectOption("behavior");
  const behaviorProficiency = entry.getByLabel("Behavior proficiency");
  const proficiencyLabels = ["Aware", "Developing", "Proficient", "Advanced", "Expert"];
  await expect(behaviorProficiency.locator("option")).toHaveText(proficiencyLabels);
  await behaviorProficiency.selectOption("aware");
  const behaviorTitle = "Identifies the escalation owner in a sample shift handoff";
  await entry.getByLabel("Entry title").fill(behaviorTitle);
  await entry.getByRole("button", { name: "Add entry" }).click();
  await expect.poll(async () => (await readRole()).taxonomy?.nodes.find(({ title }) => title === behaviorTitle)?.proficiency)
    .toBe("aware");

  await page.goto(rolePath);

  const requirementProficiency = page.getByRole("combobox", { name: `Proficiency for ${initial.requirements[0].skill}`, exact: true });
  await expect(requirementProficiency.locator("option")).toHaveText(proficiencyLabels);
  await requirementProficiency.selectOption("advanced");
  await expect.poll(async () => (await readRole()).requirements[0].proficiency).toBe("advanced");

  await page.getByLabel("New skill name").fill("Shift handoff communication");
  await page.getByLabel("New work task").fill("Summarize open work for the next shift.");
  await page.getByRole("button", { name: "Add requirement", exact: true }).click();
  await expect.poll(async () => {
    return (await readRole()).requirements.some((row) =>
      row.skill === "Shift handoff communication" && row.coverage === "unverified" && row.evidence === "",
    );
  }).toBe(true);

  await page.getByRole("textbox", { name: /^Evidence for/ }).first().fill("Synthetic training evidence for QA.");
  await expect.poll(async () => {
    return (await readRole()).requirements[0].evidence;
  }).toBe("Synthetic training evidence for QA.");
  await page.getByRole("button", { name: /Mark eligible covered/ }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await page.getByRole("button", { name: "Publish release" }).click();
  await expect(page.getByRole("heading", { name: "Published releases" })).toBeVisible();
  const releasePath = `${apiPath}/export?format=json&version=1`;
  const release = await (await request.get(releasePath)).json() as RoleRelease & {
    blueprint: { algorithmVersion: string; objectives: { itemCount: number; weightBasisPoints: number }[] };
  };
  expect(release.profile.requirements[0].coverage).toBe("covered");
  expect(release.profile.requirements[0].proficiency).toBe("advanced");
  expect(release.profile.requirements).toHaveLength(initial.requirements.length + 1);
  expect(release.profile.taxonomy?.edges).toContainEqual(expectedEdge);
  expect(release.profile.taxonomy?.nodes.find(({ title }) => title === behaviorTitle)?.proficiency).toBe("aware");
  expect(release.blueprint.algorithmVersion).toBe("v2");
  expect(release.blueprint.objectives.reduce((sum, objective) => sum + objective.itemCount, 0)).toBe(20);
  expect(release.blueprint.objectives.reduce((sum, objective) => sum + objective.weightBasisPoints, 0)).toBe(10_000);

  await page.getByRole("link", { name: "View taxonomy for version 1" }).click();
  await expect(page).toHaveURL(/taxonomy\?version=1$/);
  await expect(knowledgePanel.getByText(topicTitle, { exact: true })).toBeVisible();
  await expect(page.getByText("Edit role taxonomy", { exact: true })).toHaveCount(0);

  await page.goto(rolePath);
  await page.getByRole("button", { name: "Reopen draft" }).click();
  await page.getByRole("textbox", { name: /^Evidence for/ }).first().fill("Changed after publishing.");
  await expect.poll(async () => {
    return (await readRole()).requirements[0].evidence;
  }).toBe("Changed after publishing.");
  const oldRelease = await (await request.get(releasePath)).json();
  expect(oldRelease).toEqual(release);
});

test("protects revision history, rejects cross-origin writes, and opens at mobile width", async ({ page, request }) => {
  const { roles } = await (await request.get("/api/roles")).json() as { roles: RoleProfile[] };
  const role = roles.find((item) => item.id === "dc-ops-i-south")!;
  const path = `/api/roles/${role.id}`;
  const mayNotPublish = await request.patch(path, { data: { action: "publish", expectedRevision: role.revision } });
  expect(mayNotPublish.status()).toBe(409);
  const crossOrigin = await request.patch(path, {
    headers: { Origin: "https://unrelated.example" },
    data: { action: "submit", expectedRevision: role.revision },
  });
  expect(crossOrigin.status()).toBe(403);

  const requests = await Promise.all([
    request.patch(path, { data: { action: "submit", expectedRevision: role.revision } }),
    request.patch(path, { data: { action: "submit", expectedRevision: role.revision } }),
  ]);
  expect(requests.map((response) => response.status()).sort()).toEqual([200, 409]);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Industry demos" })).toBeVisible();
  const sizes = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
  }));
  expect(sizes.content).toBeLessThanOrEqual(sizes.viewport);
});
