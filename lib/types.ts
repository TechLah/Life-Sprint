export const ACTIVITY_TYPES = [
  "Daily Reflection",
  "New Habit",
  "New Task",
  "New Skill - Life",
  "New Skill - Work",
  "Health / Energy",
  "Family / Child",
  "Work / Career",
  "Finance / Money",
  "Other",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export type ImproveEntry = {
  issue: string;
  solution: string;
};

export type Retrospective = {
  id: string;
  date: string;
  rawInput: string;
  inputType: "text" | "voice";
  transcript?: string;
  activityTypes: ActivityType[];
  good: string[];
  improve: ImproveEntry[];
  observation: string[];
  createdAt: string;
};

export type ImprovementItem = {
  id: string;
  issue: string;
  solution: string;
  count: number;
  activityTypes: ActivityType[];
  relatedRetrospectiveIds: string[];
  updatedAt: string;
};

export type ObservationItem = {
  id: string;
  observation: string;
  count: number;
  activityTypes: ActivityType[];
  relatedRetrospectiveIds: string[];
  updatedAt: string;
};

export type GuideItem = {
  id: string;
  title: string;
  detail: string;
  sourceType: "improvement" | "observation";
  sourceItemId: string;
  activityTypes: ActivityType[];
  createdAt: string;
};

export type CompletionCheck = {
  activityTypes: ActivityType[];
  hasGood: boolean;
  hasImprove: boolean;
  hasObservation: boolean;
  missing: Array<"Good" | "Improve" | "Observation">;
  followUpQuestions: string[];
};

export type StructuredRetrospective = {
  good: string[];
  improve: ImproveEntry[];
  observation: string[];
};

export type AnalysisResult = CompletionCheck & StructuredRetrospective;

export type ImprovementUpdate = {
  action: "add" | "merge";
  issue: string;
  solution: string;
  existingItemId: string | null;
  newCount: number;
};

export type ObservationUpdate = {
  action: "add" | "merge";
  observation: string;
  existingItemId: string | null;
  newCount: number;
};

export type BacklogUpdateProposal = {
  improvementUpdates: ImprovementUpdate[];
  observationUpdates: ObservationUpdate[];
};

export type AppData = {
  retrospectives: Retrospective[];
  improvements: ImprovementItem[];
  observations: ObservationItem[];
  guideItems: GuideItem[];
};

export type WeeklyReviewResult = {
  repeatedImprovements: ImprovementItem[];
  repeatedObservations: ObservationItem[];
  habitSuggestions: string[];
};
