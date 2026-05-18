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
  listingsTable,
  listingPhotosTable,
  xpEventsTable,
} from "@workspace/db/schema";
import { eq, desc, ilike, or, and, sql } from "drizzle-orm";
import { requireAdmin, type AuthenticatedRequest } from "../middlewares/auth.js";
import { formatUser } from "./auth.js";
import { sendPushNotification } from "../services/push-notifications.js";

const router = Router();

// GET /admin/stats
router.get("/stats", requireAdmin, async (_req, res) => {
  try {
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

    res.json({
      pendingVerifications: Number(pendingCount?.count ?? 0),
      openDisputes: Number(openDisputesCount?.count ?? 0),
      todayVolume: 0,
      todayNegotiations: 0,
      totalUsers: Number(totalUsersCount?.count ?? 0),
      activeUsers: 0,
      premiumUsers: 0,
      totalRevenue: 0,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get stats" });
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
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get verifications" });
  }
});

// POST /admin/verifications/:userId/approve
router.post(
  "/verifications/:userId/approve",
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      await db
        .update(usersTable)
        .set({
          verificationStatus: "approved",
          verifiedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, stringParam(req, 'userId')));

      await db.insert(adminVerificationsTable).values({
        userId: stringParam(req, 'userId'),
        adminId: req.user!.id,
        action: "approved",
      });

      // Grant registration XP
      await db.insert(xpEventsTable).values({
        userId: stringParam(req, 'userId'),
        eventType: "registration_verified",
        xpAmount: 100,
      });

      await db
        .update(usersTable)
        .set({ xp: sql`${usersTable.xp} + 100` })
        .where(eq(usersTable.id, stringParam(req, 'userId')));

      // Send push notification to user
      const [approvedUser] = await db
        .select({ pushToken: usersTable.pushToken, name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, stringParam(req, 'userId')))
        .limit(1);

      if (approvedUser?.pushToken) {
        await sendPushNotification(
          approvedUser.pushToken,
          "🎉 Conta aprovada!",
          `Parabéns, ${approvedUser.name}! Sua identidade foi verificada. Você já pode acessar o marketplace.`,
          { type: "verification_approved" },
        );
      }

      res.json({ success: true, message: "User approved" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "InternalError", message: "Failed to approve user" });
    }
  },
);

// POST /admin/verifications/:userId/reject
router.post(
  "/verifications/:userId/reject",
  requireAdmin,
  async (req: AuthenticatedRequest, res) => {
    try {
      const { reason } = req.body;

      await db
        .update(usersTable)
        .set({
          verificationStatus: "rejected",
          updatedAt: new Date(),
        })
        .where(eq(usersTable.id, stringParam(req, 'userId')));

      await db.insert(adminVerificationsTable).values({
        userId: stringParam(req, 'userId'),
        adminId: req.user!.id,
        action: "rejected",
        reason,
      });

      // Send push notification to user
      const [rejectedUser] = await db
        .select({ pushToken: usersTable.pushToken, name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, stringParam(req, 'userId')))
        .limit(1);

      if (rejectedUser?.pushToken) {
        await sendPushNotification(
          rejectedUser.pushToken,
          "❌ Verificação reprovada",
          `Olá, ${rejectedUser.name}. Sua verificação foi reprovada${reason ? `: ${reason}` : ""}. Tente novamente com uma foto mais clara do cartão.`,
          { type: "verification_rejected", reason },
        );
      }

      res.json({ success: true, message: "User rejected" });
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "InternalError", message: "Failed to reject user" });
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
            .where(sql`${usersTable.id} = ANY(${userIds})`)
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
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get disputes" });
  }
});

// PUT /admin/disputes/:id
router.put("/disputes/:id", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { resolution, adminNotes } = req.body;

    await db
      .update(disputesTable)
      .set({
        status: resolution,
        adminNotes,
        resolvedBy: req.user!.id,
        resolvedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(disputesTable.id, stringParam(req, 'id')));

    // Update negotiation status — fetch negotiation id first to avoid subquery type issues
    const [dispute] = await db
      .select({ negotiationId: disputesTable.negotiationId })
      .from(disputesTable)
      .where(eq(disputesTable.id, stringParam(req, 'id')))
      .limit(1);

    if (dispute) {
      await db
        .update(negotiationsTable)
        .set({ status: "dispute_resolved", updatedAt: new Date() })
        .where(eq(negotiationsTable.id, dispute.negotiationId));
    }

    res.json({ success: true, message: "Dispute resolved" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to resolve dispute" });
  }
});

// GET /admin/users
router.get("/users", requireAdmin, async (req, res) => {
  try {
    const search = req.query["search"] as string | undefined;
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
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get users" });
  }
});

// POST /admin/users/:id/ban
router.post("/users/:id/ban", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { reason } = req.body;
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, stringParam(req, 'id')))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "User not found" });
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

    res.json({ success: true, message: "User banned permanently" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to ban user" });
  }
});

// GET /admin/garagem
router.get("/garagem", requireAdmin, async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(50, Number(req.query["limit"]) || 20);
    const offset = (page - 1) * limit;
    const status = req.query["status"] as string | undefined;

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
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get garagem items" });
  }
});

// POST /admin/garagem/:id/publish
router.post("/garagem/:id/publish", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { price, gameId, cityId, photoUrls } = req.body as {
      price: number;
      gameId: number;
      cityId: number;
      photoUrls?: string[];
    };

    if (!price || !gameId || !cityId) {
      res.status(400).json({ error: "BadRequest", message: "price, gameId, and cityId are required" });
      return;
    }

    const [item] = await db
      .select()
      .from(consignmentItemsTable)
      .where(
        and(
          eq(consignmentItemsTable.id, stringParam(req, "id")),
          eq(consignmentItemsTable.status, "pending_curation"),
        ),
      )
      .limit(1);

    if (!item) {
      res.status(404).json({ error: "NotFound", message: "Consignment item not found or already published" });
      return;
    }

    // Generate a listing code for this garagem item
    const listingCode = `GAR-KKK-${String(Math.floor(Math.random() * 9999)).padStart(4, "0")}`;

    // Create a real listing for this consignment item
    const [listing] = await db
      .insert(listingsTable)
      .values({
        userId: item.authorizedSellerId ?? item.ownerId,
        gameId,
        cityId,
        category: "kk",
        listingCode,
        title: item.title,
        description: item.description,
        price: String(price),
        status: "active",
        isGaragem: true,
        consignmentId: item.id,
      })
      .returning();

    // Insert photos if provided
    if (photoUrls && photoUrls.length > 0) {
      await db.insert(listingPhotosTable).values(
        photoUrls.map((url: string, i: number) => ({
          listingId: listing!.id,
          url,
          order: i,
        })),
      );
    }

    // Update consignment item to linked listing
    await db
      .update(consignmentItemsTable)
      .set({
        status: "listed",
        listingId: listing!.id,
      })
      .where(eq(consignmentItemsTable.id, item.id));

    res.json({
      success: true,
      message: "Consignment published as listing",
      listingId: listing!.id,
      listingCode,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to publish consignment" });
  }
});

export default router;
