import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  serial,
  boolean,
  date,
  index,
} from "drizzle-orm/pg-core";
import { usersTable } from "./users";

export const xpEventsTable = pgTable(
  "xp_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    eventType: text("event_type").notNull(),
    xpAmount: integer("xp_amount").notNull(),
    metadata: text("metadata"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("xp_events_user_id_idx").on(table.userId),
    index("xp_events_created_at_idx").on(table.createdAt),
  ],
);

export const missionsTable = pgTable("missions", {
  id: serial("id").primaryKey(),
  type: text("type").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  xpReward: integer("xp_reward").notNull(),
  requirementCount: integer("requirement_count").notNull(),
  isWeekly: boolean("is_weekly").notNull().default(true),
  isActive: boolean("is_active").notNull().default(true),
});

export const userMissionsTable = pgTable(
  "user_missions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    missionId: integer("mission_id")
      .notNull()
      .references(() => missionsTable.id),
    progress: integer("progress").notNull().default(0),
    completedAt: timestamp("completed_at"),
    weekStart: date("week_start").notNull(),
  },
  (table) => [
    index("user_missions_user_id_idx").on(table.userId),
    index("user_missions_week_start_idx").on(table.weekStart),
  ],
);

export const achievementsTable = pgTable("achievements", {
  id: serial("id").primaryKey(),
  type: text("type").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  rewardType: text("reward_type").notNull(),
  rewardData: text("reward_data"),
  iconName: text("icon_name"),
});

export const userAchievementsTable = pgTable(
  "user_achievements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    achievementId: integer("achievement_id")
      .notNull()
      .references(() => achievementsTable.id),
    unlockedAt: timestamp("unlocked_at").notNull().defaultNow(),
  },
  (table) => [
    index("user_achievements_user_id_idx").on(table.userId),
    index("user_achievements_achievement_id_idx").on(table.achievementId),
  ],
);

export const badgesTable = pgTable("badges", {
  id: serial("id").primaryKey(),
  type: text("type").notNull().unique(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  iconName: text("icon_name"),
  minXp: integer("min_xp").notNull().default(0),
  minNegotiations: integer("min_negotiations").notNull().default(0),
  tier: text("tier").notNull().default("bronze"),
});

export const userBadgesTable = pgTable(
  "user_badges",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => usersTable.id),
    badgeId: integer("badge_id")
      .notNull()
      .references(() => badgesTable.id),
    grantedAt: timestamp("granted_at").notNull().defaultNow(),
  },
  (table) => [
    index("user_badges_user_id_idx").on(table.userId),
    index("user_badges_badge_id_idx").on(table.badgeId),
  ],
);

export type XpEvent = typeof xpEventsTable.$inferSelect;
export type InsertXpEvent = typeof xpEventsTable.$inferInsert;
export type Mission = typeof missionsTable.$inferSelect;
export type InsertMission = typeof missionsTable.$inferInsert;
export type UserMission = typeof userMissionsTable.$inferSelect;
export type InsertUserMission = typeof userMissionsTable.$inferInsert;
export type Achievement = typeof achievementsTable.$inferSelect;
export type InsertAchievement = typeof achievementsTable.$inferInsert;
export type UserAchievement = typeof userAchievementsTable.$inferSelect;
export type InsertUserAchievement = typeof userAchievementsTable.$inferInsert;
export type Badge = typeof badgesTable.$inferSelect;
export type InsertBadge = typeof badgesTable.$inferInsert;
export type UserBadge = typeof userBadgesTable.$inferSelect;
export type InsertUserBadge = typeof userBadgesTable.$inferInsert;
