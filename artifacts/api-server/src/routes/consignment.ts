import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { consignmentItemsTable, usersTable, subscriptionsTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";

const router = Router();

async function checkPremium(userId: string): Promise<boolean> {
  const [user] = await db
    .select({ premiumUntil: usersTable.premiumUntil })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);
  return user?.premiumUntil ? user.premiumUntil > new Date() : false;
}

// GET /consignments
router.get("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const items = await db
      .select()
      .from(consignmentItemsTable)
      .where(eq(consignmentItemsTable.ownerId, req.user!.id));

    res.json({
      items: items.map((i) => ({
        id: i.id,
        ownerId: i.ownerId,
        title: i.title,
        description: i.description,
        minPrice: Number(i.minPrice),
        maxPrice: Number(i.maxPrice),
        ownerPixKey: i.ownerPixKey,
        status: i.status,
        listingId: i.listingId ?? null,
        notes: i.notes ?? null,
        createdAt: i.createdAt.toISOString(),
        expiresAt: i.expiresAt.toISOString(),
      })),
      total: items.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get consignments" });
  }
});

// POST /consignments
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const isPremium = await checkPremium(req.user!.id);
    if (!isPremium) {
      res.status(403).json({
        error: "PremiumRequired",
        message: "Garagem consignment requires a Premium subscription",
      });
      return;
    }

    // Check slot limit (max 5)
    const activeItems = await db
      .select()
      .from(consignmentItemsTable)
      .where(
        and(
          eq(consignmentItemsTable.ownerId, req.user!.id),
          eq(consignmentItemsTable.status, "listed"),
        ),
      );

    if (activeItems.length >= 5) {
      res.status(403).json({
        error: "SlotLimitReached",
        message: "Maximum 5 active consignment items allowed",
      });
      return;
    }

    const { title, description, minPrice, maxPrice, ownerPixKey } = req.body;

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days

    const [item] = await db
      .insert(consignmentItemsTable)
      .values({
        ownerId: req.user!.id,
        title,
        description,
        minPrice: String(minPrice),
        maxPrice: String(maxPrice),
        ownerPixKey,
        expiresAt,
      })
      .returning();

    res.status(201).json({
      id: item!.id,
      ownerId: item!.ownerId,
      title: item!.title,
      description: item!.description,
      minPrice: Number(item!.minPrice),
      maxPrice: Number(item!.maxPrice),
      ownerPixKey: item!.ownerPixKey,
      status: item!.status,
      listingId: item!.listingId ?? null,
      notes: item!.notes ?? null,
      createdAt: item!.createdAt.toISOString(),
      expiresAt: item!.expiresAt.toISOString(),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to create consignment" });
  }
});

// DELETE /consignments/:id
router.delete("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(consignmentItemsTable)
      .set({ status: "returned" })
      .where(
        and(
          eq(consignmentItemsTable.id, stringParam(req, 'id')),
          eq(consignmentItemsTable.ownerId, req.user!.id),
        ),
      );

    res.json({ success: true, message: "Return requested" });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to request return" });
  }
});

export default router;
