import type { Industry } from "./contracts";
import type { CurriculumInput } from "./curriculum-contracts";

export const curriculumExamples: Record<Industry, CurriculumInput> = {
  "data-centers": {
    industry: "data-centers",
    kind: "learning-plan",
    title: "Facility rounds readiness plan",
    text: [
      "Plan the rounds sequence using Rounds route design and record access restrictions before the shift begins.",
      "Verify observation location by checking Room naming conventions and the asset tag before entering a reading.",
      "Compare readings to operating bands and cite Approved operating bands when a value differs.",
      "The team will also design floral centerpieces for the fictional lobby celebration.",
    ].join("\n"),
  },
  cybersecurity: {
    industry: "cybersecurity",
    kind: "course",
    title: "Security signal triage practicum",
    text: [
      "Confirm the alert asset through Alert asset matching before assigning the service owner.",
      "Check the event time window using Time zone normalization and preserve the raw event timestamps.",
      "Group related alerts under the approved Alert grouping rules while retaining every contributing alert ID.",
      "Participants will practice selecting a soundtrack for a fictional cooking show.",
    ].join("\n"),
  },
  technology: {
    industry: "technology",
    kind: "job-description",
    title: "Platform reliability engineer responsibilities",
    text: [
      "Define a service boundary with explicit ownership and a documented data boundary.",
      "Design an API contract that includes request schema, response schema, and stable errors.",
      "Instrument a critical path with a trace, metric, log, and correlation ID for each fictional transaction.",
      "The role will arrange weekly watercolor lessons for the office garden club.",
    ].join("\n"),
  },
  entertainment: {
    industry: "entertainment",
    kind: "document",
    title: "Studio operations capability brief",
    text: [
      "Build a production calendar with milestones, dependencies, decision gates, and named owners.",
      "Verify media checksums by comparing the source hash and destination hash before accepting ingest.",
      "Analyze a retention curve using time markers and document alternative explanations for each attention drop.",
      "The studio will inventory umbrellas by handle color for an unrelated fictional picnic.",
    ].join("\n"),
  },
};
