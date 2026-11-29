import multer from "multer";
import { Router } from "express";
import { z } from "zod";
import { asyncHandler, HttpError } from "./errors";
import { interpretTask } from "./gemini";
import { interpretBodySchema } from "./schemas";
import { transcribe } from "./whisper";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

export const aiRouter = Router();

// Text -> structured task preview (nothing is saved here).
aiRouter.post(
  "/interpret-task",
  asyncHandler(async (req, res) => {
    const { messages } = interpretBodySchema.parse(req.body);
    res.json(await interpretTask(messages));
  })
);

// Audio -> Whisper -> Gemini -> structured task preview (nothing is saved here).
aiRouter.post(
  "/voice-task",
  upload.single("audio"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, "No audio received.");
    if (!req.file.mimetype.startsWith("audio/") && !req.file.mimetype.startsWith("video/webm")) {
      throw new HttpError(415, "That doesn't look like an audio recording.");
    }

    let history: string[] = [];
    if (typeof req.body.history === "string" && req.body.history) {
      try {
        history = z.array(z.string().max(1000)).max(5).parse(JSON.parse(req.body.history));
      } catch {
        throw new HttpError(400, "Invalid conversation history.");
      }
    }

    const transcript = await transcribe(req.file.buffer, req.file.mimetype, req.file.originalname || "audio.webm");
    if (!transcript) {
      throw new HttpError(422, "I couldn't hear anything. Try again, a little closer to the microphone.");
    }
    const result = await interpretTask([...history, transcript]);
    res.json({ transcript, ...result });
  })
);
