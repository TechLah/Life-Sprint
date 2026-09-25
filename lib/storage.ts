import type {
  ActivityType, AppData, GuideItem, ImprovementItem, ObservationItem, Retrospective,
} from "./types";

const STORAGE_KEY = "life-sprint:v2";
const LEGACY_KEY = "daily-life-improvement-coach:v1";

export const emptyData: AppData = { retrospectives: [], patterns: [], principles: [] };

type LegacyData = {
  retrospectives?: Retrospective[];
  improvements?: ImprovementItem[];
  observations?: ObservationItem[];
  guideItems?: GuideItem[];
};

export function loadAppData(): AppData {
  if (typeof window === "undefined") return emptyData;
  const current = window.localStorage.getItem(STORAGE_KEY);
  if (current) {
    try {
      const parsed = JSON.parse(current) as Partial<AppData>;
      return {
        retrospectives: (parsed.retrospectives ?? []).map(migrateRetrospective),
        patterns: parsed.patterns ?? [],
        principles: parsed.principles ?? [],
      };
    } catch {
      return emptyData;
    }
  }

  const legacy = window.localStorage.getItem(LEGACY_KEY);
  if (!legacy) return emptyData;
  try {
    const migrated = migrateLegacyData(JSON.parse(legacy) as LegacyData);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
    return migrated;
  } catch {
    return emptyData;
  }
}

export function saveAppData(data: AppData) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }
}

function migrateRetrospective(item: Retrospective): Retrospective {
  return {
    ...item,
    goodExperiences: item.goodExperiences ??
      (item.good ?? []).map((summary) => ({ summary, repeatAction: "Keep doing what worked." })),
    badExperiences: item.badExperiences ??
      (item.improve ?? []).map((entry) => ({
        summary: entry.issue, cause: "Not recorded", improveAction: entry.solution,
      })),
    observations: item.observations ?? item.observation ?? [],
    lessons: item.lessons ?? [],
  };
}

function migrateLegacyData(data: LegacyData): AppData {
  const now = new Date().toISOString();
  const fallbackActivities = ["Daily Reflection"] as ActivityType[];
  const patterns = [
    ...(data.improvements ?? []).map((item) => ({
      id: `pattern_${item.id}`, title: item.issue, guidance: item.solution, type: "improve" as const,
      count: item.count, activityTypes: item.activityTypes ?? fallbackActivities,
      relatedRetrospectiveIds: item.relatedRetrospectiveIds ?? [], updatedAt: item.updatedAt ?? now,
    })),
    ...(data.observations ?? []).map((item) => ({
      id: `pattern_${item.id}`, title: item.observation,
      guidance: "Use this observation when choosing the next action.", type: "decision" as const,
      count: item.count, activityTypes: item.activityTypes ?? fallbackActivities,
      relatedRetrospectiveIds: item.relatedRetrospectiveIds ?? [], updatedAt: item.updatedAt ?? now,
    })),
  ].sort((a, b) => b.count - a.count);

  const principles = (data.guideItems ?? []).map((item) => ({
    id: `principle_${item.id}`, title: item.title, guidance: item.detail,
    type: (item.sourceType === "improvement" ? "improve" : "decision") as "improve" | "decision",
    activityTypes: item.activityTypes ?? fallbackActivities, evidenceRetrospectiveIds: [],
    sourcePatternId: item.sourceItemId, status: "active" as const, createdAt: item.createdAt ?? now,
    lastValidatedAt: item.createdAt ?? now,
  }));

  return {
    retrospectives: (data.retrospectives ?? []).map(migrateRetrospective),
    patterns,
    principles,
  };
}
