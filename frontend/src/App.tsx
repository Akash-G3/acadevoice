import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import DocumentUpload from "./components/DocumentUpload";
import ReminderAlerts from "./components/ReminderAlerts";
import TaskCapture from "./components/TaskCapture";
import TaskList from "./components/TaskList";
import type { Task, TriggeredReminder } from "./types";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");

export default function App() {
  const [tab, setTab] = useState<"tasks" | "documents">("tasks");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reminders, setReminders] = useState<TriggeredReminder[]>([]);

  const refreshTasks = useCallback(async () => {
    try {
      setTasks(await api.listTasks());
      setLoadError(null);
    } catch (e) {
      setLoadError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshReminders = useCallback(async () => {
    try {
      setReminders(await api.triggeredReminders());
    } catch {
      /* a failed poll is not worth interrupting the user for */
    }
  }, []);

  useEffect(() => {
    void refreshTasks();
    void refreshReminders();
    const id = window.setInterval(() => void refreshReminders(), 10_000);
    return () => window.clearInterval(id);
  }, [refreshTasks, refreshReminders]);

  async function dismissReminder(id: number) {
    await api.dismissReminder(id);
    await Promise.all([refreshReminders(), refreshTasks()]);
  }

  async function completeFromReminder(r: TriggeredReminder) {
    await api.updateTask(r.task.id, { status: "completed" }); // backend also closes the reminder
    await Promise.all([refreshReminders(), refreshTasks()]);
  }

  return (
    <div className="app">
      <header className="top">
        <div>
          <h1>AcadeVoice</h1>
          <p className="tagline">Speak your tasks. Understand your college notices.</p>
        </div>
        <nav className="tabs" aria-label="Sections">
          <button className={tab === "tasks" ? "tab on" : "tab"} onClick={() => setTab("tasks")}>
            My tasks
          </button>
          <button className={tab === "documents" ? "tab on" : "tab"} onClick={() => setTab("documents")}>
            Understand a document
          </button>
        </nav>
      </header>

      <ReminderAlerts reminders={reminders} onDismiss={dismissReminder} onComplete={completeFromReminder} />

      <main>
        {tab === "tasks" ? (
          <>
            <TaskCapture onSaved={refreshTasks} />
            {loadError && <p className="error" role="alert">{loadError}</p>}
            <TaskList tasks={tasks} loading={loading} onChanged={() => Promise.all([refreshTasks(), refreshReminders()])} />
          </>
        ) : (
          <DocumentUpload onTaskSaved={refreshTasks} />
        )}
      </main>
    </div>
  );
}
