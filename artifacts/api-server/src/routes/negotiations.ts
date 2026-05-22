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
import { eq, and, or, desc, sql, inArray } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { createPixPayment } from "../services/mercadopago.js";
import { logger } from "../lib/logger.js";

const router = Router();

function getPlatformFeePct(user: typeof usersTable.$inferSelect): number {
  const isPremium = user.premiumUntil ? user.premiumUntil > new Date() : false;
  if (user.sellerBadge === "legendary") return 5;
  if (user.sellerBadge === "diamond") return 8;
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
    // Counter-offer fields
    counterOfferAmount: n.counterOfferAmount !== null ? Number(n.counterOfferAmount) : null,
    counterOfferPct: n.counterOfferPct !== null ? Number(n.counterOfferPct) : null,
    counterOfferAt: n.counterOfferAt?.toISOString() ?? null,
    counterOfferExpiresAt: n.counterOfferExpiresAt?.toISOString() ?? null,
    counterOfferByUserId: n.counterOfferByUserId ?? null,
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
    const listingId = req.body.listingId ? String(req.body.listingId).trim().slice(0, 100) : "";
    if (!listingId) {
      res.status(400).json({ error: "BadRequest", message: "listingId é obrigatório." });
      return;
    }

    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.id, listingId), eq(listingsTable.status, "active")))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Anúncio não encontrado ou inativo." });
      return;
    }

    if (listing.userId === req.user!.id) {
      res.status(400).json({ error: "BadRequest", message: "Não é possível comprar seu próprio anúncio." });
      return;
    }

    const [seller] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, listing.userId))
      .limit(1);

    if (!seller) {
      res.status(404).json({ error: "NotFound", message: "Vendedor não encontrado." });
      return;
    }

    const feePct = getPlatformFeePct(seller);
    const amount = Number(listing.price);
    const feeAmount = (amount * feePct) / 100;
    const netAmount = amount - feeAmount;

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
    logger.error({ err }, "Erro ao criar negociação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// Helper: busca listing + buyer + seller em batch para uma lista de negociações
async function enrichNegotiations(negotiations: (typeof negotiationsTable.$inferSelect)[]) {
  if (negotiations.length === 0) return negotiations.map((n) => formatNegotiation(n));

  const listingIds = [...new Set(negotiations.map((n) => n.listingId))];
  const buyerIds   = [...new Set(negotiations.map((n) => n.buyerId))];
  const sellerIds  = [...new Set(negotiations.map((n) => n.sellerId))];
  const userIds    = [...new Set([...buyerIds, ...sellerIds])];

  const [listings, users] = await Promise.all([
    db.select({
      id: listingsTable.id,
      title: listingsTable.title,
      listingCode: listingsTable.listingCode,
      category: listingsTable.category,
    }).from(listingsTable).where(inArray(listingsTable.id, listingIds)),
    db.select({
      id: usersTable.id,
      name: usersTable.name,
    }).from(usersTable).where(inArray(usersTable.id, userIds)),
  ]);

  const listingMap = Object.fromEntries(listings.map((l) => [l.id, l]));
  const userMap    = Object.fromEntries(users.map((u) => [u.id, u]));

  return negotiations.map((n) =>
    formatNegotiation(n, {
      listing: listingMap[n.listingId] ?? undefined,
      buyer:   userMap[n.buyerId]      ?? undefined,
      seller:  userMap[n.sellerId]     ?? undefined,
    }),
  );
}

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

    const [countRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(negotiationsTable)
      .where(and(...conditions));

    const total = Number(countRow?.count ?? 0);

    const negotiations = await db
      .select()
      .from(negotiationsTable)
      .where(and(...conditions))
      .orderBy(desc(negotiationsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const enriched = await enrichNegotiations(negotiations);

    res.json({
      negotiations: enriched,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar negociações");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /negotiations/:id
router.get("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, stringParam(req, "id")))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.buyerId !== req.user!.id && negotiation.sellerId !== req.user!.id && req.user!.role !== "admin") {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado." });
      return;
    }

    const [listing] = await db
      .select({ id: listingsTable.id, title: listingsTable.title, listingCode: listingsTable.listingCode, category: listingsTable.category })
      .from(listingsTable).where(eq(listingsTable.id, negotiation.listingId)).limit(1);

    const [buyer] = await db
      .select({ id: usersTable.id, name: usersTable.name })
      .from(usersTable).where(eq(usersTable.id, negotiation.buyerId)).limit(1);

    const [seller] = await db
      .select({ id: usersTable.id, name: usersTable.name })
      .from(usersTable).where(eq(usersTable.id, negotiation.sellerId)).limit(1);

    res.json(formatNegotiation(negotiation, { listing, buyer, seller }));
  } catch (err) {
    logger.error({ err }, "Erro ao buscar negociação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/accept
router.post("/:id/accept", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.sellerId, req.user!.id)))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.status !== "pending_acceptance") {
      res.status(400).json({ error: "BadRequest", message: "Negociação não pode ser aceita no estado atual." });
      return;
    }

    const [buyer] = await db
      .select({ name: usersTable.name, cpf: usersTable.cpf })
      .from(usersTable)
      .where(eq(usersTable.id, negotiation.buyerId))
      .limit(1);

    if (!buyer) {
      res.status(404).json({ error: "NotFound", message: "Comprador não encontrado." });
      return;
    }

    const [listing] = await db
      .select({ title: listingsTable.title })
      .from(listingsTable)
      .where(eq(listingsTable.id, negotiation.listingId))
      .limit(1);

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
        status: "accepted",
        acceptedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao aceitar negociação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/pay  (comprador inicia pagamento após aceite)
router.post("/:id/pay", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.buyerId, req.user!.id)))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.status !== "accepted") {
      res.status(400).json({ error: "BadRequest", message: "Negociação não está no estado correto para pagamento." });
      return;
    }

    const [buyer] = await db
      .select({ name: usersTable.name, cpf: usersTable.cpf })
      .from(usersTable)
      .where(eq(usersTable.id, negotiation.buyerId))
      .limit(1);

    if (!buyer) {
      res.status(404).json({ error: "NotFound", message: "Comprador não encontrado." });
      return;
    }

    const [listing] = await db
      .select({ title: listingsTable.title })
      .from(listingsTable)
      .where(eq(listingsTable.id, negotiation.listingId))
      .limit(1);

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
        pixPaymentId: pix.paymentId,
        pixCopyPaste: pix.copyPaste,
        pixQrCode: pix.qrCodeBase64,
        pixExpiresAt: pix.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao gerar PIX");
    res.status(500).json({ error: "InternalError", message: "Falha ao gerar o PIX. Tente novamente." });
  }
});

// POST /negotiations/:id/reject
router.post("/:id/reject", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.sellerId, req.user!.id)))
      .limit(1);

    if (!negotiation || negotiation.status !== "pending_acceptance") {
      res.status(400).json({ error: "BadRequest", message: "Negociação não pode ser rejeitada." });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao rejeitar negociação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/pix-confirm
router.post("/:id/pix-confirm", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.buyerId, req.user!.id)))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.status !== "pix_pending") {
      res.status(400).json({ error: "BadRequest", message: "PIX não está pendente nesta negociação." });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({ status: "pix_confirmed", paidAt: new Date(), updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao confirmar PIX");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/proof
router.post("/:id/proof", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const screenshotUrl = req.body.screenshotUrl ? String(req.body.screenshotUrl).trim().slice(0, 500) : "";
    if (!screenshotUrl || !screenshotUrl.startsWith("https://")) {
      res.status(400).json({ error: "BadRequest", message: "screenshotUrl deve ser uma URL https:// válida." });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.sellerId, req.user!.id)))
      .limit(1);

    if (!negotiation || negotiation.status !== "pix_confirmed") {
      res.status(400).json({ error: "BadRequest", message: "Não é possível enviar comprovante neste estágio." });
      return;
    }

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
    logger.error({ err }, "Erro ao enviar comprovante");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/confirm
router.post("/:id/confirm", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(eq(negotiationsTable.id, stringParam(req, "id")), eq(negotiationsTable.buyerId, req.user!.id)))
      .limit(1);

    if (!negotiation || negotiation.status !== "proof_sent") {
      res.status(400).json({ error: "BadRequest", message: "Não é possível confirmar neste estágio." });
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

    await db
      .update(listingsTable)
      .set({ status: "sold", updatedAt: new Date() })
      .where(eq(listingsTable.id, negotiation.listingId));

    await db
      .update(usersTable)
      .set({
        sellerNegotiationsCount: sql`${usersTable.sellerNegotiationsCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(usersTable.id, negotiation.sellerId));

    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao confirmar negociação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/cancel
router.post("/:id/cancel", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(
        eq(negotiationsTable.id, stringParam(req, "id")),
        or(eq(negotiationsTable.buyerId, req.user!.id), eq(negotiationsTable.sellerId, req.user!.id)),
      ))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    const cancellableStatuses = ["pending_acceptance", "accepted", "pix_pending"];
    if (!cancellableStatuses.includes(negotiation.status)) {
      res.status(400).json({ error: "BadRequest", message: "Negociação não pode ser cancelada neste estágio." });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao cancelar negociação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/dispute
router.post("/:id/dispute", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const reason = req.body.reason ? String(req.body.reason).trim().slice(0, 1000) : "";
    const evidenceUrls = Array.isArray(req.body.evidenceUrls)
      ? (req.body.evidenceUrls as string[]).filter((u) => typeof u === "string" && u.startsWith("https://")).slice(0, 5)
      : null;

    if (!reason) {
      res.status(400).json({ error: "BadRequest", message: "Motivo da disputa é obrigatório." });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(and(
        eq(negotiationsTable.id, stringParam(req, "id")),
        or(eq(negotiationsTable.buyerId, req.user!.id), eq(negotiationsTable.sellerId, req.user!.id)),
      ))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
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
    logger.error({ err }, "Erro ao abrir disputa");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── Counter-offer endpoints ─────────────────────────────────────────────────

// POST /negotiations/:id/counter-offer
// Comprador OU vendedor fazem contra-proposta após aceite (status "accepted")
router.post("/:id/counter-offer", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const discountPctRaw = Number(req.body.discountPct);
    if (!Number.isFinite(discountPctRaw) || discountPctRaw < 1 || discountPctRaw > 30) {
      res.status(400).json({ error: "BadRequest", message: "discountPct deve ser um número entre 1 e 30." });
      return;
    }
    const discountPct = Math.round(discountPctRaw * 100) / 100;

    const negId = stringParam(req, "id");
    const userId = req.user!.id;

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(
        and(
          eq(negotiationsTable.id, negId),
          or(eq(negotiationsTable.buyerId, userId), eq(negotiationsTable.sellerId, userId)),
        ),
      )
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.status !== "accepted") {
      res.status(400).json({ error: "BadRequest", message: "Contra-proposta só pode ser feita após o aceite da negociação." });
      return;
    }

    if (negotiation.counterOfferAt !== null) {
      res.status(400).json({ error: "BadRequest", message: "Já existe uma contra-proposta ativa. Aguarde a resposta." });
      return;
    }

    const originalAmount = Number(negotiation.amount);
    const discountAmount = (originalAmount * discountPct) / 100;
    const counterOfferAmount = Math.round((originalAmount - discountAmount) * 100) / 100;
    const counterOfferExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        counterOfferAmount: String(counterOfferAmount),
        counterOfferPct: String(discountPct),
        counterOfferAt: new Date(),
        counterOfferExpiresAt,
        counterOfferByUserId: userId,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    logger.info({ negotiationId: negotiation.id, discountPct, userId }, "Contra-proposta enviada");
    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao enviar contra-proposta");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/accept-counter
// A parte que NÃO fez a contra-proposta a aceita → atualiza valor, limpa campos, permanece "accepted"
router.post("/:id/accept-counter", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negId = stringParam(req, "id");
    const userId = req.user!.id;

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(
        and(
          eq(negotiationsTable.id, negId),
          or(eq(negotiationsTable.buyerId, userId), eq(negotiationsTable.sellerId, userId)),
        ),
      )
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.status !== "accepted" || !negotiation.counterOfferAmount) {
      res.status(400).json({ error: "BadRequest", message: "Nenhuma contra-proposta ativa para aceitar." });
      return;
    }

    // Apenas quem NÃO fez a proposta pode aceitar
    if (negotiation.counterOfferByUserId === userId) {
      res.status(403).json({ error: "Forbidden", message: "Você não pode aceitar sua própria contra-proposta." });
      return;
    }

    if (negotiation.counterOfferExpiresAt && negotiation.counterOfferExpiresAt < new Date()) {
      res.status(400).json({ error: "BadRequest", message: "Contra-proposta expirada." });
      return;
    }

    // Recalcular taxas com o novo valor
    const [seller] = await db.select().from(usersTable).where(eq(usersTable.id, negotiation.sellerId)).limit(1);
    const feePct = seller ? getPlatformFeePct(seller) : Number(negotiation.platformFeePct);
    const newAmount = Number(negotiation.counterOfferAmount);
    const feeAmount = Math.round((newAmount * feePct) / 100 * 100) / 100;
    const netAmount = Math.round((newAmount - feeAmount) * 100) / 100;

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        amount: String(newAmount),
        platformFeePct: String(feePct),
        platformFeeAmount: String(feeAmount),
        netAmount: String(netAmount),
        // Manter "accepted" — comprador ainda precisa clicar em "Pagar"
        counterOfferAmount: null,
        counterOfferPct: null,
        counterOfferAt: null,
        counterOfferExpiresAt: null,
        counterOfferByUserId: null,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    logger.info({ negotiationId: negotiation.id, newAmount }, "Contra-proposta aceita");
    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao aceitar contra-proposta");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /negotiations/:id/reject-counter
// Rejeita a contra-proposta → limpa campos, permanece "accepted" para nova rodada
router.post("/:id/reject-counter", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negId = stringParam(req, "id");
    const userId = req.user!.id;

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(
        and(
          eq(negotiationsTable.id, negId),
          or(eq(negotiationsTable.buyerId, userId), eq(negotiationsTable.sellerId, userId)),
        ),
      )
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada." });
      return;
    }

    if (negotiation.status !== "accepted" || !negotiation.counterOfferAmount) {
      res.status(400).json({ error: "BadRequest", message: "Nenhuma contra-proposta ativa para rejeitar." });
      return;
    }

    if (negotiation.counterOfferByUserId === userId) {
      res.status(403).json({ error: "Forbidden", message: "Você não pode rejeitar sua própria contra-proposta." });
      return;
    }

    const [updated] = await db
      .update(negotiationsTable)
      .set({
        counterOfferAmount: null,
        counterOfferPct: null,
        counterOfferAt: null,
        counterOfferExpiresAt: null,
        counterOfferByUserId: null,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiation.id))
      .returning();

    logger.info({ negotiationId: negotiation.id }, "Contra-proposta rejeitada");
    res.json(formatNegotiation(updated!));
  } catch (err) {
    logger.error({ err }, "Erro ao rejeitar contra-proposta");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
