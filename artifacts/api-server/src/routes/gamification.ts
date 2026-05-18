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
import { eq, desc, sql, and } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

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

    // Calcular posição do usuário autenticado (se token presente)
    let myPosition: number | null = null;
    const authHeader = (req as Record<string, unknown> & { headers: Record<string, string> }).headers?.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const { verifyToken } = await import("../lib/jwt.js");
        const payload = verifyToken(authHeader.slice(7));
        const idx = entries.findIndex((e) => e.userId === payload.userId);
        myPosition = idx >= 0 ? idx + 1 : null;
      } catch {
        // token inválido ou ausente — posição não calculada
      }
    }

    res.json({ category: category ?? "xp", entries, myPosition });
  } catch (err) {
    logger.error({ err }, "Erro em /gamification");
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
    logger.error({ err }, "Erro em /gamification");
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
    logger.error({ err }, "Erro em /gamification");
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

    const [countRow] = await db
      .select({ count: sql<number>`count(*)` })
      .from(xpEventsTable)
      .where(eq(xpEventsTable.userId, req.user!.id));

    const total = Number(countRow?.count ?? 0);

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
      total,
      totalXp: user?.xp ?? 0,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    logger.error({ err }, "Erro em /gamification");
    res.status(500).json({ error: "InternalError", message: "Failed to get XP history" });
  }
});

// POST /gamification/daily-checkin
// Chamado na abertura do app — atualiza streak sem exigir login
router.post("/daily-checkin", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [user] = await db
      .select({ id: usersTable.id, loginStreak: usersTable.loginStreak, lastLoginAt: usersTable.lastLoginAt, xp: usersTable.xp })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuario nao encontrado" });
      return;
    }

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const lastStr = user.lastLoginAt ? user.lastLoginAt.toISOString().slice(0, 10) : null;

    // Ja fez checkin hoje
    if (lastStr === todayStr) {
      res.json({ streak: user.loginStreak, checkedInToday: true, xpGranted: 0 });
      return;
    }

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);

    const newStreak = lastStr === yesterdayStr ? user.loginStreak + 1 : 1;

    await db
      .update(usersTable)
      .set({ lastLoginAt: now, loginStreak: newStreak, updatedAt: now })
      .where(eq(usersTable.id, user.id));

    // XP por marcos de streak
    const milestones: Record<number, number> = { 3: 20, 7: 50, 14: 100, 30: 200, 60: 350, 100: 500 };
    const xpBonus = milestones[newStreak] ?? 0;

    if (xpBonus > 0) {
      await db.insert(xpEventsTable).values({
        userId: user.id,
        eventType: `login_streak_${newStreak}`,
        xpAmount: xpBonus,
        metadata: JSON.stringify({ streak: newStreak }),
      });
      await db
        .update(usersTable)
        .set({ xp: sql`${usersTable.xp} + ${xpBonus}` })
        .where(eq(usersTable.id, user.id));
    }

    res.json({ streak: newStreak, checkedInToday: false, xpGranted: xpBonus });
  } catch (err) {
    logger.error({ err }, "Erro em daily-checkin");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /gamification/missions/:missionId/progress
// Atualiza progresso de uma missao (chamado internamente por outros endpoints)
router.post("/missions/:missionId/progress", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const missionId = parseInt(req.params["missionId"] ?? "", 10);
    if (isNaN(missionId)) {
      res.status(400).json({ error: "BadRequest", message: "missionId invalido" });
      return;
    }

    const increment = Math.max(1, Math.min(100, Number(req.body.increment) || 1));
    const weekStart = getCurrentWeekStart();

    const [mission] = await db
      .select()
      .from(missionsTable)
      .where(and(eq(missionsTable.id, missionId), eq(missionsTable.isActive, true)))
      .limit(1);

    if (!mission) {
      res.status(404).json({ error: "NotFound", message: "Missao nao encontrada" });
      return;
    }

    // Busca ou cria o registro de progresso da semana
    const [existing] = await db
      .select()
      .from(userMissionsTable)
      .where(and(
        eq(userMissionsTable.userId, req.user!.id),
        eq(userMissionsTable.missionId, missionId),
        eq(userMissionsTable.weekStart, weekStart),
      ))
      .limit(1);

    if (existing?.completedAt) {
      res.json({ progress: existing.progress, completed: true, xpGranted: 0 });
      return;
    }

    const newProgress = Math.min((existing?.progress ?? 0) + increment, mission.requirementCount);
    const justCompleted = newProgress >= mission.requirementCount;

    if (existing) {
      await db
        .update(userMissionsTable)
        .set({
          progress: newProgress,
          completedAt: justCompleted ? new Date() : null,
        })
        .where(eq(userMissionsTable.id, existing.id));
    } else {
      await db.insert(userMissionsTable).values({
        userId: req.user!.id,
        missionId,
        progress: newProgress,
        completedAt: justCompleted ? new Date() : undefined,
        weekStart,
      });
    }

    // Concede XP automaticamente ao completar
    if (justCompleted) {
      await db.insert(xpEventsTable).values({
        userId: req.user!.id,
        eventType: `mission_completed_${mission.type}`,
        xpAmount: mission.xpReward,
        metadata: JSON.stringify({ missionId, missionType: mission.type }),
      });
      await db
        .update(usersTable)
        .set({ xp: sql`${usersTable.xp} + ${mission.xpReward}` })
        .where(eq(usersTable.id, req.user!.id));
    }

    res.json({
      progress: newProgress,
      completed: justCompleted,
      xpGranted: justCompleted ? mission.xpReward : 0,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao atualizar progresso da missao");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
