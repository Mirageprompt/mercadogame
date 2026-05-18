import type { Request, Response, NextFunction } from "express";
import { logger } from "../lib/logger.js";

const isProd = process.env.NODE_ENV === "production";

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Registra o erro internamente com contexto completo
  logger.error(
    {
      err,
      method: req.method,
      url: req.url?.split("?")[0],
      ip: req.ip,
    },
    "Erro nao tratado",
  );

  // Em producao: nao expoe stack trace nem mensagem interna
  if (isProd) {
    res.status(500).json({
      error: "InternalError",
      message: "Ocorreu um erro interno. Tente novamente.",
    });
    return;
  }

  // Em desenvolvimento: mostra detalhes para facilitar debug
  res.status(500).json({
    error: "InternalError",
    message: err.message,
    stack: err.stack,
  });
}

// Handler para rotas inexistentes
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: "NotFound",
    message: `Rota ${req.method} ${req.path} nao encontrada`,
  });
}
