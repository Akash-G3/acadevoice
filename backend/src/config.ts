import "dotenv/config";

export const config = {
  port: Number(process.env.PORT ?? 4000),
  geminiApiKey: process.env.GEMINI_API_KEY ?? "",
  geminiModel: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
  whisperUrl: process.env.WHISPER_URL ?? "http://localhost:8001",
};
