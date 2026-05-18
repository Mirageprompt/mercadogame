import admin from "firebase-admin";
import fs from "fs";
import path from "path";
import { logger } from "../lib/logger.js";

let firebaseApp: admin.app.App | null = null;

function loadServiceAccountJson(): string | null {
  const inline = process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
  if (inline) return inline;

  const filePath = process.env["FIREBASE_SERVICE_ACCOUNT_PATH"];
  if (filePath) {
    try {
      const resolved = path.resolve(filePath);
      return fs.readFileSync(resolved, "utf8");
    } catch (err) {
      logger.warn({ err }, "[Firebase] Não foi possível ler o arquivo de service account");
    }
  }

  return null;
}

export function getFirebaseApp(): admin.app.App | null {
  if (firebaseApp) return firebaseApp;

  const serviceAccountJson = loadServiceAccountJson();

  if (!serviceAccountJson) {
    logger.warn("[Firebase] Nenhum service account configurado — Firebase Admin SDK desabilitado.");
    return null;
  }

  try {
    const serviceAccount = JSON.parse(serviceAccountJson) as admin.ServiceAccount;
    firebaseApp = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: process.env["FIREBASE_DATABASE_URL"],
    });
    logger.info("[Firebase] Admin SDK inicializado.");
    return firebaseApp;
  } catch (err) {
    logger.error({ err }, "[Firebase] Falha ao inicializar Admin SDK");
    return null;
  }
}

export function getFirebaseDatabase(): admin.database.Database | null {
  const app = getFirebaseApp();
  if (!app) return null;
  return admin.database(app);
}

export function setUserOnlinePresence(userId: string, online: boolean): void {
  const db = getFirebaseDatabase();
  if (!db) return;

  const ref = db.ref(`presence/${userId}`);
  ref
    .set({
      online,
      lastSeen: admin.database.ServerValue.TIMESTAMP,
    })
    .catch((err: unknown) => {
      logger.error({ err }, "[Firebase] Falha ao atualizar presença");
    });
}
