import { useState } from "react";
import { api } from "../api";
import { formatDate, formatDateTime, todayIST } from "../format";
import type { Task, TaskDraft } from "../types";
import TaskDraftForm from "./TaskDraftForm";

interface Props {
  tasks: Task[];
  loading: boolean;
  onChanged: () => Promise<unknown> | void;
}

const toDraft = (t: Task): TaskDraft => ({
  title: t.title,
  description: t.description ?? "",
  dueDate: t.dueDate ?? "",
  remindAt: t.reminder?.remindAt ?? "",
});

export default function TaskList({ tasks, loading, onChanged }: Props) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
  }

  const toggle = (t: Task) =>
    run(() => api.updateTask(t.id, { status: t.status === "completed" ? "pending" : "completed" }));

  const remove = (t: Task) => {
    if (window.confirm(`Delete "${t.title}"?`)) void run(() => api.deleteTask(t.id));
  };

  const today = todayIST();
  const pending = tasks.filter((t) => t.status === "pending");
  const done = tasks.filter((t) => t.status === "completed");

  function renderTask(t: Task) {
    if (editingId === t.id) {
      return (
        <li key={t.id} className="task editing">
          <TaskDraftForm
            initial={toDraft(t)}
            submitLabel="Save changes"
            onCancel={() => setEditingId(null)}
            onSubmit={async (d) => {
              await api.updateTask(t.id, {
                title: d.title.trim(),
                description: d.description.trim() || null,
                dueDate: d.dueDate || null,
                remindAt: d.remindAt || null,
              });
              setEditingId(null);
              await onChanged();
            }}
          />
        </li>
      );
    }
    const completed = t.status === "completed";
    const overdue = !completed && t.dueDate !== null && t.dueDate < today;
    return (
      <li key={t.id} className={completed ? "task done" : "task"}>
        <input
          type="checkbox"
          className="check"
          checked={completed}
          onChange={() => void toggle(t)}
          aria-label={completed ? `Mark "${t.title}" as not done` : `Mark "${t.title}" as done`}
        />
        <div className="task-body">
          <p className="task-title">{t.title}</p>
          {t.description && <p className="task-notes">{t.description}</p>}
          <p className="task-meta">
            {t.dueDate && (
              <span className={overdue ? "chip late" : "chip"}>
                {overdue ? "Overdue · " : "Due "}
                {formatDate(t.dueDate)}
              </span>
            )}
            {t.reminder && t.reminder.status !== "dismissed" && (
              <span className="chip bell">Reminder {formatDateTime(t.reminder.remindAt)}</span>
            )}
          </p>
        </div>
        <div className="task-actions">
          <button className="link" onClick={() => setEditingId(t.id)}>Edit</button>
          <button className="link danger" onClick={() => remove(t)}>Delete</button>
        </div>
      </li>
    );
  }

  return (
    <section className="tasks">
      {error && <p className="error" role="alert">{error}</p>}
      {loading ? (
        <p className="empty">Loading your tasks…</p>
      ) : tasks.length === 0 ? (
        <p className="empty">No tasks yet. Press the microphone and say what you need to do.</p>
      ) : (
        <>
          <h2>To do ({pending.length})</h2>
          {pending.length === 0 ? <p className="empty">Everything is done. 🎉</p> : <ul>{pending.map(renderTask)}</ul>}
          {done.length > 0 && (
            <>
              <h2 className="sub">Completed ({done.length})</h2>
              <ul>{done.map(renderTask)}</ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
