import type {
  BacklogUpdateProposal,
  ImprovementItem,
  ImproveEntry,
  ObservationItem,
} from "../types";
import { normalizeForMatch } from "../utils";

export async function mergeBacklog(
  improve: ImproveEntry[],
  observation: string[],
  improvements: ImprovementItem[],
  observations: ObservationItem[]
): Promise<BacklogUpdateProposal> {
  return {
    improvementUpdates: improve.map((item) => {
      const existing = findSimilarImprovement(item.issue, improvements);
      return {
        action: existing ? "merge" : "add",
        issue: item.issue,
        solution: item.solution,
        existingItemId: existing?.id ?? null,
        newCount: existing ? existing.count + 1 : 1,
      };
    }),
    observationUpdates: observation.map((item) => {
      const existing = findSimilarObservation(item, observations);
      return {
        action: existing ? "merge" : "add",
        observation: item,
        existingItemId: existing?.id ?? null,
        newCount: existing ? existing.count + 1 : 1,
      };
    }),
  };
}

function findSimilarImprovement(issue: string, items: ImprovementItem[]) {
  const key = normalizeForMatch(issue);
  return items.find((item) => {
    const existing = normalizeForMatch(item.issue);
    return existing === key || existing.includes(key) || key.includes(existing);
  });
}

function findSimilarObservation(observation: string, items: ObservationItem[]) {
  const key = normalizeForMatch(observation);
  return items.find((item) => {
    const existing = normalizeForMatch(item.observation);
    return existing === key || existing.includes(key) || key.includes(existing);
  });
}
