import { rateLimit } from "express-rate-limit";
import type { Request, Response } from "express";

function rateLimitResponse(_req: Request, res: Response) {
  res.status(429).json({
    error: "TooManyRequests",
    message: "Muitas requisições. Tente novamente em instantes.",
  });
}

/**
 * Limite geral — 120 req por IP a cada 15 minutos
 * Cobre todas as rotas da API
 */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: rateLimitResponse,
  skip: (req) => req.method === "OPTIONS",
});

/**
 * Limite para autenticacao — 10 tentativas por IP a cada 15 minutos
 * Login, registro, troca de senha
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: "TooManyRequests",
      message: "Muitas tentativas de acesso. Aguarde 15 minutos.",
    });
  },
});

/**
 * Limite para upload de imagens — 20 uploads por IP a cada hora
 */
export const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      error: "TooManyRequests",
      message: "Limite de uploads atingido. Tente novamente em 1 hora.",
    });
  },
});

/**
 * Limite para criacao de anuncios — 30 por IP por hora
 */
export const createLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: rateLimitResponse,
});
