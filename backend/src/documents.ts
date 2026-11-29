import path from "node:path";
import multer from "multer";
import { Router } from "express";
import type { Prisma } from "@prisma/client";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { asyncHandler, HttpError } from "./errors";
import { analyzeDocument } from "./gemini";
import { prisma } from "./prisma";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// Trust the file's real bytes, not the browser-supplied extension or MIME type.
function detectKind(b: Buffer): { mime: string } | null {
  if (b.length > 4 && b.subarray(0, 4).toString("latin1") === "%PDF") return { mime: "application/pdf" };
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: "image/png" };
  }
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: "image/jpeg" };
  return null;
}

export const documentsRouter = Router();

documentsRouter.post(
  "/",
  upload.single("file"),
  asyncHandler(async (req, res) => {
    const file = req.file;
    if (!file) throw new HttpError(400, "Choose a file to upload.");
    const kind = detectKind(file.buffer);
    if (!kind) throw new HttpError(415, "Only PDF, PNG and JPG files are supported.");

    // PDFs with real text: extract it here. Scanned PDFs and images: Gemini reads the file directly.
    let extractedText: string | null = null;
    if (kind.mime === "application/pdf") {
      try {
        const text = (await pdfParse(file.buffer)).text.replace(/[ \t]+\n/g, "\n").trim();
        if (text.length >= 80) extractedText = text;
      } catch {
        console.warn("PDF text extraction failed; sending the PDF to Gemini instead.");
      }
    }

    const analysis = await analyzeDocument({ text: extractedText, fileBytes: file.buffer, mimeType: kind.mime });

    const doc = await prisma.document.create({
      data: {
        originalName: path.basename(file.originalname).slice(0, 200),
        fileType: kind.mime,
        extractedText,
        analysis: {
          create: {
            summary: analysis.summary,
            importantDates: analysis.importantDates as Prisma.InputJsonValue,
            importantDetails: analysis.importantDetails as Prisma.InputJsonValue,
            instructions: analysis.instructions as Prisma.InputJsonValue,
            suggestedActions: analysis.suggestedActions as Prisma.InputJsonValue,
          },
        },
      },
    });

    res.status(201).json({
      document: { id: doc.id, originalName: doc.originalName, fileType: doc.fileType },
      analysis,
    });
  })
);
