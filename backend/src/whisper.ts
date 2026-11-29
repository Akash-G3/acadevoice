import { config } from "./config";
import { HttpError } from "./errors";

export async function transcribe(audio: Buffer, mimeType: string, filename: string): Promise<string> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(audio)], { type: mimeType }), filename);

  let res: Response;
  try {
    res = await fetch(`${config.whisperUrl}/transcribe`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new HttpError(
      503,
      "The speech service isn't running. Start the Whisper service (see README), or type your task instead."
    );
  }
  if (!res.ok) throw new HttpError(502, "Speech transcription failed. Please try again.");
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}
