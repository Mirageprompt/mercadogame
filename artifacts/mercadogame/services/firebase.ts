import {
  initializeApp,
  getApps,
  type FirebaseApp,
} from "firebase/app";
import {
  getDatabase,
  ref,
  onValue,
  onChildAdded,
  push,
  set,
  remove,
  onDisconnect,
  serverTimestamp,
  query,
  limitToLast,
  type Database,
  type DataSnapshot,
} from "firebase/database";

let app: FirebaseApp | null = null;
let database: Database | null = null;

function getFirebaseConfig() {
  return {
    apiKey: process.env["EXPO_PUBLIC_FIREBASE_API_KEY"],
    authDomain: process.env["EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN"],
    databaseURL: process.env["EXPO_PUBLIC_FIREBASE_DATABASE_URL"],
    projectId: process.env["EXPO_PUBLIC_FIREBASE_PROJECT_ID"],
    storageBucket: process.env["EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET"],
    messagingSenderId: process.env["EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID"],
    appId: process.env["EXPO_PUBLIC_FIREBASE_APP_ID"],
  };
}

export function initFirebase(): FirebaseApp | null {
  if (app) return app;

  const config = getFirebaseConfig();
  if (!config.apiKey || !config.databaseURL) {
    console.warn("[Firebase] EXPO_PUBLIC_FIREBASE_* env vars not set — Firebase disabled.");
    return null;
  }

  if (getApps().length === 0) {
    app = initializeApp(config);
  } else {
    app = getApps()[0]!;
  }

  return app;
}

export function getFirebaseDB(): Database | null {
  if (database) return database;
  const firebaseApp = initFirebase();
  if (!firebaseApp) return null;
  database = getDatabase(firebaseApp);
  return database;
}

// ─── Presence ─────────────────────────────────────────────────────────────────

export function subscribeToUserPresence(
  userId: string,
  callback: (online: boolean, lastSeen: number | null) => void,
): () => void {
  const db = getFirebaseDB();
  if (!db) return () => {};

  const presenceRef = ref(db, `presence/${userId}`);
  const unsubscribe = onValue(presenceRef, (snapshot: DataSnapshot) => {
    const data = snapshot.val() as { online: boolean; lastSeen: number } | null;
    callback(data?.online ?? false, data?.lastSeen ?? null);
  });

  return unsubscribe;
}

export async function setMyPresence(userId: string, online: boolean): Promise<void> {
  const db = getFirebaseDB();
  if (!db) return;

  const presenceRef = ref(db, `presence/${userId}`);

  await set(presenceRef, {
    online,
    lastSeen: serverTimestamp(),
  });

  if (online) {
    onDisconnect(presenceRef).set({
      online: false,
      lastSeen: serverTimestamp(),
    });
  }
}

// ─── Chat Types ───────────────────────────────────────────────────────────────

export interface FirebaseChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  messageType: "text" | "image";
  imageUrl?: string | null;
  createdAt: number;
}

// ─── Chat Messages ────────────────────────────────────────────────────────────

/**
 * Subscribes to new messages in a negotiation chat (real-time).
 * Calls callback once for each existing message, then again for each new one.
 */
export function subscribeToChatMessages(
  negotiationId: string,
  callback: (message: FirebaseChatMessage) => void,
): () => void {
  const db = getFirebaseDB();
  if (!db) return () => {};

  const messagesRef = query(
    ref(db, `chats/${negotiationId}/messages`),
    limitToLast(100),
  );

  const unsubscribe = onChildAdded(messagesRef, (snapshot: DataSnapshot) => {
    const data = snapshot.val() as Omit<FirebaseChatMessage, "id"> | null;
    if (data) {
      callback({ ...data, id: snapshot.key ?? String(Date.now()) });
    }
  });

  return unsubscribe;
}

/**
 * Sends a message to the Firebase Realtime Database.
 */
export async function sendFirebaseMessage(
  negotiationId: string,
  message: Omit<FirebaseChatMessage, "id">,
): Promise<string | null> {
  const db = getFirebaseDB();
  if (!db) return null;

  const messagesRef = ref(db, `chats/${negotiationId}/messages`);
  const newRef = await push(messagesRef, {
    ...message,
    createdAt: serverTimestamp(),
  });

  return newRef.key;
}

// ─── Typing indicator ─────────────────────────────────────────────────────────

/**
 * Sets the current user's typing status for a negotiation chat.
 * Guarda timestamp para permitir auto-limpeza de ghost typing.
 * Registra onDisconnect para limpar automaticamente se o app fechar.
 */
export function setTypingStatus(
  negotiationId: string,
  userId: string,
  isTyping: boolean,
): void {
  const db = getFirebaseDB();
  if (!db) return;

  const typingRef = ref(db, `chats/${negotiationId}/typing/${userId}`);
  if (isTyping) {
    // Salva ts para que o listener possa ignorar entradas > 5s antigas (ghost typing)
    set(typingRef, { typing: true, ts: Date.now() });
    // Se o app fechar, Firebase remove automaticamente
    onDisconnect(typingRef).remove();
  } else {
    remove(typingRef);
  }
}

/**
 * Subscribes to typing status changes from the other participant.
 * Ignora entradas com timestamp > 5 segundos (ghost typing protection).
 */
export function subscribeToTypingStatus(
  negotiationId: string,
  myUserId: string,
  callback: (someoneTyping: boolean) => void,
): () => void {
  const db = getFirebaseDB();
  if (!db) return () => {};

  const typingRef = ref(db, `chats/${negotiationId}/typing`);
  const unsubscribe = onValue(typingRef, (snapshot: DataSnapshot) => {
    const data = snapshot.val() as Record<string, { typing: boolean; ts: number }> | null;
    if (!data) {
      callback(false);
      return;
    }
    const now = Date.now();
    const othersTyping = Object.entries(data).some(
      ([uid, val]) =>
        uid !== myUserId &&
        val?.typing === true &&
        now - (val?.ts ?? 0) < 5000, // ignora se ts > 5s (ghost)
    );
    callback(othersTyping);
  });

  return unsubscribe;
}

// ─── Unread count ─────────────────────────────────────────────────────────────

/**
 * Subscribes to unread message count for a user across all their chats.
 * Uses a simple counter node: unread/{userId}/{negotiationId}
 */
export function subscribeToUnreadCount(
  userId: string,
  callback: (totalUnread: number) => void,
): () => void {
  const db = getFirebaseDB();
  if (!db) return () => {};

  const unreadRef = ref(db, `unread/${userId}`);
  const unsubscribe = onValue(unreadRef, (snapshot: DataSnapshot) => {
    const data = snapshot.val() as Record<string, number> | null;
    if (!data) {
      callback(0);
      return;
    }
    const total = Object.values(data).reduce((acc, n) => acc + (n || 0), 0);
    callback(total);
  });

  return unsubscribe;
}

/**
 * Increments unread count for a user in a specific negotiation.
 */
export async function incrementUnread(
  recipientUserId: string,
  negotiationId: string,
): Promise<void> {
  const db = getFirebaseDB();
  if (!db) return;
  // We use a simple approach: read current, increment by 1
  const unreadRef = ref(db, `unread/${recipientUserId}/${negotiationId}`);
  onValue(
    unreadRef,
    (snapshot) => {
      const current = (snapshot.val() as number) ?? 0;
      set(unreadRef, current + 1);
    },
    { onlyOnce: true },
  );
}

/**
 * Clears unread count for a user in a specific negotiation (when they open the chat).
 */
export async function clearUnread(
  userId: string,
  negotiationId: string,
): Promise<void> {
  const db = getFirebaseDB();
  if (!db) return;
  const unreadRef = ref(db, `unread/${userId}/${negotiationId}`);
  await remove(unreadRef);
}
