import { ACTIVITY_TYPES, type ActivityType, type AnalysisResult } from "../types";
import { cleanText, uniqueClean } from "../utils";

const followUps = {
  Good: "What went well today? 今天有什么做得不错或值得保留？",
  Improve: "What went wrong or needs fixing? 有什么需要改进，下一步怎么做？",
  Observation: "What did you notice as an insight, idea, or pattern? 有什么观察、想法或规律？",
} as const;

export async function analyzeRetrospective(input: string): Promise<AnalysisResult> {
  if (process.env.OPENAI_API_KEY) {
    // The app is local-first for MVP. This boundary is intentionally small so a real
    // JSON-only OpenAI call can replace the heuristic without touching UI state.
  }

  return mockAnalyzeRetrospective(input);
}

function mockAnalyzeRetrospective(input: string): AnalysisResult {
  const sections = splitSections(input);
  const fallbackSentences = splitSentences(input);

  const goodFallback = fallbackSentences.filter((line) =>
    matchesAny(line, ["good", "win", "happy", "顺利", "不错", "完成", "开心", "做到了"])
  );
  const improveFallback = fallbackSentences.filter((line) =>
    matchesAny(line, ["improve", "fix", "bad", "wrong", "stuck", "delay", "拖延", "问题", "改进", "没做好", "需要修"])
  );
  const observationFallback = fallbackSentences.filter((line) =>
    matchesAny(line, ["observe", "observation", "insight", "pattern", "idea", "发现", "观察", "规律", "意识到", "想法"])
  );

  const good = uniqueClean(sections.good.length ? sections.good : goodFallback);
  const improveRaw = uniqueClean(sections.improve.length ? sections.improve : improveFallback);
  const observation = uniqueClean(sections.observation.length ? sections.observation : observationFallback).filter(
    (line) => !improveRaw.some((issue) => similarEnough(issue, line))
  );

  const improve = improveRaw.map((issue) => ({
    issue: cleanIssue(issue),
    solution: inferSolution(issue),
  }));

  const hasGood = good.length > 0;
  const hasImprove = improve.length > 0;
  const hasObservation = observation.length > 0;
  const missing = [
    !hasGood ? "Good" : null,
    !hasImprove ? "Improve" : null,
    !hasObservation ? "Observation" : null,
  ].filter(Boolean) as AnalysisResult["missing"];

  return {
    activityTypes: classifyActivities(input),
    hasGood,
    hasImprove,
    hasObservation,
    missing,
    followUpQuestions: missing.map((item) => followUps[item]),
    good,
    improve,
    observation,
  };
}

function splitSections(input: string) {
  const buckets = {
    good: [] as string[],
    improve: [] as string[],
    observation: [] as string[],
  };
  const lines = input
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  let current: keyof typeof buckets | null = null;
  lines.forEach((line) => {
    const normalized = line.toLowerCase();
    if (/^(good|好的|做得好|亮点)\s*[:：-]?/.test(normalized)) {
      current = "good";
      pushSectionText(buckets.good, line);
      return;
    }
    if (/^(improve|改进|问题|需要改进)\s*[:：-]?/.test(normalized)) {
      current = "improve";
      pushSectionText(buckets.improve, line);
      return;
    }
    if (/^(observation|observe|观察|洞察|发现)\s*[:：-]?/.test(normalized)) {
      current = "observation";
      pushSectionText(buckets.observation, line);
      return;
    }
    if (current) {
      buckets[current].push(stripBullet(line));
    }
  });

  return buckets;
}

function pushSectionText(bucket: string[], line: string) {
  const text = line.replace(/^[^:：-]+[:：-]?\s*/, "");
  if (text) {
    bucket.push(stripBullet(text));
  }
}

function splitSentences(input: string) {
  return input
    .split(/[\n。.!?！？；;]+/)
    .map(stripBullet)
    .filter((line) => line.length >= 2);
}

function stripBullet(value: string) {
  return cleanText(value.replace(/^[-*•\d.)、\s]+/, ""));
}

function matchesAny(value: string, needles: string[]) {
  const normalized = value.toLowerCase();
  return needles.some((needle) => normalized.includes(needle));
}

function cleanIssue(issue: string) {
  return issue.replace(/^(improve|改进|问题|需要改进)\s*[:：-]?\s*/i, "").trim();
}

function inferSolution(issue: string) {
  if (matchesAny(issue, ["sleep", "睡", "energy", "累"])) {
    return "Set a clear rest window and protect sleep first.";
  }
  if (matchesAny(issue, ["delay", "拖延", "late", "迟"])) {
    return "Start with a smaller first step and set a visible deadline.";
  }
  if (matchesAny(issue, ["focus", "分心", "注意力"])) {
    return "Block one short focus session and remove the main distraction.";
  }
  if (matchesAny(issue, ["沟通", "talk", "meeting", "family"])) {
    return "Clarify the next action with the person involved.";
  }
  return "Choose one concrete next action and do it today.";
}

function classifyActivities(input: string): ActivityType[] {
  const rules: Array<[ActivityType, string[]]> = [
    ["New Habit", ["habit", "习惯", "每天", "routine"]],
    ["New Task", ["task", "todo", "待办", "任务", "要做"]],
    ["New Skill - Life", ["life skill", "生活技能", "做饭", "收纳", "沟通"]],
    ["New Skill - Work", ["skill", "learn", "学习", "练习", "coding", "code", "work skill"]],
    ["Health / Energy", ["health", "energy", "sleep", "exercise", "身体", "健康", "睡", "运动", "累"]],
    ["Family / Child", ["family", "child", "kid", "wife", "husband", "家人", "孩子", "老婆", "老公"]],
    ["Work / Career", ["work", "career", "job", "meeting", "project", "老板", "工作", "会议", "项目"]],
    ["Finance / Money", ["money", "finance", "budget", "cost", "钱", "预算", "理财", "花费"]],
  ];

  const tags = rules
    .filter(([, words]) => matchesAny(input, words))
    .map(([activity]) => activity);

  if (matchesAny(input, ["good", "improve", "observation", "复盘", "反思", "今天"])) {
    tags.unshift("Daily Reflection");
  }

  const uniqueTags = Array.from(new Set(tags)).filter((tag) => ACTIVITY_TYPES.includes(tag));
  return uniqueTags.length ? uniqueTags : ["Daily Reflection", "Other"];
}

function similarEnough(a: string, b: string) {
  const left = cleanText(a).toLowerCase();
  const right = cleanText(b).toLowerCase();
  return left.includes(right) || right.includes(left);
}
