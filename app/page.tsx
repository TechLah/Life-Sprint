"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen, Check, ChevronRight, CircleStop, History, Lightbulb, ListFilter,
  Mic, RotateCcw, Sparkles, Target, Trash2, TrendingUp,
} from "lucide-react";
import { analyzeRetrospective } from "@/lib/ai/analyzeRetrospective";
import { emptyData, loadAppData, saveAppData } from "@/lib/storage";
import {
  ACTIVITY_TYPES,
  type ActivityType,
  type AnalysisResult,
  type AppData,
  type PatternItem,
  type PatternSuggestion,
  type PrincipleItem,
  type Retrospective,
} from "@/lib/types";
import { createId, normalizeForMatch, todayISO } from "@/lib/utils";

type Tab = "today" | "patterns" | "principles" | "history";

const tabs: Array<{ id: Tab; label: string; icon: typeof Sparkles }> = [
  { id: "today", label: "Today", icon: Sparkles },
  { id: "patterns", label: "Patterns", icon: TrendingUp },
  { id: "principles", label: "Principles", icon: BookOpen },
  { id: "history", label: "History", icon: History },
];

const typeLabels = {
  keep: "Keep",
  avoid: "Avoid",
  improve: "Improve",
  recovery: "Recovery",
  decision: "Decision",
} as const;

export default function Home() {
  const [data, setData] = useState<AppData>(emptyData);
  const [tab, setTab] = useState<Tab>("today");
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setData(loadAppData());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveAppData(data);
  }, [data, hydrated]);

  const activePrinciples = data.principles.filter((item) => item.status === "active").length;
  const repeatingPatterns = data.patterns.filter((item) => item.count >= 2).length;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand-row">
            <span className="brand-mark">LS</span>
            <div>
              <p className="brand-name">Life Sprint</p>
              <p className="brand-cn">刻意精进</p>
            </div>
          </div>
        </div>
        <button className="button secondary desktop-only" onClick={() => setTab("principles")}>
          <BookOpen size={17} />
          Weekly review
        </button>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <nav aria-label="Main navigation">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} className={tab === id ? "nav-item active" : "nav-item"} onClick={() => setTab(id)}>
                <Icon size={19} />
                <span>{label}</span>
                {id === "patterns" && repeatingPatterns > 0 ? <b>{repeatingPatterns}</b> : null}
                {id === "principles" && activePrinciples > 0 ? <b>{activePrinciples}</b> : null}
              </button>
            ))}
          </nav>
          <div className="sidebar-note">
            <p>Today</p>
            <strong>{data.retrospectives.length} reflections</strong>
            <span>{data.patterns.length} patterns · {activePrinciples} principles</span>
          </div>
        </aside>

        <div className="content">
          {tab === "today" ? <TodayView data={data} setData={setData} onReview={() => setTab("principles")} /> : null}
          {tab === "patterns" ? <PatternsView patterns={data.patterns} /> : null}
          {tab === "principles" ? <PrinciplesView data={data} setData={setData} /> : null}
          {tab === "history" ? <HistoryView retrospectives={data.retrospectives} /> : null}
        </div>
      </div>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </main>
  );
}

function TodayView({
  data,
  setData,
  onReview,
}: {
  data: AppData;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
  onReview: () => void;
}) {
  const focus = [...data.patterns].sort((a, b) => b.count - a.count).slice(0, 3);
  return (
    <div className="page-stack">
      <section className="page-heading">
        <div>
          <p className="eyebrow">Daily loop</p>
          <h1>What happened today?</h1>
          <p>记录真实经历。AI 帮你整理，但所有模式和原则都由你确认。</p>
        </div>
      </section>

      <ReflectionComposer data={data} setData={setData} />

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Today focus</p>
            <h2>Start with what repeats</h2>
          </div>
          {data.patterns.some((item) => item.count >= 2) ? (
            <button className="button secondary" onClick={onReview}>
              Review patterns <ChevronRight size={17} />
            </button>
          ) : null}
        </div>
        {focus.length ? (
          <div className="focus-list">
            {focus.map((item, index) => (
              <article className="focus-row" key={item.id}>
                <span className="rank">{String(index + 1).padStart(2, "0")}</span>
                <div>
                  <div className="inline-title">
                    <span className={`type-dot ${item.type}`} />
                    <h3>{item.title}</h3>
                  </div>
                  <p>{item.guidance}</p>
                </div>
                <span className="count">×{item.count}</span>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState icon={Target} title="Your focus will appear here" text="Save a reflection to start finding repeated patterns." />
        )}
      </section>
    </div>
  );
}

function ReflectionComposer({
  data,
  setData,
}: {
  data: AppData;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
}) {
  const [date, setDate] = useState(todayISO());
  const [input, setInput] = useState("");
  const [inputType, setInputType] = useState<"text" | "voice">("text");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [tags, setTags] = useState<ActivityType[]>(["Daily Reflection"]);
  const [followUp, setFollowUp] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const complete = Boolean(analysis?.hasGood && analysis.hasBad && analysis.hasObservation);

  async function runAnalysis(nextInput = input) {
    if (!nextInput.trim()) {
      setMessage("先写一点，或者按麦克风说出来。");
      return;
    }
    setBusy(true);
    setMessage("");
    const result = await analyzeRetrospective(nextInput.trim());
    setAnalysis(result);
    setTags(result.activityTypes.length ? result.activityTypes : ["Daily Reflection"]);
    setMessage(result.analysisMode === "ai" ? "AI analysis ready. Review before saving." : "Local preview ready. Add OPENAI_API_KEY for full AI analysis.");
    setBusy(false);
  }

  async function answerFollowUp() {
    if (!followUp.trim()) return;
    const next = `${input.trim()}\n\nFollow-up:\n${followUp.trim()}`;
    setInput(next);
    setFollowUp("");
    await runAnalysis(next);
  }

  function toggleTag(tag: ActivityType) {
    setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]);
  }

  function confirmSave() {
    if (!analysis || !complete) return;
    const now = new Date().toISOString();
    const id = createId("retro");
    const activityTypes: ActivityType[] = tags.length ? tags : ["Other"];
    const retrospective: Retrospective = {
      id,
      date,
      rawInput: input,
      inputType,
      transcript: inputType === "voice" ? input : undefined,
      activityTypes,
      goodExperiences: analysis.goodExperiences,
      badExperiences: analysis.badExperiences,
      observations: analysis.observations,
      lessons: analysis.lessons,
      createdAt: now,
    };
    setData((current) => ({
      ...current,
      retrospectives: [retrospective, ...current.retrospectives],
      patterns: mergePatterns(current.patterns, analysis.patternSuggestions, id, activityTypes, now),
    }));
    setInput("");
    setInputType("text");
    setAnalysis(null);
    setTags(["Daily Reflection"]);
    setMessage("Saved. Rankings updated after your confirmation.");
  }

  return (
    <section className="composer">
      <div className="composer-top">
        <label>
          <span>Date</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <span className="privacy-note">Stored on this device</span>
      </div>
      <textarea
        className="reflection-input"
        value={input}
        onChange={(event) => {
          setInput(event.target.value);
          setInputType("text");
        }}
        placeholder={"说说今天发生了什么：哪里做得好，哪里不顺，你发现了什么？\nTell me what worked, what did not, and what you noticed."}
      />
      <div className="composer-actions">
        <VoiceRecorder
          onTranscript={(text) => {
            setInput((current) => current ? `${current.trim()}\n${text}` : text);
            setInputType("voice");
          }}
        />
        <button className="button primary" disabled={busy || !input.trim()} onClick={() => runAnalysis()}>
          <Sparkles size={18} />
          {busy ? "Analyzing…" : "Organize my reflection"}
        </button>
      </div>
      {message ? <p className="status-line">{message}</p> : null}

      {analysis ? (
        <div className="analysis">
          <div className="analysis-header">
            <div>
              <p className="eyebrow">Review before saving</p>
              <h2>Your experience, organized</h2>
            </div>
            <span className={analysis.analysisMode === "ai" ? "mode ai" : "mode local"}>
              {analysis.analysisMode === "ai" ? "OpenAI" : "Local preview"}
            </span>
          </div>

          <div className="result-grid">
            <ResultColumn title="Good" tone="good">
              {analysis.goodExperiences.map((item) => (
                <ResultItem key={item.summary} title={item.summary} detail={item.repeatAction} />
              ))}
            </ResultColumn>
            <ResultColumn title="Needs work" tone="bad">
              {analysis.badExperiences.map((item) => (
                <ResultItem key={item.summary} title={item.summary} detail={item.improveAction} meta={item.cause} />
              ))}
            </ResultColumn>
            <ResultColumn title="Observation" tone="observe">
              {analysis.observations.map((item) => <ResultItem key={item} title={item} />)}
            </ResultColumn>
          </div>

          {!complete ? (
            <div className="follow-up">
              <div>
                <p className="eyebrow">One more thing</p>
                {analysis.followUpQuestions.map((question) => <h3 key={question}>{question}</h3>)}
              </div>
              <textarea value={followUp} onChange={(event) => setFollowUp(event.target.value)} placeholder="补充你的回答…" />
              <button className="button primary" onClick={answerFollowUp} disabled={!followUp.trim()}>Continue</button>
            </div>
          ) : (
            <>
              <TagEditor selected={tags} onToggle={toggleTag} />
              <div className="proposal">
                <div>
                  <p className="eyebrow">Pattern proposal</p>
                  <h3>These rankings will change</h3>
                </div>
                <div className="proposal-list">
                  {analysis.patternSuggestions.map((item) => {
                    const existing = findPattern(data.patterns, item.title);
                    return (
                      <div key={item.title}>
                        <span className={`type-pill ${item.type}`}>{typeLabels[item.type]}</span>
                        <p>{item.title}</p>
                        <strong>{existing ? `×${existing.count + 1}` : "New"}</strong>
                      </div>
                    );
                  })}
                </div>
                <button className="button primary confirm" onClick={confirmSave}>
                  <Check size={18} /> Confirm and save
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

function VoiceRecorder({ onTranscript }: { onTranscript: (text: string) => void }) {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [status, setStatus] = useState("");

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setStatus("This browser cannot record audio. You can still type.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setTranscribing(true);
        setStatus("Transcribing with OpenAI…");
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const form = new FormData();
        form.append("audio", blob, "life-sprint.webm");
        try {
          const response = await fetch("/api/transcribe", { method: "POST", body: form });
          const payload = await response.json() as { text?: string; error?: string };
          if (!response.ok) throw new Error(payload.error || "Transcription failed.");
          onTranscript(payload.text?.trim() || "");
          setStatus("Transcript ready. Edit it before analysis.");
        } catch (error) {
          setStatus(error instanceof Error ? error.message : "Transcription failed.");
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setStatus("Recording…");
    } catch {
      setStatus("Microphone permission is needed for voice input.");
    }
  }

  function stop() {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  }

  return (
    <div className="voice-control">
      <button
        className={recording ? "button record recording" : "button record"}
        onClick={recording ? stop : start}
        disabled={transcribing}
        aria-label={recording ? "Stop recording" : "Record voice"}
        title={recording ? "Stop recording" : "Record voice"}
      >
        {recording ? <CircleStop size={19} /> : <Mic size={19} />}
        {transcribing ? "Transcribing…" : recording ? "Stop" : "Record voice"}
      </button>
      {status ? <span>{status}</span> : null}
    </div>
  );
}

function ResultColumn({ title, tone, children }: { title: string; tone: string; children: React.ReactNode }) {
  return (
    <section className={`result-column ${tone}`}>
      <h3>{title}</h3>
      <div>{children}</div>
    </section>
  );
}

function ResultItem({ title, detail, meta }: { title: string; detail?: string; meta?: string }) {
  return (
    <article className="result-item">
      <p>{title}</p>
      {meta ? <small>Cause: {meta}</small> : null}
      {detail ? <span>{detail}</span> : null}
    </article>
  );
}

function TagEditor({ selected, onToggle }: { selected: ActivityType[]; onToggle: (tag: ActivityType) => void }) {
  return (
    <div className="tag-editor">
      <div>
        <p className="eyebrow">Focus areas</p>
        <h3>Edit the suggested tags</h3>
      </div>
      <div className="tag-list">
        {ACTIVITY_TYPES.map((tag) => (
          <button key={tag} className={selected.includes(tag) ? "tag selected" : "tag"} onClick={() => onToggle(tag)}>
            {selected.includes(tag) ? <Check size={14} /> : null}{tag}
          </button>
        ))}
      </div>
    </div>
  );
}

function PatternsView({ patterns }: { patterns: PatternItem[] }) {
  const [filter, setFilter] = useState<ActivityType | "All">("All");
  const filtered = [...patterns]
    .filter((item) => filter === "All" || item.activityTypes.includes(filter))
    .sort((a, b) => b.count - a.count || b.updatedAt.localeCompare(a.updatedAt));
  const available = ACTIVITY_TYPES.filter((type) => patterns.some((item) => item.activityTypes.includes(type)));

  return (
    <div className="page-stack">
      <section className="page-heading split">
        <div>
          <p className="eyebrow">Evidence over time</p>
          <h1>Patterns</h1>
          <p>每天的输入会累积在这里。出现次数越多，排名越靠前。</p>
        </div>
        <label className="select-control">
          <ListFilter size={17} />
          <select value={filter} onChange={(event) => setFilter(event.target.value as ActivityType | "All")}>
            <option value="All">All focus areas</option>
            {available.map((type) => <option key={type}>{type}</option>)}
          </select>
        </label>
      </section>
      {filtered.length ? (
        <section className="ranking-table">
          <div className="ranking-head"><span>Rank</span><span>Pattern</span><span>Type</span><span>Frequency</span></div>
          {filtered.map((item, index) => (
            <article key={item.id} className="ranking-row">
              <span className="rank">{String(index + 1).padStart(2, "0")}</span>
              <div><h3>{item.title}</h3><p>{item.guidance}</p><small>{item.activityTypes.join(" · ")}</small></div>
              <span className={`type-pill ${item.type}`}>{typeLabels[item.type]}</span>
              <strong>×{item.count}</strong>
            </article>
          ))}
        </section>
      ) : (
        <EmptyState icon={TrendingUp} title="No patterns yet" text="Your confirmed daily reflections will build this ranking." />
      )}
    </div>
  );
}

function PrinciplesView({
  data,
  setData,
}: {
  data: AppData;
  setData: React.Dispatch<React.SetStateAction<AppData>>;
}) {
  const active = data.principles.filter((item) => item.status === "active");
  const principlePatternIds = new Set(data.principles.map((item) => item.sourcePatternId).filter(Boolean));
  const candidates = data.patterns
    .filter((item) => item.count >= 2 && !principlePatternIds.has(item.id))
    .sort((a, b) => b.count - a.count);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState("");

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function confirmPrinciples() {
    const picked = candidates.filter((item) => selected.has(item.id));
    if (!picked.length) {
      setMessage("Select at least one repeated pattern first.");
      return;
    }
    const now = new Date().toISOString();
    const additions: PrincipleItem[] = picked.map((item) => ({
      id: createId("principle"), title: item.title, guidance: item.guidance, type: item.type,
      activityTypes: item.activityTypes, evidenceRetrospectiveIds: item.relatedRetrospectiveIds,
      sourcePatternId: item.id, status: "active", createdAt: now, lastValidatedAt: now,
    }));
    setData((current) => ({ ...current, principles: [...additions, ...current.principles] }));
    setSelected(new Set());
    setMessage("Confirmed. These patterns are now part of your personal guide.");
  }

  function retire(id: string) {
    setData((current) => ({
      ...current,
      principles: current.principles.map((item) =>
        item.id === id ? { ...item, status: "retired" as const } : item
      ),
    }));
  }

  return (
    <div className="page-stack">
      <section className="page-heading">
        <p className="eyebrow">Weekly review</p>
        <h1>Turn experience into principles</h1>
        <p>AI 可以提出候选项，但只有你确认后，才会进入个人经验与原则。</p>
      </section>

      <section className="review-band">
        <div className="section-heading">
          <div><p className="eyebrow">Candidates</p><h2>Repeated patterns ready to review</h2></div>
          <button className="button primary" onClick={confirmPrinciples} disabled={!selected.size}>
            <Check size={17} /> Add to my guide
          </button>
        </div>
        {candidates.length ? (
          <div className="candidate-list">
            {candidates.map((item) => (
              <label key={item.id} className={selected.has(item.id) ? "candidate selected" : "candidate"}>
                <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
                <div><span className={`type-pill ${item.type}`}>{typeLabels[item.type]}</span><h3>{item.title}</h3><p>{item.guidance}</p></div>
                <strong>×{item.count}</strong>
              </label>
            ))}
          </div>
        ) : (
          <EmptyState icon={RotateCcw} title="Nothing to review yet" text="A pattern becomes reviewable after it appears at least twice." />
        )}
        {message ? <p className="status-line">{message}</p> : null}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><p className="eyebrow">Personal guide</p><h2>Active principles</h2></div>
          <span className="stat">{active.length} active</span>
        </div>
        {active.length ? (
          <div className="principle-list">
            {active.map((item) => (
              <article key={item.id} className="principle-row">
                <span className={`principle-icon ${item.type}`}><Lightbulb size={18} /></span>
                <div><span className={`type-pill ${item.type}`}>{typeLabels[item.type]}</span><h3>{item.title}</h3><p>{item.guidance}</p><small>{item.evidenceRetrospectiveIds.length} supporting reflections</small></div>
                <button className="icon-button" onClick={() => retire(item.id)} title="Retire principle" aria-label="Retire principle"><Trash2 size={17} /></button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState icon={BookOpen} title="Your guide is still open" text="Confirm a repeated pattern to create your first principle." />
        )}
      </section>
    </div>
  );
}

function HistoryView({ retrospectives }: { retrospectives: Retrospective[] }) {
  const [filter, setFilter] = useState<ActivityType | "All">("All");
  const items = retrospectives.filter((item) => filter === "All" || item.activityTypes.includes(filter));
  return (
    <div className="page-stack">
      <section className="page-heading split">
        <div><p className="eyebrow">Evidence log</p><h1>Reflection history</h1><p>回看原始记录、总结和当时的行动建议。</p></div>
        <label className="select-control">
          <ListFilter size={17} />
          <select value={filter} onChange={(event) => setFilter(event.target.value as ActivityType | "All")}>
            <option value="All">All focus areas</option>
            {ACTIVITY_TYPES.map((type) => <option key={type}>{type}</option>)}
          </select>
        </label>
      </section>
      {items.length ? (
        <section className="history-list">
          {items.map((item) => (
            <article key={item.id} className="history-entry">
              <div className="history-date"><strong>{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</strong><span>{item.inputType}</span></div>
              <div className="history-content">
                <div className="tag-list compact">{item.activityTypes.map((type) => <span className="tag selected" key={type}>{type}</span>)}</div>
                <p className="raw-text">{item.rawInput}</p>
                <div className="history-summary">
                  <span><b>{item.goodExperiences.length}</b> good</span>
                  <span><b>{item.badExperiences.length}</b> improve</span>
                  <span><b>{item.observations.length}</b> observations</span>
                </div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <EmptyState icon={History} title="No reflections found" text="Change the filter or add today's reflection." />
      )}
    </div>
  );
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Target; title: string; text: string }) {
  return (
    <div className="empty-state"><Icon size={24} /><div><h3>{title}</h3><p>{text}</p></div></div>
  );
}

function findPattern(patterns: PatternItem[], title: string) {
  const key = normalizeForMatch(title);
  return patterns.find((item) => {
    const existing = normalizeForMatch(item.title);
    return existing === key || (key.length > 8 && (existing.includes(key) || key.includes(existing)));
  });
}

function mergePatterns(
  current: PatternItem[],
  suggestions: PatternSuggestion[],
  retrospectiveId: string,
  activityTypes: ActivityType[],
  now: string
) {
  const next = [...current];
  suggestions.forEach((suggestion) => {
    const existing = findPattern(next, suggestion.title);
    if (existing) {
      const index = next.findIndex((item) => item.id === existing.id);
      next[index] = {
        ...existing,
        guidance: suggestion.guidance || existing.guidance,
        count: existing.count + 1,
        activityTypes: Array.from(new Set([...existing.activityTypes, ...activityTypes])),
        relatedRetrospectiveIds: Array.from(new Set([...existing.relatedRetrospectiveIds, retrospectiveId])),
        updatedAt: now,
      };
    } else {
      next.push({
        ...suggestion,
        id: createId("pattern"),
        count: 1,
        activityTypes,
        relatedRetrospectiveIds: [retrospectiveId],
        updatedAt: now,
      });
    }
  });
  return next.sort((a, b) => b.count - a.count || b.updatedAt.localeCompare(a.updatedAt));
}
