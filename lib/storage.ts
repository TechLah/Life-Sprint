import type { AppData } from "./types";

const STORAGE_KEY = "daily-life-improvement-coach:v1";

export const emptyData: AppData = {
  retrospectives: [],
  improvements: [],
  observations: [],
  guideItems: [],
};

export function loadAppData(): AppData {
  if (typeof window === "undefined") {
    return emptyData;
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    return emptyData;
  }

  try {
    const parsed = JSON.parse(raw) as AppData;
    return {
      retrospectives: parsed.retrospectives ?? [],
      improvements: (parsed.improvements ?? []).map((item) => ({
        ...item,
        activityTypes: item.activityTypes ?? inferActivitiesFromRetrospectives(item.relatedRetrospectiveIds ?? [], parsed.retrospectives ?? []),
      })),
      observations: (parsed.observations ?? []).map((item) => ({
        ...item,
        activityTypes: item.activityTypes ?? inferActivitiesFromRetrospectives(item.relatedRetrospectiveIds ?? [], parsed.retrospectives ?? []),
      })),
      guideItems: parsed.guideItems ?? [],
    };
  } catch {
    return emptyData;
  }
}

export function saveAppData(data: AppData) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function inferActivitiesFromRetrospectives(ids: string[], retrospectives: AppData["retrospectives"]) {
  const tags = new Set<string>();
  retrospectives
    .filter((item) => ids.includes(item.id))
    .forEach((item) => item.activityTypes.forEach((tag) => tags.add(tag)));

  return Array.from(tags) as AppData["retrospectives"][number]["activityTypes"];
}
