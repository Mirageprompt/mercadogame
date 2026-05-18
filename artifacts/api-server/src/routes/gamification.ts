import { Router } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  xpEventsTable,
  missionsTable,
  userMissionsTable,
  achievementsTable,
  userAchievementsTable,
} from "@workspace/db/schema";
import { eq, desc, sql } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";

const router = Router();

function getNextMonday(): Date {
  const now = new Date();
  const day = now.getDay();
  const diff = (8 - day) % 7 || 7;
  const next = new Date(now);
  next.setDate(now.getDate() + diff);
  next.setHours(0, 0, 0, 0);
  return next;
}

function getCurrentWeekStart(): string {
  const now = new Date();
  const day = now.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().split("T")[0]!;
}

// GET /gamification/rankings
router.get("/rankings", async (req, res) => {
  try {
    const { category, limit: limitStr } = req.query as Record<string, string>;
    const limit = Math.min(100, Number(limitStr) || 50);

    let orderField: "xp" | "sellerNegotiationsCount" | "buyerNegotiationsCount" = "xp";
    if (category === "seller") orderField = "sellerNegotiationsCount";
    else if (category === "buyer") orderField = "buyerNegotiationsCount";

    const users = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        profilePhotoUrl: usersTable.profilePhotoUrl,
        sellerBadge: usersTable.sellerBadge,
        buyerBadge: usersTable.buyerBadge,
        xp: usersTable.xp,
        premiumUntil: usersTable.premiumUntil,
        sellerNegotiationsCount: usersTable.sellerNegotiationsCount,
        buyerNegotiationsCount: usersTable.buyerNegotiationsCount,
        sellerRatingSum: usersTable.sellerRatingSum,
        sellerRatingCount: usersTable.sellerRatingCount,
      })
      .from(usersTable)
      .where(eq(usersTable.verificationStatus, "approved"))
      .orderBy(desc(usersTable[orderField]))
      .limit(limit);

    const entries = users.map((u, i) => ({
      position: i + 1,
      userId: u.id,
      name: u.name,
      profilePhotoUrl: u.profilePhotoUrl ?? null,
      sellerBadge: u.sellerBadge,
      buyerBadge: u.buyerBadge,
      isPremium: u.premiumUntil ? u.premiumUntil > new Date() : false,
      value:
        category === "trust"
          ? u.sellerRatingCount > 0
            ? u.sellerRatingSum / u.sellerRatingCount
            : 0
          : category === "seller"
            ? u.sellerNegotiationsCount
            : category === "buyer"
              ? u.buyerNegotiationsCount
              : u.xp,
    }));

    res.json({ category: category ?? "xp", entries, myPosition: null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get rankings" });
  }
});

// GET /gamification/missions
router.get("/missions", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const weekStart = getCurrentWeekStart();

    const missions = await db.select().from(missionsTable).where(eq(missionsTable.isActive, true));

    const userMissions = await db
      .select()
      .from(userMissionsTable)
      .where(
        sql`${userMissionsTable.userId} = ${req.user!.id} AND ${userMissionsTable.weekStart} = ${weekStart}`,
      );

    const missionsWithProgress = missions.map((m) => {
      const um = userMissions.find((um) => um.missionId === m.id);
      return {
        id: m.id,
        type: m.type,
        title: m.title,
        description: m.description,
        xpReward: m.xpReward,
        requirementCount: m.requirementCount,
        progress: um?.progress ?? 0,
        completed: !!um?.completedAt,
        completedAt: um?.completedAt?.toISOString() ?? null,
      };
    });

    res.json({
      missions: missionsWithProgress,
      weekResetAt: getNextMonday().toISOString(),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get missions" });
  }
});

// GET /gamification/achievements
router.get("/achievements", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const achievements = await db.select().from(achievementsTable);
    const userAchievements = await db
      .select()
      .from(userAchievementsTable)
      .where(eq(userAchievementsTable.userId, req.user!.id));

    const all = achievements.map((a) => {
      const ua = userAchievements.find((ua) => ua.achievementId === a.id);
      return {
        id: a.id,
        type: a.type,
        name: a.name,
        description: a.description,
        rewardType: a.rewardType,
        iconName: a.iconName ?? null,
        unlocked: !!ua,
        unlockedAt: ua?.unlockedAt?.toISOString() ?? null,
      };
    });

    res.json({
      achievements: all,
      unlockedCount: userAchievements.length,
      totalCount: achievements.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get achievements" });
  }
});

// GET /gamification/xp-history
router.get("/xp-history", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const page = Math.max(1, Number(req.query["page"]) || 1);
    const limit = Math.min(100, Number(req.query["limit"]) || 30);
    const offset = (page - 1) * limit;

    const [user] = await db
      .select({ xp: usersTable.xp })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    const events = await db
      .select()
      .from(xpEventsTable)
      .where(eq(xpEventsTable.userId, req.user!.id))
      .orderBy(desc(xpEventsTable.createdAt))
      .limit(limit)
      .offset(offset);

    res.json({
      events: events.map((e) => ({
        id: e.id,
        eventType: e.eventType,
        xpAmount: e.xpAmount,
        createdAt: e.createdAt.toISOString(),
      })),
      total: events.length,
      totalXp: user?.xp ?? 0,
      page,
      totalPages: Math.ceil(events.length / limit),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get XP history" });
  }
});

export default router;
