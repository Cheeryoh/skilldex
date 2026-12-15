import { industries, type Industry } from "./contracts";
import {
  curriculumKinds, curriculumLimits, getProposalStatus,
  type CurriculumCommand, type CurriculumDecision, type CurriculumInput, type CurriculumProposal,
  type CurriculumResource, type CurriculumState, type DecisionInput, type ProposedMatch, type ProposalStatus,
} from "./curriculum-contracts";
import { suggestCurriculumTags } from "./curriculum-matching";
import { hasInvalidCurriculumText } from "./curriculum-text";
import { librarySkills } from "./demo-library";

const industryBySkill = new Map(librarySkills.map(({ id, industry }) => [id, industry]));
const allowed: Record<DecisionInput["action"], readonly ProposalStatus[]> = {
  approve: ["pending"],
  reject: ["pending"],
  amend: ["pending", "rejected", "revoked"],
  revoke: ["approved"],
};

export class CurriculumError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
    this.name = "CurriculumError";
  }
}

function inputObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new CurriculumError(400, "Send a curriculum request.");
  return input as Record<string, unknown>;
}

function text(input: unknown, field: string, max: number, options: { optional?: boolean; preserve?: boolean } = {}) {
  if (typeof input !== "string" || input.length > max || hasInvalidCurriculumText(input) || (!options.optional && !input.trim())) {
    throw new CurriculumError(400, `Enter valid ${field} text of at most ${max.toLocaleString("en-US")} characters.`);
  }
  return options.preserve ? input : input.trim();
}

function industry(value: unknown) {
  if (typeof value !== "string" || !Object.hasOwn(industries, value)) throw new CurriculumError(400, "Choose an industry workspace.");
  return value as Industry;
}

function readInput(value: unknown): CurriculumInput {
  const raw = inputObject(value);
  if (typeof raw.kind !== "string" || !Object.hasOwn(curriculumKinds, raw.kind)) throw new CurriculumError(400, "Choose a resource type.");
  return {
    industry: industry(raw.industry),
    kind: raw.kind as CurriculumInput["kind"],
    title: text(raw.title, "resource title", curriculumLimits.title),
    text: text(raw.text, "resource", curriculumLimits.text, { preserve: true }),
  };
}

function readMatch(value: unknown): ProposedMatch {
  const raw = inputObject(value);
  return {
    skillId: text(raw.skillId, "skill ID", 120),
    quote: text(raw.quote, "source excerpt", curriculumLimits.quote, { preserve: true }),
    rationale: text(raw.rationale, "tag rationale", curriculumLimits.rationale),
  };
}

function readDecision(value: unknown): DecisionInput {
  const raw = inputObject(value);
  if (typeof raw.action !== "string" || !Object.hasOwn(allowed, raw.action)) throw new CurriculumError(400, "Choose a review action.");
  const action = raw.action as DecisionInput["action"];
  return {
    action,
    actor: text(raw.actor, "SME name", curriculumLimits.actor),
    reason: text(raw.reason ?? "", "review reason", curriculumLimits.rationale, { optional: action === "approve" }),
    ...(action === "amend" ? { replacementSkillId: text(raw.replacementSkillId, "replacement skill ID", 120) } : {}),
  };
}

function readCommand(value: unknown): CurriculumCommand {
  const raw = inputObject(value);
  const expectedRevision = raw.expectedRevision;
  if (typeof expectedRevision !== "number" || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
    throw new CurriculumError(400, "A valid workspace revision is required.");
  }
  switch (raw.action) {
    case "intake":
      return { action: raw.action, expectedRevision, resource: readInput(raw.resource) };
    case "propose":
      return { action: raw.action, expectedRevision, resourceId: text(raw.resourceId, "resource ID", 120), proposal: readMatch(raw.proposal) };
    case "decide":
      return {
        action: raw.action,
        expectedRevision,
        resourceId: text(raw.resourceId, "resource ID", 120),
        proposalId: text(raw.proposalId, "proposal ID", 120),
        decision: readDecision(raw.decision),
      };
    case "approve-pending":
      return {
        action: raw.action,
        expectedRevision,
        industry: industry(raw.industry),
        actor: text(raw.actor, "SME name", curriculumLimits.actor),
        ...(raw.resourceId === undefined ? {} : { resourceId: text(raw.resourceId, "resource ID", 120) }),
      };
    default:
      throw new CurriculumError(400, "Choose an intake or review action.");
  }
}

function verifySkill(industry: Industry, id: string) {
  if (industryBySkill.get(id) !== industry) throw new CurriculumError(400, "Choose an existing skill from this industry.");
}

function verifyMatch(resource: CurriculumInput, proposal: ProposedMatch) {
  verifySkill(resource.industry, proposal.skillId);
  if (!resource.text.includes(proposal.quote)) throw new CurriculumError(400, "The source excerpt must match the resource exactly.");
}

function createProposal(match: ProposedMatch): CurriculumProposal {
  return { ...match, id: `proposal-${crypto.randomUUID()}` };
}

function createDecision(resourceId: string, proposalId: string, input: DecisionInput, at: string): CurriculumDecision {
  return { ...input, resourceId, proposalId, at, id: `decision-${crypto.randomUUID()}` };
}

function hasMatchingProposal(resource: CurriculumResource, state: CurriculumState, skillId: string, except?: string) {
  return resource.proposals.some((item) => {
    const current = getProposalStatus(item, resource.id, state.decisions);
    return item.id !== except && current.skillId === skillId && (current.status === "approved" || current.status === "pending");
  });
}

function reviewPending(state: CurriculumState, command: Extract<CurriculumCommand, { action: "approve-pending" }>, at: string) {
  const actedOn = new Set(state.decisions.map(({ proposalId }) => proposalId));
  const resources = state.resources.filter((item) => item.industry === command.industry && (!command.resourceId || item.id === command.resourceId));
  if (command.resourceId && resources.length === 0) throw new CurriculumError(404, "This resource is unavailable in the selected industry.");
  return resources.flatMap((resource) => resource.proposals
    .filter(({ id }) => !actedOn.has(id))
    .map(({ id }) => createDecision(resource.id, id, { action: "approve", actor: command.actor, reason: "Approved with pending proposals" }, at)));
}

export function applyCurriculumCommand(state: CurriculumState, input: unknown, at = new Date().toISOString()): CurriculumState {
  const command = readCommand(input);
  if (command.expectedRevision !== state.revision) throw new CurriculumError(409, "The curriculum workspace changed. Reload it before making another decision.");
  const next = { ...state, revision: state.revision + 1 };

  if (command.action === "intake") {
    const draft = command.resource;
    const exists = state.resources.some(({ industry, kind, title, text }) =>
      industry === draft.industry && kind === draft.kind && title === draft.title && text === draft.text);
    if (exists) throw new CurriculumError(409, "This resource is already in the review queue.");
    const proposals = suggestCurriculumTags(draft).map((match) => {
      const validated = readMatch(match);
      verifyMatch(draft, validated);
      return createProposal(validated);
    });
    return { ...next, resources: [...state.resources, { ...draft, id: `resource-${crypto.randomUUID()}`, createdAt: at, proposals }] };
  }

  if (command.action === "approve-pending") {
    const events = reviewPending(state, command, at);
    return events.length ? { ...next, decisions: [...state.decisions, ...events] } : state;
  }

  const resource = state.resources.find(({ id }) => id === command.resourceId);
  if (!resource) throw new CurriculumError(404, "Resource not found.");
  if (command.action === "propose") {
    verifyMatch(resource, command.proposal);
    if (hasMatchingProposal(resource, state, command.proposal.skillId)) throw new CurriculumError(409, "This skill already has a pending or approved proposal.");
    const proposals = [...resource.proposals, createProposal(command.proposal)];
    return { ...next, resources: state.resources.map((item) => item.id === resource.id ? { ...item, proposals } : item) };
  }

  const proposal = resource.proposals.find(({ id }) => id === command.proposalId);
  if (!proposal) throw new CurriculumError(404, "Proposal not found.");
  const current = getProposalStatus(proposal, resource.id, state.decisions);
  const decision = command.decision;
  if (!allowed[decision.action].includes(current.status)) throw new CurriculumError(409, "This proposal has changed. Choose an action available for its current state.");
  if (decision.replacementSkillId) {
    verifySkill(resource.industry, decision.replacementSkillId);
    if (decision.replacementSkillId === current.skillId || hasMatchingProposal(resource, state, decision.replacementSkillId, proposal.id)) {
      throw new CurriculumError(409, "Choose a different skill without a pending or approved proposal for this resource.");
    }
  }
  return { ...next, decisions: [...state.decisions, createDecision(resource.id, proposal.id, decision, at)] };
}
