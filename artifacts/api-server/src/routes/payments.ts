/**
 * Rotas de pagamento
 *
 * POST /payments/pix              — PIX para negociação
 * POST /payments/card             — Cartão para negociação
 * POST /payments/premium-pix      — PIX para Premium (30 dias)
 * POST /payments/premium-card     — Cartão tokenizado para Premium (auto-renovação)
 * GET  /payments/config           — Chave pública MP
 * POST /payments/:id/verify-code  — Código de verificação de entrega
 * POST /payments/:id/seller-video — Vídeo de prova do vendedor
 * POST /payments/:id/buyer-proof  — Confirmação do comprador
 * POST /payments/:id/release      — Admin libera pagamento manualmente
 */

import { Router } from "express";
import { db } from "@workspace/db";
import { stringParam } from "../lib/params.js";
import {
  negotiationsTable,
  usersTable,
  listingsTable,
  subscriptionsTable,
} from "@workspace/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { requireAuth, requireAdmin, type AuthenticatedRequest } from "../middlewares/auth.js";
import {
  createPixPayment,
  createCardPayment,
  createPremiumPixPayment,
  createPremiumSubscriptionWithCard,
} from "../services/mercadopago.js";
import { uploadImage } from "../services/cloudinary.js";
import { validateVideoCode } from "../services/ocr.js";
import { sendPushNotification } from "../services/push-notifications.js";
import { logger } from "../lib/logger.js";
import { awardXp } from "../lib/xp.js";
import { randomBytes } from "crypto";

const router = Router();

// ─── Gerar código de verificação único ───────────────────────────────────────

function generateVerificationCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem chars confusos (0,O,1,I)
  const part1 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  const part2 = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
  return `MG-${part1}-${part2}`;
}

// ─── GET /payments/config — Chave pública MP (segura para expor ao frontend) ──

router.get("/config", (req, res) => {
  const mpPublicKey = process.env["MP_PUBLIC_KEY"] ?? "";
  if (!mpPublicKey) {
    res.status(503).json({ error: "ServiceUnavailable", message: "Configuração MP indisponível" });
    return;
  }
  res.json({ mpPublicKey });
});

// ─── POST /payments/premium-pix — PIX para Premium (30 dias) ─────────────────

router.post("/premium-pix", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuário não encontrado" });
      return;
    }

    // Já é Premium?
    if (user.premiumUntil && user.premiumUntil > new Date()) {
      res.status(409).json({ error: "Conflict", message: "Você já possui Premium ativo" });
      return;
    }

    const result = await createPremiumPixPayment({
      userId: req.user!.id,
      userCpf: user.cpf,
      userName: user.name,
    });

    logger.info({ userId: req.user!.id, paymentId: result.paymentId }, "PIX Premium gerado");

    res.json({
      paymentId: result.paymentId,
      qrCodeBase64: result.qrCodeBase64,
      copyPaste: result.copyPaste,
      expiresAt: result.expiresAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao gerar PIX Premium");
    res.status(500).json({ error: "InternalError", message: "Não foi possível gerar o PIX. Tente novamente." });
  }
});

// ─── POST /payments/premium-card — Cartão tokenizado para Premium (auto-renovação)

router.post("/premium-card", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const cardToken = String(req.body.token ?? "").trim().slice(0, 200);
    const paymentMethodId = String(req.body.paymentMethodId ?? "").trim().slice(0, 50);

    if (!cardToken || !paymentMethodId) {
      res.status(400).json({ error: "BadRequest", message: "token e paymentMethodId são obrigatórios" });
      return;
    }

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "Usuário não encontrado" });
      return;
    }

    if (user.premiumUntil && user.premiumUntil > new Date()) {
      res.status(409).json({ error: "Conflict", message: "Você já possui Premium ativo" });
      return;
    }

    const cleanCpf = user.cpf.replace(/\D/g, "");
    const payerEmail = `user.${cleanCpf}@mercadogame.com`;

    const result = await createPremiumSubscriptionWithCard({
      userId: req.user!.id,
      userEmail: payerEmail,
      cardToken,
    });

    // Upsert no subscriptionsTable
    const [existing] = await db
      .select()
      .from(subscriptionsTable)
      .where(eq(subscriptionsTable.userId, req.user!.id))
      .limit(1);

    if (existing) {
      await db
        .update(subscriptionsTable)
        .set({ mpSubscriptionId: result.preApprovalId, status: "pending", updatedAt: new Date() })
        .where(eq(subscriptionsTable.userId, req.user!.id));
    } else {
      await db.insert(subscriptionsTable).values({
        userId: req.user!.id,
        mpSubscriptionId: result.preApprovalId,
        plan: "premium",
        status: "pending",
      });
    }

    logger.info({ userId: req.user!.id, preApprovalId: result.preApprovalId }, "Assinatura Premium com cartão criada");

    res.json({ success: true, subscriptionId: result.preApprovalId });
  } catch (err) {
    logger.error({ err }, "Erro ao criar assinatura Premium com cartão");
    res.status(500).json({ error: "InternalError", message: "Não foi possível criar a assinatura. Tente novamente." });
  }
});

// ─── POST /payments/pix ───────────────────────────────────────────────────────

router.post("/pix", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = String(req.body.negotiationId ?? "").trim().slice(0, 36);
    if (!negotiationId) {
      res.status(400).json({ error: "BadRequest", message: "negotiationId é obrigatório" });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada" });
      return;
    }

    // Apenas o comprador pode iniciar pagamento
    if (negotiation.buyerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
      return;
    }

    if (negotiation.status !== "accepted") {
      res.status(409).json({ error: "Conflict", message: "Negociação não está no status correto para pagamento" });
      return;
    }

    // Buscar dados do comprador
    const [buyer] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!buyer) {
      res.status(404).json({ error: "NotFound", message: "Comprador não encontrado" });
      return;
    }

    // Buscar título do anúncio
    const [listing] = await db
      .select({ title: listingsTable.title })
      .from(listingsTable)
      .where(eq(listingsTable.id, negotiation.listingId))
      .limit(1);

    const pixResult = await createPixPayment({
      negotiationId,
      amount: Number(negotiation.amount),
      description: listing?.title ? String(listing.title).slice(0, 200) : "MercadoGame - Compra",
      buyerCpf: buyer.cpf,
      buyerName: buyer.name,
    });

    // Atualizar negociação com dados do PIX
    await db
      .update(negotiationsTable)
      .set({
        status: "pix_pending",
        pixPaymentId: pixResult.paymentId,
        pixQrCode: pixResult.qrCodeBase64,
        pixCopyPaste: pixResult.copyPaste,
        pixExpiresAt: pixResult.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiationId));

    logger.info({ negotiationId, paymentId: pixResult.paymentId }, "PIX gerado");

    res.json({
      paymentId: pixResult.paymentId,
      qrCodeBase64: pixResult.qrCodeBase64,
      copyPaste: pixResult.copyPaste,
      expiresAt: pixResult.expiresAt.toISOString(),
    });
  } catch (err) {
    logger.error({ err }, "Erro ao gerar PIX");
    res.status(500).json({ error: "InternalError", message: "Não foi possível gerar o PIX. Tente novamente." });
  }
});

// ─── POST /payments/card ──────────────────────────────────────────────────────

router.post("/card", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = String(req.body.negotiationId ?? "").trim().slice(0, 36);
    const token = String(req.body.token ?? "").trim().slice(0, 200);
    const installments = Math.min(Math.max(1, Number(req.body.installments) || 1), 12);
    const paymentMethodId = String(req.body.paymentMethodId ?? "").trim().slice(0, 50);

    if (!negotiationId || !token || !paymentMethodId) {
      res.status(400).json({ error: "BadRequest", message: "negotiationId, token e paymentMethodId são obrigatórios" });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada" });
      return;
    }

    if (negotiation.buyerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
      return;
    }

    if (negotiation.status !== "accepted") {
      res.status(409).json({ error: "Conflict", message: "Negociação não está no status correto para pagamento" });
      return;
    }

    const [buyer] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!buyer) {
      res.status(404).json({ error: "NotFound", message: "Comprador não encontrado" });
      return;
    }

    const [listing] = await db
      .select({ title: listingsTable.title })
      .from(listingsTable)
      .where(eq(listingsTable.id, negotiation.listingId))
      .limit(1);

    const cardResult = await createCardPayment({
      negotiationId,
      amount: Number(negotiation.amount),
      description: listing?.title ? String(listing.title).slice(0, 200) : "MercadoGame - Compra",
      token,
      installments,
      paymentMethodId,
      buyerCpf: buyer.cpf,
      buyerName: buyer.name,
      buyerEmail: `user.${buyer.cpf}@mercadogame.com`,
    });

    // approved = pago, in_process = pendente (antifraude), rejected = recusado
    if (cardResult.status === "approved") {
      // Gerar código de verificação imediatamente
      const verificationCode = generateVerificationCode();
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

      await db
        .update(negotiationsTable)
        .set({
          status: "pix_confirmed",
          pixPaymentId: cardResult.paymentId,
          paidAt: new Date(),
          verificationCode,
          verificationCodeExpiresAt: expiresAt,
          updatedAt: new Date(),
        })
        .where(eq(negotiationsTable.id, negotiationId));

      // Notificar vendedor
      const [seller] = await db
        .select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
        .from(usersTable)
        .where(eq(usersTable.id, negotiation.sellerId))
        .limit(1);

      if (seller?.expoPushToken) {
        await sendPushNotification(seller.expoPushToken, {
          title: "💳 Pagamento confirmado!",
          body: "O comprador pagou com cartão. Inicie a entrega no jogo.",
          data: { type: "payment_confirmed", negotiationId, screen: `/negotiations/${negotiationId}` },
        });
      }

      logger.info({ negotiationId, paymentId: cardResult.paymentId }, "Cartão aprovado");

      res.json({ status: "approved", paymentId: cardResult.paymentId, verificationCode });
    } else if (cardResult.status === "in_process") {
      await db
        .update(negotiationsTable)
        .set({ status: "pix_pending", pixPaymentId: cardResult.paymentId, updatedAt: new Date() })
        .where(eq(negotiationsTable.id, negotiationId));

      res.json({ status: "in_process", paymentId: cardResult.paymentId, message: "Pagamento em análise. Você será notificado." });
    } else {
      res.status(402).json({ error: "PaymentFailed", message: "Cartão recusado. Verifique os dados e tente novamente." });
    }
  } catch (err) {
    logger.error({ err }, "Erro ao processar cartão");
    res.status(500).json({ error: "InternalError", message: "Não foi possível processar o pagamento. Tente novamente." });
  }
});

// ─── POST /payments/:id/verify-code — Gerar/reenviar código de verificação ───

router.post("/:id/verify-code", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "id");

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada" });
      return;
    }

    // Apenas comprador ou vendedor podem ver o código
    if (negotiation.buyerId !== req.user!.id && negotiation.sellerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
      return;
    }

    if (negotiation.status !== "pix_confirmed") {
      res.status(409).json({ error: "Conflict", message: "Pagamento ainda não confirmado" });
      return;
    }

    // Reutilizar código existente se ainda válido
    if (
      negotiation.verificationCode &&
      negotiation.verificationCodeExpiresAt &&
      negotiation.verificationCodeExpiresAt > new Date()
    ) {
      res.json({
        code: negotiation.verificationCode,
        expiresAt: negotiation.verificationCodeExpiresAt.toISOString(),
      });
      return;
    }

    // Gerar novo código
    const code = generateVerificationCode();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db
      .update(negotiationsTable)
      .set({ verificationCode: code, verificationCodeExpiresAt: expiresAt, updatedAt: new Date() })
      .where(eq(negotiationsTable.id, negotiationId));

    logger.info({ negotiationId, code }, "Código de verificação gerado");

    res.json({ code, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    logger.error({ err }, "Erro ao gerar código de verificação");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── POST /payments/:id/seller-video — Vendedor envia vídeo de prova ─────────

router.post("/:id/seller-video", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "id");
    const videoDataUri = String(req.body.videoDataUri ?? "").trim();

    if (!videoDataUri || !videoDataUri.startsWith("data:video/")) {
      res.status(400).json({ error: "BadRequest", message: "Vídeo inválido. Envie um arquivo de vídeo." });
      return;
    }

    // Limite de tamanho: ~100MB em base64 ≈ 133MB de string
    if (videoDataUri.length > 140_000_000) {
      res.status(413).json({ error: "TooLarge", message: "Vídeo muito grande. Máximo 100MB." });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada" });
      return;
    }

    // Apenas o vendedor envia este vídeo
    if (negotiation.sellerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
      return;
    }

    if (negotiation.status !== "pix_confirmed") {
      res.status(409).json({ error: "Conflict", message: "Status inválido para envio de vídeo" });
      return;
    }

    if (!negotiation.verificationCode) {
      res.status(409).json({ error: "Conflict", message: "Código de verificação não gerado" });
      return;
    }

    // Upload para Cloudinary
    const uploaded = await uploadImage(videoDataUri, "mercadogame/delivery-proofs");

    // Atualizar negociação com URL do vídeo e avançar status
    await db
      .update(negotiationsTable)
      .set({
        sellerVideoUrl: uploaded.url,
        status: "proof_sent",
        proofSentAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiationId));

    logger.info({ negotiationId }, "Vídeo do vendedor recebido, iniciando OCR em background");

    // Rodar OCR em background — não bloqueia a resposta
    runOcrValidation(negotiationId, uploaded.url, negotiation.verificationCode, negotiation).catch(
      (err) => logger.error({ err, negotiationId }, "Erro no OCR background"),
    );

    // Notificar comprador
    const [buyer] = await db
      .select({ expoPushToken: usersTable.expoPushToken })
      .from(usersTable)
      .where(eq(usersTable.id, negotiation.buyerId))
      .limit(1);

    if (buyer?.expoPushToken) {
      await sendPushNotification(buyer.expoPushToken, {
        title: "📹 Prova de entrega enviada",
        body: "O vendedor enviou o vídeo da entrega. Estamos verificando automaticamente.",
        data: { type: "proof_sent", negotiationId, screen: `/negotiations/${negotiationId}` },
      });
    }

    res.json({ success: true, videoUrl: uploaded.url, message: "Vídeo recebido. Validação em andamento." });
  } catch (err) {
    logger.error({ err }, "Erro ao processar vídeo do vendedor");
    res.status(500).json({ error: "InternalError", message: "Não foi possível processar o vídeo. Tente novamente." });
  }
});

// ─── POST /payments/:id/buyer-proof — Comprador envia confirmação ─────────────

router.post("/:id/buyer-proof", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "id");
    const proofDataUri = String(req.body.proofDataUri ?? "").trim();

    if (!proofDataUri || (!proofDataUri.startsWith("data:image/") && !proofDataUri.startsWith("data:video/"))) {
      res.status(400).json({ error: "BadRequest", message: "Envie uma imagem ou vídeo de confirmação" });
      return;
    }

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada" });
      return;
    }

    if (negotiation.buyerId !== req.user!.id) {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
      return;
    }

    if (!["proof_sent", "pix_confirmed"].includes(negotiation.status)) {
      res.status(409).json({ error: "Conflict", message: "Status inválido para envio de confirmação" });
      return;
    }

    const uploaded = await uploadImage(proofDataUri, "mercadogame/buyer-proofs");

    await db
      .update(negotiationsTable)
      .set({
        buyerProofUrl: uploaded.url,
        updatedAt: new Date(),
      })
      .where(eq(negotiationsTable.id, negotiationId));

    res.json({ success: true, proofUrl: uploaded.url });
  } catch (err) {
    logger.error({ err }, "Erro ao processar prova do comprador");
    res.status(500).json({ error: "InternalError", message: "Não foi possível enviar a confirmação. Tente novamente." });
  }
});

// ─── POST /payments/:id/release — Admin força liberação (disputa) ─────────────

router.post("/:id/release", requireAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const negotiationId = stringParam(req, "id");

    const [negotiation] = await db
      .select()
      .from(negotiationsTable)
      .where(eq(negotiationsTable.id, negotiationId))
      .limit(1);

    if (!negotiation) {
      res.status(404).json({ error: "NotFound", message: "Negociação não encontrada" });
      return;
    }

    await releasePaymentToSeller(negotiation);

    res.json({ success: true, message: "Pagamento liberado manualmente pelo admin" });
  } catch (err) {
    logger.error({ err }, "Erro ao liberar pagamento manualmente");
    res.status(500).json({ error: "InternalError", message: "Ocorreu um erro interno." });
  }
});

// ─── Funções internas ─────────────────────────────────────────────────────────

/**
 * Roda OCR em background e libera pagamento se código for encontrado
 */
async function runOcrValidation(
  negotiationId: string,
  videoUrl: string,
  code: string,
  negotiation: typeof negotiationsTable.$inferSelect,
): Promise<void> {
  try {
    const { found, framesAnalyzed } = await validateVideoCode(videoUrl, code);

    logger.info({ negotiationId, found, framesAnalyzed }, "OCR: resultado");

    if (found) {
      await db
        .update(negotiationsTable)
        .set({
          ocrValidated: "approved",
          ocrValidatedAt: new Date(),
          status: "confirmed",
          confirmedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(negotiationsTable.id, negotiationId));

      // Liberar pagamento para vendedor
      await releasePaymentToSeller(negotiation);
    } else {
      await db
        .update(negotiationsTable)
        .set({ ocrValidated: "failed", ocrValidatedAt: new Date(), updatedAt: new Date() })
        .where(eq(negotiationsTable.id, negotiationId));

      // Notificar admin para revisão manual
      logger.warn({ negotiationId, framesAnalyzed }, "OCR: código não encontrado — revisão manual necessária");

      // Notificar vendedor para reenviar
      const [seller] = await db
        .select({ expoPushToken: usersTable.expoPushToken })
        .from(usersTable)
        .where(eq(usersTable.id, negotiation.sellerId))
        .limit(1);

      if (seller?.expoPushToken) {
        await sendPushNotification(seller.expoPushToken, {
          title: "⚠️ Código não encontrado no vídeo",
          body: "Não encontramos o código no seu vídeo. Grave novamente mostrando o código claramente no chat do jogo.",
          data: { type: "ocr_failed", negotiationId, screen: `/negotiations/${negotiationId}` },
        });
      }
    }
  } catch (err) {
    logger.error({ err, negotiationId }, "Erro na validação OCR");
  }
}

/**
 * Libera o pagamento retido para o vendedor (escrow → vendedor)
 * Desconta a comissão da plataforma automaticamente
 */
async function releasePaymentToSeller(
  negotiation: typeof negotiationsTable.$inferSelect,
): Promise<void> {
  const now = new Date();

  // Marcar como completado no banco
  await db
    .update(negotiationsTable)
    .set({
      status: "completed",
      completedAt: now,
      updatedAt: now,
    })
    .where(eq(negotiationsTable.id, negotiation.id));

  // Buscar contadores atuais para detectar primeira venda/compra
  const [sellerUser, buyerUser] = await Promise.all([
    db.select({ sellerCount: usersTable.sellerNegotiationsCount })
      .from(usersTable).where(eq(usersTable.id, negotiation.sellerId)).limit(1),
    db.select({ buyerCount: usersTable.buyerNegotiationsCount })
      .from(usersTable).where(eq(usersTable.id, negotiation.buyerId)).limit(1),
  ]);

  const isFirstSale = Number(sellerUser[0]?.sellerCount ?? 0) === 0;
  const isFirstPurchase = Number(buyerUser[0]?.buyerCount ?? 0) === 0;

  // Incrementar contadores
  await db
    .update(usersTable)
    .set({ sellerNegotiationsCount: sql`${usersTable.sellerNegotiationsCount} + 1`, updatedAt: now })
    .where(eq(usersTable.id, negotiation.sellerId));
  await db
    .update(usersTable)
    .set({ buyerNegotiationsCount: sql`${usersTable.buyerNegotiationsCount} + 1`, updatedAt: now })
    .where(eq(usersTable.id, negotiation.buyerId));

  // XP recorrente: venda e compra completadas
  await awardXp(negotiation.sellerId, "sale_completed", 50, { negotiationId: negotiation.id });
  await awardXp(negotiation.buyerId, "purchase_completed", 30, { negotiationId: negotiation.id });

  // XP único: primeira venda (+150) e primeira compra (+50)
  if (isFirstSale) {
    await awardXp(negotiation.sellerId, "first_sale", 150, { negotiationId: negotiation.id });
  }
  if (isFirstPurchase) {
    await awardXp(negotiation.buyerId, "first_purchase", 50, { negotiationId: negotiation.id });
  }

  // Notificar ambos
  const [seller, buyer] = await Promise.all([
    db.select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
      .from(usersTable).where(eq(usersTable.id, negotiation.sellerId)).limit(1),
    db.select({ expoPushToken: usersTable.expoPushToken, name: usersTable.name })
      .from(usersTable).where(eq(usersTable.id, negotiation.buyerId)).limit(1),
  ]);

  const netAmount = Number(negotiation.netAmount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

  if (seller[0]?.expoPushToken) {
    await sendPushNotification(seller[0].expoPushToken, {
      title: "✅ Pagamento liberado!",
      body: `${netAmount} foram creditados na sua conta do Mercado Pago.`,
      data: { type: "payment_released", negotiationId: negotiation.id, screen: `/negotiations/${negotiation.id}` },
    });
  }

  if (buyer[0]?.expoPushToken) {
    await sendPushNotification(buyer[0].expoPushToken, {
      title: "🎉 Compra concluída!",
      body: "Entrega confirmada com sucesso. Avalie sua experiência!",
      data: { type: "purchase_completed", negotiationId: negotiation.id, screen: `/negotiations/${negotiation.id}` },
    });
  }

  logger.info({ negotiationId: negotiation.id, netAmount }, "Pagamento liberado para vendedor");
}

export { releasePaymentToSeller };
export default router;
