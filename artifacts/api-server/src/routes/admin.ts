import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import {
  usersTable,
  banRecordsTable,
  adminVerificationsTable,
  disputesTable,
  negotiationsTable,
  consignmentItemsTable,
  subscriptionsTable,
  listingsTable,
  listingPhotosTable,
  xpEventsTable,
} from "@workspace/db/schema";
import { eq, desc, ilike, or, and, sql, gte, lt, gt, inArray } from "drizzle-orm";
import { requireAdmin, type AuthenticatedRequest } from "../middlewares/auth.js";
import { formatUser } from "./auth.js";
import { sendPushNotification } from "../services/push-notifications.js";
import { logger } from "../lib/logger.js";

const router = Router();

// GET /admin/stats
router.get("/stats", requireAdmin, async (_req, res) => {
  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);

    const [pendingCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(usersTable)
      .where(eq(usersTable.verificationStatus, "pending"));

    const [openDisputesCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(disputesTable)
      .where(eq(disputesTable.status, "open"));

    const [totalUsersCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(usersTable);

    const [premiumCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(usersTable)
      .where(gt(usersTable.premiumUntil, now));

    const [activeUsersCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(usersTable)
      .where(gte(usersTable.lastLoginAt, new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)));

    const [todayNegoCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(negotiationsTable)
      .where(
        and(
          gte(negotiationsTable.createdAt, todayStart),
          lt(negotiationsTable.createdAt, tomorrowStart),
        ),
      );

    const [todayVolumeRow] = await db
      .select({ total: sql<string>`coalesce(sum(amount), 0)` })
      .from(negotiationsTable)
      .where(
        and(
          eq(negotiationsTable.status, "completed"),
          gte(negotiationsTable.createdAt, todayStart),
          lt(negotiationsTable.createdAt, tomorrowStart),
        ),
      );

    const [activeSubsCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.status, "active"));

    const PREMIUM_PRICE = Number(process.env["PREMIUM_PRICE_BRL"] ?? "19.90");

    res.json({
      pendingVerifications: Number(pendingCount?.count ?? 0),
      openDisputes: Number(openDisputesCount?.count ?? 0),
      totalUsers: Number(totalUsersCount?.count ?? 0),
      premiumUsers: Number(premiumCount?.count ?? 0),
      activeUsers: Number(activeUsersCount?.count ?? 0),
      todayNegotiations: Number(todayNegoCount?.count ?? 0),
      todayVolume: Number(todayVolumeRow?.total ?? 0),
      totalRevenue: Number(activeSubsCount?.count ?? 0) * PREMIUM_PRICE,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar stats admin");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /admin/verifications
router.get("/verifications", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;
    const expressFirst = req.query["expressFirst"] === "true";

    const users = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.verificationStatus, "pending"))
      .orderBy(
        expressFirst ? desc(usersTable.isExpressVerification) : desc(usersTable.createdAt),
      )
      .limit(limit)
      .offset(offset);

    const [totalCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(usersTable)
      .where(eq(usersTable.verificationStatus, "pending"));

    res.json({
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        phone: u.phone,
        cpf: u.cpf,
        cardPhotoUrl: u.cardPhotoUrl,
        isExpressVerification: u.isExpressVerification,
        createdAt: u.createdAt.toISOString(),
      })),
      total: Number(totalCount?.count ?? 0),
      page,
      totalPages: Math.ceil(Number(totalCount?.count ?? 0) / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar verificações");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /admin/verifications/:userId/approve
router.post(
  "/verifications/:userId/approve",
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = stringParam(req, "userId");

      await db
        .update(usersTable)
        .set({
          verificationStatus: "approved",
          verifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, userId));

      await db.insert(adminVerificationsTable).values({
        userId,
        adminId: req.user!.id,
        action: "approved",
      });

      await db.insert(xpEventsTable).values({
        userId,
        eventType: "registration_verified",
        xpAmount: 100,
      });

      await db
        .update(usersTable)
        .set({ xp: sql`${usersTable.xp} + 100` })
        .where(eq(usersTable.id, userId));

      const [approvedUser] = await db
        .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);

      if (approvedUser?.expoPushToken) {
        await sendPushNotification(approvedUser.expoPushToken, {
          title: "🎉 Conta aprovada!",
          body: `Parabéns, ${approvedUser.name}! Sua identidade foi verificada.`,
          data: { type: "verification_approved" },
        });
      }

      res.json({ success: true, message: "Usuário aprovado" });
    } catch (err) {
      logger.error({ err }, "Erro ao aprovar verificação");
      res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
    }
  },
);

// POST /admin/verifications/:userId/reject
router.post(
  "/verifications/:userId/reject",
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      const userId = stringParam(req, "userId");
      const reason = req.body.reason ? String(req.body.reason).trim().slice(0, 500) : undefined;

      await db
        .update(usersTable)
        .set({
          verificationStatus: "rejected",
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, userId));

      await db.insert(adminVerificationsTable).values({
        userId,
        adminId: req.user!.id,
        action: "rejected",
        reason,
      });

      const [rejectedUser] = await db
        .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .limit(1);

      if (rejectedUser?.expoPushToken) {
        await sendPushNotification(rejectedUser.expoPushToken, {
          title: "❌ Verificação reprovada",
          body: `Olá, ${rejectedUser.name}. Sua verificação foi reprovada${reason ? `: ${reason}` : ""}. Envie uma foto mais clara.`,
          data: { type: "verification_rejected" },
        });
      }

      res.json({ success: true, message: "Usuário rejeitado" });
    } catch (err) {
      logger.error({ err }, "Erro ao rejeitar verificação");
      res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
    }
  },
);

// GET /admin/disputes
router.get("/disputes", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;

    const disputes = await db
      .select({
        id: disputesTable.id,
        negotiationId: disputesTable.negotiationId,
        openedBy: disputesTable.openedBy,
        reason: disputesTable.reason,
        status: disputesTable.status,
        evidenceUrls: disputesTable.evidenceUrls,
        adminNotes: disputesTable.adminNotes,
        createdAt: disputesTable.createdAt,
        negotiationAmount: negotiationsTable.amount,
        buyerId: negotiationsTable.buyerId,
        sellerId: negotiationsTable.sellerId,
      })
      .from(disputesTable)
      .innerJoin(negotiationsTable, eq(negotiationsTable.id, disputesTable.negotiationId))
      .orderBy(desc(disputesTable.createdAt))
      .limit(limit)
      .offset(offset);

    const userIds = [...new Set([...disputes.map((d) => d.buyerId), ...disputes.map((d) => d.sellerId)])];
    const users =
      userIds.length > 0
        ? await db
            .select({ id: usersTable.id, name: usersTable.name })
            .from(usersTable)
            .where(inArray(usersTable.id, userIds))
        : [];

    const userMap = users.reduce(
      (acc, u) => ({ ...acc, [u.id]: u.name }),
      {} as Record<string, string>,
    );

    res.json({
      disputes: disputes.map((d) => ({
        id: d.id,
        negotiationId: d.negotiationId,
        openedBy: d.openedBy,
        reason: d.reason,
        status: d.status,
        evidenceUrls: d.evidenceUrls ?? null,
        adminNotes: d.adminNotes ?? null,
        negotiationAmount: Number(d.negotiationAmount),
        buyerName: userMap[d.buyerId] ?? "Unknown",
        sellerName: userMap[d.sellerId] ?? "Unknown",
        createdAt: d.createdAt.toISOString(),
      })),
      total: disputes.length,
      page,
      totalPages: Math.ceil(disputes.length / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar disputas");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// PUT /admin/disputes/:id
router.put("/disputes/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const disputeId = stringParam(req, "id");
    const resolution = req.body.resolution ? String(req.body.resolution).trim().slice(0, 50) : undefined;
    const adminNotes = req.body.adminNotes ? String(req.body.adminNotes).trim().slice(0, 1000) : undefined;

    await db
      .update(disputesTable)
      .set({
        status: resolution as "open" | "under_review" | "resolved_buyer" | "resolved_seller" | "cancelled",
        adminNotes,
        resolvedBy: req.user!.id,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(disputesTable.id, disputeId));

    const [dispute] = await db
      .select({ negotiationId: disputesTable.negotiationId })
      .from(disputesTable)
      .where(eq(disputesTable.id, disputeId))
      .limit(1);

    if (dispute) {
      await db
        .update(negotiationsTable)
        .set({ status: "dispute_resolved", updatedAt: new Date() })
        .where(eq(negotiationsTable.id, dispute.negotiationId));
    }

    res.json({ success: true, message: "Disputa resolvida" });
  } catch (err) {
    logger.error({ err }, "Erro ao resolver disputa");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /admin/users
router.get("/users", requireAdmin, async (req, res) => {
  try {
    const search = req.query["search"] ? String(req.query["search"]).trim().slice(0, 100) : undefined;
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;

    const conditions = search
      ? [or(ilike(usersTable.name, `%${search}%`), ilike(usersTable.phone, `%${search}%`), ilike(usersTable.cpf, `%${search}%`))]
      : [];

    const users = await db
      .select()
      .from(usersTable)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(usersTable.createdAt))
      .limit(limit)
      .offset(offset);

    const [totalCount] = await db
      .select({ count: sql<number>`count(*)` })
      .from(usersTable);

    res.json({
      users: users.map(formatUser),
      total: Number(totalCount?.count ?? 0),
      page,
      totalPages: Math.ceil(Number(totalCount?.count ?? 0) / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar usuários");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /admin/users/:id/ban
router.post("/users/:id/ban", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = stringParam(req, "id");
    const reason = req.body.reason ? String(req.body.reason).trim().slice(0, 500) : "";

    if (!reason) {
      res.status(400).json({ error: "BadRequest", message: "Motivo do banimento é obrigatório." });
      return;
    }

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuário não encontrado." });
      return;
    }

    if (user.verificationStatus === "banned") {
      res.status(409).json({ error: "Conflict", message: "Usuário já está banido." });
      return;
    }

    await db
      .update(usersTable)
      .set({ verificationStatus: "banned", updatedAt: new Date() })
      .where(eq(usersTable.id, user.id));

    await db.insert(banRecordsTable).values({
      userId: user.id,
      cpf: user.cpf,
      phone: user.phone,
      reason,
      bannedBy: req.user!.id,
    });

    logger.info({ userId: user.id, adminId: req.user!.id }, "Usuário banido");
    res.json({ success: true, message: "Usuário banido permanentemente" });
  } catch (err) {
    logger.error({ err }, "Erro ao banir usuário");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /admin/users/:id/unban
router.post("/users/:id/unban", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = stringParam(req, "id");

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuário não encontrado." });
      return;
    }

    if (user.verificationStatus !== "banned") {
      res.status(409).json({ error: "Conflict", message: "Usuário não está banido." });
      return;
    }

    await db
      .update(usersTable)
      .set({ verificationStatus: "pending", updatedAt: new Date() })
      .where(eq(usersTable.id, userId));

    logger.info({ userId, adminId: req.user!.id }, "Usuário desbanido");
    res.json({ success: true, message: "Usuário desbanido. Status retornou para pendente." });
  } catch (err) {
    logger.error({ err }, "Erro ao desbanir usuário");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /admin/users/:id/push-notification
router.post("/users/:id/push-notification", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const userId = stringParam(req, "id");

    const rawTitle = req.body.title ? String(req.body.title).trim().slice(0, 100) : "";
    const rawBody = req.body.body ? String(req.body.body).trim().slice(0, 500) : "";

    if (!rawTitle || !rawBody) {
      res.status(400).json({ error: "BadRequest", message: "Título e corpo são obrigatórios." });
      return;
    }

    const [user] = await db
      .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuário não encontrado." });
      return;
    }

    if (!user.expoPushToken) {
      res.status(422).json({ error: "NoPushToken", message: "Usuário não possui token de notificação." });
      return;
    }

    await sendPushNotification(user.expoPushToken, {
      title: rawTitle,
      body: rawBody,
      data: { type: "admin_message" },
    });

    logger.info({ userId, adminId: req.user!.id }, "Push enviado pelo admin");
    res.json({ success: true, message: "Notificação enviada" });
  } catch (err) {
    logger.error({ err }, "Erro ao enviar push notification");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /admin/garagem
router.get("/garagem", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;
    const status = req.query["status"] ? String(req.query["status"]).trim() : undefined;

    const conditions = status
      ? [eq(consignmentItemsTable.status, status as "pending_curation" | "listed" | "sold" | "returned" | "expired")]
      : [eq(consignmentItemsTable.status, "pending_curation")];

    const items = await db
      .select()
      .from(consignmentItemsTable)
      .where(and(...conditions))
      .orderBy(desc(consignmentItemsTable.createdAt))
      .limit(limit)
      .offset(offset);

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
    logger.error({ err }, "Erro ao buscar itens da garagem");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /admin/garagem/:id/publish
router.post("/garagem/:id/publish", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const itemId = stringParam(req, "id");
    const { price, gameId, cityId, photoUrls } = req.body as {
      price?: number;
      gameId?: number;
      cityId?: number;
      photoUrls?: string[];
    };

    const priceNum = Number(price);
    const gameIdNum = Number(gameId);
    const cityIdNum = Number(cityId) || 0; // cityId é opcional

    if (!priceNum || priceNum <= 0 || !Number.isFinite(priceNum)) {
      res.status(400).json({ error: "BadRequest", message: "Preço inválido." });
      return;
    }
    if (!Number.isInteger(gameIdNum) || gameIdNum <= 0) {
      res.status(400).json({ error: "BadRequest", message: "gameId inválido." });
      return;
    }

    const [item] = await db
      .select()
      .from(consignmentItemsTable)
      .where(
        and(
          eq(consignmentItemsTable.id, itemId),
          eq(consignmentItemsTable.status, "pending_curation"),
        ),
      )
      .limit(1);

    if (!item) {
      res.status(404).json({ error: "NotFound", message: "Item não encontrado ou já publicado." });
      return;
    }

    const listingCode = `GAR-KKK-${String(Math.floor(Math.random() * 9999)).padStart(4, "0")}`;

    const [listing] = await db
      .insert(listingsTable)
      .values({
        userId: item.authorizedSellerId ?? item.ownerId,
        gameId: gameIdNum,
        cityId: cityIdNum > 0 ? cityIdNum : sql`NULL`,
        category: "kk",
        listingCode,
        title: item.title,
        description: item.description,
        price: String(priceNum),
        status: "active",
        isGaragem: true,
        consignmentId: item.id,
      })
      .returning();

    if (photoUrls && Array.isArray(photoUrls) && photoUrls.length > 0) {
      const safeUrls = photoUrls
        .filter((u) => typeof u === "string" && u.startsWith("https://"))
        .slice(0, 10);

      if (safeUrls.length > 0) {
        await db.insert(listingPhotosTable).values(
          safeUrls.map((url: string, i: number) => ({
            listingId: listing!.id,
            url,
            order: i,
          })),
        );
      }
    }

    await db
      .update(consignmentItemsTable)
      .set({ status: "listed", listingId: listing!.id })
      .where(eq(consignmentItemsTable.id, item.id));

    // Notificar o dono do item
    const [owner] = await db
      .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, item.ownerId))
      .limit(1);

    if (owner?.expoPushToken) {
      await sendPushNotification(owner.expoPushToken, {
        title: "📦 Seu item foi publicado na Garagem!",
        body: `"${item.title.slice(0, 60)}" já está disponível no marketplace.`,
        data: { type: "garagem_published", listingId: listing!.id, screen: `/listing/${listing!.id}` },
      }).catch(() => {});
    }

    logger.info({ itemId, listingId: listing!.id, listingCode }, "Garagem item publicado");

    res.json({
      success: true,
      message: "Consignação publicada como anúncio",
      listingId: listing!.id,
      listingCode,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao publicar consignação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── GET /admin/export/users ─── CSV de usuários ──────────────────────────────
router.get("/export/users", requireAdmin, async (_req, res) => {
  try {
    const users = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        phone: usersTable.phone,
        cpf: usersTable.cpf,
        role: usersTable.role,
        verificationStatus: usersTable.verificationStatus,
        xp: usersTable.xp,
        sellerBadge: usersTable.sellerBadge,
        premiumUntil: usersTable.premiumUntil,
        createdAt: usersTable.createdAt,
      })
      .from(usersTable)
      .orderBy(desc(usersTable.createdAt))
      .limit(10000);

    const header = "id,nome,telefone,cpf,cargo,status_verificacao,xp,badge,premium_ate,criado_em\n";
    const rows = users.map((u) => {
      const cols = [
        u.id,
        `"${(u.name ?? "").replace(/"/g, '""')}"`,
        u.phone ?? "",
        u.cpf ?? "",
        u.role ?? "",
        u.verificationStatus ?? "",
        u.xp ?? 0,
        u.sellerBadge ?? "",
        u.premiumUntil ? u.premiumUntil.toISOString() : "",
        u.createdAt.toISOString(),
      ];
      return cols.join(",");
    });

    const csv = header + rows.join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="usuarios_${Date.now()}.csv"`);
    res.send(csv);
  } catch (err) {
    logger.error({ err }, "Erro ao exportar usuários CSV");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── GET /admin/export/negotiations ─── CSV de negociações ────────────────────
router.get("/export/negotiations", requireAdmin, async (_req, res) => {
  try {
    const negs = await db
      .select({
        id: negotiationsTable.id,
        status: negotiationsTable.status,
        amount: negotiationsTable.amount,
        buyerId: negotiationsTable.buyerId,
        sellerId: negotiationsTable.sellerId,
        listingId: negotiationsTable.listingId,
        createdAt: negotiationsTable.createdAt,
        paidAt: negotiationsTable.paidAt,
        completedAt: negotiationsTable.completedAt,
        platformFeeAmount: negotiationsTable.platformFeeAmount,
      })
      .from(negotiationsTable)
      .orderBy(desc(negotiationsTable.createdAt))
      .limit(10000);

    const header = "id,status,valor,taxa_plataforma,comprador_id,vendedor_id,anuncio_id,criado_em,pago_em,concluido_em\n";
    const rows = negs.map((n) => {
      const cols = [
        n.id,
        n.status ?? "",
        n.amount ? Number(n.amount).toFixed(2) : "0.00",
        n.platformFeeAmount ? Number(n.platformFeeAmount).toFixed(2) : "0.00",
        n.buyerId ?? "",
        n.sellerId ?? "",
        n.listingId ?? "",
        n.createdAt.toISOString(),
        n.paidAt ? n.paidAt.toISOString() : "",
        n.completedAt ? n.completedAt.toISOString() : "",
      ];
      return cols.join(",");
    });

    const csv = header + rows.join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="negociacoes_${Date.now()}.csv"`);
    res.send(csv);
  } catch (err) {
    logger.error({ err }, "Erro ao exportar negociações CSV");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── GET /admin/export/disputes ─── CSV de disputas ──────────────────────────
router.get("/export/disputes", requireAdmin, async (_req, res) => {
  try {
    const items = await db
      .select({
        id: disputesTable.id,
        negotiationId: disputesTable.negotiationId,
        openedBy: disputesTable.openedBy,
        reason: disputesTable.reason,
        status: disputesTable.status,
        resolvedBy: disputesTable.resolvedBy,
        adminNotes: disputesTable.adminNotes,
        createdAt: disputesTable.createdAt,
      })
      .from(disputesTable)
      .orderBy(desc(disputesTable.createdAt))
      .limit(10000);

    const header = "id,negociacao_id,aberto_por,motivo,status,resolvido_por,notas_admin,criado_em\n";
    const rows = items.map((d) => {
      const cols = [
        d.id,
        d.negotiationId ?? "",
        d.openedBy ?? "",
        `"${(d.reason ?? "").replace(/"/g, '""')}"`,
        d.status ?? "",
        d.resolvedBy ?? "",
        `"${(d.adminNotes ?? "").replace(/"/g, '""')}"`,
        d.createdAt.toISOString(),
      ];
      return cols.join(",");
    });

    const csv = header + rows.join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="disputas_${Date.now()}.csv"`);
    res.send(csv);
  } catch (err) {
    logger.error({ err }, "Erro ao exportar disputas CSV");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── DELETE /admin/listings/:id — Remove anúncio (soft delete) ───────────────
router.delete("/listings/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const listingId = stringParam(req, "id");

    const [listing] = await db
      .select({ id: listingsTable.id, title: listingsTable.title, status: listingsTable.status })
      .from(listingsTable)
      .where(eq(listingsTable.id, listingId))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Anúncio não encontrado" });
      return;
    }

    await db
      .update(listingsTable)
      .set({ status: "deleted", updatedAt: new Date() })
      .where(eq(listingsTable.id, listingId));

    logger.info({ listingId, adminId: req.user!.id, title: listing.title }, "Anúncio deletado pelo admin");
    res.json({ success: true, message: "Anúncio removido com sucesso" });
  } catch (err) {
    logger.error({ err }, "Erro ao deletar anúncio via admin");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── GET /admin/listings — Lista todos os anúncios ───────────────────────────
router.get("/listings", requireAdmin, async (req, res) => {
  try {
    const limit = Math.min(100, Number(req.query["limit"]) || 50);
    const offset = Math.max(0, Number(req.query["offset"]) || 0);
    const search = req.query["search"] ? String(req.query["search"]).trim().slice(0, 100) : null;

    const conditions = search
      ? or(ilike(listingsTable.title, `%${search}%`), ilike(listingsTable.game, `%${search}%`))
      : undefined;

    const items = await db
      .select({
        id: listingsTable.id,
        title: listingsTable.title,
        game: listingsTable.game,
        price: listingsTable.price,
        status: listingsTable.status,
        createdAt: listingsTable.createdAt,
        sellerId: listingsTable.sellerId,
      })
      .from(listingsTable)
      .where(conditions)
      .orderBy(desc(listingsTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({ listings: items, limit, offset });
  } catch (err) {
    logger.error({ err }, "Erro ao listar anúncios via admin");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
