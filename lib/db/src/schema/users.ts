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
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const userRoleEnum = pgEnum("user_role", [
  "user",
  "admin",
  "authorized_seller",
]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "pending",
  "approved",
  "rejected",
  "banned",
]);

export const badgeLevelEnum = pgEnum("badge_level", [
  "none",
  "bronze",
  "silver",
  "gold",
  "diamond",
  "legendary",
]);

export const usersTable = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    phone: text("phone").notNull().unique(),
    cpf: text("cpf").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").notNull().default("user"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("pending"),
    verifiedAt: timestamp("verified_at"),
    profilePhotoUrl: text("profile_photo_url"),
    cardPhotoUrl: text("card_photo_url"),
    premiumUntil: timestamp("premium_until"),
    xp: integer("xp").notNull().default(0),
    sellerBadge: badgeLevelEnum("seller_badge").notNull().default("none"),
    buyerBadge: badgeLevelEnum("buyer_badge").notNull().default("none"),
    loginStreak: integer("login_streak").notNull().default(0),
    lastLoginAt: timestamp("last_login_at"),
    referralCode: text("referral_code").notNull().unique(),
    referredBy: uuid("referred_by"),
    sellerNegotiationsCount: integer("seller_negotiations_count")
      .notNull()
      .default(0),
    buyerNegotiationsCount: integer("buyer_negotiations_count")
      .notNull()
      .default(0),
    sellerRatingSum: integer("seller_rating_sum").notNull().default(0),
    sellerRatingCount: integer("seller_rating_count").notNull().default(0),
    buyerRatingSum: integer("buyer_rating_sum").notNull().default(0),
    buyerRatingCount: integer("buyer_rating_count").notNull().default(0),
    disputesLost: integer("disputes_lost").notNull().default(0),
    monthlyDisputesCount: integer("monthly_disputes_count")
      .notNull()
      .default(0),
    isExpressVerification: boolean("is_express_verification")
      .notNull()
      .default(false),
    expoPushToken: text("expo_push_token"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("users_phone_idx").on(table.phone),
    index("users_cpf_idx").on(table.cpf),
    index("users_referral_code_idx").on(table.referralCode),
    index("users_verification_status_idx").on(table.verificationStatus),
  ],
);

export const insertUserSchema = createInsertSchema(usersTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  xp: true,
  sellerBadge: true,
  buyerBadge: true,
  loginStreak: true,
  sellerNegotiationsCount: true,
  buyerNegotiationsCount: true,
  sellerRatingSum: true,
  sellerRatingCount: true,
  buyerRatingSum: true,
  buyerRatingCount: true,
  disputesLost: true,
  monthlyDisputesCount: true,
});

export const selectUserSchema = createSelectSchema(usersTable);

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof usersTable.$inferSelect;

export const banRecordsTable = pgTable("ban_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id),
  cpf: text("cpf").notNull(),
  phone: text("phone").notNull(),
  reason: text("reason").notNull(),
  bannedBy: uuid("banned_by").references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const adminVerificationsTable = pgTable("admin_verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => usersTable.id),
  adminId: uuid("admin_id").references(() => usersTable.id),
  action: text("action").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notificationsTable = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    data: text("data"),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("notifications_user_id_idx").on(table.userId),
    index("notifications_read_at_idx").on(table.readAt),
  ],
);

export type InsertBanRecord = typeof banRecordsTable.$inferInsert;
export type BanRecord = typeof banRecordsTable.$inferSelect;
export type InsertAdminVerification =
  typeof adminVerificationsTable.$inferInsert;
export type AdminVerification = typeof adminVerificationsTable.$inferSelect;
export type InsertNotification = typeof notificationsTable.$inferInsert;
export type Notification = typeof notificationsTable.$inferSelect;
