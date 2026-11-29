import { z } from "zod";
import { isValidDate, isValidDateTime } from "./time";

const dateStr = z.string().refine(isValidDate, "must be a date like 2026-12-31");
const dateTimeStr = z.string().refine(isValidDateTime, "must be a date-time like 2026-12-31T10:00");

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().max(2000).nullish(),
  dueDate: dateStr.nullish(),
  remindAt: dateTimeStr.nullish(),
});

export const taskUpdateSchema = taskCreateSchema.partial().extend({
  status: z.enum(["pending", "completed"]).optional(),
});

export type TaskCreateInput = z.infer<typeof taskCreateSchema>;
export type TaskUpdateInput = z.infer<typeof taskUpdateSchema>;

export const interpretBodySchema = z.object({
  messages: z.array(z.string().trim().min(1).max(1000)).min(1).max(6),
});
