import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { TaskDraft } from "../types";

interface Props {
  initial: TaskDraft;
  submitLabel: string;
  onSubmit: (draft: TaskDraft) => Promise<void>;
  onCancel: () => void;
}

/** One form for every way a task can be created or edited: manual, voice/text AI preview, document suggestion. */
export default function TaskDraftForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: keyof TaskDraft) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!draft.title.trim()) {
      setError("Give the task a title.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the task.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="draft-form" onSubmit={handleSubmit}>
      <label>
        Task
        <input value={draft.title} onChange={set("title")} maxLength={200} autoFocus />
      </label>
      <label>
        Notes (optional)
        <textarea value={draft.description} onChange={set("description")} rows={2} maxLength={2000} />
      </label>
      <div className="row">
        <label>
          Due date
          <input type="date" value={draft.dueDate} onChange={set("dueDate")} />
        </label>
        <label>
          Remind me at
          <input type="datetime-local" value={draft.remindAt} onChange={set("remindAt")} />
        </label>
      </div>
      <p className="hint">All times are India time (IST).</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="btn primary" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </button>
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
