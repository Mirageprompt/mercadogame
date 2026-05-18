import { Router } from "express";
import { db } from "@workspace/db";
import { subscriptionsTable, usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";

const router = Router();

// GET /subscriptions/me
router.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [subscription] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userId, req.user!.id))
      .limit(1);

    const [user] = await db
      .select({ premiumUntil: usersTable.premiumUntil })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    const isPremium = user?.premiumUntil ? user.premiumUntil > new Date() : false;

    res.json({
      subscription: subscription
        ? {
            id: subscription.id,
            userId: subscription.userId,
            plan: subscription.plan,
            status: subscription.status,
            currentPeriodStart: subscription.currentPeriodStart?.toISOString() ?? null,
            currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
            cancelledAt: subscription.cancelledAt?.toISOString() ?? null,
            createdAt: subscription.createdAt.toISOString(),
          }
        : null,
      isPremium,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get subscription" });
  }
});

// POST /subscriptions
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { plan } = req.body;

    if (plan !== "premium") {
      res.status(400).json({ error: "BadRequest", message: "Invalid plan" });
      return;
    }

    const [subscription] = await db
      .insert(subscriptionsTable)
      .values({
        userId: req.user!.id,
        plan: "premium",
        status: "pending",
      })
      .returning();

    // TODO: Integrate Mercado Pago Subscriptions API
    // Return placeholder payment URL until Mercado Pago is configured
    res.status(201).json({
      paymentUrl: `https://www.mercadopago.com.br/subscriptions/${subscription!.id}`,
      subscriptionId: subscription!.id,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to create subscription" });
  }
});

// POST /subscriptions/cancel
router.post("/cancel", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(subscriptionsTable)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(subscriptionsTable.userId, req.user!.id));

    res.json({ success: true, message: "Subscription cancelled" });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to cancel subscription" });
  }
});

export default router;
