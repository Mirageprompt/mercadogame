import { db } from "./index";
import { gamesTable, citiesTable, missionsTable } from "./schema";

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

  // Seed missoes semanais
  const MISSIONS = [
    {
      type: "complete_negotiation",
      title: "Negociador",
      description: "Conclua 3 negociações nesta semana",
      xpReward: 150,
      requirementCount: 3,
    },
    {
      type: "give_review",
      title: "Avaliador",
      description: "Avalie 2 usuários após negociações",
      xpReward: 80,
      requirementCount: 2,
    },
    {
      type: "create_listing",
      title: "Vendedor Ativo",
      description: "Publique 2 anúncios nesta semana",
      xpReward: 100,
      requirementCount: 2,
    },
    {
      type: "send_message",
      title: "Comunicativo",
      description: "Envie 10 mensagens em negociações",
      xpReward: 60,
      requirementCount: 10,
    },
    {
      type: "daily_login",
      title: "Presença Diária",
      description: "Faça login por 5 dias nesta semana",
      xpReward: 120,
      requirementCount: 5,
    },
    {
      type: "view_listing",
      title: "Explorador",
      description: "Visualize 20 anúncios diferentes",
      xpReward: 40,
      requirementCount: 20,
    },
  ];

  for (const mission of MISSIONS) {
    await db
      .insert(missionsTable)
      .values(mission)
      .onConflictDoUpdate({
        target: missionsTable.type,
        set: {
          title: mission.title,
          description: mission.description,
          xpReward: mission.xpReward,
          requirementCount: mission.requirementCount,
        },
      });
    console.log(`  🎯 Mission: ${mission.title}`);
  }

  console.log("🎉 Seed complete!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
