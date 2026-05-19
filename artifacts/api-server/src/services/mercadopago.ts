import { MercadoPagoConfig, Payment, PreApproval } from "mercadopago";
import { createHmac } from "crypto";
import { logger } from "../lib/logger.js";

// ─── Client ───────────────────────────────────────────────────────────────────

const accessToken = process.env["MP_ACCESS_TOKEN"];
if (!accessToken) {
  logger.warn("[MercadoPago] MP_ACCESS_TOKEN não configurado — PIX real desabilitado");
}

const client = accessToken
  ? new MercadoPagoConfig({ accessToken, options: { timeout: 10000 } })
  : null;

// ─── Criar pagamento PIX ──────────────────────────────────────────────────────

export interface PixPaymentResult {
  paymentId: string;
  qrCodeBase64: string | null;
  copyPaste: string;
  expiresAt: Date;
}

export async function createPixPayment(params: {
  negotiationId: string;
  amount: number;
  description: string;
  buyerCpf: string;
  buyerName: string;
}): Promise<PixPaymentResult> {
  const { negotiationId, amount, description, buyerCpf, buyerName } = params;

  if (!client) {
    throw new Error("Mercado Pago não configurado (MP_ACCESS_TOKEN ausente)");
  }

  const notificationUrl = process.env["MP_NOTIFICATION_URL"];
  const paymentApi = new Payment(client);

  const cleanCpf = buyerCpf.replace(/\D/g, "");
  const payerEmail = `user.${cleanCpf}@mercadogame.com`;

  const result = await paymentApi.create({
    body: {
      transaction_amount: amount,
      description,
      payment_method_id: "pix",
      payer: {
        email: payerEmail,
        first_name: buyerName.split(" ")[0] ?? buyerName,
        last_name: buyerName.split(" ").slice(1).join(" ") || "MercadoGame",
        identification: {
          type: "CPF",
          number: cleanCpf,
        },
      },
      external_reference: negotiationId,
      // PIX expira em 30 minutos
      date_of_expiration: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
    },
    requestOptions: {
      idempotencyKey: `neg-${negotiationId}`,
    },
  });

  const txData = (result as any).point_of_interaction?.transaction_data;
  const copyPaste: string = txData?.qr_code ?? "";
  const qrCodeBase64: string | null = txData?.qr_code_base64 ?? null;
  const expiresAt =
    (result as any).date_of_expiration
      ? new Date((result as any).date_of_expiration)
      : new Date(Date.now() + 30 * 60 * 1000);

  return {
    paymentId: String(result.id),
    qrCodeBase64,
    copyPaste,
    expiresAt,
  };
}

// ─── Criar pagamento por Cartão de Crédito ───────────────────────────────────

export interface CardPaymentResult {
  paymentId: string;
  status: string;
  statusDetail: string;
}

export async function createCardPayment(params: {
  negotiationId: string;
  amount: number;
  description: string;
  token: string;         // token gerado pelo SDK do MP no frontend
  installments: number;
  paymentMethodId: string;
  buyerCpf: string;
  buyerName: string;
  buyerEmail: string;
}): Promise<CardPaymentResult> {
  if (!client) throw new Error("Mercado Pago não configurado (MP_ACCESS_TOKEN ausente)");

  const {
    negotiationId, amount, description, token,
    installments, paymentMethodId, buyerCpf, buyerName, buyerEmail,
  } = params;

  const notificationUrl = process.env["MP_NOTIFICATION_URL"];
  const paymentApi = new Payment(client);
  const cleanCpf = buyerCpf.replace(/\D/g, "");

  const result = await paymentApi.create({
    body: {
      transaction_amount: amount,
      token,
      description,
      installments: Math.min(Math.max(1, installments), 12),
      payment_method_id: paymentMethodId,
      payer: {
        email: buyerEmail,
        first_name: buyerName.split(" ")[0] ?? buyerName,
        last_name: buyerName.split(" ").slice(1).join(" ") || "MercadoGame",
        identification: { type: "CPF", number: cleanCpf },
      },
      external_reference: negotiationId,
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
    },
    requestOptions: { idempotencyKey: `card-neg-${negotiationId}` },
  });

  return {
    paymentId: String(result.id),
    status: String((result as unknown as Record<string, unknown>)["status"] ?? ""),
    statusDetail: String((result as unknown as Record<string, unknown>)["status_detail"] ?? ""),
  };
}

// ─── PIX para Premium (pagamento único de 30 dias) ───────────────────────────

export async function createPremiumPixPayment(params: {
  userId: string;
  userCpf: string;
  userName: string;
}): Promise<PixPaymentResult> {
  if (!client) throw new Error("Mercado Pago não configurado");

  const amount = Number(process.env["PREMIUM_PRICE_BRL"] ?? "19.90");
  const cleanCpf = params.userCpf.replace(/\D/g, "");
  const payerEmail = `user.${cleanCpf}@mercadogame.com`;
  const notificationUrl = process.env["MP_NOTIFICATION_URL"];
  const paymentApi = new Payment(client);

  const result = await paymentApi.create({
    body: {
      transaction_amount: amount,
      description: "MercadoGame Premium — 30 dias",
      payment_method_id: "pix",
      payer: {
        email: payerEmail,
        first_name: params.userName.split(" ")[0] ?? params.userName,
        last_name: params.userName.split(" ").slice(1).join(" ") || "MercadoGame",
        identification: { type: "CPF", number: cleanCpf },
      },
      // external_reference com prefixo "premium_pix:" para o webhook detectar
      external_reference: `premium_pix:${params.userId}`,
      date_of_expiration: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      ...(notificationUrl ? { notification_url: notificationUrl } : {}),
    },
    requestOptions: { idempotencyKey: `prem-pix-${params.userId}-${Date.now()}` },
  });

  const txData = (result as any).point_of_interaction?.transaction_data;
  return {
    paymentId: String(result.id),
    qrCodeBase64: txData?.qr_code_base64 ?? null,
    copyPaste: txData?.qr_code ?? "",
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  };
}

// ─── Assinatura Premium com cartão tokenizado (auto-renovação) ────────────────

export interface SubscriptionResult {
  preApprovalId: string;
  initPoint: string; // vazio quando criada com token (sem redirect)
}

export async function createPremiumSubscription(params: {
  userId: string;
  userEmail: string;
  userName: string;
  backUrlSuccess: string;
  backUrlFailure: string;
}): Promise<SubscriptionResult> {
  if (!client) throw new Error("Mercado Pago não configurado");

  const { userId, userEmail, backUrlSuccess } = params;
  const preApprovalApi = new PreApproval(client);

  const result = await preApprovalApi.create({
    body: {
      reason: "MercadoGame Premium — Assinatura Mensal",
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: Number(process.env["PREMIUM_PRICE_BRL"] ?? "19.90"),
        currency_id: "BRL",
      },
      back_url: backUrlSuccess,
      payer_email: userEmail,
      external_reference: userId,
    },
  });

  const r = result as unknown as Record<string, unknown>;
  return {
    preApprovalId: String(r["id"] ?? ""),
    initPoint: String(r["init_point"] ?? ""),
  };
}

// Versão transparente: cria PreApproval com card token sem redirect externo
export async function createPremiumSubscriptionWithCard(params: {
  userId: string;
  userEmail: string;
  cardToken: string;
}): Promise<{ preApprovalId: string }> {
  if (!client) throw new Error("Mercado Pago não configurado");

  const preApprovalApi = new PreApproval(client);
  const amount = Number(process.env["PREMIUM_PRICE_BRL"] ?? "19.90");

  const result = await preApprovalApi.create({
    body: {
      reason: "MercadoGame Premium — Assinatura Mensal",
      card_token_id: params.cardToken,
      payer_email: params.userEmail,
      auto_recurring: {
        frequency: 1,
        frequency_type: "months",
        transaction_amount: amount,
        currency_id: "BRL",
      },
      external_reference: params.userId,
    } as Record<string, unknown>,
  });

  const r = result as unknown as Record<string, unknown>;
  return { preApprovalId: String(r["id"] ?? "") };
}

export async function cancelPremiumSubscription(mpSubscriptionId: string): Promise<void> {
  if (!client) throw new Error("Mercado Pago não configurado");
  const preApprovalApi = new PreApproval(client);
  await preApprovalApi.update({
    id: mpSubscriptionId,
    body: { status: "cancelled" } as Record<string, unknown>,
  });
}

// ─── Buscar pagamento por ID ──────────────────────────────────────────────────

export async function getPaymentById(paymentId: string) {
  if (!client) throw new Error("Mercado Pago não configurado");
  const paymentApi = new Payment(client);
  return paymentApi.get({ id: paymentId });
}

// ─── Verificar assinatura do webhook ─────────────────────────────────────────
// Formato do header X-Signature: ts=<timestamp>,v1=<hash>

export function verifyWebhookSignature(params: {
  rawBody: string;
  xSignature: string | undefined;
  xRequestId: string | undefined;
  dataId: string;
}): boolean {
  const secret = process.env["MP_WEBHOOK_SECRET"];
  if (!secret) {
    logger.warn("[MercadoPago] MP_WEBHOOK_SECRET não configurado — webhook rejeitado");
    return false;
  }

  const { xSignature, xRequestId, dataId } = params;
  if (!xSignature) return false;

  const parts = Object.fromEntries(
    xSignature.split(",").map((p) => p.split("=")),
  ) as Record<string, string>;

  const ts = parts["ts"];
  const v1 = parts["v1"];
  if (!ts || !v1) return false;

  // Manifesto: id:[dataId];request-id:[xRequestId];ts:[ts];
  const manifest = `id:${dataId};${xRequestId ? `request-id:${xRequestId};` : ""}ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");

  return expected === v1;
}
