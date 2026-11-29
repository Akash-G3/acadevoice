import type { TaskDraft } from "./types";

export const emptyDraft: TaskDraft = { title: "", description: "", dueDate: "", remindAt: "" };

/** "2026-11-29" -> "Sun, 29 Nov 2026" (built from parts, so the browser timezone can't shift it). */
export function formatDate(s: string): string {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "2026-11-29T11:00" -> "Sun, 29 Nov 2026, 11:00 am" */
export function formatDateTime(s: string): string {
  const [date, time] = s.split("T");
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  const t = new Date(y, m - 1, d, h, min).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return `${formatDate(date)}, ${t}`;
}

/** Current date in India time, "YYYY-MM-DD". */
export function todayIST(): string {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
}
