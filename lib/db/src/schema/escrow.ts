import {
  pgTable,
  uuid,
  text,
  timestamp,
  numeric,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { negotiationsTable } from "./negotiations";

export const escrowStatusEnum = pgEnum("escrow_status", [
  "pending",
  "held",
  "released",
  "refunded",
  "disputed",
]);

export const escrowTransactionsTable = pgTable(
  "escrow_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    negotiationId: uuid("negotiation_id")
      .notNull()
      .references(() => negotiationsTable.id),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => usersTable.id),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => usersTable.id),
    grossAmount: numeric("gross_amount", { precision: 10, scale: 2 }).notNull(),
    platformFeeAmount: numeric("platform_fee_amount", {
      precision: 10,
      scale: 2,
    }).notNull(),
    netAmount: numeric("net_amount", { precision: 10, scale: 2 }).notNull(),
    status: escrowStatusEnum("status").notNull().default("pending"),
    pixPaymentId: text("pix_payment_id"),
    pixQrCode: text("pix_qr_code"),
    pixCopyPaste: text("pix_copy_paste"),
    pixExpiresAt: timestamp("pix_expires_at"),
    paidAt: timestamp("paid_at"),
    releasedAt: timestamp("released_at"),
    refundedAt: timestamp("refunded_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("escrow_negotiations_idx").on(table.negotiationId),
    index("escrow_buyer_id_idx").on(table.buyerId),
    index("escrow_seller_id_idx").on(table.sellerId),
    index("escrow_status_idx").on(table.status),
  ],
);

export type EscrowTransaction = typeof escrowTransactionsTable.$inferSelect;
export type InsertEscrowTransaction =
  typeof escrowTransactionsTable.$inferInsert;
