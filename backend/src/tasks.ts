import { Router } from "express";
import type { Prisma } from "@prisma/client";
import { asyncHandler, HttpError, parseId } from "./errors";
import { prisma } from "./prisma";
import { taskCreateSchema, taskUpdateSchema, type TaskCreateInput, type TaskUpdateInput } from "./schemas";
import { parseISTDate, parseISTDateTime, toISTDate, toISTDateTime } from "./time";

type TaskWithReminders = Prisma.TaskGetPayload<{ include: { reminders: true } }>;

function latestReminder(task: TaskWithReminders) {
  return [...task.reminders].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
}

export function serializeTask(task: TaskWithReminders) {
  const r = latestReminder(task);
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    dueDate: task.dueDate ? toISTDate(task.dueDate) : null,
    status: task.status,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
    reminder: r ? { id: r.id, remindAt: toISTDateTime(r.remindAt), status: r.status } : null,
  };
}

function assertFuture(remindAt: string) {
  if (parseISTDateTime(remindAt).getTime() <= Date.now()) {
    throw new HttpError(400, "Reminder time must be in the future.");
  }
}

// One creation path for manual tasks, AI-interpreted tasks and document-suggested tasks.
export async function createTask(input: TaskCreateInput) {
  if (input.remindAt) assertFuture(input.remindAt);
  const task = await prisma.task.create({
    data: {
      title: input.title,
      description: input.description || null,
      dueDate: input.dueDate ? parseISTDate(input.dueDate) : null,
      reminders: input.remindAt ? { create: { remindAt: parseISTDateTime(input.remindAt) } } : undefined,
    },
    include: { reminders: true },
  });
  return serializeTask(task);
}

export async function updateTask(id: number, input: TaskUpdateInput) {
  const existing = await prisma.task.findUnique({ where: { id }, include: { reminders: true } });
  if (!existing) throw new HttpError(404, "Task not found.");

  const data: Prisma.TaskUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description || null;
  if (input.dueDate !== undefined) data.dueDate = input.dueDate ? parseISTDate(input.dueDate) : null;
  if (input.status !== undefined) data.status = input.status;

  // Only touch the reminder if the time actually changed (an edit form re-sends the old value).
  const current = latestReminder(existing);
  const currentStr = current ? toISTDateTime(current.remindAt) : null;
  const reminderChanged = input.remindAt !== undefined && (input.remindAt || null) !== currentStr;
  if (reminderChanged && input.remindAt) assertFuture(input.remindAt);

  const updated = await prisma.$transaction(async (tx) => {
    await tx.task.update({ where: { id }, data });
    if (reminderChanged) {
      await tx.reminder.deleteMany({ where: { taskId: id } });
      if (input.remindAt) {
        await tx.reminder.create({ data: { taskId: id, remindAt: parseISTDateTime(input.remindAt) } });
      }
    }
    if (input.status === "completed") {
      // Completing a task closes its reminder; the task itself is never deleted.
      await tx.reminder.updateMany({
        where: { taskId: id, status: { in: ["pending", "triggered"] } },
        data: { status: "dismissed" },
      });
    }
    return tx.task.findUniqueOrThrow({ where: { id }, include: { reminders: true } });
  });
  return serializeTask(updated);
}

export const tasksRouter = Router();

tasksRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const tasks = await prisma.task.findMany({
      include: { reminders: true },
      orderBy: [{ status: "asc" }, { dueDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    });
    res.json(tasks.map(serializeTask));
  })
);

tasksRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    res.status(201).json(await createTask(taskCreateSchema.parse(req.body)));
  })
);

tasksRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json(await updateTask(parseId(req.params.id), taskUpdateSchema.parse(req.body)));
  })
);

tasksRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const { count } = await prisma.task.deleteMany({ where: { id } });
    if (count === 0) throw new HttpError(404, "Task not found.");
    res.status(204).end();
  })
);
