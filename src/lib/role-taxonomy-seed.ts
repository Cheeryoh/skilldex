import type { Industry, Proficiency, RoleSeed, RoleTaxonomy, RoleTaxonomyNode } from "./contracts";

type TopicBySkill = Record<string, string>;

interface CompetencySeed {
  id: string;
  title: string;
  area: string;
  topics: TopicBySkill;
}

interface Template {
  ids: string[];
  industry: Industry;
  competencies: CompetencySeed[];
  contextTopic: string;
}

const templates: Template[] = [
  {
    ids: ["dc-ops-i-north", "dc-ops-ii-north", "dc-ops-i-south", "dc-ops-ii-south"],
    industry: "data-centers",
    contextTopic: "Site operating authority",
    competencies: [
      { id: "site-readiness", title: "Site readiness and safe operations", area: "Operating boundaries and local procedures", topics: {
        "safety-procedures": "Site access, hazards, and escalation boundaries",
        "facilities-monitoring": "Environmental alarms and infrastructure monitoring",
      } },
      { id: "response-control", title: "Incident and change control", area: "Operational risk and decision ownership", topics: {
        "incident-triage": "Alert classification and escalation",
        "change-control": "Maintenance windows and change readiness",
      } },
      { id: "operations-continuity", title: "Shift and service continuity", area: "Service accountability and handoff", topics: {
        "shift-handoff": "Open actions and shift turnover",
        "vendor-coordination": "Site access and vendor service boundaries",
      } },
    ],
  },
  {
    ids: ["software-platform-engineer"], industry: "technology", contextTopic: "Platform service ownership boundaries",
    competencies: [
      { id: "platform-engineering", title: "Platform design and delivery", area: "Service interfaces and deployment lifecycle", topics: {
        "service-design": "Service boundaries and dependencies", "delivery-automation": "Build and release checks",
      } },
      { id: "operational-reliability", title: "Operational reliability", area: "Signals and shared operating knowledge", topics: {
        observability: "Service health signals", "technical-writing": "Runbook ownership and change history",
      } },
    ],
  },
  {
    ids: ["technology-support-lead"], industry: "technology", contextTopic: "Support team decision rights",
    competencies: [
      { id: "support-leadership", title: "Support team leadership", area: "Case ownership and coaching", topics: {
        escalation: "Escalation criteria and case handoff", coaching: "Observed performance and feedback",
      } },
      { id: "support-operations", title: "Support operations improvement", area: "Knowledge operations and service measurement", topics: {
        knowledge: "Article review and maintenance", "service-metrics": "Service quality and workload trends",
      } },
    ],
  },
  {
    ids: ["product-operations-manager"], industry: "technology", contextTopic: "Product organization decision rights",
    competencies: [
      { id: "product-planning", title: "Product planning operations", area: "Operating cadence and portfolio governance", topics: {
        "operating-model": "Stakeholder roles and decision ownership", "portfolio-insight": "Portfolio tradeoffs and delivery signals",
      } },
      { id: "operational-adoption", title: "Workflow adoption", area: "Process evaluation and change outcomes", topics: {
        "workflow-design": "Workflow handoffs and bottlenecks", adoption: "Adoption indicators and feedback loops",
      } },
    ],
  },
  {
    ids: ["security-operations-analyst"], industry: "cybersecurity", contextTopic: "Incident ownership and escalation authority",
    competencies: [
      { id: "defensive-monitoring", title: "Defensive monitoring", area: "Alert confidence and event context", topics: {
        "alert-analysis": "Alert disposition and escalation thresholds", "threat-context": "Asset criticality and signal context",
      } },
      { id: "incident-coordination", title: "Incident response coordination", area: "Authorized response and evidence handling", topics: {
        containment: "Containment approval boundaries", "case-record": "Case timelines and evidence retention",
      } },
    ],
  },
  {
    ids: ["identity-security-engineer"], industry: "cybersecurity", contextTopic: "Identity control ownership",
    competencies: [
      { id: "identity-controls", title: "Identity control design", area: "Authorization and account governance", topics: {
        "access-design": "Role boundaries and least privilege", "identity-lifecycle": "Joiner, mover, and leaver reviews",
      } },
      { id: "identity-assurance", title: "Identity assurance", area: "Control evidence and risk accountability", topics: {
        "control-testing": "Expected access behavior and evidence", "stakeholder-risk": "Control exceptions and decision records",
      } },
    ],
  },
  {
    ids: ["cloud-security-lead"], industry: "cybersecurity", contextTopic: "Cloud security ownership model",
    competencies: [
      { id: "cloud-design-assurance", title: "Cloud design assurance", area: "Shared responsibility and security controls", topics: {
        guardrails: "Baseline policy and exception review", "architecture-review": "Trust boundaries and design tradeoffs",
      } },
      { id: "cloud-operations-assurance", title: "Cloud operations assurance", area: "Response outcomes and control reporting", topics: {
        "response-readiness": "Response readiness and team handoffs", "control-metrics": "Control coverage and follow-up",
      } },
    ],
  },
  {
    ids: ["production-coordinator"], industry: "entertainment", contextTopic: "Production approval authority",
    competencies: [
      { id: "production-delivery", title: "Production delivery planning", area: "Schedule dependencies and deliverables", topics: {
        "schedule-control": "Milestones and schedule conflicts", "release-tracking": "Delivery status and approval dates",
      } },
      { id: "production-coordination", title: "Production coordination", area: "Crew handoffs and escalation", topics: {
        "crew-communication": "Daily production updates", "production-risk": "Issue ownership and decision deadlines",
      } },
    ],
  },
  {
    ids: ["media-workflow-specialist"], industry: "entertainment", contextTopic: "Media workflow ownership",
    competencies: [
      { id: "media-operations", title: "Media workflow operations", area: "Media integrity and process resilience", topics: {
        "media-ingest": "Ingest checks and media metadata", "workflow-automation": "Repeatable media processing",
      } },
      { id: "delivery-assurance", title: "Media delivery assurance", area: "Delivery specifications and asset traceability", topics: {
        "delivery-qc": "Technical delivery and defect records", "archive-handoff": "Archive inventory and custody",
      } },
    ],
  },
  {
    ids: ["audience-insights-manager"], industry: "entertainment", contextTopic: "Research decision accountability",
    competencies: [
      { id: "audience-research", title: "Audience research", area: "Research validity and audience context", topics: {
        "research-design": "Study questions and participant selection", "insight-synthesis": "Qualitative and quantitative evidence",
      } },
      { id: "decision-evidence", title: "Evidence for decisions", area: "Decision communication and outcome measures", topics: {
        "decision-story": "Recommendations and evidence limits", "measurement-plan": "Success measures and follow-up",
      } },
    ],
  },
];

const technicianBehaviors: Record<string, Record<Proficiency, string>> = {
  "safety-procedures": {
    aware: "Names the site work boundary and identifies who authorizes work in a sample briefing.",
    guided: "Identifies the supervisor and reports a boundary or authorization concern during a walkthrough.",
    independent: "Confirms the work boundary and records when a task needs a qualified operator or supervisor.",
    advanced: "Reconciles conflicting scope records and assigns the authorization question to the decision owner.",
    lead: "Reviews recurring authorization concerns with the team and verifies corrective follow-up.",
  },
  "facilities-monitoring": {
    aware: "Locates the monitoring point and identifies the reading and time on a sample display.",
    guided: "Recognizes an abnormal reading in the demo monitoring panel and reports it to the shift lead.",
    independent: "Separates an isolated signal from a sustained trend and records the affected site area.",
    advanced: "Compares observations from overlapping zones and documents which discrepancies need a specialist review.",
    lead: "Reviews ambiguous monitoring cases and coaches the team on documenting the escalation decision.",
  },
  "incident-triage": {
    aware: "Identifies the alert time, asset label, and reported effect in a sample incident record.",
    guided: "Captures alert time, affected equipment label, and observed impact using the demo checklist.",
    independent: "Classifies a routine incident, documents the rationale, and hands ownership to the right queue.",
    advanced: "Reconciles conflicting impact reports and documents the evidence supporting the updated priority.",
    lead: "Reviews competing incidents, clarifies ownership, and records the basis for priority changes.",
  },
  "change-control": {
    aware: "Finds the approved scope, change owner, and work window in a sample change record.",
    guided: "Locates the approved change record and checks the scheduled window with a supervisor.",
    independent: "Confirms preconditions and approval for a standard change, then documents its outcome.",
    advanced: "Identifies conflicting change dependencies and brings the documented options to the authorized reviewer.",
    lead: "Reviews exceptions, confirms who can authorize them, and checks that follow-up is assigned.",
  },
  "shift-handoff": {
    aware: "Finds the open items and owner fields in a sample shift handoff.",
    guided: "Uses the shift checklist to identify open items and asks for confirmation on missing details.",
    independent: "Hands off active incidents and planned work with clear owners and next review times.",
    advanced: "Reconciles an ownership conflict across shifts and records acceptance and the next review time.",
    lead: "Verifies that unresolved high-priority items have owners and fixes recurring handoff gaps.",
  },
  "vendor-coordination": {
    aware: "Identifies the sponsor, service window, and documented work scope in a sample visit record.",
    guided: "Records the planned service visit and confirms which operator owns the handoff.",
    independent: "Checks the approved service scope and records completion or discrepancies for follow-up.",
    advanced: "Reconciles a late scope change with the published service record and refers it to the approving sponsor.",
    lead: "Coordinates conflicting service windows and resolves ownership before the next shift.",
  },
};

function templateFor(profile: RoleSeed) {
  const exact = templates.find((template) => template.ids.includes(profile.id));
  if (exact) return exact;
  const ids = new Set(profile.requirements.map((requirement) => requirement.id));
  return templates.find((template) => template.industry === profile.industry &&
    template.competencies.flatMap(({ topics }) => Object.keys(topics)).every((id) => ids.has(id)));
}

export function seedRoleTaxonomy(profile: RoleSeed): RoleTaxonomy {
  const taxonomy: RoleTaxonomy = { nodes: [], edges: [] };
  const template = templateFor(profile);
  if (!template) return taxonomy;
  const requirements = new Map(profile.requirements.map((requirement) => [requirement.id, requirement]));

  function addNode(node: RoleTaxonomyNode) {
    taxonomy.nodes.push(node);
  }

  for (const competency of template.competencies) {
    const skills = Object.entries(competency.topics).filter(([id]) => requirements.has(id));
    if (skills.length === 0) continue;
    const competencyId = `comp-${competency.id}`;
    const areaId = `ka-${competency.id}`;
    addNode({ id: competencyId, kind: "competency", title: competency.title, description: "" });
    addNode({ id: areaId, kind: "knowledge-area", title: competency.area, description: "" });
    for (const [skillId, topic] of skills) {
      const skill = requirements.get(skillId)!;
      const topicId = `tp-${skillId}`;
      addNode({ id: topicId, kind: "topic", title: topic, description: "" });
      taxonomy.edges.push(
        { fromId: competencyId, toId: skillId, type: "includes" },
        { fromId: areaId, toId: skillId, type: "underpins" },
        { fromId: topicId, toId: skillId, type: "covers" },
      );
      const rungs = technicianBehaviors[skillId] ??
        { [skill.proficiency]: skill.task.slice(0, 200) };
      for (const [proficiency, title] of Object.entries(rungs) as [Proficiency, string][]) {
        const behaviorId = `bh-${skillId}-${proficiency}`;
        addNode({ id: behaviorId, kind: "behavior", title, description: "", proficiency });
        taxonomy.edges.push({ fromId: skillId, toId: behaviorId, type: "demonstrates" });
      }
    }
  }

  const firstCompetency = taxonomy.nodes.find(({ kind }) => kind === "competency");
  if (firstCompetency) {
    addNode({ id: "tp-role-context", kind: "topic", title: template.contextTopic, description: "" });
    taxonomy.edges.push({ fromId: "tp-role-context", toId: firstCompetency.id, type: "draws-on" });
  }
  return taxonomy;
}
