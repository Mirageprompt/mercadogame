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
import webhooksRouter from "./webhooks.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/listings", listingsRouter);
router.use("/negotiations", negotiationsRouter);
router.use("/chat", chatRouter);
router.use("/reviews", reviewsRouter);
router.use("/notifications", notificationsRouter);
router.use("/gamification", gamificationRouter);
router.use("/subscriptions", subscriptionsRouter);
router.use("/admin", adminRouter);
router.use("/games", gamesRouter);
router.use("/consignments", consignmentRouter);
router.use("/featured", featuredRouter);
router.use("/webhooks", webhooksRouter);

export default router;
