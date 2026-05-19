import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { uploadImage } from "../services/cloudinary.js";
import {
  usersTable,
  banRecordsTable,
  reviewsTable,
  adminVerificationsTable,
  xpEventsTable,
} from "@workspace/db/schema";
import { eq, or, desc, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { formatUser } from "./auth.js";
import { logger } from "../lib/logger.js";
import { awardXp } from "../lib/xp.js";

const router = Router();

// GET /users/:id
router.get("/:id", async (req, res) => {
  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, stringParam(req, 'id')))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "User not found" });
      return;
    }

    const isPremium = user.premiumUntil ? user.premiumUntil > new Date() : false;
    const sellerRatingAvg =
      user.sellerRatingCount > 0
        ? user.sellerRatingSum / user.sellerRatingCount
        : null;
    const buyerRatingAvg =
      user.buyerRatingCount > 0
        ? user.buyerRatingSum / user.buyerRatingCount
        : null;

    res.json({
      id: user.id,
      name: user.name,
      profilePhotoUrl: user.profilePhotoUrl,
      verificationStatus: user.verificationStatus,
      sellerBadge: user.sellerBadge,
      buyerBadge: user.buyerBadge,
      xp: user.xp,
      sellerNegotiationsCount: user.sellerNegotiationsCount,
      buyerNegotiationsCount: user.buyerNegotiationsCount,
      sellerRatingAvg,
      buyerRatingAvg,
      isPremium,
      isOnline: false, // Firebase handles real-time presence
      createdAt: user.createdAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, "Erro em /users");
    res.status(500).json({ error: "InternalError", message: "Failed to get user" });
  }
});

// POST /users/me/push-token — saves Expo push token for notifications
router.post("/me/push-token", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { expoPushToken } = req.body as { expoPushToken?: string };
    if (!expoPushToken) {
      res.status(400).json({ error: "BadRequest", message: "expoPushToken required" });
      return;
    }

    await db
      .update(usersTable)
      .set({ expoPushToken, updatedAt: new Date() })
      .where(eq(usersTable.id, req.user!.id));

    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Erro em /users");
    res.status(500).json({ error: "InternalError", message: "Failed to save push token" });
  }
});

// PUT /users/me
router.put("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { name, profilePhotoUrl, profilePhotoDataUri } = req.body;
    const updates: Partial<typeof usersTable.$inferInsert> = { updatedAt: new Date() };

    if (name !== undefined) {
      const cleanName = String(name).trim().slice(0, 120);
      if (cleanName.length < 2) {
        res.status(400).json({ error: "BadRequest", message: "Nome deve ter pelo menos 2 caracteres" });
        return;
      }
      updates.name = cleanName;
    }

    if (profilePhotoDataUri !== undefined) {
      // Accept base64 data URI and upload to Cloudinary
      const cleanDataUri = String(profilePhotoDataUri).trim();
      if (!cleanDataUri.startsWith("data:image/")) {
        res.status(400).json({ error: "BadRequest", message: "dataUri de foto inválido." });
        return;
      }
      try {
        const result = await uploadImage(cleanDataUri, "mercadogame/profile-photos");
        updates.profilePhotoUrl = result.url;
      } catch (uploadErr) {
        logger.error({ uploadErr }, "Falha ao fazer upload de foto de perfil");
        res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
        return;
      }
    } else if (profilePhotoUrl !== undefined) {
      const cleanUrl = String(profilePhotoUrl).trim().slice(0, 500);
      // Aceita vazio (remover foto) ou URL válida começando com https://
      if (cleanUrl && !cleanUrl.startsWith("https://")) {
        res.status(400).json({ error: "BadRequest", message: "URL da foto deve começar com https://" });
        return;
      }
      updates.profilePhotoUrl = cleanUrl || null;
    }

    const [updated] = await db
      .update(usersTable)
      .set(updates)
      .where(eq(usersTable.id, req.user!.id))
      .returning();

    res.json(formatUser(updated!));

    // ── XP: perfil completo (foto + nome ≥ 2 palavras + CPF) ─────────────
    if (updated) {
      const hasPhoto = !!updated.profilePhotoUrl;
      const hasFullName = updated.name.trim().split(" ").length >= 2;
      const hasCpf = !!updated.cpf;
      if (hasPhoto && hasFullName && hasCpf) {
        awardXp(req.user!.id, "profile_complete", 75).catch(() => {});
      }
    }
  } catch (err) {
    logger.error({ err }, "Erro ao atualizar perfil");
    res.status(500).json({ error: "InternalError", message: "Falha ao atualizar perfil" });
  }
});

// GET /users/:id/reviews
router.get("/:id/reviews", async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;
    const role = req.query["role"] as string | undefined;

    const conditions = [eq(reviewsTable.reviewedId, stringParam(req, 'id'))];
    if (role === "buyer" || role === "seller") {
      conditions.push(eq(reviewsTable.role, role));
    }

    const reviews = await db
      .select({
        id: reviewsTable.id,
        negotiationId: reviewsTable.negotiationId,
        reviewerId: reviewsTable.reviewerId,
        reviewedId: reviewsTable.reviewedId,
        role: reviewsTable.role,
        rating: reviewsTable.rating,
        comment: reviewsTable.comment,
        reviewerName: usersTable.name,
        createdAt: reviewsTable.createdAt,
      })
      .from(reviewsTable)
      .innerJoin(usersTable, eq(usersTable.id, reviewsTable.reviewerId))
      .where(and(...conditions))
      .orderBy(desc(reviewsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const [user] = await db
      .select({
        sellerRatingSum: usersTable.sellerRatingSum,
        sellerRatingCount: usersTable.sellerRatingCount,
        buyerRatingSum: usersTable.buyerRatingSum,
        buyerRatingCount: usersTable.buyerRatingCount,
      })
      .from(usersTable)
      .where(eq(usersTable.id, stringParam(req, 'id')))
      .limit(1);

    let averageRating: number | null = null;
    if (user) {
      if (role === "seller" && user.sellerRatingCount > 0) {
        averageRating = user.sellerRatingSum / user.sellerRatingCount;
      } else if (role === "buyer" && user.buyerRatingCount > 0) {
        averageRating = user.buyerRatingSum / user.buyerRatingCount;
      } else {
        const totalSum = user.sellerRatingSum + user.buyerRatingSum;
        const totalCount = user.sellerRatingCount + user.buyerRatingCount;
        if (totalCount > 0) averageRating = totalSum / totalCount;
      }
    }

    res.json({
      reviews: reviews.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
      total: reviews.length,
      page,
      totalPages: Math.ceil(reviews.length / limit),
      averageRating,
    });
  } catch (err) {
    logger.error({ err }, "Erro em /users");
    res.status(500).json({ error: "InternalError", message: "Failed to get reviews" });
  }
});

// GET /users/:id/stats
router.get("/:id/stats", async (req, res) => {
  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, stringParam(req, 'id')))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "User not found" });
      return;
    }

    const sellerRatingAvg =
      user.sellerRatingCount > 0
        ? user.sellerRatingSum / user.sellerRatingCount
        : null;
    const buyerRatingAvg =
      user.buyerRatingCount > 0
        ? user.buyerRatingSum / user.buyerRatingCount
        : null;
    const totalNegotiations = user.sellerNegotiationsCount + user.buyerNegotiationsCount;
    const disputeRate = totalNegotiations > 0 ? user.disputesLost / totalNegotiations : 0;

    res.json({
      userId: user.id,
      totalVolume: 0,
      sellerNegotiationsCount: user.sellerNegotiationsCount,
      buyerNegotiationsCount: user.buyerNegotiationsCount,
      sellerRatingAvg,
      buyerRatingAvg,
      disputeRate,
      memberSince: user.createdAt.toISOString(),
      monthlyRank: null,
    });
  } catch (err) {
    logger.error({ err }, "Erro em /users");
    res.status(500).json({ error: "InternalError", message: "Failed to get stats" });
  }
});

// POST /users/me/card-photo
router.post("/me/card-photo", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { photoUrl, dataUri, isExpressVerification } = req.body;

    let finalUrl: string | undefined = photoUrl;

    // If a base64 data URI is provided, upload it to Cloudinary
    if (dataUri && !photoUrl) {
      try {
        const result = await uploadImage(dataUri, "mercadogame/card-photos");
        finalUrl = result.url;
      } catch {
        // Fall back to the raw URL if Cloudinary is not configured
      }
    }

    if (!finalUrl) {
      res.status(400).json({ error: "BadRequest", message: "photoUrl or dataUri is required" });
      return;
    }

    await db
      .update(usersTable)
      .set({
        cardPhotoUrl: finalUrl,
        verificationStatus: "pending",
        isExpressVerification: isExpressVerification ?? false,
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, req.user!.id));

    res.json({ success: true, photoUrl: finalUrl, message: "Card photo uploaded, verification pending" });
  } catch (err) {
    logger.error({ err }, "Erro em /users");
    res.status(500).json({ error: "InternalError", message: "Failed to upload card photo" });
  }
});

// POST /users/check-cpf
router.post("/check-cpf", async (req, res) => {
  try {
    const { cpf } = req.body;
    const banned = await db
      .select()
      .from(banRecordsTable)
      .where(eq(banRecordsTable.cpf, cpf))
      .limit(1);

    const taken = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.cpf, cpf))
      .limit(1);

    res.json({
      available: banned.length === 0 && taken.length === 0,
      banned: banned.length > 0,
    });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Check failed" });
  }
});

// POST /users/check-phone
router.post("/check-phone", async (req, res) => {
  try {
    const { phone } = req.body;
    const banned = await db
      .select()
      .from(banRecordsTable)
      .where(eq(banRecordsTable.phone, phone))
      .limit(1);

    const taken = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.phone, phone))
      .limit(1);

    res.json({
      available: banned.length === 0 && taken.length === 0,
      banned: banned.length > 0,
    });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Check failed" });
  }
});

export default router;
