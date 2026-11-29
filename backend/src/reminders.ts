import cron from "node-cron";
import { Router } from "express";
import { asyncHandler, HttpError, parseId } from "./errors";
import { prisma } from "./prisma";
import { toISTDate, toISTDateTime } from "./time";

/** Flip every due, still-pending reminder (of an unfinished task) to "triggered". */
export async function triggerDueReminders() {
  const now = new Date();
  await prisma.reminder.updateMany({
    where: { status: "pending", remindAt: { lte: now }, task: { status: "pending" } },
    data: { status: "triggered", triggeredAt: now },
  });
}

export function startReminderScheduler() {
  triggerDueReminders().catch(console.error); // catch up on reminders missed while the server was off
  cron.schedule("*/15 * * * * *", () => {
    triggerDueReminders().catch(console.error);
  });
}

export const remindersRouter = Router();

remindersRouter.get(
  "/triggered",
  asyncHandler(async (_req, res) => {
    const reminders = await prisma.reminder.findMany({
      where: { status: "triggered" },
      include: { task: true },
      orderBy: { triggeredAt: "asc" },
    });
    res.json(
      reminders.map((r) => ({
        id: r.id,
        remindAt: toISTDateTime(r.remindAt),
        task: {
          id: r.task.id,
          title: r.task.title,
          description: r.task.description,
          dueDate: r.task.dueDate ? toISTDate(r.task.dueDate) : null,
        },
      }))
    );
  })
);

remindersRouter.post(
  "/:id/dismiss",
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const { count } = await prisma.reminder.updateMany({ where: { id }, data: { status: "dismissed" } });
    if (count === 0) throw new HttpError(404, "Reminder not found.");
    res.status(204).end();
  })
);
