/**
 * Helper centralizado para concessão de XP e cálculo de nível.
 *
 * Níveis:
 *   Iniciante   0   – 299 XP
 *   Vendedor    300 – 799 XP
 *   Expert      800 – 1999 XP
 *   Lendário    2000+ XP
 */

import { db } from "@workspace/db";
import { usersTable, xpEventsTable } from "@workspace/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { logger } from "./logger.js";

// ─── Definição de níveis ─────────────────────────────────────────────────────

export const XP_LEVELS = [
  { name: "Iniciante", minXp: 0,    icon: "🌱", next: 300  },
  { name: "Vendedor",  minXp: 300,  icon: "🛒", next: 800  },
  { name: "Expert",    minXp: 800,  icon: "⭐", next: 2000 },
  { name: "Lendário",  minXp: 2000, icon: "🏆", next: null },
] as const;

export type XpLevel = typeof XP_LEVELS[number];

export function getLevelFromXp(xp: number): XpLevel {
  let level: XpLevel = XP_LEVELS[0];
  for (const l of XP_LEVELS) {
    if (xp >= l.minXp) level = l;
    else break;
  }
  return level;
}

// ─── Eventos únicos (só podem acontecer uma vez por usuário) ─────────────────

const ONE_TIME_EVENTS = new Set([
  "first_listing",
  "first_sale",
  "first_purchase",
  "first_negotiation",
  "profile_complete",
  "premium_subscription",
]);

// ─── Concessão de XP ─────────────────────────────────────────────────────────

/**
 * Concede XP ao usuário.
 * Eventos únicos (ONE_TIME_EVENTS) são ignorados se já foram concedidos.
 * Retorna { awarded, newTotal }.
 */
export async function awardXp(
  userId: string,
  eventType: string,
  xpAmount: number,
  metadata?: Record<string, unknown>,
): Promise<{ awarded: boolean; newTotal: number }> {
  try {
    // Eventos únicos: checar se já foi concedido
    if (ONE_TIME_EVENTS.has(eventType)) {
      const [alreadyAwarded] = await db
        .select({ id: xpEventsTable.id })
        .from(xpEventsTable)
        .where(
          and(
            eq(xpEventsTable.userId, userId),
            eq(xpEventsTable.eventType, eventType),
          ),
        )
        .limit(1);

      if (alreadyAwarded) {
        logger.info({ userId, eventType }, "XP: evento único já concedido, ignorando");
        const [user] = await db
          .select({ xp: usersTable.xp })
          .from(usersTable)
          .where(eq(usersTable.id, userId))
          .limit(1);
        return { awarded: false, newTotal: Number(user?.xp ?? 0) };
      }
    }

    // Inserir evento
    await db.insert(xpEventsTable).values({
      userId,
      eventType,
      xpAmount,
      metadata: metadata ? JSON.stringify(metadata) : undefined,
    });

    // Incrementar XP no usuário atomicamente
    const [updated] = await db
      .update(usersTable)
      .set({ xp: sql`${usersTable.xp} + ${xpAmount}`, updatedAt: new Date() })
      .where(eq(usersTable.id, userId))
      .returning({ xp: usersTable.xp });

    const newTotal = Number(updated?.xp ?? 0);
    logger.info({ userId, eventType, xpAmount, newTotal }, "XP concedido");
    return { awarded: true, newTotal };
  } catch (err) {
    logger.error({ err, userId, eventType }, "Erro ao conceder XP");
    return { awarded: false, newTotal: 0 };
  }
}
