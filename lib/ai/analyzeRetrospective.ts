import { ACTIVITY_TYPES, type ActivityType, type AnalysisResult, type PatternSuggestion } from "../types";
import { cleanText, uniqueClean } from "../utils";

export async function analyzeRetrospective(input: string): Promise<AnalysisResult> {
  try {
    const response = await fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input }),
    });
    if (response.ok) {
      return { ...(await response.json() as AnalysisResult), analysisMode: "ai" };
    }
  } catch {
    // The local analyzer keeps the app useful offline or before an API key is configured.
  }
  return { ...mockAnalyzeRetrospective(input), analysisMode: "local" };
}

function mockAnalyzeRetrospective(input: string): AnalysisResult {
  const sentences = uniqueClean(input.split(/[\n。.!?！？；;]+/).map(cleanText).filter((line) => line.length > 1));
  const good = sentences.filter((line) => matches(line, ["good", "win", "顺利", "不错", "完成", "开心", "做到了"]));
  const bad = sentences.filter((line) => matches(line, ["bad", "wrong", "stuck", "delay", "拖延", "问题", "没做好", "需要改"]));
  const observations = sentences.filter((line) =>
    matches(line, ["observe", "insight", "pattern", "idea", "发现", "观察", "规律", "意识到", "想法"])
  );
  const activityTypes = classifyActivities(input);
  const missing = [
    good.length ? null : "Good",
    bad.length ? null : "Bad",
    observations.length ? null : "Observation",
  ].filter(Boolean) as AnalysisResult["missing"];
  const patternSuggestions: PatternSuggestion[] = [
    ...good.map((item) => ({ title: item, guidance: "Repeat the condition that made this work.", type: "keep" as const })),
    ...bad.map((item) => ({ title: item, guidance: inferAction(item), type: "improve" as const })),
  ];

  return {
    activityTypes,
    hasGood: good.length > 0,
    hasBad: bad.length > 0,
    hasObservation: observations.length > 0,
    missing,
    followUpQuestions: missing.map((item) => ({
      Good: "今天有什么做得好，值得保留？",
      Bad: "今天哪里不顺，下一次准备怎么做？",
      Observation: "你从中发现了什么规律或想法？",
    })[item]),
    goodExperiences: good.map((summary) => ({ summary, repeatAction: "Repeat the condition that made this work." })),
    badExperiences: bad.map((summary) => ({ summary, cause: "Needs your review", improveAction: inferAction(summary) })),
    observations,
    lessons: observations.slice(0, 2),
    patternSuggestions,
  };
}

function inferAction(value: string) {
  if (matches(value, ["sleep", "睡", "累"])) return "Protect a clear sleep and recovery window.";
  if (matches(value, ["delay", "拖延", "late", "迟"])) return "Reduce the first step and set a visible start time.";
  if (matches(value, ["focus", "分心", "注意力"])) return "Remove the main distraction before one short focus block.";
  return "Choose one concrete action to test next time.";
}

function classifyActivities(input: string): ActivityType[] {
  const rules: Array<[ActivityType, string[]]> = [
    ["New Habit", ["habit", "习惯", "每天", "routine"]],
    ["New Task", ["task", "todo", "待办", "任务"]],
    ["New Skill - Life", ["生活技能", "做饭", "收纳", "沟通"]],
    ["New Skill - Work", ["skill", "learn", "学习", "练习", "coding"]],
    ["Health / Energy", ["health", "energy", "sleep", "exercise", "健康", "睡", "运动", "累"]],
    ["Family / Child", ["family", "child", "kid", "家人", "孩子"]],
    ["Work / Career", ["work", "career", "job", "meeting", "project", "工作", "会议", "项目"]],
    ["Finance / Money", ["money", "finance", "budget", "钱", "预算", "理财"]],
  ];
  const tags = rules.filter(([, words]) => matches(input, words)).map(([type]) => type);
  tags.unshift("Daily Reflection");
  return Array.from(new Set(tags)).filter((tag) => ACTIVITY_TYPES.includes(tag));
}

function matches(value: string, words: string[]) {
  const normalized = value.toLowerCase();
  return words.some((word) => normalized.includes(word));
}
