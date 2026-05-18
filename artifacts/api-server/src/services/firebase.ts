import admin from "firebase-admin";
import fs from "fs";
import path from "path";

let firebaseApp: admin.app.App | null = null;

function loadServiceAccountJson(): string | null {
  // Option 1: inline JSON string (Replit / production)
  const inline = process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
  if (inline) return inline;

  // Option 2: path to file (local development)
  const filePath = process.env["FIREBASE_SERVICE_ACCOUNT_PATH"];
  if (filePath) {
    try {
      const resolved = path.resolve(filePath);
      return fs.readFileSync(resolved, "utf8");
    } catch (err) {
      console.warn("[Firebase] Could not read service account file:", err);
    }
  }

  return null;
}

export function getFirebaseApp(): admin.app.App | null {
  if (firebaseApp) return firebaseApp;

  const serviceAccountJson = loadServiceAccountJson();

  if (!serviceAccountJson) {
    console.warn(
      "[Firebase] No service account configured — Firebase Admin SDK disabled.",
    );
    return null;
  }

  try {
    const serviceAccount = JSON.parse(serviceAccountJson) as admin.ServiceAccount;
    firebaseApp = admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
      databaseURL: process.env["FIREBASE_DATABASE_URL"],
    });
    console.log("[Firebase] Admin SDK initialized.");
    return firebaseApp;
  } catch (err) {
    console.error("[Firebase] Failed to initialize Admin SDK:", err);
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
      console.error("[Firebase] Failed to update presence:", err);
    });
}
