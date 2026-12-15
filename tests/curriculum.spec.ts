import { expect, test } from "@playwright/test";
import type { CurriculumCommand, CurriculumState, DecisionInput } from "../src/lib/curriculum-contracts";
import { getProposalStatus } from "../src/lib/curriculum-contracts";
import { curriculumExamples } from "../src/lib/curriculum-examples";

test("stages evidence and preserves append-only SME approvals and revisions", async ({ request }) => {
  test.setTimeout(60_000);
  const endpoint = "/api/curriculum";
  const input = curriculumExamples["data-centers"];
  const read = async () => (await (await request.get(endpoint)).json()) as CurriculumState;
  const initial = await read();
  const intake = { action: "intake", expectedRevision: initial.revision, resource: input } as const;
  expect((await request.post(endpoint, { data: intake, headers: { Origin: "https://unrelated.example" } })).status()).toBe(403);
  const save = async (command: CurriculumCommand) => {
    const response = await request.post(endpoint, { data: command });
    expect(response.ok(), await response.text()).toBe(true);
    return (await response.json()) as CurriculumState;
  };
  let state = await save(intake);
  const resource = state.resources.at(-1)!;
  expect(resource.proposals).toHaveLength(3);
  expect(resource.proposals.every((proposal) => input.text.includes(proposal.quote) && proposal.skillId.startsWith("dc-"))).toBe(true);
  expect((await request.post(endpoint, { data: intake })).status()).toBe(409);

  const manual = {
    action: "propose",
    expectedRevision: state.revision,
    resourceId: resource.id,
    proposal: { skillId: "dc-record-inaccessible-stop", quote: "Invented evidence.", rationale: "Review the source." },
  } as const;
  expect((await request.post(endpoint, { data: manual })).status()).toBe(400);
  expect((await request.post(endpoint, {
    data: { ...manual, proposal: { ...manual.proposal, skillId: "cy-check-event-time-window", quote: resource.proposals[0].quote } },
  })).status()).toBe(400);

  const [amended, rejected, pending] = resource.proposals;
  const actor = "Demo review lead";
  const decide = (proposalId: string, decision: DecisionInput) => save({
    action: "decide", expectedRevision: state.revision, resourceId: resource.id, proposalId, decision,
  });
  state = await decide(amended.id, {
    action: "amend", actor, reason: "The recording step requires the revised skill.", replacementSkillId: "dc-record-inaccessible-stop",
  });
  state = await decide(rejected.id, { action: "reject", actor, reason: "The resource describes this activity without teaching it." });
  const bulk = { action: "approve-pending", expectedRevision: state.revision, actor, industry: input.industry, resourceId: resource.id } as const;
  const concurrent = await Promise.all([
    request.post(endpoint, { data: bulk }),
    request.post(endpoint, { data: bulk }),
  ]);
  expect(concurrent.map((response) => response.status()).sort()).toEqual([200, 409]);
  state = await read();
  const status = (id: typeof amended) => getProposalStatus(id, resource.id, state.decisions);
  expect(status(amended)).toEqual({ status: "pending", skillId: "dc-record-inaccessible-stop" });
  expect(status(rejected).status).toBe("rejected");
  expect(status(pending).status).toBe("approved");
  state = await decide(amended.id, { action: "approve", actor, reason: "" });
  expect(status(amended).status).toBe("approved");
  state = await decide(amended.id, { action: "revoke", actor, reason: "Withdraw the mapping pending a revised course." });
  expect(status(amended).status).toBe("revoked");
  expect(state.decisions.filter((entry) => entry.resourceId === resource.id).map(({ action }) => action))
    .toEqual(["amend", "reject", "approve", "approve", "revoke"]);
  expect(await read()).toEqual(state);

  const unicodeSource = {
    ...input,
    title: "Facility rounds with Unicode notes",
    text: "Plan the rounds sequence".padEnd(499, " ") + "📋 for the next shift.",
  };
  const unicode = await save({ action: "intake", expectedRevision: state.revision, resource: unicodeSource });
  expect(unicode.resources.at(-1)?.proposals[0]).toMatchObject({
    skillId: "dc-plan-round-sequence",
    quote: "Plan the rounds sequence",
  });
});
