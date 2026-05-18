/**
 * Webhooks externos
 * POST /api/webhooks/mercadopago — recebe notificações de pagamento do Mercado Pago
 */
import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { negotiationsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { getPaymentById, verifyWebhookSignature } from "../services/mercadopago.js";

const router = Router();

// POST /webhooks/mercadopago
router.post("/mercadopago", async (req: Request, res: Response) => {
  // Responde 200 imediatamente para o MP não reenviar
  res.status(200).json({ received: true });

  try {
    const body = req.body as {
      action?: string;
      type?: string;
      data?: { id?: string | number };
    };

    // Só processa eventos de pagamento
    if (body.type !== "payment" && !body.action?.startsWith("payment.")) {
      return;
    }

    const dataId = String(body.data?.id ?? "");
    if (!dataId) return;

    // Verifica assinatura (ignora em dev se MP_WEBHOOK_SECRET não estiver configurado)
    const signatureValid = verifyWebhookSignature({
      rawBody: JSON.stringify(req.body),
      xSignature: req.headers["x-signature"] as string | undefined,
      xRequestId: req.headers["x-request-id"] as string | undefined,
      dataId,
    });

    if (!signatureValid) {
      console.warn("[webhook/mp] Assinatura inválida para payment", dataId);
      return;
    }

    // Busca os detalhes do pagamento no MP
    const payment = await getPaymentById(dataId);
    const status = (payment as any).status as string;
    const externalRef = (payment as any).external_reference as string | undefined;

    if (!externalRef) {
      console.warn("[webhook/mp] Pagamento sem external_reference:", dataId);
      return;
    }

    // Pagamento aprovado → confirma o PIX na negociação
    if (status === "approved") {
      const [negotiation] = await db
        .select()
        .from(negotiationsTable)
        .where(eq(negotiationsTable.id, externalRef))
        .limit(1);

      if (!negotiation) {
        console.warn("[webhook/mp] Negociação não encontrada:", externalRef);
        return;
      }

      // Só atualiza se ainda estiver aguardando pagamento
      if (negotiation.status === "pix_pending") {
        await db
          .update(negotiationsTable)
          .set({
            status: "pix_confirmed",
            paidAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(negotiationsTable.id, negotiation.id));

        console.info(
          `[webhook/mp] Pagamento ${dataId} confirmado → negociação ${negotiation.id} → pix_confirmed`,
        );
      }
    }

    // Pagamento cancelado/expirado → cancela a negociação se ainda estiver pendente
    if (status === "cancelled" || status === "rejected" || status === "expired") {
      const [negotiation] = await db
        .select()
        .from(negotiationsTable)
        .where(eq(negotiationsTable.id, externalRef))
        .limit(1);

      if (negotiation && negotiation.status === "pix_pending") {
        await db
          .update(negotiationsTable)
          .set({
            status: "cancelled",
            cancelledAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(negotiationsTable.id, negotiation.id));

        console.info(
          `[webhook/mp] Pagamento ${dataId} ${status} → negociação ${negotiation.id} → cancelled`,
        );
      }
    }
  } catch (err: any) {
    console.error("[webhook/mp] Erro ao processar webhook:", err?.message ?? err);
  }
});

export default router;
