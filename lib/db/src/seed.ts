import { db } from "./index";
import { gamesTable, citiesTable } from "./schema";

const SEED_DATA = [
  {
    game: { name: "GTA FiveM", slug: "gta-fivem" },
    cities: ["Los Santos", "Sandy Shores", "Paleto Bay", "Chumash", "Rockford Hills"],
  },
  {
    game: { name: "RedM", slug: "redm" },
    cities: ["Valentine", "Blackwater", "Rhodes", "Annesburg", "Saint Denis"],
  },
  {
    game: { name: "Rust", slug: "rust" },
    cities: ["Servidor Principal", "Servidor Secundário"],
  },
  {
    game: { name: "Minecraft", slug: "minecraft" },
    cities: ["Survival", "Creative", "Roleplay"],
  },
];

async function seed() {
  console.log("🌱 Seeding database...");

  for (const { game, cities } of SEED_DATA) {
    // Upsert game
    const [inserted] = await db
      .insert(gamesTable)
      .values(game)
      .onConflictDoUpdate({ target: gamesTable.slug, set: { name: game.name } })
      .returning();

    console.log(`✅ Game: ${game.name} (id: ${inserted!.id})`);

    // Insert cities
    for (const cityName of cities) {
      await db
        .insert(citiesTable)
        .values({ gameId: inserted!.id, name: cityName })
        .onConflictDoNothing();
      console.log(`  📍 City: ${cityName}`);
    }
  }

  console.log("🎉 Seed complete!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
