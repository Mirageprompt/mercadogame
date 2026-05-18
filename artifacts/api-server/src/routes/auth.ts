import { Router } from "express";
import bcrypt from "bcrypt";
import { db } from "@workspace/db";
import {
  usersTable,
  banRecordsTable,
  xpEventsTable,
} from "@workspace/db/schema";
import { eq, or } from "drizzle-orm";
import { signToken } from "../lib/jwt.js";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";

const router = Router();

function generateReferralCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// POST /auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, phone, cpf, password, referralCode: refCode } = req.body;

    if (!name || !phone || !cpf || !password) {
      res.status(400).json({ error: "BadRequest", message: "All fields are required" });
      return;
    }

    // Check if banned
    const banned = await db
      .select()
      .from(banRecordsTable)
      .where(or(eq(banRecordsTable.cpf, cpf), eq(banRecordsTable.phone, phone)))
      .limit(1);

    if (banned.length > 0) {
      res.status(403).json({ error: "Forbidden", message: "This CPF or phone is permanently banned" });
      return;
    }

    // Check uniqueness
    const existing = await db
      .select()
      .from(usersTable)
      .where(or(eq(usersTable.phone, phone), eq(usersTable.cpf, cpf)))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "Conflict", message: "Phone or CPF already registered" });
      return;
    }

    // Find referrer
    let referredBy: string | undefined;
    if (refCode) {
      const [referrer] = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.referralCode, refCode))
        .limit(1);
      referredBy = referrer?.id;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const referralCode = generateReferralCode();

    const [user] = await db
      .insert(usersTable)
      .values({
        name,
        phone,
        cpf,
        passwordHash,
        referralCode,
        referredBy,
      })
      .returning();

    // Grant registration XP
    await db.insert(xpEventsTable).values({
      userId: user.id,
      eventType: "registration",
      xpAmount: 0,
      metadata: JSON.stringify({ note: "Account created, XP granted after verification" }),
    });

    const token = signToken({ userId: user.id, role: user.role });

    res.status(201).json({
      token,
      user: formatUser(user),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Registration failed" });
  }
});

// POST /auth/login
router.post("/login", async (req, res) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      res.status(400).json({ error: "BadRequest", message: "Phone and password are required" });
      return;
    }

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.phone, phone))
      .limit(1);

    if (!user) {
      res.status(401).json({ error: "Unauthorized", message: "Invalid credentials" });
      return;
    }

    if (user.verificationStatus === "banned") {
      res.status(403).json({ error: "Forbidden", message: "Account is permanently banned" });
      return;
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      res.status(401).json({ error: "Unauthorized", message: "Invalid credentials" });
      return;
    }

    // Update last login
    await db
      .update(usersTable)
      .set({ lastLoginAt: new Date(), updatedAt: new Date() })
      .where(eq(usersTable.id, user.id));

    const token = signToken({ userId: user.id, role: user.role });

    res.json({ token, user: formatUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Login failed" });
  }
});

// GET /auth/me
router.get("/me", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, req.user!.id))
      .limit(1);

    if (!user) {
      res.status(404).json({ error: "NotFound", message: "User not found" });
      return;
    }

    res.json(formatUser(user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "InternalError", message: "Failed to get user" });
  }
});

// POST /auth/push-token
router.post("/push-token", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { token } = req.body;
    await db
      .update(usersTable)
      .set({ expoPushToken: token, updatedAt: new Date() })
      .where(eq(usersTable.id, req.user!.id));

    res.json({ success: true, message: "Push token updated" });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to update push token" });
  }
});

function formatUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    cpf: user.cpf,
    role: user.role,
    verificationStatus: user.verificationStatus,
    profilePhotoUrl: user.profilePhotoUrl,
    cardPhotoUrl: user.cardPhotoUrl,
    premiumUntil: user.premiumUntil?.toISOString() ?? null,
    xp: user.xp,
    sellerBadge: user.sellerBadge,
    buyerBadge: user.buyerBadge,
    loginStreak: user.loginStreak,
    referralCode: user.referralCode,
    sellerNegotiationsCount: user.sellerNegotiationsCount,
    buyerNegotiationsCount: user.buyerNegotiationsCount,
    isExpressVerification: user.isExpressVerification,
    createdAt: user.createdAt.toISOString(),
  };
}

export { formatUser };
export default router;
