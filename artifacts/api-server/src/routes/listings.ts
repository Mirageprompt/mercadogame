import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { uploadImage } from "../services/cloudinary.js";
import {
  listingsTable,
  listingPhotosTable,
  usersTable,
  savedListingsTable,
} from "@workspace/db/schema";
import { eq, and, gte, lte, ilike, desc, asc, sql } from "drizzle-orm";
import {
  requireAuth,
  requireVerified,
  type AuthenticatedRequest,
} from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import { awardXp } from "../lib/xp.js";

const router = Router();

function generateListingCode(category: string): string {
  const catMap: Record<string, string> = {
    car: "CAR",
    property: "HOU",
    kk: "KKK",
  };
  const prefix = catMap[category] ?? "ITM";
  const num = Math.floor(Math.random() * 9000 + 1000);
  return `OSR-${prefix}-${num}`;
}

function formatListing(
  listing: typeof listingsTable.$inferSelect,
  photos: typeof listingPhotosTable.$inferSelect[],
) {
  return {
    id: listing.id,
    userId: listing.userId,
    gameId: listing.gameId,
    cityId: listing.cityId,
    category: listing.category,
    listingCode: listing.listingCode,
    title: listing.title,
    description: listing.description,
    price: Number(listing.price),
    status: listing.status,
    isFeatured: listing.isFeatured,
    isGaragem: listing.isGaragem,
    views: listing.views,
    photos: photos.map((p) => ({ id: p.id, url: p.url, order: p.order })),
    createdAt: listing.createdAt.toISOString(),
    updatedAt: listing.updatedAt.toISOString(),
  };
}

// GET /listings
router.get("/", async (req, res) => {
  try {
    const {
      gameId,
      cityId,
      category,
      minPrice,
      maxPrice,
      search,
      sortBy,
      page: pageStr,
      limit: limitStr,
      offset: offsetStr,
    } = req.query as Record<string, string>;

    const limit = Math.min(50, Number(limitStr) || 20);
    // Accept explicit offset OR compute from page (1-based)
    const explicitOffset = offsetStr !== undefined ? Number(offsetStr) : null;
    const page = Math.max(1, Number(pageStr) || 1);
    const offset = explicitOffset !== null && explicitOffset >= 0 ? explicitOffset : (page - 1) * limit;

    const conditions = [eq(listingsTable.status, "active"), eq(listingsTable.isGaragem, false)];

    if (gameId) conditions.push(eq(listingsTable.gameId, Number(gameId)));
    if (cityId) conditions.push(eq(listingsTable.cityId, Number(cityId)));
    if (category) conditions.push(eq(listingsTable.category, category as "car" | "property" | "kk"));
    if (minPrice) conditions.push(gte(listingsTable.price, minPrice));
    if (maxPrice) conditions.push(lte(listingsTable.price, maxPrice));
    if (search) conditions.push(ilike(listingsTable.title, `%${String(search).trim().slice(0, 100)}%`));

    let orderBy = desc(listingsTable.createdAt);
    if (sortBy === "price_asc") orderBy = asc(listingsTable.price);
    else if (sortBy === "price_desc") orderBy = desc(listingsTable.price);
    else if (sortBy === "featured") orderBy = desc(listingsTable.isFeatured);

    // Total count for proper pagination
    const [countRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(listingsTable)
      .where(and(...conditions));

    const total = Number(countRow?.count ?? 0);

    const listings = await db
      .select()
      .from(listingsTable)
      .where(and(...conditions))
      .orderBy(desc(listingsTable.isFeatured), orderBy)
      .limit(limit)
      .offset(offset);

    const listingIds = listings.map((l) => l.id);
    const photos =
      listingIds.length > 0
        ? await db
            .select()
            .from(listingPhotosTable)
            .where(sql`${listingPhotosTable.listingId} = ANY(${listingIds})`)
        : [];

    const photosByListing = photos.reduce(
      (acc, p) => {
        if (!acc[p.listingId]) acc[p.listingId] = [];
        acc[p.listingId]!.push(p);
        return acc;
      },
      {} as Record<string, typeof listingPhotosTable.$inferSelect[]>,
    );

    res.json({
      listings: listings.map((l) => formatListing(l, photosByListing[l.id] ?? [])),
      total,
      page: explicitOffset !== null ? Math.floor(offset / limit) + 1 : page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar listings");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /listings/garagem
router.get("/garagem", async (req, res) => {
  try {
    const { gameId, cityId, category, page: pageStr, limit: limitStr } = req.query as Record<string, string>;
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(50, Number(limitStr) || 20);
    const offset = (page - 1) * limit;

    const conditions = [eq(listingsTable.status, "active"), eq(listingsTable.isGaragem, true)];
    if (gameId) conditions.push(eq(listingsTable.gameId, Number(gameId)));
    if (cityId) conditions.push(eq(listingsTable.cityId, Number(cityId)));
    if (category) conditions.push(eq(listingsTable.category, category as "car" | "property" | "kk"));

    const [countRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(listingsTable)
      .where(and(...conditions));

    const total = Number(countRow?.count ?? 0);

    const listings = await db
      .select()
      .from(listingsTable)
      .where(and(...conditions))
      .orderBy(desc(listingsTable.createdAt))
      .limit(limit)
      .offset(offset);

    const listingIds = listings.map((l) => l.id);
    const photos =
      listingIds.length > 0
        ? await db
            .select()
            .from(listingPhotosTable)
            .where(sql`${listingPhotosTable.listingId} = ANY(${listingIds})`)
        : [];

    const photosByListing = photos.reduce(
      (acc, p) => {
        if (!acc[p.listingId]) acc[p.listingId] = [];
        acc[p.listingId]!.push(p);
        return acc;
      },
      {} as Record<string, typeof listingPhotosTable.$inferSelect[]>,
    );

    res.json({
      listings: listings.map((l) => formatListing(l, photosByListing[l.id] ?? [])),
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar garagem");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /listings/mine
router.get("/mine", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const status = req.query["status"] ? String(req.query["status"]).trim() : undefined;
    const conditions = [eq(listingsTable.userId, req.user!.id)];
    if (status) conditions.push(eq(listingsTable.status, status as "active" | "paused" | "sold" | "deleted"));

    const listings = await db
      .select()
      .from(listingsTable)
      .where(and(...conditions))
      .orderBy(desc(listingsTable.createdAt));

    const listingIds = listings.map((l) => l.id);
    const photos =
      listingIds.length > 0
        ? await db
            .select()
            .from(listingPhotosTable)
            .where(sql`${listingPhotosTable.listingId} = ANY(${listingIds})`)
        : [];

    const photosByListing = photos.reduce(
      (acc, p) => {
        if (!acc[p.listingId]) acc[p.listingId] = [];
        acc[p.listingId]!.push(p);
        return acc;
      },
      {} as Record<string, typeof listingPhotosTable.$inferSelect[]>,
    );

    res.json({
      listings: listings.map((l) => formatListing(l, photosByListing[l.id] ?? [])),
      total: listings.length,
      page: 1,
      totalPages: 1,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar meus listings");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /listings/:id
router.get("/:id", async (req, res) => {
  try {
    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(eq(listingsTable.id, stringParam(req, "id")))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Anúncio não encontrado." });
      return;
    }

    const photos = await db
      .select()
      .from(listingPhotosTable)
      .where(eq(listingPhotosTable.listingId, listing.id));

    const [seller] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, listing.userId))
      .limit(1);

    await db
      .update(listingsTable)
      .set({ views: listing.views + 1 })
      .where(eq(listingsTable.id, listing.id));

    const isPremium = seller
      ? (seller.premiumUntil ? seller.premiumUntil > new Date() : false)
      : false;

    res.json({
      ...formatListing(listing, photos),
      seller: seller
        ? {
            id: seller.id,
            name: seller.name,
            profilePhotoUrl: seller.profilePhotoUrl,
            verificationStatus: seller.verificationStatus,
            sellerBadge: seller.sellerBadge,
            buyerBadge: seller.buyerBadge,
            xp: seller.xp,
            sellerNegotiationsCount: seller.sellerNegotiationsCount,
            buyerNegotiationsCount: seller.buyerNegotiationsCount,
            sellerRatingAvg: seller.sellerRatingCount > 0 ? seller.sellerRatingSum / seller.sellerRatingCount : null,
            buyerRatingAvg: seller.buyerRatingCount > 0 ? seller.buyerRatingSum / seller.buyerRatingCount : null,
            isPremium,
            isOnline: false,
            createdAt: seller.createdAt.toISOString(),
          }
        : null,
      sellerIsOnline: false,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar listing");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /listings
router.post("/", requireVerified, async (req: AuthenticatedRequest, res) => {
  try {
    const {
      gameId,
      cityId,
      category: rawCategory,
      title: rawTitle,
      description: rawDescription,
      price: rawPrice,
      photoUrls,
    } = req.body as {
      gameId?: unknown;
      cityId?: unknown;
      category?: unknown;
      title?: unknown;
      description?: unknown;
      price?: unknown;
      photoUrls?: unknown;
    };

    // Sanitize inputs
    const cleanTitle = rawTitle ? String(rawTitle).trim().slice(0, 100) : "";
    const cleanDescription = rawDescription ? String(rawDescription).trim().slice(0, 2000) : "";
    const cleanCategory = rawCategory ? String(rawCategory).trim() as "car" | "property" | "kk" : "" as "car";
    const gameIdNum = Number(gameId);
    const cityIdNum = cityId !== undefined && cityId !== null ? Number(cityId) : 0;
    const priceNum = Number(rawPrice);

    if (!cleanTitle || cleanTitle.length < 2) {
      res.status(400).json({ error: "BadRequest", message: "Título é obrigatório (mín. 2 caracteres)." });
      return;
    }
    if (!["car", "property", "kk"].includes(cleanCategory)) {
      res.status(400).json({ error: "BadRequest", message: "Categoria inválida." });
      return;
    }
    if (!Number.isInteger(gameIdNum) || gameIdNum <= 0) {
      res.status(400).json({ error: "BadRequest", message: "Jogo é obrigatório." });
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      res.status(400).json({ error: "BadRequest", message: "Preço inválido." });
      return;
    }

    // Check listing limit for free plan
    const [user] = await db
      .select({ premiumUntil: usersTable.premiumUntil })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    const isPremium = user?.premiumUntil ? user.premiumUntil > new Date() : false;

    if (!isPremium) {
      const [activeCount] = await db
        .select({ count: sql<number>`count(*)` })
        .from(listingsTable)
        .where(and(eq(listingsTable.userId, req.user!.id), eq(listingsTable.status, "active")));

      if (Number(activeCount?.count ?? 0) >= 3) {
        res.status(403).json({
          error: "ListingLimitReached",
          message: "Plano gratuito permite até 3 anúncios ativos. Faça upgrade para o Premium.",
          code: "PLAN_LIMIT_EXCEEDED",
        });
        return;
      }
    }

    const listingCode = generateListingCode(cleanCategory);

    const [listing] = await db
      .insert(listingsTable)
      .values({
        userId: req.user!.id,
        gameId: gameIdNum,
        cityId: cityIdNum > 0 ? cityIdNum : 0,
        category: cleanCategory,
        listingCode,
        title: cleanTitle,
        description: cleanDescription,
        price: String(priceNum),
      })
      .returning();

    // Upload photos if provided (filter data URIs and https:// URLs only)
    const resolvedUrls: string[] = [];
    if (Array.isArray(photoUrls) && photoUrls.length > 0) {
      for (const raw of photoUrls.slice(0, 10) as string[]) {
        if (typeof raw !== "string") continue;
        if (raw.startsWith("data:image/")) {
          try {
            const uploaded = await uploadImage(raw, "mercadogame/listings");
            resolvedUrls.push(uploaded.url);
          } catch (uploadErr) {
            logger.error({ uploadErr }, "Falha ao fazer upload de foto");
          }
        } else if (raw.startsWith("https://")) {
          resolvedUrls.push(raw);
        }
      }
    }

    let photos: typeof listingPhotosTable.$inferSelect[] = [];
    if (resolvedUrls.length > 0) {
      photos = await db
        .insert(listingPhotosTable)
        .values(resolvedUrls.map((url, i) => ({ listingId: listing!.id, url, order: i })))
        .returning();
    }

    res.status(201).json(formatListing(listing!, photos));

    // ── XP: primeiro anúncio (+100 XP, evento único) ──────────────────────
    awardXp(req.user!.id, "first_listing", 100, { listingId: listing!.id }).catch(() => {});
  } catch (err) {
    logger.error({ err }, "Erro ao criar listing");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// PUT /listings/:id
router.put("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const listingId = stringParam(req, "id");

    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.id, listingId), eq(listingsTable.userId, req.user!.id)))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Anúncio não encontrado." });
      return;
    }

    const { title: rawTitle, description: rawDescription, price: rawPrice, status: rawStatus, photoUrls } = req.body as {
      title?: unknown;
      description?: unknown;
      price?: unknown;
      status?: unknown;
      photoUrls?: unknown;
    };

    const updates: Partial<typeof listingsTable.$inferInsert> = { updatedAt: new Date() };
    if (rawTitle) updates.title = String(rawTitle).trim().slice(0, 100);
    if (rawDescription !== undefined) updates.description = String(rawDescription).trim().slice(0, 2000);
    if (rawPrice) {
      const priceNum = Number(rawPrice);
      if (!Number.isFinite(priceNum) || priceNum <= 0) {
        res.status(400).json({ error: "BadRequest", message: "Preço inválido." });
        return;
      }
      updates.price = String(priceNum);
    }
    if (rawStatus && ["active", "paused", "sold", "deleted"].includes(String(rawStatus))) {
      updates.status = String(rawStatus) as "active" | "paused" | "sold" | "deleted";
    }

    const [updated] = await db
      .update(listingsTable)
      .set(updates)
      .where(eq(listingsTable.id, listingId))
      .returning();

    let photos = await db
      .select()
      .from(listingPhotosTable)
      .where(eq(listingPhotosTable.listingId, listingId));

    if (Array.isArray(photoUrls)) {
      await db.delete(listingPhotosTable).where(eq(listingPhotosTable.listingId, listingId));
      const safeUrls = (photoUrls as string[])
        .filter((u) => typeof u === "string" && u.startsWith("https://"))
        .slice(0, 10);
      if (safeUrls.length > 0) {
        photos = await db
          .insert(listingPhotosTable)
          .values(safeUrls.map((url, i) => ({ listingId, url, order: i })))
          .returning();
      } else {
        photos = [];
      }
    }

    res.json(formatListing(updated!, photos));
  } catch (err) {
    logger.error({ err }, "Erro ao atualizar listing");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// DELETE /listings/:id
router.delete("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(listingsTable)
      .set({ status: "deleted", updatedAt: new Date() })
      .where(and(eq(listingsTable.id, stringParam(req, "id")), eq(listingsTable.userId, req.user!.id)));

    res.json({ success: true, message: "Anúncio removido." });
  } catch (err) {
    logger.error({ err }, "Erro ao deletar listing");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// GET /listings/saved — anúncios salvos do usuário autenticado
router.get("/saved", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const saved = await db
      .select({ listingId: savedListingsTable.listingId })
      .from(savedListingsTable)
      .where(eq(savedListingsTable.userId, req.user!.id))
      .limit(100);

    const ids = saved.map((s) => s.listingId);

    if (ids.length === 0) {
      res.json({ listings: [] });
      return;
    }

    const listings = await db
      .select()
      .from(listingsTable)
      .where(sql`${listingsTable.id} = ANY(${ids})`);

    const photos = await db
      .select()
      .from(listingPhotosTable)
      .where(sql`${listingPhotosTable.listingId} = ANY(${ids})`);

    const photosByListing = photos.reduce(
      (acc, p) => {
        if (!acc[p.listingId]) acc[p.listingId] = [];
        acc[p.listingId]!.push(p);
        return acc;
      },
      {} as Record<string, typeof listingPhotosTable.$inferSelect[]>,
    );

    res.json({ listings: listings.map((l) => formatListing(l, photosByListing[l.id] ?? [])) });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar anúncios salvos");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /listings/:id/save — salvar anúncio
router.post("/:id/save", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const listingId = stringParam(req, "id");
    const userId = req.user!.id;

    const [listing] = await db
      .select({ id: listingsTable.id })
      .from(listingsTable)
      .where(and(eq(listingsTable.id, listingId), eq(listingsTable.status, "active")))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Anúncio não encontrado" });
      return;
    }

    // Upsert — ignora se já existe
    await db
      .insert(savedListingsTable)
      .values({ userId, listingId })
      .onConflictDoNothing();

    res.json({ success: true, saved: true });
  } catch (err) {
    logger.error({ err }, "Erro ao salvar anúncio");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// DELETE /listings/:id/save — remover dos salvos
router.delete("/:id/save", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const listingId = stringParam(req, "id");
    const userId = req.user!.id;

    await db
      .delete(savedListingsTable)
      .where(and(eq(savedListingsTable.userId, userId), eq(savedListingsTable.listingId, listingId)));

    res.json({ success: true, saved: false });
  } catch (err) {
    logger.error({ err }, "Erro ao remover anúncio dos salvos");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
