import type { ImprovementItem, ObservationItem, WeeklyReviewResult } from "../types";
import { sortByCountDesc } from "../utils";

export async function weeklyReview(
  improvements: ImprovementItem[],
  observations: ObservationItem[]
): Promise<WeeklyReviewResult> {
  const repeatedImprovements = sortByCountDesc(improvements).filter((item) => item.count >= 2);
  const repeatedObservations = sortByCountDesc(observations).filter((item) => item.count >= 2);

  return {
    repeatedImprovements,
    repeatedObservations,
    habitSuggestions: repeatedImprovements.slice(0, 3).map((item) => {
      if (item.count >= 3) {
        return `Make this a permanent habit: ${item.solution}`;
      }
      return `Run a 7-day experiment: ${item.solution}`;
    }),
  };
}
