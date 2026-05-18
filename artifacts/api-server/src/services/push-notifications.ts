import { Expo, type ExpoPushMessage } from "expo-server-sdk";
import { logger } from "../lib/logger.js";

const expo = new Expo();

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export async function sendPushNotification(
  expoPushToken: string,
  payload: PushPayload,
): Promise<void> {
  if (!Expo.isExpoPushToken(expoPushToken)) {
    logger.warn({ expoPushToken }, "[Push] Token inválido");
    return;
  }

  const message: ExpoPushMessage = {
    to: expoPushToken,
    sound: "default",
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
  };

  try {
    const chunks = expo.chunkPushNotifications([message]);
    for (const chunk of chunks) {
      const receipts = await expo.sendPushNotificationsAsync(chunk);
      for (const receipt of receipts) {
        if (receipt.status === "error") {
          logger.error({ message: receipt.message, details: receipt.details }, "[Push] Erro de entrega");
        }
      }
    }
  } catch (err) {
    logger.error({ err }, "[Push] Falha ao enviar notificação");
  }
}

export async function sendPushNotifications(
  tokens: string[],
  payload: PushPayload,
): Promise<void> {
  const validTokens = tokens.filter(Expo.isExpoPushToken);

  if (validTokens.length === 0) return;

  const messages: ExpoPushMessage[] = validTokens.map((to) => ({
    to,
    sound: "default",
    title: payload.title,
    body: payload.body,
    data: payload.data ?? {},
  }));

  try {
    const chunks = expo.chunkPushNotifications(messages);
    for (const chunk of chunks) {
      await expo.sendPushNotificationsAsync(chunk);
    }
  } catch (err) {
    logger.error({ err }, "[Push] Falha ao enviar notificações em lote");
  }
}
