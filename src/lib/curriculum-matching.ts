import { curriculumLimits, type CurriculumInput, type ProposedMatch } from "./curriculum-contracts";
import { librarySkills } from "./demo-library";

const MAX_MATCHES = 16;

const genericWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "into",
  "is", "it", "of", "on", "or", "our", "the", "their", "this", "to", "with",
  "work", "working", "role", "team", "teams", "process", "system", "systems", "data",
  "service", "services", "support", "technology", "security", "production", "media",
  "build", "create", "define", "design", "document", "manage", "plan", "review", "track",
  "validate", "verify", "coordinate", "use", "using", "run", "make", "ensure",
  "action", "change", "decision", "decisions", "dependency", "dependencies", "evidence",
  "exception", "impact", "item", "items", "outcome", "owner", "owners", "record", "records",
  "result", "risk", "status", "time",
]);

function normalize(value: string) {
  return value
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function significantTokens(value: string) {
  return [...new Set(normalize(value).split(" ").filter((token) => token.length >= 3 && !genericWords.has(token)))];
}

function containsPhrase(normalizedText: string, normalizedPhrase: string) {
  return Boolean(normalizedPhrase && ` ${normalizedText} `.includes(` ${normalizedPhrase} `));
}

function quotePrefix(value: string) {
  if (value.length <= curriculumLimits.quote) return value;
  const atBoundary = value.charCodeAt(curriculumLimits.quote - 1);
  const end = atBoundary >= 0xd800 && atBoundary <= 0xdbff ? curriculumLimits.quote - 1 : curriculumLimits.quote;
  return value.slice(0, end).trimEnd();
}

function quoteCandidates(text: string) {
  const candidates: { quote: string; index: number }[] = [];
  const seen = new Set<string>();
  const pattern = /[^.!?\n]+(?:[.!?]+(?=\s|$)|(?=\n|$))/g;
  for (const match of text.matchAll(pattern)) {
    const full = match[0].trim();
    if (!full) continue;
    const quote = quotePrefix(full);
    if (!quote || seen.has(quote)) continue;
    seen.add(quote);
    candidates.push({ quote, index: match.index ?? 0 });
  }
  if (candidates.length === 0 && text.trim()) {
    candidates.push({ quote: quotePrefix(text.trim()), index: 0 });
  }
  return candidates;
}

export function suggestCurriculumTags(input: CurriculumInput): ProposedMatch[] {
  const quotes = quoteCandidates(input.text).map((candidate) => ({ ...candidate, normalized: normalize(candidate.quote) }));
  const proposals: Array<ProposedMatch & { score: number; index: number }> = [];

  for (const skill of librarySkills) {
    if (skill.industry !== input.industry) continue;
    const normalizedTitle = normalize(skill.title);
    const titleTokens = significantTokens(skill.title);
    const topicPhrases = skill.topics
      .map((topic) => ({ title: topic.title, normalized: normalize(topic.title), tokens: significantTokens(topic.title) }))
      .filter((topic) => topic.tokens.length > 0);
    let best: (ProposedMatch & { score: number; index: number }) | undefined;

    for (const candidate of quotes) {
      const normalizedQuote = candidate.normalized;
      const titleExact = containsPhrase(normalizedQuote, normalizedTitle);
      const titleHits = titleTokens.filter((token) => containsPhrase(normalizedQuote, token));
      const topicHits = topicPhrases.filter((topic) => containsPhrase(normalizedQuote, topic.normalized));
      const eligible =
        (titleExact && titleTokens.length > 0) ||
        titleHits.length >= 2 ||
        topicHits.length >= 2 ||
        (topicHits.length >= 1 && titleHits.length >= 1);
      if (!eligible) continue;

      const score = (titleExact ? 12 : 0) + titleHits.length * 2 + topicHits.length * 4;
      const signals = [
        titleExact ? `the exact skill title “${skill.title}”` : undefined,
        titleHits.length >= 2 ? `the title terms ${titleHits.slice(0, 3).join(", ")}` : undefined,
        topicHits.length ? `the catalog topic${topicHits.length === 1 ? "" : "s"} ${topicHits.slice(0, 2).map((topic) => `“${topic.title}”`).join(" and ")}` : undefined,
      ].filter(Boolean);
      const proposal = {
        skillId: skill.id,
        quote: candidate.quote,
        rationale: `Industry-scoped match based on ${signals.join(" plus ")}. Proficiency requires separate review.`,
        score,
        index: candidate.index,
      };
      if (!best || score > best.score || (score === best.score && candidate.index < best.index)) best = proposal;
    }
    if (best) proposals.push(best);
  }

  return proposals
    .sort((a, b) => b.score - a.score || a.index - b.index || a.skillId.localeCompare(b.skillId))
    .slice(0, MAX_MATCHES)
    .map(({ skillId, quote, rationale }) => ({ skillId, quote, rationale }));
}
