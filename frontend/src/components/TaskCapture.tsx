import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../api";
import { emptyDraft } from "../format";
import type { InterpretResult, TaskDraft } from "../types";
import TaskDraftForm from "./TaskDraftForm";

type Phase = "idle" | "recording" | "working" | "clarify" | "preview" | "manual";
const MAX_RECORDING_MS = 60_000;

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
const toForm = (d: InterpretResult["draft"]): TaskDraft => ({
  title: d.title ?? "",
  description: d.description ?? "",
  dueDate: d.dueDate ?? "",
  remindAt: d.remindAt ?? "",
});

export default function TaskCapture({ onSaved }: { onSaved: () => Promise<void> | void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [text, setText] = useState("");
  const [question, setQuestion] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The user's messages so far in this task (grows when the AI asks a clarifying question).
  const historyRef = useRef<string[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | undefined>(undefined);

  const resting = () => (historyRef.current.length > 0 ? "clarify" : "idle");

  function reset() {
    historyRef.current = [];
    setPhase("idle");
    setText("");
    setQuestion(null);
    setTranscript(null);
    setDraft(null);
    setError(null);
  }

  function handleResult(result: InterpretResult, messages: string[]) {
    historyRef.current = messages;
    if (result.status === "ready") {
      setDraft(toForm(result.draft));
      setQuestion(null);
      setPhase("preview");
    } else {
      setQuestion(result.question ?? "Can you tell me a bit more?");
      setPhase("clarify");
    }
  }

  async function submitText(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    const messages = [...historyRef.current, value];
    setError(null);
    setPhase("working");
    try {
      handleResult(await api.interpretTask(messages), messages);
      setText("");
    } catch (err) {
      setError(errMsg(err));
      setPhase(resting());
    }
  }

  async function sendAudio(blob: Blob) {
    if (blob.size < 1500) {
      setError("I didn't catch anything. Press the microphone and try again.");
      setPhase(resting());
      return;
    }
    setPhase("working");
    try {
      const result = await api.voiceTask(blob, historyRef.current);
      setTranscript(result.transcript);
      handleResult(result, [...historyRef.current, result.transcript]);
    } catch (err) {
      setError(errMsg(err));
      setPhase(resting());
    }
  }

  async function startRecording() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("This browser can't record audio. Please type your task instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        window.clearTimeout(timerRef.current);
        void sendAudio(new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" }));
      };
      rec.start();
      recorderRef.current = rec;
      setPhase("recording");
      timerRef.current = window.setTimeout(() => rec.state === "recording" && rec.stop(), MAX_RECORDING_MS);
    } catch {
      setError("Microphone access is blocked. Allow it in your browser settings, or type your task.");
    }
  }

  function stopRecording() {
    recorderRef.current?.stop();
  }

  // Whisper (or the user) got a word wrong: put the words back in the box to fix.
  function editWords() {
    const last = historyRef.current[historyRef.current.length - 1] ?? "";
    historyRef.current = historyRef.current.slice(0, -1);
    setText(last);
    setDraft(null);
    setPhase(resting());
  }

  async function saveDraft(d: TaskDraft) {
    await api.createTask(d);
    await onSaved();
    reset();
  }

  if (phase === "manual") {
    return (
      <section className="panel">
        <h2>New task</h2>
        <TaskDraftForm
          initial={emptyDraft}
          submitLabel="Save task"
          onSubmit={async (d) => {
            await api.createTask(d);
            await onSaved();
            reset();
          }}
          onCancel={reset}
        />
      </section>
    );
  }

  if (phase === "preview" && draft) {
    return (
      <section className="panel">
        <h2>Is this right?</h2>
        {transcript && <p className="heard">I heard: “{transcript}”</p>}
        <p className="hint">Nothing is saved until you press Save.</p>
        <TaskDraftForm initial={draft} submitLabel="Save task" onSubmit={saveDraft} onCancel={reset} />
        <button className="link" onClick={editWords}>Not what I said? Fix my words</button>
      </section>
    );
  }

  const busy = phase === "working";
  const recording = phase === "recording";

  return (
    <section className="panel capture">
      {phase === "clarify" && question ? (
        <>
          <h2>One more thing</h2>
          {transcript && <p className="heard">I heard: “{transcript}”</p>}
          <p className="question">{question}</p>
        </>
      ) : (
        <h2>What do you need to remember?</h2>
      )}

      <div className="capture-row">
        <button
          className={recording ? "mic on" : "mic"}
          onClick={recording ? stopRecording : startRecording}
          disabled={busy}
          aria-label={recording ? "Stop recording" : "Start recording"}
        >
          <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
            {recording ? (
              <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
            ) : (
              <path
                fill="currentColor"
                d="M12 15a4 4 0 0 0 4-4V6a4 4 0 0 0-8 0v5a4 4 0 0 0 4 4Zm6-4a6 6 0 0 1-12 0H4a8 8 0 0 0 7 7.94V22h2v-3.06A8 8 0 0 0 20 11h-2Z"
              />
            )}
          </svg>
        </button>
        <div className="capture-text">
          <p className="mic-status" aria-live="polite">
            {recording
              ? "Listening… press again when you're done"
              : busy
                ? "Working on it…"
                : phase === "clarify"
                  ? "Answer by voice or type below"
                  : "Press the microphone and speak"}
          </p>
          <form onSubmit={submitText} className="text-entry">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={phase === "clarify" ? "Type your answer" : "Or type: Remind me to pay exam fee on Monday at 5 PM"}
              disabled={busy || recording}
              maxLength={1000}
            />
            <button className="btn primary" type="submit" disabled={busy || recording || !text.trim()}>
              {phase === "clarify" ? "Send" : "Create"}
            </button>
          </form>
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="capture-foot">
        {phase === "clarify" && (
          <button className="link" onClick={reset}>Start over</button>
        )}
        {phase === "idle" && (
          <button className="link" onClick={() => setPhase("manual")}>Add a task manually</button>
        )}
      </div>
    </section>
  );
}
