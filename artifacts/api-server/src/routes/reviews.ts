import { Router } from "express";
import { db } from "@workspace/db";
import { reviewsTable, negotiationsTable, usersTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { awardXp } from "../lib/xp.js";

const router = Router();

// POST /reviews
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { negotiationId, rating, comment } = req.body;

    if (!negotiationId || !rating) {
      res.status(400).json({ error: "BadRequest", message: "negotiationId and rating are required" });
      return;
    }

    const ratingNum = Number(rating);
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      res.status(400).json({ error: "BadRequest", message: "Rating deve ser um inteiro entre 1 e 5" });
      return;
    }

    // Sanitiza comentário — máximo 500 chars, sem quebras de linha excessivas
    const cleanComment = comment
      ? String(comment).trim().slice(0, 500)
      : null;

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation || negotiation.status !== "completed") {
      res.status(400).json({ error: "BadRequest", message: "Negotiation not found or not completed" });
      return;
    }

    const isBuyer = negotiation.buyerId === req.user!.id;
    const isSeller = negotiation.sellerId === req.user!.id;

    if (!isBuyer && !isSeller) {
      res.status(403).json({ error: "Forbidden", message: "Access denied" });
      return;
    }

    // Check if already reviewed
    const existing = await db
      .select()
      .from(reviewsTable)
      .where(and(eq(reviewsTable.negotiationId, negotiationId), eq(reviewsTable.reviewerId, req.user!.id)))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "Conflict", message: "Already reviewed this negotiation" });
      return;
    }

    const role = isBuyer ? "buyer" : "seller";
    const reviewedId = isBuyer ? negotiation.sellerId : negotiation.buyerId;

    const [review] = await db
      .insert(reviewsTable)
      .values({ negotiationId, reviewerId: req.user!.id, reviewedId, role, rating: ratingNum, comment: cleanComment })
      .returning();

    // Update rating sums
    const [reviewed] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, reviewedId))
      .limit(1);

    if (reviewed) {
      if (role === "buyer") {
        // Buyer reviews seller → update seller stats
        await db
          .update(usersTable)
          .set({
            sellerRatingSum: reviewed.sellerRatingSum + rating,
            sellerRatingCount: reviewed.sellerRatingCount + 1,
            updatedAt: new Date(),
          })
          .where(eq(usersTable.id, reviewedId));
      } else {
        // Seller reviews buyer → update buyer stats
        await db
          .update(usersTable)
          .set({
            buyerRatingSum: reviewed.buyerRatingSum + rating,
            buyerRatingCount: reviewed.buyerRatingCount + 1,
            updatedAt: new Date(),
          })
          .where(eq(usersTable.id, reviewedId));
      }
    }

    const [reviewer] = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    res.status(201).json({
      id: review!.id,
      negotiationId: review!.negotiationId,
      reviewerId: review!.reviewerId,
      reviewedId: review!.reviewedId,
      role: review!.role,
      rating: review!.rating,
      comment: review!.comment ?? null,
      reviewerName: reviewer?.name ?? "Unknown",
      createdAt: review!.createdAt.toISOString(),
    });

    // ── XP: avaliação enviada (+20 XP, recorrente) ────────────────────────
    awardXp(req.user!.id, "review_sent", 20, { negotiationId, role }).catch(() => {});
  } catch (err) {
    logger.error({ err }, "Erro ao criar avaliação");
    res.status(500).json({ error: "InternalError", message: "Falha ao enviar avaliação" });
  }
});

export default router;
