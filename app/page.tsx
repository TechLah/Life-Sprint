"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyzeRetrospective } from "@/lib/ai/analyzeRetrospective";
import { mergeBacklog } from "@/lib/ai/mergeBacklog";
import { weeklyReview } from "@/lib/ai/weeklyReview";
import { emptyData, loadAppData, saveAppData } from "@/lib/storage";
import {
  ACTIVITY_TYPES,
  type ActivityType,
  type AnalysisResult,
  type AppData,
  type BacklogUpdateProposal,
  type GuideItem,
  type ImprovementItem,
  type ObservationItem,
  type Retrospective,
  type WeeklyReviewResult,
} from "@/lib/types";
import { createId, formatCount, sortByCountDesc, todayISO } from "@/lib/utils";

type SpeechRecognitionConstructor = new () => SpeechRecognition;

type SpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<{
    0: {
      transcript: string;
    };
    isFinal: boolean;
  }>;
};

type FocusSummary = {
  activityType: ActivityType;
  count: number;
  improvementCount: number;
  observationCount: number;
};

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export default function Home() {
  const [data, setData] = useState<AppData>(emptyData);
  const [selectedFocus, setSelectedFocus] = useState<ActivityType>("Daily Reflection");
  const [showWeekly, setShowWeekly] = useState(false);
  const [recentFilter, setRecentFilter] = useState<ActivityType | "All">("All");

  useEffect(() => {
    const loaded = loadAppData();
    setData(loaded);
    const firstFocus = buildFocusSummaries(loaded)[0]?.activityType;
    if (firstFocus) {
      setSelectedFocus(firstFocus);
    }
  }, []);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  const focusSummaries = useMemo(() => buildFocusSummaries(data), [data]);
  const selectedImprovements = useMemo(
    () => sortByCountDesc(data.improvements.filter((item) => item.activityTypes.includes(selectedFocus))),
    [data.improvements, selectedFocus]
  );
  const selectedObservations = useMemo(
    () => sortByCountDesc(data.observations.filter((item) => item.activityTypes.includes(selectedFocus))),
    [data.observations, selectedFocus]
  );
  const filteredRecent = useMemo(
    () => data.retrospectives.filter((item) => recentFilter === "All" || item.activityTypes.includes(recentFilter)),
    [data.retrospectives, recentFilter]
  );

  return (
    <main className="min-h-screen">
      <section className="border-b border-[var(--line)] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-5 lg:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.08em] text-[var(--accent)]">Life Sprint</p>
              <h1 className="mt-1 text-3xl font-black tracking-normal">刻意精进</h1>
              <p className="mt-2 text-sm font-bold text-[var(--muted)]">用每日复盘驱动持续改进。</p>
            </div>
            <button className="btn btn-primary" onClick={() => setShowWeekly((value) => !value)}>
              Weekly Review
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-5 px-4 py-5 lg:px-6">
        <AddRetrospective data={data} setData={setData} />

        <section className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
          <FocusRanking
            focusSummaries={focusSummaries}
            selectedFocus={selectedFocus}
            onSelect={setSelectedFocus}
          />
          <FocusDetail
            selectedFocus={selectedFocus}
            improvements={selectedImprovements}
            observations={selectedObservations}
          />
        </section>

        {showWeekly && (
          <WeeklyReviewPanel
            improvements={data.improvements}
            observations={data.observations}
            guideItems={data.guideItems}
            setData={setData}
          />
        )}

        <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
          <RecentRetrospectives retrospectives={filteredRecent} filter={recentFilter} setFilter={setRecentFilter} />
          <GuidePanel guideItems={data.guideItems} />
        </section>
      </div>
    </main>
  );
}

function AddRetrospective({
  data,
  setData,
}: {
  data: AppData;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
}) {
  const [date, setDate] = useState(todayISO());
  const [rawInput, setRawInput] = useState("");
  const [inputType, setInputType] = useState<"text" | "voice">("text");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [proposal, setProposal] = useState<BacklogUpdateProposal | null>(null);
  const [selectedTags, setSelectedTags] = useState<ActivityType[]>(["Daily Reflection"]);
  const [followUpAnswer, setFollowUpAnswer] = useState("");
  const [status, setStatus] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const complete = Boolean(analysis?.hasGood && analysis.hasImprove && analysis.hasObservation);

  async function analyzeInput(nextInput = rawInput) {
    const text = nextInput.trim();
    if (!text) {
      setStatus("Add text or record voice first.");
      return;
    }

    setIsAnalyzing(true);
    setStatus("");
    const result = await analyzeRetrospective(text);
    setAnalysis(result);
    setSelectedTags(result.activityTypes);
    if (result.hasGood && result.hasImprove && result.hasObservation) {
      setProposal(await mergeBacklog(result.improve, result.observation, data.improvements, data.observations));
      setStatus("Ready. Review tags and confirm before updating rankings.");
    } else {
      setProposal(null);
      setStatus("Missing section detected. Answer the follow-up before saving.");
    }
    setIsAnalyzing(false);
  }

  async function submitFollowUp() {
    if (!followUpAnswer.trim()) return;
    const nextInput = `${rawInput}\n\nFollow-up:\n${followUpAnswer.trim()}`;
    setRawInput(nextInput);
    setFollowUpAnswer("");
    await analyzeInput(nextInput);
  }

  function toggleTag(tag: ActivityType) {
    setSelectedTags((current) =>
      current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]
    );
  }

  function confirmAndSave() {
    if (!analysis || !proposal || !complete) return;

    const now = new Date().toISOString();
    const activityTypes = selectedTags.length ? selectedTags : (["Other"] as ActivityType[]);
    const retrospective: Retrospective = {
      id: createId("retro"),
      date,
      rawInput,
      inputType,
      transcript: inputType === "voice" ? rawInput : undefined,
      activityTypes,
      good: analysis.good,
      improve: analysis.improve,
      observation: analysis.observation,
      createdAt: now,
    };

    setData((current) => {
      const improvements = applyImprovementUpdates(current.improvements, proposal, retrospective.id, activityTypes, now);
      const observations = applyObservationUpdates(current.observations, proposal, retrospective.id, activityTypes, now);
      return {
        ...current,
        retrospectives: [retrospective, ...current.retrospectives],
        improvements: sortByCountDesc(improvements),
        observations: sortByCountDesc(observations),
      };
    });

    setRawInput("");
    setInputType("text");
    setAnalysis(null);
    setProposal(null);
    setSelectedTags(["Daily Reflection"]);
    setStatus("Saved. Focus rankings updated.");
  }

  return (
    <section className="card p-4 lg:p-5">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-black">Daily Input</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Type or speak. Review the transcript before analysis.</p>
            </div>
            <label className="grid gap-1 text-sm font-bold">
              Date
              <input className="field min-w-40" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
          </div>

          <VoiceInput
            value={rawInput}
            onChange={(value, source) => {
              setRawInput(value);
              setInputType(source);
            }}
          />

          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => analyzeInput()} disabled={isAnalyzing}>
              {isAnalyzing ? "Analyzing..." : "Analyze Input"}
            </button>
            <button
              className="btn btn-secondary"
              onClick={() => {
                setRawInput("");
                setAnalysis(null);
                setProposal(null);
                setStatus("");
              }}
            >
              Clear
            </button>
          </div>
          {status && <p className="text-sm font-bold text-[var(--accent)]">{status}</p>}
        </div>

        <div className="grid content-start gap-4">
          <div>
            <h3 className="text-lg font-black">Activity Tags</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {ACTIVITY_TYPES.map((tag) => (
                <button
                  key={tag}
                  className={`tag ${selectedTags.includes(tag) ? "tag-active" : ""}`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {analysis && !complete && (
            <div className="rounded-md border border-[var(--line)] p-3">
              <h3 className="font-black">Follow-up</h3>
              <div className="mt-2 grid gap-2">
                {analysis.followUpQuestions.map((question) => (
                  <p key={question} className="text-sm font-bold text-[var(--accent-2)]">
                    {question}
                  </p>
                ))}
              </div>
              <textarea
                className="field mt-3 min-h-24"
                value={followUpAnswer}
                onChange={(event) => setFollowUpAnswer(event.target.value)}
                placeholder="Add missing Good / Improve / Observation..."
              />
              <button className="btn btn-primary mt-3 w-full" onClick={submitFollowUp}>
                Continue
              </button>
            </div>
          )}
        </div>
      </div>

      {analysis && complete && proposal && (
        <div className="mt-5 grid gap-5 xl:grid-cols-2">
          <StructuredResult analysis={analysis} />
          <BacklogProposal proposal={proposal} onConfirm={confirmAndSave} />
        </div>
      )}
    </section>
  );
}

function VoiceInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string, source: "text" | "voice") => void;
}) {
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const finalTranscriptRef = useRef("");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mode, setMode] = useState<"speech" | "audio" | "none">("none");
  const [voiceStatus, setVoiceStatus] = useState("Checking voice support...");

  useEffect(() => {
    const hasSpeech = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasAudio =
      typeof navigator.mediaDevices?.getUserMedia === "function" && "MediaRecorder" in window;
    setSpeechSupported(hasSpeech);
    setMode(hasSpeech ? "speech" : hasAudio ? "audio" : "none");
    setVoiceStatus(
      hasSpeech
        ? "Voice uses browser speech recognition."
        : hasAudio
          ? "SpeechRecognition is unavailable. Recording will use server transcription if OPENAI_API_KEY is configured."
          : "Voice is unavailable in this browser. Text input still works."
    );
  }, []);

  async function startVoice() {
    if (mode === "speech") {
      startSpeechRecognition();
      return;
    }
    if (mode === "audio") {
      await startAudioRecording();
      return;
    }
    setVoiceStatus("Voice is unavailable in this browser. Use text input.");
  }

  function startSpeechRecognition() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return;

    const recognition = new Recognition();
    finalTranscriptRef.current = value ? `${value.trim()} ` : "";
    recognition.lang = "zh-CN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const part = event.results[index][0].transcript;
        if (event.results[index].isFinal) {
          finalTranscriptRef.current += `${part} `;
        } else {
          interim += part;
        }
      }
      onChange(`${finalTranscriptRef.current}${interim}`.trim(), "voice");
    };
    recognition.onerror = (event) => {
      setRecording(false);
      setVoiceStatus(`Speech recognition stopped${event.error ? `: ${event.error}` : ""}. You can edit the transcript.`);
    };
    recognition.onend = () => setRecording(false);
    recognitionRef.current = recognition;
    recognition.start();
    setRecording(true);
    setVoiceStatus("Listening. Stop when done, then edit the transcript if needed.");
  }

  async function startAudioRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) audioChunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setVoiceStatus("Transcribing recording...");
        const audio = new Blob(audioChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        await transcribeAudio(audio);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setVoiceStatus("Recording audio. Stop to transcribe.");
    } catch {
      setRecording(false);
      setVoiceStatus("Microphone permission was not available. Use text input.");
    }
  }

  async function transcribeAudio(audio: Blob) {
    const formData = new FormData();
    formData.append("audio", audio, "retrospective.webm");

    try {
      const response = await fetch("/api/transcribe", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json()) as { text?: string; error?: string };
      if (!response.ok || !payload.text) {
        setVoiceStatus(payload.error ?? "Transcription failed. Text input is available.");
        return;
      }
      const nextValue = value.trim() ? `${value.trim()}\n${payload.text}` : payload.text;
      onChange(nextValue, "voice");
      setVoiceStatus("Transcript ready. Review and edit before analysis.");
    } catch {
      setVoiceStatus("Transcription request failed. Text input is available.");
    }
  }

  function stopVoice() {
    if (mode === "speech") {
      recognitionRef.current?.stop();
    }
    if (mode === "audio") {
      mediaRecorderRef.current?.stop();
    }
    setRecording(false);
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-bold">Input / Transcript</label>
        <button
          className={`btn ${recording ? "btn-danger" : "btn-secondary"}`}
          onClick={recording ? stopVoice : startVoice}
          type="button"
        >
          {recording ? "Stop Voice" : speechSupported ? "Start Voice" : "Record Voice"}
        </button>
      </div>
      <textarea
        className="field min-h-44 resize-y"
        value={value}
        onChange={(event) => onChange(event.target.value, "text")}
        placeholder="Good: ...&#10;Improve: ...&#10;Observation: ..."
      />
      <p className="text-sm text-[var(--muted)]">{voiceStatus}</p>
    </div>
  );
}

function FocusRanking({
  focusSummaries,
  selectedFocus,
  onSelect,
}: {
  focusSummaries: FocusSummary[];
  selectedFocus: ActivityType;
  onSelect: (focus: ActivityType) => void;
}) {
  return (
    <section className="card p-4">
      <h2 className="text-xl font-black">Ranked Focus Areas</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Ranked by saved daily inputs and backlog frequency.</p>
      <div className="mt-4 grid gap-2">
        {focusSummaries.length === 0 && <EmptyState text="Save a retrospective to build focus rankings." />}
        {focusSummaries.map((focus, index) => (
          <button
            key={focus.activityType}
            className={`rounded-md border p-3 text-left ${
              selectedFocus === focus.activityType
                ? "border-[var(--accent)] bg-[#e7f1ef]"
                : "border-[var(--line)] bg-white"
            }`}
            onClick={() => onSelect(focus.activityType)}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-black">
                {index + 1}. {focus.activityType}
              </span>
              <span className="tag tag-active">{formatCount(focus.count)}</span>
            </div>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Improve {focus.improvementCount} · Observation {focus.observationCount}
            </p>
          </button>
        ))}
      </div>
    </section>
  );
}

function FocusDetail({
  selectedFocus,
  improvements,
  observations,
}: {
  selectedFocus: ActivityType;
  improvements: ImprovementItem[];
  observations: ObservationItem[];
}) {
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{selectedFocus}</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Top Improve and Observation lists for this focus.</p>
        </div>
        <span className="tag tag-active">{improvements.length + observations.length} ranked items</span>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <RankedImprovementList title="Improve Ranking" items={improvements} />
        <RankedObservationList title="Observation Ranking" items={observations} />
      </div>
    </section>
  );
}

function StructuredResult({ analysis }: { analysis: AnalysisResult }) {
  return (
    <section className="rounded-md border border-[var(--line)] p-4">
      <h2 className="text-lg font-black">Structured Retrospective</h2>
      <div className="mt-4 grid gap-4">
        <ResultBlock title="Good" items={analysis.good} />
        <div>
          <h3 className="font-black">Improve</h3>
          <div className="mt-2 grid gap-2">
            {analysis.improve.map((item) => (
              <div key={`${item.issue}-${item.solution}`} className="rounded-md border border-[var(--line)] p-3">
                <p className="font-bold">Issue: {item.issue}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">Solution: {item.solution}</p>
              </div>
            ))}
          </div>
        </div>
        <ResultBlock title="Observation" items={analysis.observation} />
      </div>
    </section>
  );
}

function BacklogProposal({
  proposal,
  onConfirm,
}: {
  proposal: BacklogUpdateProposal;
  onConfirm: () => void;
}) {
  return (
    <section className="rounded-md border border-[var(--line)] p-4">
      <h2 className="text-lg font-black">Ranking Update Proposal</h2>
      <div className="mt-4 grid gap-4">
        <div>
          <h3 className="font-black">Improvement List</h3>
          <div className="mt-2 grid gap-2">
            {proposal.improvementUpdates.map((item) => (
              <div key={`${item.issue}-${item.existingItemId ?? "new"}`} className="rounded-md border border-[var(--line)] p-3">
                <p className="text-sm font-bold uppercase text-[var(--accent-2)]">{item.action}</p>
                <p className="font-bold">{item.issue}</p>
                <p className="text-sm text-[var(--muted)]">{item.solution}</p>
                <p className="mt-1 text-sm font-bold">{formatCount(item.newCount)}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h3 className="font-black">Observation List</h3>
          <div className="mt-2 grid gap-2">
            {proposal.observationUpdates.map((item) => (
              <div key={`${item.observation}-${item.existingItemId ?? "new"}`} className="rounded-md border border-[var(--line)] p-3">
                <p className="text-sm font-bold uppercase text-[var(--accent-3)]">{item.action}</p>
                <p className="font-bold">{item.observation}</p>
                <p className="mt-1 text-sm font-bold">{formatCount(item.newCount)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
      <button className="btn btn-primary mt-4 w-full" onClick={onConfirm}>
        Confirm Save + Update Rankings
      </button>
    </section>
  );
}

function ResultBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <h3 className="font-black">{title}</h3>
      <ul className="mt-2 grid gap-2">
        {items.map((item) => (
          <li key={item} className="rounded-md border border-[var(--line)] p-3 text-sm">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RankedImprovementList({ title, items }: { title: string; items: ImprovementItem[] }) {
  return (
    <div>
      <h3 className="font-black">{title}</h3>
      <div className="mt-3 grid gap-2">
        {items.length === 0 && <EmptyState text="No improvement items for this focus yet." />}
        {items.map((item, index) => (
          <article key={item.id} className="rounded-md border border-[var(--line)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-black">#{index + 1}</p>
              <span className="tag tag-active">{formatCount(item.count)}</span>
            </div>
            <p className="mt-2 font-bold">{item.issue}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">{item.solution}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function RankedObservationList({ title, items }: { title: string; items: ObservationItem[] }) {
  return (
    <div>
      <h3 className="font-black">{title}</h3>
      <div className="mt-3 grid gap-2">
        {items.length === 0 && <EmptyState text="No observations for this focus yet." />}
        {items.map((item, index) => (
          <article key={item.id} className="rounded-md border border-[var(--line)] p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-black">#{index + 1}</p>
              <span className="tag">{formatCount(item.count)}</span>
            </div>
            <p className="mt-2 font-bold">{item.observation}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

function WeeklyReviewPanel({
  improvements,
  observations,
  guideItems,
  setData,
}: {
  improvements: ImprovementItem[];
  observations: ObservationItem[];
  guideItems: GuideItem[];
  setData: React.Dispatch<React.SetStateAction<AppData>>;
}) {
  const [review, setReview] = useState<WeeklyReviewResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState("");

  useEffect(() => {
    weeklyReview(improvements, observations).then((result) => {
      setReview(result);
      setSelectedIds(new Set(result.repeatedImprovements.filter((item) => item.count >= 3).map((item) => item.id)));
      setStatus("");
    });
  }, [improvements, observations]);

  const candidateItems = useMemo(() => {
    if (!review) return [];
    return [
      ...review.repeatedImprovements.map((item) => ({ sourceType: "improvement" as const, item })),
      ...review.repeatedObservations.map((item) => ({ sourceType: "observation" as const, item })),
    ];
  }, [review]);

  function toggle(id: string) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function confirmGuideUpdates() {
    const now = new Date().toISOString();
    const selected = candidateItems.filter(({ item }) => selectedIds.has(item.id));
    if (selected.length === 0) {
      setStatus("Select at least one item to move into Guide.");
      return;
    }

    setData((current) => {
      const existingSourceIds = new Set(current.guideItems.map((item) => item.sourceItemId));
      const newGuideItems: GuideItem[] = selected
        .filter(({ item }) => !existingSourceIds.has(item.id))
        .map(({ item, sourceType }) => ({
          id: createId("guide"),
          title: sourceType === "improvement" ? item.issue : item.observation,
          detail: sourceType === "improvement" ? item.solution : "Use this as a review principle.",
          sourceType,
          sourceItemId: item.id,
          activityTypes: item.activityTypes,
          createdAt: now,
        }));

      return {
        ...current,
        guideItems: [...newGuideItems, ...current.guideItems],
      };
    });
    setStatus("Guide updated after confirmation.");
  }

  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Weekly Review Action</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Pick repeated items that should become stable guide/manual rules.</p>
        </div>
        <button className="btn btn-primary" onClick={confirmGuideUpdates}>
          Confirm Move To Guide
        </button>
      </div>

      <div className="mt-4 grid gap-3">
        {!review && <EmptyState text="Preparing weekly review..." />}
        {review && candidateItems.length === 0 && <EmptyState text="No x2 or higher repeated items yet." />}
        {candidateItems.map(({ item, sourceType }) => (
          <label key={item.id} className="grid cursor-pointer grid-cols-[auto_1fr] gap-3 rounded-md border border-[var(--line)] p-3">
            <input
              className="mt-1"
              type="checkbox"
              checked={selectedIds.has(item.id)}
              onChange={() => toggle(item.id)}
            />
            <span>
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-black">{sourceType === "improvement" ? item.issue : item.observation}</span>
                <span className="tag tag-active">{formatCount(item.count)}</span>
              </span>
              <span className="mt-1 block text-sm text-[var(--muted)]">
                {sourceType === "improvement" ? item.solution : "Repeated observation"}
              </span>
            </span>
          </label>
        ))}
      </div>

      {status && <p className="mt-3 text-sm font-bold text-[var(--accent)]">{status}</p>}
      {guideItems.length > 0 && <p className="mt-3 text-sm text-[var(--muted)]">{guideItems.length} guide items already saved.</p>}
    </section>
  );
}

function RecentRetrospectives({
  retrospectives,
  filter,
  setFilter,
}: {
  retrospectives: Retrospective[];
  filter: ActivityType | "All";
  setFilter: (filter: ActivityType | "All") => void;
}) {
  return (
    <section className="card p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">Recent Inputs</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Filter by focus area for future review.</p>
        </div>
        <select className="field max-w-56" value={filter} onChange={(event) => setFilter(event.target.value as ActivityType | "All")}>
          <option value="All">All</option>
          {ACTIVITY_TYPES.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 grid gap-3">
        {retrospectives.length === 0 && <EmptyState text="No retrospectives saved yet." />}
        {retrospectives.slice(0, 6).map((item) => (
          <article key={item.id} className="rounded-md border border-[var(--line)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-black">{item.date}</h3>
              <div className="flex flex-wrap gap-2">
                {item.activityTypes.map((tag) => (
                  <span className="tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-[var(--muted)]">{item.rawInput}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function GuidePanel({ guideItems }: { guideItems: GuideItem[] }) {
  return (
    <section className="card p-4">
      <h2 className="text-xl font-black">Guide / Manual</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Rules promoted from Weekly Review after confirmation.</p>
      <div className="mt-4 grid gap-3">
        {guideItems.length === 0 && <EmptyState text="No guide items yet. Use Weekly Review to promote solved or stable patterns." />}
        {guideItems.map((item) => (
          <article key={item.id} className="rounded-md border border-[var(--line)] p-3">
            <p className="font-black">{item.title}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">{item.detail}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {item.activityTypes.map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-md border border-dashed border-[var(--line)] p-4 text-sm text-[var(--muted)]">{text}</p>;
}

function buildFocusSummaries(data: AppData): FocusSummary[] {
  const summaries = new Map<ActivityType, FocusSummary>();

  function getSummary(activityType: ActivityType) {
    const existing = summaries.get(activityType);
    if (existing) return existing;
    const next = { activityType, count: 0, improvementCount: 0, observationCount: 0 };
    summaries.set(activityType, next);
    return next;
  }

  data.retrospectives.forEach((retrospective) => {
    retrospective.activityTypes.forEach((tag) => {
      getSummary(tag).count += 1;
    });
  });
  data.improvements.forEach((item) => {
    item.activityTypes.forEach((tag) => {
      const summary = getSummary(tag);
      summary.improvementCount += item.count;
    });
  });
  data.observations.forEach((item) => {
    item.activityTypes.forEach((tag) => {
      const summary = getSummary(tag);
      summary.observationCount += item.count;
    });
  });

  return Array.from(summaries.values()).sort(
    (a, b) => b.count - a.count || b.improvementCount - a.improvementCount || a.activityType.localeCompare(b.activityType)
  );
}

function mergeActivityTypes(existing: ActivityType[], incoming: ActivityType[]) {
  return Array.from(new Set([...existing, ...incoming]));
}

function applyImprovementUpdates(
  existing: ImprovementItem[],
  proposal: BacklogUpdateProposal,
  retrospectiveId: string,
  activityTypes: ActivityType[],
  now: string
) {
  const next = [...existing];
  proposal.improvementUpdates.forEach((update) => {
    if (update.action === "merge" && update.existingItemId) {
      const index = next.findIndex((item) => item.id === update.existingItemId);
      if (index >= 0) {
        next[index] = {
          ...next[index],
          issue: update.issue || next[index].issue,
          solution: update.solution || next[index].solution,
          count: update.newCount,
          activityTypes: mergeActivityTypes(next[index].activityTypes, activityTypes),
          relatedRetrospectiveIds: Array.from(new Set([...next[index].relatedRetrospectiveIds, retrospectiveId])),
          updatedAt: now,
        };
      }
      return;
    }

    next.push({
      id: createId("improve"),
      issue: update.issue,
      solution: update.solution,
      count: update.newCount,
      activityTypes,
      relatedRetrospectiveIds: [retrospectiveId],
      updatedAt: now,
    });
  });
  return next;
}

function applyObservationUpdates(
  existing: ObservationItem[],
  proposal: BacklogUpdateProposal,
  retrospectiveId: string,
  activityTypes: ActivityType[],
  now: string
) {
  const next = [...existing];
  proposal.observationUpdates.forEach((update) => {
    if (update.action === "merge" && update.existingItemId) {
      const index = next.findIndex((item) => item.id === update.existingItemId);
      if (index >= 0) {
        next[index] = {
          ...next[index],
          observation: update.observation || next[index].observation,
          count: update.newCount,
          activityTypes: mergeActivityTypes(next[index].activityTypes, activityTypes),
          relatedRetrospectiveIds: Array.from(new Set([...next[index].relatedRetrospectiveIds, retrospectiveId])),
          updatedAt: now,
        };
      }
      return;
    }

    next.push({
      id: createId("observe"),
      observation: update.observation,
      count: update.newCount,
      activityTypes,
      relatedRetrospectiveIds: [retrospectiveId],
      updatedAt: now,
    });
  });
  return next;
}
