import { Router } from "express";
import { db } from "@workspace/db";
import { gamesTable, citiesTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const router = Router();

// GET /games
router.get("/", async (_req, res) => {
  try {
    const games = await db.select().from(gamesTable);
    res.json({ games });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to get games" });
  }
});

// GET /games/:id/cities
router.get("/:id/cities", async (req, res) => {
  try {
    const cities = await db
      .select()
      .from(citiesTable)
      .where(eq(citiesTable.gameId, Number(req.params.id)));
    res.json({ cities });
  } catch {
    res.status(500).json({ error: "InternalError", message: "Failed to get cities" });
  }
});

export default router;
