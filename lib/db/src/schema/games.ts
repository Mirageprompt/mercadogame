import {
  pgTable,
  serial,
  text,
  integer,
  index,
} from "drizzle-orm/pg-core";

export const gamesTable = pgTable("games", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
});

export const citiesTable = pgTable(
  "cities",
  {
    id: serial("id").primaryKey(),
    gameId: integer("game_id")
      .notNull()
      .references(() => gamesTable.id),
    name: text("name").notNull(),
  },
  (table) => [index("cities_game_id_idx").on(table.gameId)],
);

export type Game = typeof gamesTable.$inferSelect;
export type InsertGame = typeof gamesTable.$inferInsert;
export type City = typeof citiesTable.$inferSelect;
export type InsertCity = typeof citiesTable.$inferInsert;
