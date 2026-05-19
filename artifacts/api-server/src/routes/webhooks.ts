/**
 * Webhooks externos
 * POST /api/webhooks/mercadopago — recebe notificações do Mercado Pago
 * Trata: pagamentos PIX de negociações e assinaturas Premium (Pre-approval)
 */
import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { negotiationsTable, subscriptionsTable, usersTable, xpEventsTable } from "@workspace/db/schema";
import { eq, sql } from "drizzle-orm";
import { getPaymentById, verifyWebhookSignature } from "../services/mercadopago.js";
import { sendPushNotification } from "../services/push-notifications.js";
import { logger } from "../lib/logger.js";

function generateVerificationCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const part1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  const part2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `MG-${part1}-${part2}`;
}

const router = Router();

// POST /webhooks/mercadopago
router.post("/mercadopago", async (req: Request, res: Response) => {
  // Responde 200 imediatamente — MP não reenvia se receber 200
  res.status(200).json({ received: true });

  try {
    const body = req.body as {
      action?: string;
      type?: string;
      data?: { id?: string | number };
    };

    const dataId = String(body.data?.id ?? "");
    if (!dataId) return;

    // ── Assinaturas Premium (Pre-approval) ────────────────────────────────────
    if (body.type === "subscription_preapproval" || body.action?.startsWith("preapproval.")) {
      await handleSubscriptionWebhook(dataId);
      return;
    }

    // ── Pagamentos PIX de negociações ─────────────────────────────────────────
    if (body.type !== "payment" && !body.action?.startsWith("payment.")) return;

    const signatureValid = verifyWebhookSignature({
      rawBody: JSON.stringify(req.body),
      xSignature: req.headers["x-signature"] as string | undefined,
      xRequestId: req.headers["x-request-id"] as string | undefined,
      dataId,
    });

    if (!signatureValid) {
      logger.warn({ dataId }, "Webhook MP: assinatura inválida");
      return;
    }

    const payment = await getPaymentById(dataId);
    const paymentObj = payment as unknown as Record<string, unknown>;
    const status = paymentObj["status"] as string;
    const externalRef = paymentObj["external_reference"] as string | undefined;

    if (!externalRef) {
      logger.warn({ dataId }, "Webhook MP: pagamento sem external_reference");
      return;
    }

    if (status === "approved") {
      const [negotiation] = await db
        .select()
        .from(negotiationsTable)
        .where(eq(negotiationsTable.id, externalRef))
        .limit(1);

      if (negotiation?.status === "pix_pending") {
        // Gerar código de verificação automaticamente
        const verificationCode = generateVerificationCode();
        const codeExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

        await db
          .update(negotiationsTable)
          .set({
            status: "pix_confirmed",
            paidAt: new Date(),
            verificationCode,
            verificationCodeExpiresAt: codeExpiresAt,
            updatedAt: new Date(),
          })
          .where(eq(negotiationsTable.id, negotiation.id));

        logger.info({ paymentId: dataId, negotiationId: negotiation.id, verificationCode }, "PIX confirmado — código gerado");

        // Notificar comprador e vendedor
        const [buyer, seller] = await Promise.all([
          db.select({ expoPushToken: usersTable.expoPushToken })
            .from(usersTable).where(eq(usersTable.id, negotiation.buyerId)).limit(1),
          db.select({ expoPushToken: usersTable.expoPushToken })
            .from(usersTable).where(eq(usersTable.id, negotiation.sellerId)).limit(1),
        ]);

        if (buyer[0]?.expoPushToken) {
          await sendPushNotification(buyer[0].expoPushToken, {
            title: "✅ PIX confirmado!",
            body: `Seu código de verificação é: ${verificationCode}. Passe ao vendedor.`,
            data: { type: "pix_confirmed", negotiationId: negotiation.id, screen: `/negotiations/${negotiation.id}` },
          });
        }
        if (seller[0]?.expoPushToken) {
          await sendPushNotification(seller[0].expoPushToken, {
            title: "💰 Pagamento recebido!",
            body: `PIX confirmado. Peça o código ${verificationCode} ao comprador e entregue o item.`,
            data: { type: "pix_confirmed", negotiationId: negotiation.id, screen: `/negotiations/${negotiation.id}` },
          });
        }
      }
    }

    if (status === "cancelled" || status === "rejected" || status === "expired") {
      const [negotiation] = await db
        .select()
        .from(negotiationsTable)
        .where(eq(negotiationsTable.id, externalRef))
        .limit(1);

      if (negotiation?.status === "pix_pending") {
        await db
          .update(negotiationsTable)
          .set({ status: "cancelled", cancelledAt: new Date(), updatedAt: new Date() })
          .where(eq(negotiationsTable.id, negotiation.id));

        logger.info({ paymentId: dataId, negotiationId: negotiation.id, status }, "PIX cancelado/expirado");
      }
    }
  } catch (err) {
    logger.error({ err }, "Erro ao processar webhook MP");
  }
});

// ─── Handler de assinatura Premium ────────────────────────────────────────────
async function handleSubscriptionWebhook(preApprovalId: string): Promise<void> {
  try {
    // Busca assinatura pelo ID do MP
    const [subscription] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.mpSubscriptionId, preApprovalId))
      .limit(1);

    if (!subscription) {
      logger.warn({ preApprovalId }, "Webhook assinatura: registro não encontrado");
      return;
    }

    // Determina o status da assinatura via MP (simulado — em prod usar PreApproval.get)
    // O payload do webhook já traz o status no body; aqui tratamos os casos principais
    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setDate(periodEnd.getDate() + 30);

    // Ativa premium por 30 dias
    await db
      .update(subscriptionsTable)
      .set({
        status: "active",
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        updatedAt: now,
      })
      .where(eq(subscriptionsTable.id, subscription.id));

    await db
      .update(usersTable)
      .set({ premiumUntil: periodEnd, updatedAt: now })
      .where(eq(usersTable.id, subscription.userId));

    // XP por assinar premium (apenas na primeira vez)
    if (subscription.status !== "active") {
      await db.insert(xpEventsTable).values({
        userId: subscription.userId,
        eventType: "premium_subscription",
        xpAmount: 200,
        metadata: JSON.stringify({ preApprovalId }),
      });
      await db
        .update(usersTable)
        .set({ xp: sql`${usersTable.xp} + 200` })
        .where(eq(usersTable.id, subscription.userId));
    }

    // Push notification de confirmação
    const [user] = await db
      .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, subscription.userId))
      .limit(1);

    if (user?.expoPushToken) {
      await sendPushNotification(user.expoPushToken, {
        title: "⚡ Premium ativado!",
        body: `Bem-vindo ao MercadoGame Premium, ${user.name}! Aproveite todos os benefícios.`,
        data: { type: "premium_activated", screen: "premium" },
      });
    }

    logger.info({ userId: subscription.userId, preApprovalId }, "Premium ativado via webhook");
  } catch (err) {
    logger.error({ err, preApprovalId }, "Erro ao ativar premium via webhook");
  }
}

export default router;
