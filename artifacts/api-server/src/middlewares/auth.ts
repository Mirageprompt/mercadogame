import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../lib/jwt.js";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    role: string;
    verificationStatus: string;
  };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({ error: "Unauthorized", message: "No token provided" });
      return;
    }

    const token = authHeader.slice(7);
    const payload = verifyToken(token);

    const [user] = await db
      .select({
        id: usersTable.id,
        role: usersTable.role,
        verificationStatus: usersTable.verificationStatus,
      })
      .from(usersTable)
      .where(eq(usersTable.id, payload.userId))
      .limit(1);

    if (!user) {
      res.status(401).json({ error: "Unauthorized", message: "User not found" });
      return;
    }

    if (user.verificationStatus === "banned") {
      res.status(403).json({ error: "Forbidden", message: "Account is banned" });
      return;
    }

    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized", message: "Invalid token" });
  }
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireAuth(req, res, async () => {
    if (req.user?.role !== "admin") {
      res.status(403).json({ error: "Forbidden", message: "Admin access required" });
      return;
    }
    next();
  });
}

export async function requireVerified(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await requireAuth(req, res, async () => {
    if (req.user?.verificationStatus !== "approved" && req.user?.role !== "admin") {
      res.status(403).json({
        error: "Forbidden",
        message: "Account verification required",
      });
      return;
    }
    next();
  });
}
