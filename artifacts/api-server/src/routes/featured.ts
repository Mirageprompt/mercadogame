import { Router } from "express";
import { db } from "@workspace/db";
import { featuredListingsTable, listingsTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";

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
    const { listingId, planType } = req.body;

    if (!listingId || !planType || !FEATURED_PRICES[planType]) {
      res.status(400).json({ error: "BadRequest", message: "Invalid request" });
      return;
    }

    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.id, listingId), eq(listingsTable.userId, req.user!.id)))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Listing not found" });
      return;
    }

    const expiresAt = new Date(Date.now() + FEATURED_DURATIONS[planType]!);

    await db.insert(featuredListingsTable).values({
      listingId,
      planType: planType as "24h" | "3days" | "7days",
      amountPaid: String(FEATURED_PRICES[planType]),
      expiresAt,
    });

    // TODO: Integrate Mercado Pago payment
    res.status(201).json({
      paymentUrl: `https://www.mercadopago.com.br/checkout/featured-${listingId}`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to purchase featured" });
  }
});

export default router;
