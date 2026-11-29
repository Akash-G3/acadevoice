import type { DocAnalysis, InterpretResult, Task, TaskDraft, TriggeredReminder } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch {
    throw new Error("Can't reach the server. Is the backend running?");
  }
  if (!res.ok) {
    let message = `Something went wrong (${res.status}).`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      /* keep default message */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const toPayload = (d: TaskDraft) => ({
  title: d.title.trim(),
  description: d.description.trim() || null,
  dueDate: d.dueDate || null,
  remindAt: d.remindAt || null,
});

export const api = {
  listTasks: () => request<Task[]>("/tasks"),
  createTask: (d: TaskDraft) => request<Task>("/tasks", json("POST", toPayload(d))),
  updateTask: (id: number, body: Partial<ReturnType<typeof toPayload>> & { status?: Task["status"] }) =>
    request<Task>(`/tasks/${id}`, json("PATCH", body)),
  deleteTask: (id: number) => request<void>(`/tasks/${id}`, { method: "DELETE" }),

  interpretTask: (messages: string[]) => request<InterpretResult>("/ai/interpret-task", json("POST", { messages })),
  voiceTask: (audio: Blob, history: string[]) => {
    const ext = audio.type.includes("mp4") ? "mp4" : audio.type.includes("ogg") ? "ogg" : "webm";
    const form = new FormData();
    form.append("audio", audio, `recording.${ext}`);
    form.append("history", JSON.stringify(history));
    return request<InterpretResult & { transcript: string }>("/ai/voice-task", { method: "POST", body: form });
  },

  analyzeDocument: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ document: { id: number; originalName: string }; analysis: DocAnalysis }>("/documents", {
      method: "POST",
      body: form,
    });
  },

  triggeredReminders: () => request<TriggeredReminder[]>("/reminders/triggered"),
  dismissReminder: (id: number) => request<void>(`/reminders/${id}/dismiss`, { method: "POST" }),
};
