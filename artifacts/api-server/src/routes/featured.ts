import { Router } from "express";
import { db } from "@workspace/db";
import { featuredListingsTable, listingsTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router = Router();

const FEATURED_PRICES: Record<string, number> = {
  "24h": 2,
  "3days": 5,
  "7days": 10,
};

const FEATURED_DURATIONS: Record<string, number> = {
  "24h": 24 * 60 * 60 * 1000,
  "3days": 3 * 24 * 60 * 60 * 1000,
  "7days": 7 * 24 * 60 * 60 * 1000,
};

// POST /featured
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const listingId = req.body.listingId ? String(req.body.listingId).trim().slice(0, 100) : "";
    const planType = req.body.planType ? String(req.body.planType).trim() : "";

    if (!listingId || !planType || !FEATURED_PRICES[planType]) {
      res.status(400).json({ error: "BadRequest", message: "listingId e planType válidos são obrigatórios." });
      return;
    }

    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.id, listingId), eq(listingsTable.userId, req.user!.id)))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Anúncio não encontrado." });
      return;
    }

    const expiresAt = new Date(Date.now() + FEATURED_DURATIONS[planType]!);

    await db.insert(featuredListingsTable).values({
      listingId,
      planType: planType as "24h" | "3days" | "7days",
      amountPaid: String(FEATURED_PRICES[planType]),
      expiresAt,
    });

    // TODO: Integrar pagamento via Mercado Pago
    res.status(201).json({
      paymentUrl: `https://www.mercadopago.com.br/checkout/featured-${listingId}`,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao comprar destaque");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
