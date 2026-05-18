import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { consignmentItemsTable, usersTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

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
    logger.error({ err }, "Erro ao buscar consignações");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /consignments
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const isPremium = await checkPremium(req.user!.id);
    if (!isPremium) {
      res.status(403).json({
        error: "PremiumRequired",
        message: "A Garagem requer assinatura Premium.",
      });
      return;
    }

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
        message: "Limite de 5 itens ativos na Garagem.",
      });
      return;
    }

    // Sanitize inputs
    const title = req.body.title ? String(req.body.title).trim().slice(0, 120) : "";
    const description = req.body.description ? String(req.body.description).trim().slice(0, 2000) : "";
    const ownerPixKey = req.body.ownerPixKey ? String(req.body.ownerPixKey).trim().slice(0, 200) : "";
    const minPrice = Number(req.body.minPrice);
    const maxPrice = Number(req.body.maxPrice);

    if (!title || title.length < 3) {
      res.status(400).json({ error: "BadRequest", message: "Título é obrigatório (mín. 3 caracteres)." });
      return;
    }
    if (!ownerPixKey) {
      res.status(400).json({ error: "BadRequest", message: "Chave PIX é obrigatória." });
      return;
    }
    if (!Number.isFinite(minPrice) || minPrice <= 0) {
      res.status(400).json({ error: "BadRequest", message: "Preço mínimo inválido." });
      return;
    }
    if (!Number.isFinite(maxPrice) || maxPrice <= 0 || maxPrice < minPrice) {
      res.status(400).json({ error: "BadRequest", message: "Preço máximo inválido ou menor que o mínimo." });
      return;
    }

    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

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
    logger.error({ err }, "Erro ao criar consignação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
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
          eq(consignmentItemsTable.id, stringParam(req, "id")),
          eq(consignmentItemsTable.ownerId, req.user!.id),
        ),
      );

    res.json({ success: true, message: "Devolução solicitada." });
  } catch (err) {
    logger.error({ err }, "Erro ao solicitar devolução");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
