import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  pgEnum,
  boolean,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { gamesTable, citiesTable } from "./games";

export const categoryEnum = pgEnum("listing_category", [
  "car",
  "property",
  "kk",
]);

export const listingStatusEnum = pgEnum("listing_status", [
  "active",
  "paused",
  "sold",
  "deleted",
]);

export const listingsTable = pgTable(
  "listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    gameId: integer("game_id")
      .notNull()
      .references(() => gamesTable.id),
    cityId: integer("city_id")
      .notNull()
      .references(() => citiesTable.id),
    category: categoryEnum("category").notNull(),
    listingCode: text("listing_code").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    price: numeric("price", { precision: 10, scale: 2 }).notNull(),
    status: listingStatusEnum("status").notNull().default("active"),
    isFeatured: boolean("is_featured").notNull().default(false),
    featuredUntil: timestamp("featured_until"),
    views: integer("views").notNull().default(0),
    isGaragem: boolean("is_garagem").notNull().default(false),
    consignmentId: uuid("consignment_id"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("listings_user_id_idx").on(table.userId),
    index("listings_game_id_idx").on(table.gameId),
    index("listings_city_id_idx").on(table.cityId),
    index("listings_category_idx").on(table.category),
    index("listings_status_idx").on(table.status),
    index("listings_is_featured_idx").on(table.isFeatured),
    index("listings_created_at_idx").on(table.createdAt),
  ],
);

export const listingPhotosTable = pgTable(
  "listing_photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listingsTable.id),
    url: text("url").notNull(),
    order: integer("order").notNull().default(0),
  },
  (table) => [index("listing_photos_listing_id_idx").on(table.listingId)],
);

export const featuredListingsPlanEnum = pgEnum("featured_plan", [
  "24h",
  "3days",
  "7days",
]);

export const featuredListingsTable = pgTable(
  "featured_listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listingsTable.id),
    planType: featuredListingsPlanEnum("plan_type").notNull(),
    amountPaid: numeric("amount_paid", { precision: 10, scale: 2 }).notNull(),
    startsAt: timestamp("starts_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("featured_listings_listing_id_idx").on(table.listingId)],
);

export const consignmentStatusEnum = pgEnum("consignment_status", [
  "pending_curation",
  "listed",
  "sold",
  "returned",
  "expired",
]);

export const consignmentItemsTable = pgTable(
  "consignment_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => usersTable.id),
    authorizedSellerId: uuid("authorized_seller_id").references(
      () => usersTable.id,
    ),
    listingId: uuid("listing_id").references(() => listingsTable.id),
    title: text("title").notNull(),
    description: text("description").notNull(),
    minPrice: numeric("min_price", { precision: 10, scale: 2 }).notNull(),
    maxPrice: numeric("max_price", { precision: 10, scale: 2 }).notNull(),
    ownerPixKey: text("owner_pix_key").notNull(),
    status: consignmentStatusEnum("status")
      .notNull()
      .default("pending_curation"),
    notes: text("notes"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [
    index("consignment_items_owner_id_idx").on(table.ownerId),
    index("consignment_items_status_idx").on(table.status),
  ],
);

export const savedListingsTable = pgTable(
  "saved_listings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listingsTable.id),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("saved_listings_user_id_idx").on(table.userId),
    index("saved_listings_listing_id_idx").on(table.listingId),
  ],
);

export type SavedListing = typeof savedListingsTable.$inferSelect;
export type InsertSavedListing = typeof savedListingsTable.$inferInsert;

export type Listing = typeof listingsTable.$inferSelect;
export type InsertListing = typeof listingsTable.$inferInsert;
export type ListingPhoto = typeof listingPhotosTable.$inferSelect;
export type InsertListingPhoto = typeof listingPhotosTable.$inferInsert;
export type FeaturedListing = typeof featuredListingsTable.$inferSelect;
export type InsertFeaturedListing = typeof featuredListingsTable.$inferInsert;
export type ConsignmentItem = typeof consignmentItemsTable.$inferSelect;
export type InsertConsignmentItem = typeof consignmentItemsTable.$inferInsert;
