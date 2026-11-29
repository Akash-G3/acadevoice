// Convention used across the whole app:
//   - The database stores real instants (timestamptz, UTC).
//   - The API and frontend talk in IST "wall clock" strings:
//       dates:      "YYYY-MM-DD"
//       date-times: "YYYY-MM-DDTHH:mm"
//   - IST has no daylight saving, so a fixed +05:30 offset is always correct.
export const TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const parseISTDate = (s: string) => new Date(`${s}T00:00:00+05:30`);
export const parseISTDateTime = (s: string) => new Date(`${s}:00+05:30`);
export const toISTDate = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
export const toISTDateTime = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 16);

export const isValidDate = (s: string) =>
  DATE_RE.test(s) && !Number.isNaN(parseISTDate(s).getTime()) && toISTDate(parseISTDate(s)) === s;

export const isValidDateTime = (s: string) =>
  DATETIME_RE.test(s) && !Number.isNaN(parseISTDateTime(s).getTime()) && toISTDateTime(parseISTDateTime(s)) === s;

export function nowIST() {
  const d = new Date(Date.now() + IST_OFFSET_MS);
  const iso = d.toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16), weekday: WEEKDAYS[d.getUTCDay()] };
}

/** Next `days` calendar days (starting today) with weekday names, so the AI never has to do date maths. */
export function calendarIST(days: number) {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(Date.now() + IST_OFFSET_MS + i * 86_400_000);
    return { date: d.toISOString().slice(0, 10), weekday: WEEKDAYS[d.getUTCDay()] };
  });
}
