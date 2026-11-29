export interface Reminder {
  id: number;
  remindAt: string; // "YYYY-MM-DDTHH:mm" IST
  status: "pending" | "triggered" | "dismissed";
}

export interface Task {
  id: number;
  title: string;
  description: string | null;
  dueDate: string | null; // "YYYY-MM-DD" IST
  status: "pending" | "completed";
  reminder: Reminder | null;
}

/** Form state: empty string means "not set". */
export interface TaskDraft {
  title: string;
  description: string;
  dueDate: string;
  remindAt: string;
}

export interface InterpretResult {
  transcript?: string;
  status: "ready" | "needs_clarification";
  question?: string;
  draft: {
    title: string | null;
    description: string | null;
    dueDate: string | null;
    remindAt: string | null;
  };
}

export interface DocAnalysis {
  summary: string;
  importantDates: { label: string; date: string; isoDate: string | null; isDeadline: boolean }[];
  importantDetails: { label: string; value: string }[];
  instructions: string[];
  suggestedActions: { title: string; description: string | null; dueDate: string | null; basedOn: string | null }[];
}

export interface TriggeredReminder {
  id: number;
  remindAt: string;
  task: { id: number; title: string; description: string | null; dueDate: string | null };
}
