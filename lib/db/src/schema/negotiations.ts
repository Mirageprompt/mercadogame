import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  numeric,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { listingsTable } from "./listings";

export const negotiationStatusEnum = pgEnum("negotiation_status", [
  "pending_acceptance",
  "accepted",
  "pix_pending",
  "pix_confirmed",
  "proof_sent",
  "confirmed",
  "completed",
  "cancelled",
  "disputed",
  "dispute_resolved",
]);

export const negotiationsTable = pgTable(
  "negotiations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listingsTable.id),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => usersTable.id),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => usersTable.id),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    platformFeePct: numeric("platform_fee_pct", {
      precision: 5,
      scale: 2,
    }).notNull(),
    platformFeeAmount: numeric("platform_fee_amount", {
      precision: 10,
      scale: 2,
    }).notNull(),
    netAmount: numeric("net_amount", {
      precision: 10,
      scale: 2,
    }).notNull(),
    status: negotiationStatusEnum("status")
      .notNull()
      .default("pending_acceptance"),
    pixPaymentId: text("pix_payment_id"),
    pixQrCode: text("pix_qr_code"),
    pixCopyPaste: text("pix_copy_paste"),
    pixExpiresAt: timestamp("pix_expires_at"),
    // Código de verificação para confirmar entrega no jogo
    verificationCode: text("verification_code"),
    verificationCodeExpiresAt: timestamp("verification_code_expires_at"),
    // Vídeos de prova de entrega
    sellerVideoUrl: text("seller_video_url"),
    buyerProofUrl: text("buyer_proof_url"),
    ocrValidated: text("ocr_validated").default("pending"), // pending | approved | failed
    ocrValidatedAt: timestamp("ocr_validated_at"),
    // Contra-proposta (qualquer parte após aceite)
    counterOfferAmount: numeric("counter_offer_amount", { precision: 10, scale: 2 }),
    counterOfferPct: numeric("counter_offer_pct", { precision: 5, scale: 2 }),
    counterOfferAt: timestamp("counter_offer_at"),
    counterOfferExpiresAt: timestamp("counter_offer_expires_at"),
    counterOfferByUserId: uuid("counter_offer_by_user_id").references(() => usersTable.id),
    // Campos legados de screenshot
    proofScreenshotUrl: text("proof_screenshot_url"),
    proofSentAt: timestamp("proof_sent_at"),
    acceptedAt: timestamp("accepted_at"),
    paidAt: timestamp("paid_at"),
    confirmedAt: timestamp("confirmed_at"),
    completedAt: timestamp("completed_at"),
    cancelledAt: timestamp("cancelled_at"),
    autoReleaseAt: timestamp("auto_release_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("negotiations_buyer_id_idx").on(table.buyerId),
    index("negotiations_seller_id_idx").on(table.sellerId),
    index("negotiations_listing_id_idx").on(table.listingId),
    index("negotiations_status_idx").on(table.status),
  ],
);

export const disputeStatusEnum = pgEnum("dispute_status", [
  "open",
  "under_review",
  "resolved_seller",
  "resolved_buyer",
  "cancelled",
]);

export const disputesTable = pgTable(
  "disputes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    negotiationId: uuid("negotiation_id")
      .notNull()
      .references(() => negotiationsTable.id),
    openedBy: uuid("opened_by")
      .notNull()
      .references(() => usersTable.id),
    reason: text("reason").notNull(),
    status: disputeStatusEnum("status").notNull().default("open"),
    evidenceUrls: text("evidence_urls"),
    adminNotes: text("admin_notes"),
    resolvedBy: uuid("resolved_by").references(() => usersTable.id),
    resolvedAt: timestamp("resolved_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("disputes_negotiation_id_idx").on(table.negotiationId),
    index("disputes_status_idx").on(table.status),
  ],
);

export const reviewRoleEnum = pgEnum("review_role", ["buyer", "seller"]);

export const reviewsTable = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    negotiationId: uuid("negotiation_id")
      .notNull()
      .references(() => negotiationsTable.id),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references(() => usersTable.id),
    reviewedId: uuid("reviewed_id")
      .notNull()
      .references(() => usersTable.id),
    role: reviewRoleEnum("role").notNull(),
    rating: integer("rating").notNull(),
    comment: text("comment"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("reviews_reviewed_id_idx").on(table.reviewedId),
    index("reviews_negotiation_id_idx").on(table.negotiationId),
  ],
);

export type Negotiation = typeof negotiationsTable.$inferSelect;
export type InsertNegotiation = typeof negotiationsTable.$inferInsert;
export type Dispute = typeof disputesTable.$inferSelect;
export type InsertDispute = typeof disputesTable.$inferInsert;
export type Review = typeof reviewsTable.$inferSelect;
export type InsertReview = typeof reviewsTable.$inferInsert;
