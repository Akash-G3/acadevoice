import { GoogleGenAI, type Part } from "@google/genai";
import { z } from "zod";
import { config } from "./config";
import { HttpError } from "./errors";
import { calendarIST, isValidDate, isValidDateTime, nowIST, parseISTDateTime, TIMEZONE } from "./time";

let client: GoogleGenAI | null = null;
function getClient() {
  if (!config.geminiApiKey) {
    throw new HttpError(500, "GEMINI_API_KEY is missing. Add it to backend/.env and restart the backend.");
  }
  client ??= new GoogleGenAI({ apiKey: config.geminiApiKey });
  return client;
}

/** Call Gemini, force JSON output, validate it. One retry on any failure. */
async function generateJson<T>(parts: Part[], systemInstruction: string, parse: (d: unknown) => T): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await getClient().models.generateContent({
        model: config.geminiModel,
        contents: [{ role: "user", parts }],
        config: { systemInstruction, responseMimeType: "application/json", temperature: 0.1 },
      });
      const text = (res.text ?? "").replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
      return parse(JSON.parse(text));
    } catch (err) {
      if (err instanceof HttpError) throw err;
      lastErr = err;
    }
  }
  console.error("Gemini failed:", lastErr);
  throw new HttpError(502, "The AI service couldn't process that. Please try again in a moment.");
}

// ---------------------------------------------------------------------------
// Task interpretation
// ---------------------------------------------------------------------------
const interpretationSchema = z.object({
  needsClarification: z.boolean(),
  clarificationQuestion: z.string().nullish(),
  title: z.string().nullish(),
  description: z.string().nullish(),
  dueDate: z.string().nullish(),
  remindAt: z.string().nullish(),
});

export interface TaskDraftData {
  title: string | null;
  description: string | null;
  dueDate: string | null;
  remindAt: string | null;
}
export interface InterpretResult {
  status: "ready" | "needs_clarification";
  question?: string;
  draft: TaskDraftData;
}

function taskPrompt() {
  const now = nowIST();
  const calendar = calendarIST(14)
    .map((d, i) => `${d.date} ${d.weekday}${i === 0 ? " (today)" : i === 1 ? " (tomorrow)" : ""}`)
    .join("\n");
  return `You turn a student's spoken or typed request into a task. The speech may come from a voice transcript, so it can contain small recognition mistakes, and may mix English with Hindi words.

Current date and time: ${now.weekday}, ${now.date} ${now.time} (timezone ${TIMEZONE}).
Calendar for the next 14 days (use this to resolve "tomorrow", "Friday", "next week", etc. — do not do date arithmetic yourself):
${calendar}

Return ONLY a JSON object with exactly these keys:
{
  "needsClarification": boolean,
  "clarificationQuestion": string | null,
  "title": string | null,          // short, clear, in English, e.g. "Submit scholarship form"
  "description": string | null,    // only extra detail the user actually said, else null
  "dueDate": string | null,        // "YYYY-MM-DD" — when the task itself must be done
  "remindAt": string | null        // "YYYY-MM-DDTHH:mm" 24-hour, ${TIMEZONE} time — when to remind
}

Rules:
- Never invent details the user did not say.
- If the user only gives a reminder date/time (e.g. "remind me tomorrow at 11 AM to submit the form"), set remindAt to it and set dueDate to the same date.
- If the user mentions a deadline but does not ask for a reminder, leave remindAt null and do not ask about it.
- If the user asks to be reminded but gives no time of day, or the date is truly ambiguous, set needsClarification true and ask ONE short question.
- If the request is not a task at all, or the task itself is unclear, set needsClarification true and ask what they want to be reminded about.
- When the user's later messages answer your earlier question, combine all messages into one complete task.
- Keep clarificationQuestion short and simple, in plain English.`;
}

const validDate = (s?: string | null) => (s && isValidDate(s) ? s : null);
const validDateTime = (s?: string | null) => (s && isValidDateTime(s) ? s : null);

export async function interpretTask(messages: string[]): Promise<InterpretResult> {
  const userText =
    messages.length === 1
      ? `User said: "${messages[0]}"`
      : "The user's messages in order (later ones answer your clarification questions):\n" +
        messages.map((m, i) => `${i + 1}. ${m}`).join("\n");

  const out = await generateJson([{ text: userText }], taskPrompt(), (d) => interpretationSchema.parse(d));

  const title = out.title?.trim() || null;
  const draft: TaskDraftData = {
    title,
    description: out.description?.trim() || null,
    dueDate: validDate(out.dueDate),
    remindAt: validDateTime(out.remindAt),
  };

  if (out.needsClarification || !title) {
    return {
      status: "needs_clarification",
      question: out.clarificationQuestion?.trim() || "What would you like to be reminded about, and when?",
      draft,
    };
  }
  if (draft.remindAt && parseISTDateTime(draft.remindAt).getTime() <= Date.now()) {
    return {
      status: "needs_clarification",
      question: "That reminder time has already passed. When should I remind you?",
      draft: { ...draft, remindAt: null },
    };
  }
  return { status: "ready", draft };
}

// ---------------------------------------------------------------------------
// Document analysis
// ---------------------------------------------------------------------------
const analysisSchema = z.object({
  summary: z.string().min(1),
  importantDates: z
    .array(
      z.object({
        label: z.string(),
        date: z.string(),
        isoDate: z.string().nullish(),
        isDeadline: z.boolean().nullish(),
      })
    )
    .default([]),
  importantDetails: z.array(z.object({ label: z.string(), value: z.string() })).default([]),
  instructions: z.array(z.string()).default([]),
  suggestedActions: z
    .array(
      z.object({
        title: z.string(),
        description: z.string().nullish(),
        dueDate: z.string().nullish(),
        basedOn: z.string().nullish(),
      })
    )
    .default([]),
});

export interface DocumentAnalysisData {
  summary: string;
  importantDates: { label: string; date: string; isoDate: string | null; isDeadline: boolean }[];
  importantDetails: { label: string; value: string }[];
  instructions: string[];
  suggestedActions: { title: string; description: string | null; dueDate: string | null; basedOn: string | null }[];
}

function documentPrompt() {
  const now = nowIST();
  return `You help college students (many from rural areas, reading English as a second language) understand official college documents: notices, exam notifications, scholarship notices, admission instructions, forms, fee notices and circulars.

Today is ${now.weekday}, ${now.date} (timezone ${TIMEZONE}).

Return ONLY a JSON object with exactly these keys:
{
  "summary": string,   // 2-3 very simple sentences: what is this document and who is it for
  "importantDates": [ { "label": string, "date": string, "isoDate": string | null, "isDeadline": boolean } ],
  "importantDetails": [ { "label": string, "value": string } ],   // fees, amounts, eligibility, contact, venue, documents to bring...
  "instructions": [ string ],   // requirements and instructions the document itself states, in simple words
  "suggestedActions": [ { "title": string, "description": string | null, "dueDate": string | null, "basedOn": string | null } ]
}

Strict rules:
- importantDates, importantDetails and instructions must come ONLY from the document. Never invent or guess any date, fee, or requirement. If the document does not contain something, return an empty list for it.
- "date": copy the date exactly as written in the document. "isoDate": "YYYY-MM-DD" only if the full date including the year is clear from the document; otherwise null.
- "isDeadline": true only if the document presents it as a last date / deadline.
- suggestedActions are YOUR practical suggestions for what the student should do (e.g. "Collect income certificate", "Pay exam fee"). Keep them short and concrete, at most 6. "dueDate" must be copied from a document deadline's isoDate, otherwise null. "basedOn" is a short quote or description of the part of the document that led to the suggestion.
- Write in simple, plain English. Short sentences.
- If the document is unreadable or is not a college/academic document, say so in "summary" and return empty lists.`;
}

const MAX_TEXT_CHARS = 30_000;

export async function analyzeDocument(input: {
  text: string | null;
  fileBytes: Buffer;
  mimeType: string;
}): Promise<DocumentAnalysisData> {
  const parts: Part[] = input.text
    ? [{ text: `Document text:\n"""\n${input.text.slice(0, MAX_TEXT_CHARS)}\n"""` }]
    : [
        { inlineData: { mimeType: input.mimeType, data: input.fileBytes.toString("base64") } },
        { text: "Analyze the attached document." },
      ];

  const out = await generateJson(parts, documentPrompt(), (d) => analysisSchema.parse(d));
  return {
    summary: out.summary.trim(),
    importantDates: out.importantDates.map((d) => ({
      label: d.label,
      date: d.date,
      isoDate: validDate(d.isoDate),
      isDeadline: Boolean(d.isDeadline),
    })),
    importantDetails: out.importantDetails,
    instructions: out.instructions,
    suggestedActions: out.suggestedActions.slice(0, 8).map((a) => ({
      title: a.title.trim(),
      description: a.description?.trim() || null,
      dueDate: validDate(a.dueDate),
      basedOn: a.basedOn?.trim() || null,
    })),
  };
}
