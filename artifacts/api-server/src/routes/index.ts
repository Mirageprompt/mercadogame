import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import usersRouter from "./users.js";
import listingsRouter from "./listings.js";
import negotiationsRouter from "./negotiations.js";
import chatRouter from "./chat.js";
import reviewsRouter from "./reviews.js";
import notificationsRouter from "./notifications.js";
import gamificationRouter from "./gamification.js";
import subscriptionsRouter from "./subscriptions.js";
import adminRouter from "./admin.js";
import gamesRouter from "./games.js";
import consignmentRouter from "./consignment.js";
import featuredRouter from "./featured.js";
import paymentsRouter from "./payments.js";
import webhooksRouter from "./webhooks.js";
import { authLimiter, createLimiter } from "../middlewares/rate-limit.js";

const router: IRouter = Router();

// Rotas publicas
router.use(healthRouter);
router.use("/games", gamesRouter);

// Autenticacao — limite mais restrito contra brute force
router.use("/auth", authLimiter, authRouter);

// Webhooks — sem rate limit global (recebe eventos de terceiros)
router.use("/webhooks", webhooksRouter);

// Rotas autenticadas — rate limit global herdado do app.ts
router.use("/users", usersRouter);
router.use("/negotiations", negotiationsRouter);
router.use("/chat", chatRouter);
router.use("/reviews", reviewsRouter);
router.use("/notifications", notificationsRouter);
router.use("/gamification", gamificationRouter);
router.use("/subscriptions", subscriptionsRouter);
router.use("/consignments", consignmentRouter);
router.use("/featured", featuredRouter);
router.use("/payments", paymentsRouter);

// Criacao de anuncios — limite adicional para evitar spam
router.use("/listings", createLimiter, listingsRouter);

// Admin — autenticacao verificada na propria rota
router.use("/admin", adminRouter);

export default router;
