/**
 * seed-presentation.ts
 * Limpa TUDO e popula o banco para apresentação.
 *
 * Execute: pnpm seed:presentation
 *
 * Cria:
 *  - Lucas Mota (vendedor) + Fernanda Dias (compradora)
 *  - 4 anúncios ativos da Fernanda (2 em destaque)
 *  - 4 anúncios ativos do Lucas
 *  - 3 negociações Fernanda → Lucas:
 *      #1  Em negociação   (pending_acceptance + contra-proposta do Lucas)
 *      #2  Aguardando pagamento  (pix_pending)
 *      #3  Aguardando prova      (pix_confirmed)
 */

import { db } from "./index";
import {
  usersTable,
  listingsTable,
  listingPhotosTable,
  negotiationsTable,
  chatMessagesTable,
  reviewsTable,
  disputesTable,
  escrowTransactionsTable,
  featuredListingsTable,
  gamesTable,
  citiesTable,
} from "./schema";
import { eq, sql } from "drizzle-orm";
import bcrypt from "bcrypt";

const SALT    = 10;
const SENHA   = "Demo@123";

// ─── Imagens estilo jogo (carros exóticos com iluminação dramática) ───────────
const IMGS = {
  // Fernanda
  mclaren: [
    "https://images.unsplash.com/photo-1621135802920-133df287f89c?w=900&q=80",
    "https://images.unsplash.com/photo-1580274455191-1c62238fa1c2?w=900&q=80",
  ],
  lambo: [
    "https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=900&q=80",
    "https://images.unsplash.com/photo-1517524206127-48bbd363f3d7?w=900&q=80",
  ],
  mansao: [
    "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?w=900&q=80",
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=900&q=80",
  ],
  kk: [
    "https://images.unsplash.com/photo-1621761191319-c6fb62004040?w=900&q=80",
  ],
  // Lucas
  ferrari: [
    "https://images.unsplash.com/photo-1592198084033-aade902d1aae?w=900&q=80",
    "https://images.unsplash.com/photo-1583121274602-3e2820c69888?w=900&q=80",
  ],
  bugatti: [
    "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?w=900&q=80",
    "https://images.unsplash.com/photo-1606220838315-056192d5e927?w=900&q=80",
  ],
  porsche: [
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=900&q=80",
    "https://images.unsplash.com/photo-1563720360172-67b8f3dce741?w=900&q=80",
  ],
  amg: [
    "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?w=900&q=80",
    "https://images.unsplash.com/photo-1555215695-3004980ad54e?w=900&q=80",
  ],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function daysAgo(n: number) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}
function hoursAgo(n: number) {
  const d = new Date();
  d.setHours(d.getHours() - n);
  return d;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function seedPresentation() {
  console.log("🗑️  Limpando banco de dados...\n");

  // Apagar tudo em ordem (respeitar FK constraints)
  await db.execute(sql`TRUNCATE TABLE
    escrow_transactions,
    reviews,
    chat_messages,
    disputes,
    featured_listings,
    negotiations,
    listing_photos,
    listings,
    users
    RESTART IDENTITY CASCADE`);

  console.log("✅ Banco limpo.\n");

  // ── Game & cidades ────────────────────────────────────────────────────────
  const [game] = await db
    .select()
    .from(gamesTable)
    .where(eq(gamesTable.slug, "onestate-rp"))
    .limit(1);

  if (!game) {
    console.error("❌ Game 'onestate-rp' não encontrado. Rode pnpm seed antes.");
    process.exit(1);
  }

  const cidades = await db.select().from(citiesTable).where(eq(citiesTable.gameId, game.id)).limit(10);
  const cidLomita   = cidades.find((c) => c.name === "Lomita")   ?? cidades[0]!;
  const cidMalibu   = cidades.find((c) => c.name === "Malibu")   ?? cidades[1]!;
  const cidGlendale = cidades.find((c) => c.name === "Glendale") ?? cidades[2]!;

  console.log(`🎮 Game: ${game.name}\n`);

  // ── Usuários ──────────────────────────────────────────────────────────────
  console.log("👤 Criando usuários...");
  const hash      = await bcrypt.hash(SENHA, SALT);
  const premiumAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);

  const [lucas] = await db.insert(usersTable).values({
    name: "Lucas Mota",
    phone: "11988880001",
    cpf: "11122233300",
    passwordHash: hash,
    role: "user",
    verificationStatus: "approved",
    verifiedAt: daysAgo(90),
    profilePhotoUrl: "https://i.pravatar.cc/300?img=11",
    premiumUntil: premiumAt,
    xp: 2450,
    sellerBadge: "gold",
    buyerBadge: "silver",
    loginStreak: 12,
    referralCode: "LUCMOTA01",
    sellerNegotiationsCount: 47,
    buyerNegotiationsCount: 8,
    sellerRatingSum: 228,
    sellerRatingCount: 46,
    buyerRatingSum: 38,
    buyerRatingCount: 8,
    createdAt: daysAgo(120),
  }).returning();

  const [fernanda] = await db.insert(usersTable).values({
    name: "Fernanda Dias",
    phone: "11988880002",
    cpf: "22233344400",
    passwordHash: hash,
    role: "user",
    verificationStatus: "approved",
    verifiedAt: daysAgo(60),
    profilePhotoUrl: "https://i.pravatar.cc/300?img=47",
    premiumUntil: premiumAt,
    xp: 820,
    sellerBadge: "silver",
    buyerBadge: "silver",
    loginStreak: 5,
    referralCode: "FERDIAS02",
    sellerNegotiationsCount: 12,
    buyerNegotiationsCount: 15,
    sellerRatingSum: 58,
    sellerRatingCount: 12,
    buyerRatingSum: 73,
    buyerRatingCount: 15,
    createdAt: daysAgo(75),
  }).returning();

  // Admin (não aparece nos cards, só para o painel)
  await db.insert(usersTable).values({
    name: "Admin MercadoGame",
    phone: "11988880000",
    cpf: "00011122200",
    passwordHash: await bcrypt.hash("Admin@123", SALT),
    role: "admin",
    verificationStatus: "approved",
    verifiedAt: daysAgo(200),
    xp: 9999,
    sellerBadge: "legendary",
    buyerBadge: "legendary",
    referralCode: "ADMIN0000",
    createdAt: daysAgo(200),
  });

  const lucasId    = lucas!.id;
  const fernandaId = fernanda!.id;

  console.log("  ✅ Lucas Mota    — 11988880001 / Demo@123 (vendedor gold premium)");
  console.log("  ✅ Fernanda Dias — 11988880002 / Demo@123 (compradora/vendedora silver)");
  console.log("  ✅ Admin         — 11988880000 / Admin@123\n");

  // ── Helper: criar anúncio + fotos ─────────────────────────────────────────
  async function criarAnuncio(
    params: {
      userId: string;
      gameId: number;
      cityId: number;
      category: "car" | "property" | "kk";
      listingCode: string;
      title: string;
      description: string;
      price: string;
      isFeatured?: boolean;
      views?: number;
      createdAt?: Date;
    },
    fotos: string[],
  ) {
    const [listing] = await db.insert(listingsTable).values({
      userId: params.userId,
      gameId: params.gameId,
      cityId: params.cityId,
      category: params.category,
      listingCode: params.listingCode,
      title: params.title,
      description: params.description,
      price: params.price,
      status: "active",
      isFeatured: params.isFeatured ?? false,
      featuredUntil: params.isFeatured ? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) : undefined,
      views: params.views ?? Math.floor(Math.random() * 300 + 50),
      createdAt: params.createdAt ?? daysAgo(Math.floor(Math.random() * 10 + 1)),
    }).returning();

    for (let i = 0; i < fotos.length; i++) {
      await db.insert(listingPhotosTable).values({
        listingId: listing!.id,
        url: fotos[i]!,
        order: i,
      });
    }

    if (params.isFeatured) {
      await db.insert(featuredListingsTable).values({
        listingId: listing!.id,
        planType: "7days",
        amountPaid: "0",
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      }).onConflictDoNothing();
    }

    return listing!;
  }

  // ── Anúncios da Fernanda (4, sendo 2 em destaque) ─────────────────────────
  console.log("📦 Criando anúncios da Fernanda...");

  const fernMcLaren = await criarAnuncio({
    userId: fernandaId,
    gameId: game.id,
    cityId: cidMalibu.id,
    category: "car",
    listingCode: "MG-P001",
    title: "McLaren 720S — Laranja Vulcânico",
    description:
      "McLaren 720S na pintura Laranja Vulcânico. 0km no servidor, nunca levou batida. " +
      "720 cavalos, 0-100 em 2.9s. Mais rápido que qualquer Lamborghini do servidor. " +
      "Trocas apenas por outra supercar + KK. Entrego em qualquer cidade.",
    price: "380000",
    isFeatured: true,
    views: 847,
    createdAt: daysAgo(3),
  }, IMGS.mclaren);

  const fernLambo = await criarAnuncio({
    userId: fernandaId,
    gameId: game.id,
    cityId: cidMalibu.id,
    category: "car",
    listingCode: "MG-P002",
    title: "Lamborghini Huracán EVO — Exclusivo",
    description:
      "Lamborghini Huracán EVO Spyder, conversível. Cor Verde Mantis, interior em couro preto. " +
      "Nunca modificado, original de fábrica. Ideal para quem quer ser visto no servidor. " +
      "Preço fixo, sem agência. Apenas contato sério.",
    price: "295000",
    isFeatured: true,
    views: 512,
    createdAt: daysAgo(5),
  }, IMGS.lambo);

  const fernMansao = await criarAnuncio({
    userId: fernandaId,
    gameId: game.id,
    cityId: cidLomita.id,
    category: "property",
    listingCode: "MG-P003",
    title: "Mansão em Malibu — Vista para o Mar",
    description:
      "Mansão de luxo em Malibu com vista panorâmica para o mar. 6 quartos, piscina infinita, " +
      "garagem para 4 carros. Ponto estratégico do mapa, perto do porto e da autoestrada. " +
      "Vendo pois estou me mudando para Vinewood Hills. Parcelo em KK.",
    price: "520000",
    views: 234,
    createdAt: daysAgo(8),
  }, IMGS.mansao);

  const fernKK = await criarAnuncio({
    userId: fernandaId,
    gameId: game.id,
    cityId: cidGlendale.id,
    category: "kk",
    listingCode: "MG-P004",
    title: "Stack de KK — 500.000 KK Disponível",
    description:
      "Vendo 500k de KK em parcelas ou tudo de uma vez. Origem legítima, farm próprio. " +
      "Entrega em até 30 minutos após confirmação do pagamento. Aceito PIX ou Mercado Pago. " +
      "Comprador com avaliação abaixo de 4 estrelas, não.",
    price: "25000",
    views: 1204,
    createdAt: daysAgo(2),
  }, IMGS.kk);

  console.log("  ✅ MG-P001 McLaren 720S [DESTAQUE]");
  console.log("  ✅ MG-P002 Lamborghini Huracán [DESTAQUE]");
  console.log("  ✅ MG-P003 Mansão Malibu");
  console.log("  ✅ MG-P004 Stack KK 500k\n");

  // ── Anúncios do Lucas (4) ─────────────────────────────────────────────────
  console.log("📦 Criando anúncios do Lucas...");

  const lucFerrari = await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidGlendale.id,
    category: "car",
    listingCode: "MG-P005",
    title: "Ferrari SF90 Stradale — Edição Limitada",
    description:
      "Ferrari SF90 Stradale híbrida, pintura Rosso Corsa. A Ferrari mais potente já feita, " +
      "986cv. Única no servidor com esse spec completo. Veículo para colecionar ou usar em eventos. " +
      "Não troco, não parcelo. Vendedor gold verificado, nota 4.9/5.",
    price: "620000",
    views: 1580,
    createdAt: daysAgo(4),
  }, IMGS.ferrari);

  const lucBugatti = await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidGlendale.id,
    category: "car",
    listingCode: "MG-P006",
    title: "Bugatti Chiron — O Mais Rápido do Servidor",
    description:
      "Bugatti Chiron original. 1500cv, top speed de 420km/h in-game. Ganhou todos os rachas " +
      "que participou. Cor Nocturne Blue com detalhes dourados. Único no servidor. " +
      "Vendo somente por necessidade urgente de KK. Preço abaixo do mercado.",
    price: "950000",
    isFeatured: false,
    views: 3241,
    createdAt: daysAgo(1),
  }, IMGS.bugatti);

  const lucPorsche = await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidMalibu.id,
    category: "car",
    listingCode: "MG-P007",
    title: "Porsche 911 GT3 RS — Track Edition",
    description:
      "Porsche 911 GT3 RS com aerodynamics completo. Cor Guards Red icônica. " +
      "Melhor carro para track days e rachas de média distância. " +
      "Suspensão e motor originais. Histórico limpo, nunca bateu. Entrego com documentação.",
    price: "185000",
    views: 677,
    createdAt: daysAgo(6),
  }, IMGS.porsche);

  const lucAMG = await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidLomita.id,
    category: "car",
    listingCode: "MG-P008",
    title: "Mercedes-AMG GT Black Series",
    description:
      "Mercedes-AMG GT Black Series, a versão mais extrema da linha GT. " +
      "730cv, asa traseira fixa, difusor agressivo. Preto fosco com detalhe vermelho. " +
      "Trocas: Ferrari, Lambo ou Bugatti + diferença. Pergunta não ofende.",
    price: "310000",
    views: 892,
    createdAt: daysAgo(7),
  }, IMGS.amg);

  console.log("  ✅ MG-P005 Ferrari SF90 Stradale");
  console.log("  ✅ MG-P006 Bugatti Chiron");
  console.log("  ✅ MG-P007 Porsche 911 GT3 RS");
  console.log("  ✅ MG-P008 Mercedes-AMG GT Black Series\n");

  // ── Negociações ────────────────────────────────────────────────────────────
  console.log("🤝 Criando negociações (Fernanda comprando de Lucas)...\n");

  // Taxas
  const feePct   = 10; // lucas é premium
  function calcFees(price: number) {
    const fee = (price * feePct) / 100;
    return { fee, net: price - fee };
  }

  // ── Negociação 1: Em negociação (contra-proposta ativa) ───────────────────
  const p1 = Number(lucFerrari.price);
  const { fee: fee1, net: net1 } = calcFees(p1);
  const discountPct1  = 10;
  const counterAmount1 = p1 * 0.9;

  await db.insert(negotiationsTable).values({
    listingId:              lucFerrari.id,
    buyerId:                fernandaId,
    sellerId:               lucasId,
    amount:                 String(p1),
    platformFeePct:         String(feePct),
    platformFeeAmount:      String(fee1),
    netAmount:              String(net1),
    status:                 "accepted",  // aceite feito, ambos podem negociar
    acceptedAt:             hoursAgo(2),
    counterOfferAmount:     String(counterAmount1),
    counterOfferPct:        String(discountPct1),
    counterOfferAt:         hoursAgo(1),
    counterOfferExpiresAt:  new Date(Date.now() + 23 * 60 * 60 * 1000),
    counterOfferByUserId:   lucasId,     // Lucas fez a proposta → Fernanda vê o card
    createdAt:              hoursAgo(3),
    updatedAt:              hoursAgo(1),
  });
  console.log(`  ✅ Neg #1 — Ferrari SF90 | Status: Em negociação`);
  console.log(`           Lucas propôs 10% off → R$ ${counterAmount1.toLocaleString("pt-BR", { minimumFractionDigits: 2 })} (Fernanda decide)\n`);

  // ── Negociação 2: Aguardando pagamento (pix_pending) ─────────────────────
  const p2 = Number(lucBugatti.price);
  const { fee: fee2, net: net2 } = calcFees(p2);

  await db.insert(negotiationsTable).values({
    listingId:         lucBugatti.id,
    buyerId:           fernandaId,
    sellerId:          lucasId,
    amount:            String(p2),
    platformFeePct:    String(feePct),
    platformFeeAmount: String(fee2),
    netAmount:         String(net2),
    status:            "pix_pending",
    acceptedAt:        hoursAgo(2),
    pixCopyPaste:      "00020126580014br.gov.bcb.pix0136demo-mercadogame-pix-key-123456789abc5204000053039865802BR5925Fernanda Dias6009SAO PAULO62070503***630412AB",
    pixExpiresAt:      new Date(Date.now() + 22 * 60 * 60 * 1000),
    createdAt:         hoursAgo(5),
    updatedAt:         hoursAgo(2),
  });
  console.log(`  ✅ Neg #2 — Bugatti Chiron | Status: Aguardando pagamento`);
  console.log(`           PIX gerado, aguardando Fernanda pagar\n`);

  // ── Negociação 3: Aguardando prova (pix_confirmed) ────────────────────────
  const p3 = Number(lucPorsche.price);
  const { fee: fee3, net: net3 } = calcFees(p3);

  await db.insert(negotiationsTable).values({
    listingId:         lucPorsche.id,
    buyerId:           fernandaId,
    sellerId:          lucasId,
    amount:            String(p3),
    platformFeePct:    String(feePct),
    platformFeeAmount: String(fee3),
    netAmount:         String(net3),
    status:            "pix_confirmed",
    acceptedAt:        hoursAgo(6),
    paidAt:            hoursAgo(5),
    verificationCode:  "MG-7X4K-9P2W",
    createdAt:         hoursAgo(8),
    updatedAt:         hoursAgo(5),
  });
  console.log(`  ✅ Neg #3 — Porsche 911 GT3 RS | Status: Aguardando prova`);
  console.log(`           PIX confirmado, Lucas deve enviar prova de entrega\n`);

  // ── Resumo final ───────────────────────────────────────────────────────────
  console.log("═══════════════════════════════════════════════════════");
  console.log("🎬 SEED DE APRESENTAÇÃO CONCLUÍDO!\n");
  console.log("📱 CREDENCIAIS:");
  console.log("  Lucas Mota    → 11988880001 / Demo@123  (vendedor 🥇 gold)");
  console.log("  Fernanda Dias → 11988880002 / Demo@123  (compradora 🥈 silver)");
  console.log("  Admin         → 11988880000 / Admin@123\n");
  console.log("📦 ANÚNCIOS:");
  console.log("  Fernanda: MG-P001 McLaren [★], MG-P002 Lambo [★], MG-P003 Mansão, MG-P004 KK");
  console.log("  Lucas:    MG-P005 Ferrari, MG-P006 Bugatti, MG-P007 Porsche, MG-P008 AMG\n");
  console.log("🤝 NEGOCIAÇÕES (Fernanda ← Lucas):");
  console.log("  #1 Ferrari SF90   → Em negociação   (counter 10% off)");
  console.log("  #2 Bugatti Chiron → Aguardando pagamento");
  console.log("  #3 Porsche GT3    → Aguardando prova");
  console.log("═══════════════════════════════════════════════════════\n");

  process.exit(0);
}

seedPresentation().catch((err) => {
  console.error("❌ Erro no seed:", err);
  process.exit(1);
});
