import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../api";
import { formatDate } from "../format";
import type { DocAnalysis, TaskDraft } from "../types";
import ReadAloud from "./ReadAloud";
import TaskDraftForm from "./TaskDraftForm";

const MAX_BYTES = 10 * 1024 * 1024;

function spokenVersion(a: DocAnalysis): string {
  const parts = [`Summary. ${a.summary}`];
  if (a.importantDates.length) {
    parts.push(
      "Important dates. " +
        a.importantDates.map((d) => `${d.label}: ${d.date}.${d.isDeadline ? " This is a deadline." : ""}`).join(" ")
    );
  }
  if (a.importantDetails.length) {
    parts.push("Fees and other details. " + a.importantDetails.map((d) => `${d.label}: ${d.value}.`).join(" "));
  }
  if (a.instructions.length) parts.push("What you must do. " + a.instructions.map((i) => i.replace(/\.?$/, ".")).join(" "));
  return parts.join("\n");
}

export default function DocumentUpload({ onTaskSaved }: { onTaskSaved: () => Promise<void> | void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ name: string; analysis: DocAnalysis } | null>(null);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  function pick(f: File | null) {
    setError(null);
    if (f && f.size > MAX_BYTES) {
      setError("That file is larger than 10 MB. Please choose a smaller one.");
      return;
    }
    setFile(f);
  }

  async function analyze(e: FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    setOpenIndex(null);
    setAdded(new Set());
    try {
      const res = await api.analyzeDocument(file);
      setResult({ name: res.document.originalName, analysis: res.analysis });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't analyze that document.");
    } finally {
      setBusy(false);
    }
  }

  const a = result?.analysis;

  return (
    <>
      <section className="panel">
        <h2>Upload a notice, form or circular</h2>
        <p className="hint">PDF, PNG or JPG, up to 10 MB. Photos of notices work too.</p>
        <form onSubmit={analyze} className="upload-row">
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
            onChange={(e) => pick(e.target.files?.[0] ?? null)}
            disabled={busy}
          />
          <button className="btn primary" type="submit" disabled={!file || busy}>
            {busy ? "Reading…" : "Explain this document"}
          </button>
        </form>
        {busy && <p className="hint">This takes about 10–20 seconds.</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {a && (
        <>
          <section className="panel facts">
            <div className="panel-head">
              <h2>What the document says</h2>
              <ReadAloud text={spokenVersion(a)} />
            </div>
            <p className="hint">Taken from “{result.name}”. Always check the original for anything important.</p>

            <h3>Summary</h3>
            <p>{a.summary}</p>

            {a.importantDates.length > 0 && (
              <>
                <h3>Important dates</h3>
                <ul className="plain">
                  {a.importantDates.map((d, i) => (
                    <li key={i}>
                      <strong>{d.label}:</strong> {d.date}
                      {d.isDeadline && <span className="chip late">Deadline</span>}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {a.importantDetails.length > 0 && (
              <>
                <h3>Fees and other details</h3>
                <ul className="plain">
                  {a.importantDetails.map((d, i) => (
                    <li key={i}>
                      <strong>{d.label}:</strong> {d.value}
                    </li>
                  ))}
                </ul>
              </>
            )}

            {a.instructions.length > 0 && (
              <>
                <h3>What you must do</h3>
                <ul className="plain bullets">
                  {a.instructions.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="panel suggestions">
            <h2>Suggested tasks</h2>
            <p className="hint">These are AI suggestions, not part of the document. Add only the ones you want.</p>
            {a.suggestedActions.length === 0 ? (
              <p className="empty">No suggestions for this document.</p>
            ) : (
              <ul className="plain">
                {a.suggestedActions.map((s, i) => {
                  const draft: TaskDraft = {
                    title: s.title,
                    description: s.description ?? "",
                    dueDate: s.dueDate ?? "",
                    remindAt: "",
                  };
                  return (
                    <li key={i} className="suggestion">
                      <p className="task-title">{s.title}</p>
                      {s.description && <p className="task-notes">{s.description}</p>}
                      {s.basedOn && <p className="task-notes">Based on: {s.basedOn}</p>}
                      {s.dueDate && <p className="task-meta"><span className="chip">Due {formatDate(s.dueDate)}</span></p>}
                      {added.has(i) ? (
                        <p className="added">✓ Added to your tasks</p>
                      ) : openIndex === i ? (
                        <TaskDraftForm
                          initial={draft}
                          submitLabel="Add to my tasks"
                          onCancel={() => setOpenIndex(null)}
                          onSubmit={async (d) => {
                            await api.createTask(d);
                            await onTaskSaved();
                            setAdded((prev) => new Set(prev).add(i));
                            setOpenIndex(null);
                          }}
                        />
                      ) : (
                        <button className="btn" onClick={() => setOpenIndex(i)}>Add as task</button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}
