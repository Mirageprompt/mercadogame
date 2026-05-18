import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { chatMessagesTable, negotiationsTable, usersTable } from "@workspace/db/schema";
import { eq, and, or, desc, ne } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { sendPushNotification } from "../services/push-notifications.js";

const router = Router();

function formatMessage(m: typeof chatMessagesTable.$inferSelect) {
  return {
    id: m.id,
    negotiationId: m.negotiationId,
    senderId: m.senderId,
    messageType: m.messageType,
    content: m.content,
    imageUrl: m.imageUrl ?? null,
    isRead: m.isRead,
    createdAt: m.createdAt.toISOString(),
  };
}

// GET /chat/:negotiationId/messages
router.get("/:negotiationId/messages", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "negotiationId");

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    const isParticipant =
      negotiation.buyerId === req.user!.id ||
      negotiation.sellerId === req.user!.id ||
      req.user!.role === "admin";

    if (!isParticipant) {
      res.status(403).json({ error: "Forbidden", message: "Access denied" });
      return;
    }

    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(100, Number(req.query["limit"]) || 50);
    const offset = (page - 1) * limit;

    const messages = await db
      .select()
      .from(chatMessagesTable)
      .where(eq(chatMessagesTable.negotiationId, negotiationId))
      .orderBy(desc(chatMessagesTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      messages: messages.map(formatMessage).reverse(),
      total: messages.length,
      page,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get messages" });
  }
});

// POST /chat/:negotiationId/messages
router.post("/:negotiationId/messages", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "negotiationId");
    const { content, messageType, imageUrl } = req.body;

    if (!content) {
      res.status(400).json({ error: "BadRequest", message: "content is required" });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    const isParticipant =
      negotiation.buyerId === req.user!.id || negotiation.sellerId === req.user!.id;

    if (!isParticipant) {
      res.status(403).json({ error: "Forbidden", message: "Access denied" });
      return;
    }

    const [message] = await db
      .insert(chatMessagesTable)
      .values({
        negotiationId,
        senderId: req.user!.id,
        messageType: messageType ?? "text",
        content,
        imageUrl: imageUrl ?? null,
      })
      .returning();

    res.status(201).json(formatMessage(message!));

    // ── Send push notification to the other participant (async, non-blocking) ──
    try {
      const otherUserId =
        negotiation.buyerId === req.user!.id
          ? negotiation.sellerId
          : negotiation.buyerId;

      const [otherUser] = await db
        .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, otherUserId))
        .limit(1);

      if (otherUser?.expoPushToken) {
        const senderName = req.user!.name ?? "Alguém";
        const preview =
          messageType === "image" ? "📷 Enviou uma imagem" : content.slice(0, 80);

        await sendPushNotification(otherUser.expoPushToken, {
          title: `💬 ${senderName}`,
          body: preview,
          data: { negotiationId, screen: "chat" },
        });
      }
    } catch (pushErr) {
      console.error("[Chat] Failed to send push notification:", pushErr);
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to send message" });
  }
});

// POST /chat/:negotiationId/read — mark all messages as read for the caller
router.post("/:negotiationId/read", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "negotiationId");

    await db
      .update(chatMessagesTable)
      .set({ isRead: true })
      .where(
        and(
          eq(chatMessagesTable.negotiationId, negotiationId),
          or(
            eq(chatMessagesTable.senderId, req.user!.id),
          ),
        ),
      );

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to mark messages as read" });
  }
});

export default router;
