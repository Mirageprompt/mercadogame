import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import {
  negotiationsTable,
  listingsTable,
  usersTable,
  reviewsTable,
  disputesTable,
} from "@workspace/db/schema";
import { eq, and, or, desc, sql } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { createPixPayment } from "../services/mercadopago.js";

const router = Router();

function getPlatformFeePct(user: typeof usersTable.$inferSelect): number {
  const isPremium = user.premiumUntil ? user.premiumUntil > new Date() : false;
  if (user.sellerBadge === "legendary") return isPremium ? 5 : 5;
  if (user.sellerBadge === "diamond") return isPremium ? 8 : 8;
  if (isPremium) return 10;
  return 12;
}

function formatNegotiation(
  n: typeof negotiationsTable.$inferSelect,
  extras?: { listing?: object; buyer?: object; seller?: object },
) {
  return {
    id: n.id,
    listingId: n.listingId,
    buyerId: n.buyerId,
    sellerId: n.sellerId,
    amount: Number(n.amount),
    platformFeePct: Number(n.platformFeePct),
    platformFeeAmount: Number(n.platformFeeAmount),
    netAmount: Number(n.netAmount),
    status: n.status,
    pixQrCode: n.pixQrCode,
    pixCopyPaste: n.pixCopyPaste,
    pixExpiresAt: n.pixExpiresAt?.toISOString() ?? null,
    proofScreenshotUrl: n.proofScreenshotUrl,
    proofSentAt: n.proofSentAt?.toISOString() ?? null,
    autoReleaseAt: n.autoReleaseAt?.toISOString() ?? null,
    acceptedAt: n.acceptedAt?.toISOString() ?? null,
    paidAt: n.paidAt?.toISOString() ?? null,
    confirmedAt: n.confirmedAt?.toISOString() ?? null,
    completedAt: n.completedAt?.toISOString() ?? null,
    cancelledAt: n.cancelledAt?.toISOString() ?? null,
    listing: extras?.listing ?? null,
    buyer: extras?.buyer ?? null,
    seller: extras?.seller ?? null,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

// POST /negotiations
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { listingId } = req.body;
    if (!listingId) {
      res.status(400).json({ error: "BadRequest", message: "listingId is required" });
      return;
    }

    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.id, listingId), eq(listingsTable.status, "active")))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Listing not found or inactive" });
      return;
    }

    if (listing.userId === req.user!.id) {
      res.status(400).json({ error: "BadRequest", message: "Cannot buy your own listing" });
      return;
    }

    const [seller] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, listing.userId))
      .limit(1);

    if (!seller) {
      res.status(404).json({ error: "NotFound", message: "Seller not found" });
      return;
    }

    const feePct = getPlatformFeePct(seller);
    const amount = Number(listing.price);
    const feeAmount = (amount * feePct) / 100;
    const netAmount = amount - feeAmount;

    // 5 minute acceptance window
    const acceptanceDeadline = new Date(Date.now() + 5 * 60 * 1000);

    const [negotiation] = await db
      .insert(negotiationsTable)
      .values({
        listingId,
        buyerId: req.user!.id,
        sellerId: listing.userId,
        amount: String(amount),
        platformFeePct: String(feePct),
        platformFeeAmount: String(feeAmount),
        netAmount: String(netAmount),
        status: "pending_acceptance",
        pixExpiresAt: acceptanceDeadline,
      })
      .returning();

    res.status(201).json(formatNegotiation(negotiation!));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to create negotiation" });
  }
});

// GET /negotiations/mine
router.get("/mine", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;

    const conditions = [
      or(
        eq(negotiationsTable.buyerId, req.user!.id),
        eq(negotiationsTable.sellerId, req.user!.id),
      ),
    ];

    const negotiations = await db
      .select()
      .from(negotiationsTable)
      .where(and(...conditions))
      .orderBy(desc(negotiationsTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      negotiations: negotiations.map((n) => formatNegotiation(n)),
      total: negotiations.length,
      page,
      totalPages: Math.ceil(negotiations.length / limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get negotiations" });
  }
});

// GET /negotiations/:id
router.get("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, stringParam(req, 'id')))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    if (negotiation.buyerId !== req.user!.id && negotiation.sellerId !== req.user!.id && req.user!.role !== "admin") {
      res.status(403).json({ error: "Forbidden", message: "Access denied" });
      return;
    }

    res.json(formatNegotiation(negotiation));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get negotiation" });
  }
});

// POST /negotiations/:id/accept
router.post("/:id/accept", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    // Busca negociação
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.sellerId, req.user!.id)))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    if (negotiation.status !== "pending_acceptance") {
      res.status(400).json({ error: "BadRequest", message: "Negotiation cannot be accepted" });
      return;
    }

    // Busca dados do comprador (CPF obrigatório para o PIX)
    const [buyer] = await db
      .select({ name: usersTable.name, cpf: usersTable.cpf })
      .from(usersTable)
      .where(eq(usersTable.id, negotiation.buyerId))
      .limit(1);

    if (!buyer) {
      res.status(404).json({ error: "NotFound", message: "Buyer not found" });
      return;
    }

    // Busca título do anúncio para a descrição do pagamento
    const [listing] = await db
      .select({ title: listingsTable.title })
      .from(listingsTable)
      .where(eq(listingsTable.id, negotiation.listingId))
      .limit(1);

    // Gera o pagamento PIX real via Mercado Pago
    const pix = await createPixPayment({
      negotiationId: negotiation.id,
      amount: Number(negotiation.amount),
      description: listing?.title
        ? `MercadoGame: ${listing.title.slice(0, 60)}`
        : "Compra no MercadoGame",
      buyerCpf: buyer.cpf,
      buyerName: buyer.name,
    });

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        status: "pix_pending",
        acceptedAt: new Date(),
        pixPaymentId: pix.paymentId,
        pixCopyPaste: pix.copyPaste,
        pixQrCode: pix.qrCodeBase64,
        pixExpiresAt: pix.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err: any) {
    console.error("[accept] Erro ao gerar PIX:", err?.message ?? err);
    res.status(500).json({ error: "InternalError", message: "Falha ao gerar o PIX. Tente novamente." });
  }
});

// POST /negotiations/:id/reject
router.post("/:id/reject", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, 'id')), eq(negotiationsTable.sellerId, req.user!.id)))
      .limit(1);

    if (!negotiation || negotiation.status !== "pending_acceptance") {
      res.status(400).json({ error: "BadRequest", message: "Cannot reject negotiation" });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to reject negotiation" });
  }
});

// POST /negotiations/:id/pix-confirm — marks PIX as received (pix_pending → pix_confirmed)
router.post("/:id/pix-confirm", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(
        and(
          eq(negotiationsTable.id, stringParam(req, "id")),
          eq(negotiationsTable.buyerId, req.user!.id),
        ),
      )
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    if (negotiation.status !== "pix_pending") {
      res.status(400).json({ error: "BadRequest", message: "PIX is not pending on this negotiation" });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        status: "pix_confirmed",
        paidAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to confirm PIX" });
  }
});

// POST /negotiations/:id/proof
router.post("/:id/proof", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { screenshotUrl } = req.body;
    if (!screenshotUrl) {
      res.status(400).json({ error: "BadRequest", message: "screenshotUrl is required" });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, 'id')), eq(negotiationsTable.sellerId, req.user!.id)))
      .limit(1);

    if (!negotiation || negotiation.status !== "pix_confirmed") {
      res.status(400).json({ error: "BadRequest", message: "Cannot submit proof at this stage" });
      return;
    }

    // Auto-release in 15 minutes if buyer does not confirm
    const autoReleaseAt = new Date(Date.now() + 15 * 60 * 1000);

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        status: "proof_sent",
        proofScreenshotUrl: screenshotUrl,
        proofSentAt: new Date(),
        autoReleaseAt,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to submit proof" });
  }
});

// POST /negotiations/:id/confirm
router.post("/:id/confirm", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, 'id')), eq(negotiationsTable.buyerId, req.user!.id)))
      .limit(1);

    if (!negotiation || negotiation.status !== "proof_sent") {
      res.status(400).json({ error: "BadRequest", message: "Cannot confirm at this stage" });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        status: "completed",
        confirmedAt: new Date(),
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    // Update listing to sold
    await db
      .update(listingsTable)
      .set({ status: "sold", updatedAt: new Date() })
      .where(eq(listingsTable.id, negotiation.listingId));

    // Increment seller completed negotiations count
    await db
      .update(usersTable)
      .set({
        sellerNegotiationsCount: sql`${usersTable.sellerNegotiationsCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, negotiation.sellerId));

    res.json(formatNegotiation(updated!));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to confirm negotiation" });
  }
});

// POST /negotiations/:id/cancel
router.post("/:id/cancel", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(
        eq(negotiationsTable.id, stringParam(req, 'id')),
        or(
          eq(negotiationsTable.buyerId, req.user!.id),
          eq(negotiationsTable.sellerId, req.user!.id),
        ),
      ))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    const cancellableStatuses = ["pending_acceptance", "accepted", "pix_pending"];
    if (!cancellableStatuses.includes(negotiation.status)) {
      res.status(400).json({ error: "BadRequest", message: "Negotiation cannot be cancelled at this stage" });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to cancel negotiation" });
  }
});

// POST /negotiations/:id/dispute
router.post("/:id/dispute", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { reason, evidenceUrls } = req.body;
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(
        eq(negotiationsTable.id, stringParam(req, 'id')),
        or(
          eq(negotiationsTable.buyerId, req.user!.id),
          eq(negotiationsTable.sellerId, req.user!.id),
        ),
      ))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negotiation not found" });
      return;
    }

    await db.insert(disputesTable).values({
      negotiationId: negotiation.id,
      openedBy: req.user!.id,
      reason,
      evidenceUrls: evidenceUrls ? JSON.stringify(evidenceUrls) : null,
    });

    const [updated] = await db
      .update(negotiationsTable)
      .set({ status: "disputed", updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to open dispute" });
  }
});

export default router;
