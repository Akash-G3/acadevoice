import { useState } from "react";
import { formatDate, formatDateTime } from "../format";
import type { TriggeredReminder } from "../types";

interface Props {
  reminders: TriggeredReminder[];
  onDismiss: (id: number) => Promise<void>;
  onComplete: (r: TriggeredReminder) => Promise<void>;
}

export default function ReminderAlerts({ reminders, onDismiss, onComplete }: Props) {
  const [busyId, setBusyId] = useState<number | null>(null);
  if (reminders.length === 0) return null;

  async function act(id: number, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="alerts" role="alert" aria-label="Reminders">
      {reminders.map((r) => (
        <div className="alert" key={r.id}>
          <div>
            <p className="alert-title">⏰ {r.task.title}</p>
            <p className="alert-meta">
              Reminder for {formatDateTime(r.remindAt)}
              {r.task.dueDate ? ` · due ${formatDate(r.task.dueDate)}` : ""}
            </p>
          </div>
          <div className="actions">
            <button className="btn primary" disabled={busyId === r.id} onClick={() => act(r.id, () => onComplete(r))}>
              Mark done
            </button>
            <button className="btn" disabled={busyId === r.id} onClick={() => act(r.id, () => onDismiss(r.id))}>
              Dismiss
            </button>
          </div>
        </div>
      ))}
    </section>
  );
}
