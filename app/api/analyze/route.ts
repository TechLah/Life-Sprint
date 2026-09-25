import { NextResponse } from "next/server";

const schema = {
  type: "object",
  additionalProperties: false,
  required: [
    "activityTypes", "hasGood", "hasBad", "hasObservation", "missing", "followUpQuestions",
    "goodExperiences", "badExperiences", "observations", "lessons", "patternSuggestions",
  ],
  properties: {
    activityTypes: {
      type: "array",
      items: { type: "string", enum: [
        "Daily Reflection", "New Habit", "New Task", "New Skill - Life", "New Skill - Work",
        "Health / Energy", "Family / Child", "Work / Career", "Finance / Money", "Other",
      ] },
    },
    hasGood: { type: "boolean" },
    hasBad: { type: "boolean" },
    hasObservation: { type: "boolean" },
    missing: { type: "array", items: { type: "string", enum: ["Good", "Bad", "Observation"] } },
    followUpQuestions: { type: "array", items: { type: "string" } },
    goodExperiences: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["summary", "repeatAction"],
        properties: { summary: { type: "string" }, repeatAction: { type: "string" } },
      },
    },
    badExperiences: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["summary", "cause", "improveAction"],
        properties: {
          summary: { type: "string" }, cause: { type: "string" }, improveAction: { type: "string" },
        },
      },
    },
    observations: { type: "array", items: { type: "string" } },
    lessons: { type: "array", items: { type: "string" } },
    patternSuggestions: {
      type: "array",
      items: {
        type: "object", additionalProperties: false, required: ["title", "guidance", "type"],
        properties: {
          title: { type: "string" }, guidance: { type: "string" },
          type: { type: "string", enum: ["keep", "avoid", "improve", "recovery", "decision"] },
        },
      },
    },
  },
};

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "OPENAI_API_KEY is not configured." }, { status: 503 });
  }

  const body = await request.json().catch(() => null) as { input?: string } | null;
  const input = body?.input?.trim();
  if (!input) return NextResponse.json({ error: "Input is required." }, { status: 400 });

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.OPENAI_TEXT_MODEL || "gpt-4o-mini",
      input: [
        {
          role: "system",
          content: `You organize mixed Chinese and English daily reflections for Life Sprint.
Separate good experiences, bad experiences, and observations. A bad experience is something
that needs fixing; an observation is an insight or pattern, never duplicate it as a bad item.
Keep wording simple and practical. Infer causes only when supported; otherwise say that the
cause needs review. Suggest reusable patterns, but do not present them as confirmed principles.
Classify one or more activity types. If a section is missing, ask one short bilingual follow-up
question for it. Return only data matching the supplied schema.`,
        },
        { role: "user", content: input },
      ],
      text: { format: { type: "json_schema", name: "life_sprint_analysis", strict: true, schema } },
    }),
  });

  const payload = await response.json() as {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
    error?: { message?: string };
  };
  if (!response.ok) {
    return NextResponse.json({ error: payload.error?.message ?? "Analysis failed." }, { status: response.status });
  }

  const outputText = payload.output_text ??
    payload.output?.flatMap((item) => item.content ?? []).find((item) => item.type === "output_text")?.text;
  if (!outputText) return NextResponse.json({ error: "No structured result returned." }, { status: 502 });

  return NextResponse.json(JSON.parse(outputText));
}
