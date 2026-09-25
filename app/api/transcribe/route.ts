import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is not configured. Browser speech recognition or text input is available." },
      { status: 501 }
    );
  }

  const incoming = await request.formData();
  const audio = incoming.get("audio");
  if (!(audio instanceof File)) {
    return NextResponse.json({ error: "Missing audio file." }, { status: 400 });
  }

  const formData = new FormData();
  formData.append("file", audio, audio.name || "retrospective.webm");
  formData.append("model", process.env.OPENAI_TRANSCRIBE_MODEL || "gpt-4o-mini-transcribe");
  formData.append(
    "prompt",
    "This is a Life Sprint daily reflection. Preserve mixed Chinese and English, punctuation, names, and action items."
  );

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  const payload = (await response.json()) as { text?: string; error?: { message?: string } };
  if (!response.ok) {
    return NextResponse.json(
      { error: payload.error?.message ?? "OpenAI transcription failed." },
      { status: response.status }
    );
  }

  return NextResponse.json({ text: payload.text ?? "" });
}
