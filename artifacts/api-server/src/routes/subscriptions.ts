import { Router } from "express";
import { db } from "@workspace/db";
import { subscriptionsTable, usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";
import {
  createPremiumSubscription,
  cancelPremiumSubscription,
} from "../services/mercadopago.js";

const router = Router();

const PREMIUM_PRICE = Number(process.env["PREMIUM_PRICE_BRL"] ?? "19.90");
const APP_BASE_URL = process.env["APP_BASE_URL"] ?? "mercadogame://";

// GET /subscriptions/me
router.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [subscription] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userId, req.user!.id))
      .limit(1);

    const [user] = await db
      .select({ premiumUntil: usersTable.premiumUntil })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    const isPremium = user?.premiumUntil ? user.premiumUntil > new Date() : false;

    res.json({
      subscription: subscription
        ? {
            id: subscription.id,
            plan: subscription.plan,
            status: subscription.status,
            currentPeriodStart: subscription.currentPeriodStart?.toISOString() ?? null,
            currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
            cancelledAt: subscription.cancelledAt?.toISOString() ?? null,
            createdAt: subscription.createdAt.toISOString(),
          }
        : null,
      isPremium,
      premiumUntil: user?.premiumUntil?.toISOString() ?? null,
      price: PREMIUM_PRICE,
    });
  } catch (err) {
    logger.error({ err }, "Erro ao buscar assinatura");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /subscriptions — inicia assinatura via Mercado Pago
router.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { plan } = req.body as { plan?: string };

    if (plan !== "premium") {
      res.status(400).json({ error: "BadRequest", message: "Plano inválido" });
      return;
    }

    // Verifica se já tem assinatura ativa
    const [existing] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userId, req.user!.id))
      .limit(1);

    if (existing?.status === "active") {
      res.status(409).json({ error: "Conflict", message: "Você já possui uma assinatura ativa" });
      return;
    }

    // Busca dados do usuário para o MP
    const [user] = await db
      .select({ name: usersTable.name, cpf: usersTable.cpf })
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuário não encontrado" });
      return;
    }

    const cleanCpf = user.cpf.replace(/\D/g, "");
    const payerEmail = `user.${cleanCpf}@mercadogame.com`;

    try {
      const result = await createPremiumSubscription({
        userId: req.user!.id,
        userEmail: payerEmail,
        userName: user.name,
        backUrlSuccess: `${APP_BASE_URL}premium/success`,
        backUrlFailure: `${APP_BASE_URL}premium/failure`,
      });

      // Persiste ou atualiza o registro de assinatura
      if (existing) {
        await db
          .update(subscriptionsTable)
          .set({
            mpSubscriptionId: result.preApprovalId,
            status: "pending",
            updatedAt: new Date(),
          })
          .where(eq(subscriptionsTable.userId, req.user!.id));
      } else {
        await db.insert(subscriptionsTable).values({
          userId: req.user!.id,
          mpSubscriptionId: result.preApprovalId,
          plan: "premium",
          status: "pending",
        });
      }

      res.status(201).json({
        paymentUrl: result.initPoint,
        subscriptionId: result.preApprovalId,
        price: PREMIUM_PRICE,
      });
    } catch (mpErr) {
      // MP não configurado — retorna modo demonstração
      logger.warn({ err: mpErr }, "MP não configurado, retornando modo demo");

      if (existing) {
        await db
          .update(subscriptionsTable)
          .set({ status: "pending", updatedAt: new Date() })
          .where(eq(subscriptionsTable.userId, req.user!.id));
      } else {
        await db.insert(subscriptionsTable).values({
          userId: req.user!.id,
          plan: "premium",
          status: "pending",
        });
      }

      res.status(201).json({
        paymentUrl: null,
        subscriptionId: null,
        price: PREMIUM_PRICE,
        demo: true,
        message: "Pagamento via Mercado Pago será disponibilizado em breve.",
      });
    }
  } catch (err) {
    logger.error({ err }, "Erro ao criar assinatura");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// POST /subscriptions/cancel
router.post("/cancel", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [subscription] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userId, req.user!.id))
      .limit(1);

    if (!subscription) {
      res.status(404).json({ error: "NotFound", message: "Assinatura não encontrada" });
      return;
    }

    // Cancela no Mercado Pago se tiver ID externo
    if (subscription.mpSubscriptionId) {
      try {
        await cancelPremiumSubscription(subscription.mpSubscriptionId);
      } catch (mpErr) {
        logger.warn({ err: mpErr }, "Falha ao cancelar no MP — cancelando localmente");
      }
    }

    await db
      .update(subscriptionsTable)
      .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
      .where(eq(subscriptionsTable.userId, req.user!.id));

    // Remove premiumUntil do usuário
    await db
      .update(usersTable)
      .set({ premiumUntil: null, updatedAt: new Date() })
      .where(eq(usersTable.id, req.user!.id));

    res.json({ success: true, message: "Assinatura cancelada" });
  } catch (err) {
    logger.error({ err }, "Erro ao cancelar assinatura");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

export default router;
