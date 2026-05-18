import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import { uploadImage } from "../services/cloudinary.js";
import {
  listingsTable,
  listingPhotosTable,
  usersTable,
} from "@workspace/db/schema";
import { eq, and, gte, lte, ilike, desc, asc, sql } from "drizzle-orm";
import {
  requireAuth,
  requireVerified,
  type AuthenticatedRequest,
} from "../middlewares/auth.js";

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
    } = req.query as Record<string, string>;

    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(50, Number(limitStr) || 20);
    const offset = (page - 1) * limit;

    const conditions = [eq(listingsTable.status, "active"), eq(listingsTable.isGaragem, false)];

    if (gameId) conditions.push(eq(listingsTable.gameId, Number(gameId)));
    if (cityId) conditions.push(eq(listingsTable.cityId, Number(cityId)));
    if (category) conditions.push(eq(listingsTable.category, category as "car" | "property" | "kk"));
    if (minPrice) conditions.push(gte(listingsTable.price, minPrice));
    if (maxPrice) conditions.push(lte(listingsTable.price, maxPrice));
    if (search) conditions.push(ilike(listingsTable.title, `%${search}%`));

    let orderBy = desc(listingsTable.createdAt);
    if (sortBy === "price_asc") orderBy = asc(listingsTable.price);
    else if (sortBy === "price_desc") orderBy = desc(listingsTable.price);
    else if (sortBy === "featured") orderBy = desc(listingsTable.isFeatured);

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
      total: listings.length,
      page,
      totalPages: Math.ceil(listings.length / limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get listings" });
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
      total: listings.length,
      page,
      totalPages: Math.ceil(listings.length / limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get garagem" });
  }
});

// GET /listings/mine
router.get("/mine", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const status = req.query["status"] as string | undefined;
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
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get listings" });
  }
});

// GET /listings/:id
router.get("/:id", async (req, res) => {
  try {
    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(eq(listingsTable.id, stringParam(req, 'id')))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Listing not found" });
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

    // Increment views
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
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get listing" });
  }
});

// POST /listings
router.post("/", requireVerified, async (req: AuthenticatedRequest, res) => {
  try {
    const { gameId, cityId, category, title, description, price, photoUrls } = req.body;

    if (!gameId || !cityId || !category || !title || !description || !price) {
      res.status(400).json({ error: "BadRequest", message: "All fields are required" });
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
      const activeListings = await db
        .select()
        .from(listingsTable)
        .where(
          and(
            eq(listingsTable.userId, req.user!.id),
            eq(listingsTable.status, "active"),
          ),
        );

      if (activeListings.length >= 3) {
        res.status(403).json({
          error: "ListingLimitReached",
          message: "Free plan allows maximum 3 active listings. Upgrade to Premium for unlimited listings.",
        });
        return;
      }
    }

    const listingCode = generateListingCode(category);

    const [listing] = await db
      .insert(listingsTable)
      .values({
        userId: req.user!.id,
        gameId: Number(gameId),
        cityId: Number(cityId),
        category: category as "car" | "property" | "kk",
        listingCode,
        title,
        description,
        price: String(price),
      })
      .returning();

    // photoUrls may be Cloudinary URLs or data URIs — upload data URIs if needed
    const resolvedUrls: string[] = [];
    if (photoUrls?.length > 0) {
      for (const raw of photoUrls as string[]) {
        if (raw.startsWith("data:")) {
          try {
            const uploaded = await uploadImage(raw, "mercadogame/listings");
            resolvedUrls.push(uploaded.url);
          } catch {
            resolvedUrls.push(raw);
          }
        } else {
          resolvedUrls.push(raw);
        }
      }
    }

    let photos: typeof listingPhotosTable.$inferSelect[] = [];
    if (resolvedUrls.length > 0) {
      photos = await db
        .insert(listingPhotosTable)
        .values(
          resolvedUrls.map((url: string, i: number) => ({
            listingId: listing!.id,
            url,
            order: i,
          })),
        )
        .returning();
    }

    res.status(201).json(formatListing(listing!, photos));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to create listing" });
  }
});

// PUT /listings/:id
router.put("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [listing] = await db
      .select()
      .from(listingsTable)
      .where(and(eq(listingsTable.id, stringParam(req, 'id')), eq(listingsTable.userId, req.user!.id)))
      .limit(1);

    if (!listing) {
      res.status(404).json({ error: "NotFound", message: "Listing not found" });
      return;
    }

    const { title, description, price, status, photoUrls } = req.body;
    const updates: Partial<typeof listingsTable.$inferInsert> = { updatedAt: new Date() };
    if (title) updates.title = title;
    if (description) updates.description = description;
    if (price) updates.price = String(price);
    if (status) updates.status = status;

    const [updated] = await db
      .update(listingsTable)
      .set(updates)
      .where(eq(listingsTable.id, stringParam(req, 'id')))
      .returning();

    let photos = await db
      .select()
      .from(listingPhotosTable)
      .where(eq(listingPhotosTable.listingId, stringParam(req, 'id')));

    if (photoUrls) {
      await db.delete(listingPhotosTable).where(eq(listingPhotosTable.listingId, stringParam(req, 'id')));
      if (photoUrls.length > 0) {
        photos = await db
          .insert(listingPhotosTable)
          .values(photoUrls.map((url: string, i: number) => ({ listingId: stringParam(req, 'id'), url, order: i })))
          .returning();
      } else {
        photos = [];
      }
    }

    res.json(formatListing(updated!, photos));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to update listing" });
  }
});

// DELETE /listings/:id
router.delete("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    await db
      .update(listingsTable)
      .set({ status: "deleted", updatedAt: new Date() })
      .where(and(eq(listingsTable.id, stringParam(req, 'id')), eq(listingsTable.userId, req.user!.id)));

    res.json({ success: true, message: "Listing deleted" });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to delete listing" });
  }
});

export default router;
