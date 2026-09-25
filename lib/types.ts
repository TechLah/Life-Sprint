export const ACTIVITY_TYPES = [
  "Daily Reflection", "New Habit", "New Task", "New Skill - Life", "New Skill - Work",
  "Health / Energy", "Family / Child", "Work / Career", "Finance / Money", "Other",
] as const;

export type ActivityType = (typeof ACTIVITY_TYPES)[number];
export type PrincipleType = "keep" | "avoid" | "improve" | "recovery" | "decision";

export type GoodExperience = { summary: string; repeatAction: string };
export type BadExperience = { summary: string; cause: string; improveAction: string };
export type PatternSuggestion = { title: string; guidance: string; type: PrincipleType };

export type Retrospective = {
  id: string;
  date: string;
  rawInput: string;
  inputType: "text" | "voice";
  transcript?: string;
  activityTypes: ActivityType[];
  goodExperiences: GoodExperience[];
  badExperiences: BadExperience[];
  observations: string[];
  lessons: string[];
  createdAt: string;
  // V1 fields are optional so existing browser data can migrate safely.
  good?: string[];
  improve?: ImproveEntry[];
  observation?: string[];
};

export type PatternItem = PatternSuggestion & {
  id: string;
  count: number;
  activityTypes: ActivityType[];
  relatedRetrospectiveIds: string[];
  updatedAt: string;
};

export type PrincipleItem = {
  id: string;
  title: string;
  guidance: string;
  type: PrincipleType;
  activityTypes: ActivityType[];
  evidenceRetrospectiveIds: string[];
  sourcePatternId?: string;
  status: "active" | "retired";
  createdAt: string;
  lastValidatedAt: string;
};

export type AnalysisResult = {
  activityTypes: ActivityType[];
  hasGood: boolean;
  hasBad: boolean;
  hasObservation: boolean;
  missing: Array<"Good" | "Bad" | "Observation">;
  followUpQuestions: string[];
  goodExperiences: GoodExperience[];
  badExperiences: BadExperience[];
  observations: string[];
  lessons: string[];
  patternSuggestions: PatternSuggestion[];
  analysisMode?: "ai" | "local";
};

export type AppData = {
  retrospectives: Retrospective[];
  patterns: PatternItem[];
  principles: PrincipleItem[];
};

// Legacy exports support migration and the older helper modules.
export type ImproveEntry = { issue: string; solution: string };
export type ImprovementItem = {
  id: string; issue: string; solution: string; count: number; activityTypes: ActivityType[];
  relatedRetrospectiveIds: string[]; updatedAt: string;
};
export type ObservationItem = {
  id: string; observation: string; count: number; activityTypes: ActivityType[];
  relatedRetrospectiveIds: string[]; updatedAt: string;
};
export type GuideItem = {
  id: string; title: string; detail: string; sourceType: "improvement" | "observation";
  sourceItemId: string; activityTypes: ActivityType[]; createdAt: string;
};
export type ImprovementUpdate = {
  action: "add" | "merge"; issue: string; solution: string; existingItemId: string | null; newCount: number;
};
export type ObservationUpdate = {
  action: "add" | "merge"; observation: string; existingItemId: string | null; newCount: number;
};
export type BacklogUpdateProposal = {
  improvementUpdates: ImprovementUpdate[]; observationUpdates: ObservationUpdate[];
};
export type WeeklyReviewResult = {
  repeatedImprovements: ImprovementItem[]; repeatedObservations: ObservationItem[]; habitSuggestions: string[];
};
