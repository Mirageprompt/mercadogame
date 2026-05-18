import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { notificationsTable } from "@workspace/db/schema";
import { eq, isNull, desc, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";

const router = Router();

// GET /notifications
router.get("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(100, Number(req.query["limit"]) || 30);
    const offset = (page - 1) * limit;

    const notifications = await db
      .select()
      .from(notificationsTable)
      .where(eq(notificationsTable.userId, req.user!.id))
      .orderBy(desc(notificationsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const unread = await db
      .select()
      .from(notificationsTable)
      .where(and(eq(notificationsTable.userId, req.user!.id), isNull(notificationsTable.readAt)));

    res.json({
      notifications: notifications.map((n) => ({
        ...n,
        readAt: n.readAt?.toISOString() ?? null,
        createdAt: n.createdAt.toISOString(),
      })),
      total: notifications.length,
      unreadCount: unread.length,
      page,
      totalPages: Math.ceil(notifications.length / limit),
    });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to get notifications" });
  }
});

// POST /notifications/read-all
router.post("/read-all", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(and(eq(notificationsTable.userId, req.user!.id), isNull(notificationsTable.readAt)));

    res.json({ success: true, message: "All notifications marked as read" });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to mark notifications as read" });
  }
});

// POST /notifications/:id/read
router.post("/:id/read", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(notificationsTable)
      .set({ readAt: new Date() })
      .where(and(eq(notificationsTable.id, stringParam(req, 'id')), eq(notificationsTable.userId, req.user!.id)));

    res.json({ success: true, message: "Notification marked as read" });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to mark notification as read" });
  }
});

export default router;
