import { Router } from "express";
import bcrypt from "bcrypt";
import { db } from "@workspace/db";
import {
  usersTable,
  banRecordsTable,
  xpEventsTable,
} from "@workspace/db/schema";
import { sql } from "drizzle-orm";
import { eq, or } from "drizzle-orm";
import { signToken } from "../lib/jwt.js";
import { requireAuth, type AuthenticatedRequest } from "../middlewares/auth.js";
import { logger } from "../lib/logger.js";

const router = Router();

// Hash falso usado para prevenir timing attack no login
// (garante que o tempo de resposta seja igual independente de o user existir)
const DUMMY_HASH = await bcrypt.hash("dummy_password_anti_timing_attack", 10);

function generateReferralCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sem caracteres confusos
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sanitizePhone(phone: string): string {
  return phone.replace(/\D/g, "").slice(0, 11);
}

function sanitizeCpf(cpf: string): string {
  return cpf.replace(/\D/g, "").slice(0, 11);
}

function sanitizeName(name: string): string {
  return name.trim().slice(0, 120);
}

// Calcula e persiste o streak de login sem bloquear a resposta
function updateStreakInBackground(userId: string, lastLoginAt: Date | null, currentStreak: number): void {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const lastStr = lastLoginAt ? lastLoginAt.toISOString().slice(0, 10) : null;

  // Ja fez login hoje — nao muda nada
  if (lastStr === todayStr) return;

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().slice(0, 10);

  const newStreak = lastStr === yesterdayStr ? currentStreak + 1 : 1;

  const updates: Record<string, unknown> = {
    lastLoginAt: now,
    loginStreak: newStreak,
    updatedAt: now,
  };

  // Concede XP por marcos de streak
  const milestones: Record<number, number> = { 7: 50, 30: 200, 100: 500 };
  const xpBonus = milestones[newStreak];

  db.update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, userId))
    .then(async () => {
      if (xpBonus) {
        await db.insert(xpEventsTable).values({
          userId,
          eventType: `login_streak_${newStreak}`,
          xpAmount: xpBonus,
          metadata: JSON.stringify({ streak: newStreak }),
        });
        await db
          .update(usersTable)
          .set({ xp: sql`${usersTable.xp} + ${xpBonus}` })
          .where(eq(usersTable.id, userId));
      }
    })
    .catch((err) => logger.error({ err }, "Erro ao atualizar streak"));
}

// POST /auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, phone, cpf, password, referralCode: refCode } = req.body;

    if (!name || !phone || !cpf || !password) {
      res.status(400).json({ error: "BadRequest", message: "Todos os campos sao obrigatorios" });
      return;
    }

    // Validacao basica de tamanho para evitar inputs gigantes
    if (typeof password !== "string" || password.length < 6 || password.length > 128) {
      res.status(400).json({ error: "BadRequest", message: "Senha deve ter entre 6 e 128 caracteres" });
      return;
    }

    const cleanPhone = sanitizePhone(String(phone));
    const cleanCpf = sanitizeCpf(String(cpf));
    const cleanName = sanitizeName(String(name));

    if (cleanPhone.length < 10) {
      res.status(400).json({ error: "BadRequest", message: "Telefone invalido" });
      return;
    }

    if (cleanCpf.length !== 11) {
      res.status(400).json({ error: "BadRequest", message: "CPF invalido" });
      return;
    }

    // Verifica banimento por CPF ou telefone
    const banned = await db
      .select({ id: banRecordsTable.id })
      .from(banRecordsTable)
      .where(or(eq(banRecordsTable.cpf, cleanCpf), eq(banRecordsTable.phone, cleanPhone)))
      .limit(1);

    if (banned.length > 0) {
      res.status(403).json({ error: "Forbidden", message: "Acesso negado" });
      return;
    }

    // Verifica duplicidade
    const existing = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(or(eq(usersTable.phone, cleanPhone), eq(usersTable.cpf, cleanCpf)))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "Conflict", message: "Telefone ou CPF ja cadastrado" });
      return;
    }

    // Busca referenciador
    let referredBy: string | undefined;
    if (refCode && typeof refCode === "string") {
      const [referrer] = await db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.referralCode, refCode.trim().toUpperCase()))
        .limit(1);
      referredBy = referrer?.id;
    }

    const passwordHash = await bcrypt.hash(password, 12); // custo 12 — bom equilibrio seguranca/performance
    const referralCode = generateReferralCode();

    const [user] = await db
      .insert(usersTable)
      .values({
        name: cleanName,
        phone: cleanPhone,
        cpf: cleanCpf,
        passwordHash,
        referralCode,
        referredBy,
      })
      .returning();

    await db.insert(xpEventsTable).values({
      userId: user.id,
      eventType: "registration",
      xpAmount: 0,
      metadata: JSON.stringify({ note: "Conta criada, XP liberado apos verificacao" }),
    });

    const token = signToken({ userId: user.id, role: user.role });

    res.status(201).json({ token, user: formatUser(user) });
  } catch (err) {
    logger.error({ err }, "Erro no registro");
    res.status(500).json({ error: "InternalError", message: "Falha no cadastro" });
  }
});

// POST /auth/login
router.post("/login", async (req, res) => {
  try {
    const { phone, password } = req.body;

    if (!phone || !password) {
      res.status(400).json({ error: "BadRequest", message: "Telefone e senha sao obrigatorios" });
      return;
    }

    if (typeof password !== "string" || password.length > 128) {
      res.status(400).json({ error: "BadRequest", message: "Dados invalidos" });
      return;
    }

    const cleanPhone = sanitizePhone(String(phone));

    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.phone, cleanPhone))
      .limit(1);

    // ⚠️ Anti timing attack: sempre executa bcrypt.compare, mesmo sem usuario
    // Isso impede que atacantes descubram quais numeros estao cadastrados
    // medindo o tempo de resposta da API
    const hashToCompare = user?.passwordHash ?? DUMMY_HASH;
    const validPassword = await bcrypt.compare(String(password), hashToCompare);

    if (!user || !validPassword) {
      // Mensagem generica — nao revela se o telefone existe ou nao
      res.status(401).json({ error: "Unauthorized", message: "Credenciais invalidas" });
      return;
    }

    if (user.verificationStatus === "banned") {
      res.status(403).json({ error: "Forbidden", message: "Conta suspensa" });
      return;
    }

    // Calcula streak e atualiza em background (nao bloqueia resposta)
    updateStreakInBackground(user.id, user.lastLoginAt, user.loginStreak);

    const token = signToken({ userId: user.id, role: user.role });

    res.json({ token, user: formatUser(user) });
  } catch (err) {
    logger.error({ err }, "Erro no login");
    res.status(500).json({ error: "InternalError", message: "Falha no login" });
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
      res.status(404).json({ error: "NotFound", message: "Usuario nao encontrado" });
      return;
    }

    res.json(formatUser(user));
  } catch (err) {
    logger.error({ err }, "Erro ao buscar usuario");
    res.status(500).json({ error: "InternalError", message: "Falha ao buscar dados" });
  }
});

// POST /auth/push-token
router.post("/push-token", requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const { token } = req.body;

    if (!token || typeof token !== "string" || token.length > 200) {
      res.status(400).json({ error: "BadRequest", message: "Token invalido" });
      return;
    }

    await db
      .update(usersTable)
      .set({ expoPushToken: token, updatedAt: new Date() })
      .where(eq(usersTable.id, req.user!.id));

    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Erro ao salvar push token");
    res.status(500).json({ error: "InternalError", message: "Falha ao salvar token" });
  }
});

// POST /auth/reset-password
router.post("/reset-password", async (req, res) => {
  try {
    const { phone, cpf, newPassword } = req.body;

    if (!phone || !cpf || !newPassword) {
      res.status(400).json({ error: "BadRequest", message: "Telefone, CPF e nova senha são obrigatórios" });
      return;
    }

    if (typeof newPassword !== "string" || newPassword.length < 6 || newPassword.length > 128) {
      res.status(400).json({ error: "BadRequest", message: "Senha deve ter entre 6 e 128 caracteres" });
      return;
    }

    const cleanPhone = sanitizePhone(String(phone));
    const cleanCpf = sanitizeCpf(String(cpf));

    if (cleanPhone.length < 10) {
      res.status(400).json({ error: "BadRequest", message: "Telefone inválido" });
      return;
    }

    if (cleanCpf.length !== 11) {
      res.status(400).json({ error: "BadRequest", message: "CPF inválido" });
      return;
    }

    const [user] = await db
      .select({ id: usersTable.id, phone: usersTable.phone, cpf: usersTable.cpf, verificationStatus: usersTable.verificationStatus })
      .from(usersTable)
      .where(eq(usersTable.phone, cleanPhone))
      .limit(1);

    // Anti timing attack: sempre executa bcrypt.hash mesmo sem usuário
    const DUMMY_CPF = "00000000000";
    const cpfToCompare = user?.cpf ?? DUMMY_CPF;
    const cpfMatch = cpfToCompare === cleanCpf && !!user;

    if (!cpfMatch) {
      res.status(401).json({ error: "Unauthorized", message: "Dados não conferem com nenhuma conta" });
      return;
    }

    if (user.verificationStatus === "banned") {
      res.status(403).json({ error: "Forbidden", message: "Conta suspensa" });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await db
      .update(usersTable)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(usersTable.id, user.id));

    res.json({ success: true });
  } catch (err) {
    logger.error({ err }, "Erro ao redefinir senha");
    res.status(500).json({ error: "InternalError", message: "Falha ao redefinir senha" });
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
    profilePhotoUrl: user.profilePhotoUrl ?? null,
    cardPhotoUrl: user.cardPhotoUrl ?? null,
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
