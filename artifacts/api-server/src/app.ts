import express, { type Express } from "express";
import helmet from "helmet";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes/index.js";
import { logger } from "./lib/logger.js";
import { globalLimiter } from "./middlewares/rate-limit.js";
import { errorHandler, notFoundHandler } from "./middlewares/error-handler.js";

const app: Express = express();
const isProd = process.env.NODE_ENV === "production";

// ── 1. Remove header que identifica o servidor ─────────────────────
app.disable("x-powered-by");

// ── 2. Helmet — cabecalhos de seguranca HTTP ───────────────────────
app.use(
  helmet({
    // Impede o browser de inferir o Content-Type
    noSniff: true,
    // Impede clickjacking
    frameguard: { action: "deny" },
    // HSTS — forca HTTPS por 1 ano em producao
    hsts: isProd
      ? { maxAge: 31536000, includeSubDomains: true, preload: true }
      : false,
    // Politica de referencia restrita
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    // Bloqueia acesso a recursos de outras origens (ajustado para permitir CDNs)
    crossOriginResourcePolicy: { policy: "cross-origin" },
    contentSecurityPolicy: false, // API REST nao precisa de CSP
  }),
);

// ── 3. CORS — aceita apenas origens autorizadas ────────────────────
const allowedOrigins = [
  "https://mercadogame.com.br",
  "https://www.mercadogame.com.br",
  "https://mercadogame-landing.vercel.app",
  // Desenvolvimento local
  ...(isProd ? [] : ["http://localhost:8081", "http://localhost:3000", "http://localhost:19006"]),
];

app.use(
  cors({
    origin: (origin, callback) => {
      // Permite requisicoes sem origin (Expo mobile, Postman em dev)
      if (!origin) {
        return callback(null, !isProd);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(new Error(`Origem nao permitida: ${origin}`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400, // Cache preflight por 24h
  }),
);

// ── 4. Rate limiting global ────────────────────────────────────────
app.use(globalLimiter);

// ── 5. Limitar tamanho do body — previne ataques de payload grande ─
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// ── 6. Logger de requisicoes (sem dados sensiveis) ─────────────────
app.use(
  pinoHttp({
    logger,
    // Nao logar rotas de health check para nao poluir logs
    autoLogging: {
      ignore: (req) => req.url === "/api/health",
    },
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          // Remove query string dos logs para nao vazar dados sensiveis
          url: req.url?.split("?")[0],
          // Nao logar IP diretamente em producao
          ip: isProd ? undefined : req.socket?.remoteAddress,
        };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);

// ── 7. Rotas ──────────────────────────────────────────────────────
app.use("/api", router);

// ── 8. 404 para rotas inexistentes ────────────────────────────────
app.use(notFoundHandler);

// ── 9. Error handler global (sem vazar stack em producao) ─────────
app.use(errorHandler);

export default app;
