import {
  pgTable,
  uuid,
  text,
  timestamp,
  boolean,
  pgEnum,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";
import { negotiationsTable } from "./negotiations";

export const messageTypeEnum = pgEnum("message_type", [
  "text",
  "image",
  "system",
  "pix_proof",
]);

export const chatMessagesTable = pgTable(
  "chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    negotiationId: uuid("negotiation_id")
      .notNull()
      .references(() => negotiationsTable.id),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => usersTable.id),
    messageType: messageTypeEnum("message_type").notNull().default("text"),
    content: text("content").notNull(),
    imageUrl: text("image_url"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("chat_messages_negotiation_id_idx").on(table.negotiationId),
    index("chat_messages_sender_id_idx").on(table.senderId),
    index("chat_messages_created_at_idx").on(table.createdAt),
  ],
);

export type ChatMessage = typeof chatMessagesTable.$inferSelect;
export type InsertChatMessage = typeof chatMessagesTable.$inferInsert;
