import express from "express";
import { aiRouter } from "./ai";
import { config } from "./config";
import { documentsRouter } from "./documents";
import { errorHandler } from "./errors";
import { remindersRouter, startReminderScheduler } from "./reminders";
import { tasksRouter } from "./tasks";

const app = express();
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, geminiConfigured: Boolean(config.geminiApiKey) });
});
app.use("/api/tasks", tasksRouter);
app.use("/api/ai", aiRouter);
app.use("/api/documents", documentsRouter);
app.use("/api/reminders", remindersRouter);
app.use(errorHandler);

app.listen(config.port, () => {
  console.log(`AcadeVoice backend running on http://localhost:${config.port}`);
  if (!config.geminiApiKey) console.warn("Warning: GEMINI_API_KEY is not set. AI features will fail.");
  startReminderScheduler();
});
