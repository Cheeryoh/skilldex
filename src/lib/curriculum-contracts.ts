import type { Industry } from "./contracts";

export const curriculumKinds = {
  course: "Course",
  "learning-plan": "Learning plan",
  "job-description": "Job description",
  document: "Reference document",
} as const;

export const curriculumLimits = {
  title: 160,
  text: 60_000,
  quote: 500,
  rationale: 1_000,
  actor: 100,
} as const;

export interface CurriculumInput {
  industry: Industry;
  kind: keyof typeof curriculumKinds;
  title: string;
  text: string;
}

export interface ProposedMatch {
  skillId: string;
  quote: string;
  rationale: string;
}

export interface CurriculumProposal extends ProposedMatch {
  id: string;
}

export interface CurriculumResource extends CurriculumInput {
  id: string;
  createdAt: string;
  proposals: CurriculumProposal[];
}

export interface DecisionInput {
  action: "approve" | "reject" | "amend" | "revoke";
  actor: string;
  reason: string;
  replacementSkillId?: string;
}

export interface CurriculumDecision extends DecisionInput {
  id: string;
  resourceId: string;
  proposalId: string;
  at: string;
}

export type ProposalStatus = "pending" | "approved" | "rejected" | "revoked";

export interface CurriculumState {
  revision: number;
  resources: CurriculumResource[];
  decisions: CurriculumDecision[];
}

export const emptyCurriculumState: CurriculumState = { revision: 0, resources: [], decisions: [] };

export type CurriculumCommand =
  | { action: "intake"; expectedRevision: number; resource: CurriculumInput }
  | { action: "propose"; expectedRevision: number; resourceId: string; proposal: ProposedMatch }
  | { action: "decide"; expectedRevision: number; resourceId: string; proposalId: string; decision: DecisionInput }
  | { action: "approve-pending"; expectedRevision: number; actor: string; resourceId?: string; industry: Industry };

export interface CurriculumRepository {
  read(): Promise<CurriculumState>;
  execute(command: CurriculumCommand): Promise<CurriculumState>;
}

const nextStatus = { approve: "approved", reject: "rejected", amend: "pending", revoke: "revoked" } as const;

export function getProposalStatus(
  proposal: CurriculumProposal,
  resourceId: string,
  decisions: CurriculumDecision[],
): { status: ProposalStatus; skillId: string } {
  let status: ProposalStatus = "pending";
  let skillId = proposal.skillId;
  for (const entry of decisions) {
    if (entry.resourceId !== resourceId || entry.proposalId !== proposal.id) continue;
    status = nextStatus[entry.action];
    if (entry.action === "amend" && entry.replacementSkillId) skillId = entry.replacementSkillId;
  }
  return { status, skillId };
}
