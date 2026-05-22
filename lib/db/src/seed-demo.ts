/**
 * seed-demo.ts
 * Popula o banco com dados realistas para apresentação do MercadoGame.
 * Execute com: pnpm seed:demo
 *
 * Cria:
 *  - 5 usuários (vendedor premium, 2 compradores, authorized_seller, admin)
 *  - 8 anúncios (carros, imóveis, kk) com fotos
 *  - 3 negociações em estados diferentes
 *  - Histórico de chat realista em cada negociação
 *  - 2 avaliações concluídas
 *  - Anúncio em destaque (featured)
 */

import { db } from "./index";
import {
  usersTable,
  listingsTable,
  listingPhotosTable,
  negotiationsTable,
  chatMessagesTable,
  reviewsTable,
  featuredListingsTable,
  gamesTable,
  citiesTable,
} from "./schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcrypt";

const SALT = 10;
const SENHA = "Demo@123";

// ─── Fotos públicas para os anúncios ────────────────────────────────────────
const FOTOS = {
  mustang: [
    "https://images.unsplash.com/photo-1547245324-d777c6f05e80?w=800",
    "https://images.unsplash.com/photo-1606016159991-dfe4f2746ad5?w=800",
  ],
  bmw: [
    "https://images.unsplash.com/photo-1555215695-3004980ad54e?w=800",
    "https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=800",
  ],
  ferrari: [
    "https://images.unsplash.com/photo-1592198084033-aade902d1aae?w=800",
    "https://images.unsplash.com/photo-1583121274602-3e2820c69888?w=800",
  ],
  bugatti: [
    "https://images.unsplash.com/photo-1617814076367-b759c7d7e738?w=800",
    "https://images.unsplash.com/photo-1606220838315-056192d5e927?w=800",
  ],
  casaMalibu: [
    "https://images.unsplash.com/photo-1580587771525-78b9dba3b914?w=800",
    "https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800",
  ],
  coberturaLomita: [
    "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800",
    "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800",
  ],
  kkStack: [
    "https://images.unsplash.com/photo-1621761191319-c6fb62004040?w=800",
  ],
  porsche: [
    "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=800",
    "https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=800",
  ],
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function refCode(tag: string) {
  return `DEMO${tag}${Math.floor(Math.random() * 900 + 100)}`;
}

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

function minsAgo(n: number) {
  const d = new Date();
  d.setMinutes(d.getMinutes() - n);
  return d;
}

// ─── Main ────────────────────────────────────────────────────────────────────
async function seedDemo() {
  console.log("🎬 Iniciando seed de demonstração...\n");

  const hash = await bcrypt.hash(SENHA, SALT);

  // ── 1. Buscar game e cidade ──────────────────────────────────────────────
  const [game] = await db
    .select()
    .from(gamesTable)
    .where(eq(gamesTable.slug, "onestate-rp"))
    .limit(1);

  if (!game) {
    console.error("❌ Game 'OneState RP' não encontrado. Rode pnpm seed antes.");
    process.exit(1);
  }

  const cidades = await db
    .select()
    .from(citiesTable)
    .where(eq(citiesTable.gameId, game.id))
    .limit(10);

  const cidLomita   = cidades.find((c) => c.name === "Lomita")   ?? cidades[0]!;
  const cidMalibu   = cidades.find((c) => c.name === "Malibu")   ?? cidades[1]!;
  const cidGlendale = cidades.find((c) => c.name === "Glendale") ?? cidades[2]!;

  console.log(`✅ Game: ${game.name} | Cidades: ${cidLomita.name}, ${cidMalibu.name}, ${cidGlendale.name}\n`);

  // ── 2. Usuários ──────────────────────────────────────────────────────────
  console.log("👤 Criando usuários...");

  const premiumUntil = new Date();
  premiumUntil.setMonth(premiumUntil.getMonth() + 3);

  // Vendedor principal — premium, gold badge
  const [lucas] = await db
    .insert(usersTable)
    .values({
      name: "Lucas Mota",
      phone: "11988880001",
      cpf: "11122233300",
      passwordHash: hash,
      role: "user",
      verificationStatus: "approved",
      verifiedAt: daysAgo(90),
      profilePhotoUrl: "https://i.pravatar.cc/300?img=11",
      premiumUntil,
      xp: 2450,
      sellerBadge: "gold",
      buyerBadge: "silver",
      loginStreak: 12,
      referralCode: refCode("LUC"),
      sellerNegotiationsCount: 47,
      buyerNegotiationsCount: 8,
      sellerRatingSum: 228,
      sellerRatingCount: 46,
      buyerRatingSum: 38,
      buyerRatingCount: 8,
      createdAt: daysAgo(120),
    })
    .onConflictDoNothing()
    .returning();

  // Comprador 1 — silver badge
  const [fernanda] = await db
    .insert(usersTable)
    .values({
      name: "Fernanda Dias",
      phone: "11988880002",
      cpf: "22233344400",
      passwordHash: hash,
      role: "user",
      verificationStatus: "approved",
      verifiedAt: daysAgo(60),
      profilePhotoUrl: "https://i.pravatar.cc/300?img=47",
      xp: 820,
      sellerBadge: "none",
      buyerBadge: "silver",
      loginStreak: 5,
      referralCode: refCode("FER"),
      buyerNegotiationsCount: 12,
      buyerRatingSum: 58,
      buyerRatingCount: 12,
      createdAt: daysAgo(75),
    })
    .onConflictDoNothing()
    .returning();

  // Comprador 2 — bronze badge
  const [rafael] = await db
    .insert(usersTable)
    .values({
      name: "Rafael Santos",
      phone: "11988880003",
      cpf: "33344455500",
      passwordHash: hash,
      role: "user",
      verificationStatus: "approved",
      verifiedAt: daysAgo(30),
      profilePhotoUrl: "https://i.pravatar.cc/300?img=32",
      xp: 310,
      sellerBadge: "bronze",
      buyerBadge: "bronze",
      loginStreak: 3,
      referralCode: refCode("RAF"),
      sellerNegotiationsCount: 4,
      buyerNegotiationsCount: 5,
      sellerRatingSum: 19,
      sellerRatingCount: 4,
      buyerRatingSum: 24,
      buyerRatingCount: 5,
      createdAt: daysAgo(45),
    })
    .onConflictDoNothing()
    .returning();

  // Vendedor autorizado (garagem)
  const [bianca] = await db
    .insert(usersTable)
    .values({
      name: "Bianca Costa",
      phone: "11988880004",
      cpf: "44455566600",
      passwordHash: hash,
      role: "authorized_seller",
      verificationStatus: "approved",
      verifiedAt: daysAgo(15),
      profilePhotoUrl: "https://i.pravatar.cc/300?img=49",
      premiumUntil,
      xp: 1200,
      sellerBadge: "silver",
      buyerBadge: "bronze",
      loginStreak: 8,
      referralCode: refCode("BIA"),
      sellerNegotiationsCount: 20,
      buyerNegotiationsCount: 3,
      sellerRatingSum: 96,
      sellerRatingCount: 20,
      createdAt: daysAgo(60),
    })
    .onConflictDoNothing()
    .returning();

  // Admin
  const [adminUser] = await db
    .insert(usersTable)
    .values({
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
      referralCode: refCode("ADM"),
      createdAt: daysAgo(200),
    })
    .onConflictDoNothing()
    .returning();

  // Fallback: buscar usuários já existentes caso onConflictDoNothing não retorne
  const lucasId   = lucas?.id   ?? (await db.select().from(usersTable).where(eq(usersTable.phone, "11988880001")).limit(1))[0]!.id;
  const fernandaId = fernanda?.id ?? (await db.select().from(usersTable).where(eq(usersTable.phone, "11988880002")).limit(1))[0]!.id;
  const rafaelId  = rafael?.id  ?? (await db.select().from(usersTable).where(eq(usersTable.phone, "11988880003")).limit(1))[0]!.id;
  const biancaId  = bianca?.id  ?? (await db.select().from(usersTable).where(eq(usersTable.phone, "11988880004")).limit(1))[0]!.id;

  console.log("  ✅ Lucas Mota (vendedor premium)");
  console.log("  ✅ Fernanda Dias (compradora)");
  console.log("  ✅ Rafael Santos (comprador/vendedor)");
  console.log("  ✅ Bianca Costa (authorized seller)");
  console.log("  ✅ Admin MercadoGame\n");

  // ── 3. Anúncios ──────────────────────────────────────────────────────────
  console.log("📦 Criando anúncios...");

  async function criarAnuncio(
    values: Parameters<typeof db.insert>[0] extends never ? never : {
      userId: string; gameId: number; cityId?: number;
      category: "car" | "property" | "kk";
      listingCode: string; title: string; description: string;
      price: string; isFeatured?: boolean; views?: number;
      createdAt?: Date;
    },
    fotos: string[],
  ) {
    const [listing] = await db
      .insert(listingsTable)
      .values({ status: "active", isFeatured: false, views: 0, ...values })
      .onConflictDoNothing()
      .returning();
    if (!listing) return null;
    for (let i = 0; i < fotos.length; i++) {
      await db.insert(listingPhotosTable).values({
        listingId: listing.id,
        url: fotos[i]!,
        order: i,
      }).onConflictDoNothing();
    }
    return listing;
  }

  // Anúncio 1 — Mustang (negociação ativa)
  const mustang = await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidLomita.id,
    category: "car",
    listingCode: "MG-0001",
    title: "Mustang GT 2022 Turbinado — Top de linha",
    description: "Mustang GT 2022 com turbo instalado, pintura metálica azul, rodas esportivas 20\". Carro exclusivo, raramente encontrado no servidor. Aceito proposta séria. Entrega na Lomita ou Hill.",
    price: "45000",
    views: 287,
    createdAt: daysAgo(7),
  }, FOTOS.mustang);

  // Anúncio 2 — BMW (negociação concluída)
  const bmw = await criarAnuncio({
    userId: rafaelId,
    gameId: game.id,
    cityId: cidGlendale.id,
    category: "car",
    listingCode: "MG-0002",
    title: "BMW M3 Competition — Único dono",
    description: "BMW M3 Competition original, sem modificações, conservadíssima. Interior em couro vermelho, vidros elétricos, som premium. Usei pouco, vendo pois comprei outro. Entrego em qualquer cidade.",
    price: "68000",
    views: 412,
    createdAt: daysAgo(14),
  }, FOTOS.bmw);

  // Anúncio 3 — Ferrari (destaque)
  const ferrari = await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidLomita.id,
    category: "car",
    listingCode: "MG-0003",
    title: "Ferrari 488 GTB — Joia rara no servidor",
    description: "Ferrari 488 GTB vermelha clássica. Uma das poucas disponíveis no servidor. Perfeita para quem quer o melhor. Acompanha certificado de autenticidade in-game. Não faço troca.",
    price: "220000",
    isFeatured: true,
    views: 1043,
    createdAt: daysAgo(3),
  }, FOTOS.ferrari);

  // Anúncio 4 — Bugatti
  const bugatti = await criarAnuncio({
    userId: biancaId,
    gameId: game.id,
    cityId: cidMalibu.id,
    category: "car",
    listingCode: "MG-0004",
    title: "Bugatti Chiron — O mais rápido do servidor",
    description: "Bugatti Chiron na cor preto fosco. Velocidade máxima no servidor, nenhum carro chega perto. Comprei na garagem do server, tenho nota fiscal. Preço negociável para compra rápida.",
    price: "450000",
    isFeatured: true,
    views: 2187,
    createdAt: daysAgo(1),
  }, FOTOS.bugatti);

  // Anúncio 5 — Porsche
  await criarAnuncio({
    userId: biancaId,
    gameId: game.id,
    cityId: cidGlendale.id,
    category: "car",
    listingCode: "MG-0005",
    title: "Porsche 911 Turbo S — Entrego hoje",
    description: "Porsche 911 Turbo S branca pérola, suspensão rebaixada, interior personalizado. Carro muito rápido e bonito. Aceito PIX, sem parcelamento. Entrego na hora via encontro in-game.",
    price: "185000",
    views: 534,
    createdAt: daysAgo(5),
  }, FOTOS.porsche);

  // Anúncio 6 — Casa em Malibu
  await criarAnuncio({
    userId: lucasId,
    gameId: game.id,
    cityId: cidMalibu.id,
    category: "property",
    listingCode: "MG-0006",
    title: "Casa 4 quartos em Malibu — Vista para o mar",
    description: "Casa espaçosa em Malibu com 4 quartos, 3 banheiros, garagem para 3 carros e vista privilegiada. Área de lazer completa. Localização premium, perto de tudo. Ideal para famílias grandes.",
    price: "95000",
    views: 329,
    createdAt: daysAgo(10),
  }, FOTOS.casaMalibu);

  // Anúncio 7 — Cobertura Lomita
  await criarAnuncio({
    userId: rafaelId,
    gameId: game.id,
    cityId: cidLomita.id,
    category: "property",
    listingCode: "MG-0007",
    title: "Cobertura duplex em Lomita — Exclusividade total",
    description: "Cobertura duplex no centro de Lomita. 300m² de área, terraço privativo, 5 vagas de garagem. Imóvel mais caro da cidade, status máximo. Preço fixo, sem negociação.",
    price: "380000",
    views: 891,
    createdAt: daysAgo(6),
  }, FOTOS.coberturaLomita);

  // Anúncio 8 — KK
  await criarAnuncio({
    userId: fernandaId,
    gameId: game.id,
    cityId: cidLomita.id,
    category: "kk",
    listingCode: "MG-0008",
    title: "KK x5000 — Entrega imediata via PIX",
    description: "Vendo 5.000 KK. Entrega garantida assim que o pagamento for confirmado. Já realizei mais de 50 entregas, confira meu histórico. Aceito somente PIX. Preço por unidade: R$ 0,032.",
    price: "160",
    views: 765,
    createdAt: daysAgo(2),
  }, FOTOS.kkStack);

  console.log("  ✅ 8 anúncios criados com fotos\n");

  // Destaque para Ferrari e Bugatti
  if (ferrari) {
    const exp = new Date(); exp.setDate(exp.getDate() + 7);
    await db.insert(featuredListingsTable).values({
      listingId: ferrari.id,
      planType: "7days",
      amountPaid: "29.90",
      expiresAt: exp,
    }).onConflictDoNothing();
  }
  if (bugatti) {
    const exp = new Date(); exp.setDate(exp.getDate() + 3);
    await db.insert(featuredListingsTable).values({
      listingId: bugatti.id,
      planType: "3days",
      amountPaid: "14.90",
      expiresAt: exp,
    }).onConflictDoNothing();
  }

  // ── 4. Negociações ───────────────────────────────────────────────────────
  console.log("🤝 Criando negociações...");

  // Negociação 1 — Mustang: Fernanda comprando de Lucas (ATIVA, em chat)
  const [neg1] = mustang
    ? await db
        .insert(negotiationsTable)
        .values({
          listingId: mustang.id,
          buyerId: fernandaId,
          sellerId: lucasId,
          amount: "45000",
          platformFeePct: "5.00",
          platformFeeAmount: "2250.00",
          netAmount: "42750.00",
          status: "accepted",
          acceptedAt: hoursAgo(3),
          createdAt: hoursAgo(5),
        })
        .onConflictDoNothing()
        .returning()
    : [null];

  // Negociação 2 — BMW: Fernanda comprando de Rafael (CONCLUÍDA)
  const [neg2] = bmw
    ? await db
        .insert(negotiationsTable)
        .values({
          listingId: bmw.id,
          buyerId: fernandaId,
          sellerId: rafaelId,
          amount: "68000",
          platformFeePct: "5.00",
          platformFeeAmount: "3400.00",
          netAmount: "64600.00",
          status: "completed",
          acceptedAt: daysAgo(10),
          paidAt: daysAgo(10),
          confirmedAt: daysAgo(9),
          completedAt: daysAgo(9),
          createdAt: daysAgo(11),
        })
        .onConflictDoNothing()
        .returning()
    : [null];

  // Negociação 3 — Ferrari: Rafael comprando de Lucas (PIX PENDENTE)
  const [neg3] = ferrari
    ? await db
        .insert(negotiationsTable)
        .values({
          listingId: ferrari.id,
          buyerId: rafaelId,
          sellerId: lucasId,
          amount: "220000",
          platformFeePct: "5.00",
          platformFeeAmount: "11000.00",
          netAmount: "209000.00",
          status: "pix_pending",
          acceptedAt: hoursAgo(1),
          pixQrCode: "00020126580014br.gov.bcb.pix0136demo-key-mercadogame5204000053039865802BR5925MERCADOGAME PAGAMENTOS6009SAO PAULO62070503***6304DEMO",
          pixCopyPaste: "00020126580014br.gov.bcb.pix0136demo-key-mercadogame",
          pixExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
          createdAt: hoursAgo(2),
        })
        .onConflictDoNothing()
        .returning()
    : [null];

  console.log("  ✅ Negociação 1: Mustang (aceita, em chat)");
  console.log("  ✅ Negociação 2: BMW (concluída)");
  console.log("  ✅ Negociação 3: Ferrari (pix pendente)\n");

  // ── 5. Mensagens de chat ─────────────────────────────────────────────────
  console.log("💬 Criando histórico de chat...");

  // Chat da Negociação 1 (Mustang — aceita, ativa)
  if (neg1) {
    const msgs1 = [
      { senderId: fernandaId, content: "Olá Lucas! Vi seu Mustang e fiquei interessada. Ele está bem conservado?", createdAt: hoursAgo(5) },
      { senderId: lucasId,    content: "Oi Fernanda! Sim, está impecável. Zero batida, pintura original. Uso ele só nos fins de semana.", createdAt: hoursAgo(5) },
      { senderId: fernandaId, content: "Que ótimo! Tem como fazer uma demonstração in-game antes de fechar?", createdAt: hoursAgo(4) },
      { senderId: lucasId,    content: "Claro! Me chama no jogo, servidor Los Santos #3. Posso te mostrar agora.", createdAt: hoursAgo(4) },
      { senderId: fernandaId, content: "Acabei de entrar! Te vejo na entrada de Lomita.", createdAt: hoursAgo(4) },
      { senderId: lucasId,    content: "Ótimo, indo até lá! O carro vai te surpreender ao vivo 😄", createdAt: hoursAgo(3) },
      { senderId: fernandaId, content: "Nossa, é lindo demais! Fecha por R$ 43.000?", createdAt: hoursAgo(3) },
      { senderId: lucasId,    content: "Haha aprecio a proposta, mas mínimo é R$ 44.500. O carro está turbinado e tem roda nova.", createdAt: hoursAgo(3) },
      { senderId: fernandaId, content: "Tudo bem, aceito os R$ 44.500. Como procedemos?", createdAt: hoursAgo(3) },
      { senderId: lucasId,    content: "Perfeito! Aceita no valor original mesmo — R$ 45.000 — pra usar a proteção da plataforma. É mais seguro pra você também!", createdAt: hoursAgo(3) },
      { senderId: fernandaId, content: "Faz sentido, vamos pelo valor cheio então. Aguardando o link de pagamento!", createdAt: hoursAgo(2) },
      { senderId: lucasId,    content: "Negociação aceita! Vai gerar o PIX em instantes. Qualquer dúvida é só chamar aqui no chat.", createdAt: hoursAgo(2) },
      { senderId: fernandaId, content: "Perfeito, obrigada pela atenção! 🙏", createdAt: minsAgo(90) },
      { senderId: lucasId,    content: "Imagina! Boa compra 😊 Qualquer coisa tô aqui.", createdAt: minsAgo(88) },
    ];
    for (const m of msgs1) {
      await db.insert(chatMessagesTable).values({ negotiationId: neg1.id, messageType: "text", isRead: true, ...m }).onConflictDoNothing();
    }
  }

  // Chat da Negociação 2 (BMW — concluída)
  if (neg2) {
    const msgs2 = [
      { senderId: fernandaId, content: "Rafael, vi a BMW, está disponível ainda?", createdAt: daysAgo(11) },
      { senderId: rafaelId,   content: "Sim! Disponível. Quer ver alguma foto extra?", createdAt: daysAgo(11) },
      { senderId: fernandaId, content: "Sim por favor, fotos do interior e do motor se possível.", createdAt: daysAgo(11) },
      { senderId: rafaelId,   content: "Mandei no WhatsApp! Mas posso enviar aqui também, um segundo.", createdAt: daysAgo(10) },
      { senderId: fernandaId, content: "Que beleza! Interior impecável. Topa por R$ 65.000?", createdAt: daysAgo(10) },
      { senderId: rafaelId,   content: "Mínimo R$ 67.000, não consigo abaixo disso. Paguei caro nessa BMW.", createdAt: daysAgo(10) },
      { senderId: fernandaId, content: "Vai por R$ 67.000 então! Aceito. Como pagamos?", createdAt: daysAgo(10) },
      { senderId: rafaelId,   content: "Valor no anúncio é R$ 68.000. Fecha assim pelo sistema da plataforma pra ter garantia.", createdAt: daysAgo(10) },
      { senderId: fernandaId, content: "Fechado! Estou gerando o pagamento.", createdAt: daysAgo(10) },
      { senderId: rafaelId,   content: "Recebi confirmação do pagamento! Vou entregar o carro in-game agora. Me vê em Glendale.", createdAt: daysAgo(10) },
      { senderId: fernandaId, content: "Acabei de receber o carro! Transação confirmada. Muito obrigada Rafael!", createdAt: daysAgo(9) },
      { senderId: rafaelId,   content: "Ótimo! Foi um prazer negociar com você. Deixa uma avaliação lá 😊", createdAt: daysAgo(9) },
      { senderId: fernandaId, content: "Já deixei! 5 estrelas com louvor 🌟 Recomendo demais!", createdAt: daysAgo(9) },
    ];
    for (const m of msgs2) {
      await db.insert(chatMessagesTable).values({ negotiationId: neg2.id, messageType: "text", isRead: true, ...m }).onConflictDoNothing();
    }
  }

  // Chat da Negociação 3 (Ferrari — pix pendente)
  if (neg3) {
    const msgs3 = [
      { senderId: rafaelId, content: "Lucas! Quero comprar a Ferrari. Ela é realmente a única do servidor?", createdAt: hoursAgo(2) },
      { senderId: lucasId,  content: "Sim! Comprei da beta, ninguém mais tem. Certificado original incluso.", createdAt: hoursAgo(2) },
      { senderId: rafaelId, content: "Mano que absurdo... fechei! Gerando o PIX agora.", createdAt: hoursAgo(1) },
      { senderId: lucasId,  content: "🔥 Excelente escolha! Assim que confirmar vou te entregar pessoalmente.", createdAt: hoursAgo(1) },
      { senderId: rafaelId, content: "PIX enviado! Pode checar aí.", createdAt: minsAgo(30) },
    ];
    for (const m of msgs3) {
      await db.insert(chatMessagesTable).values({ negotiationId: neg3.id, messageType: "text", isRead: m.senderId === lucasId, ...m }).onConflictDoNothing();
    }
  }

  console.log("  ✅ Chat da negociação 1 (14 mensagens)");
  console.log("  ✅ Chat da negociação 2 (13 mensagens)");
  console.log("  ✅ Chat da negociação 3 (5 mensagens)\n");

  // ── 6. Avaliações (negociação 2 concluída) ───────────────────────────────
  console.log("⭐ Criando avaliações...");

  if (neg2) {
    // Fernanda avalia Rafael como vendedor
    await db.insert(reviewsTable).values({
      negotiationId: neg2.id,
      reviewerId: fernandaId,
      reviewedId: rafaelId,
      role: "seller",
      rating: 5,
      comment: "Rafael foi excelente! Carro exatamente como descrito, entrega super rápida. Negociação tranquila e segura. Recomendo 100%! ⭐⭐⭐⭐⭐",
      createdAt: daysAgo(9),
    }).onConflictDoNothing();

    // Rafael avalia Fernanda como compradora
    await db.insert(reviewsTable).values({
      negotiationId: neg2.id,
      reviewerId: rafaelId,
      reviewedId: fernandaId,
      role: "buyer",
      rating: 5,
      comment: "Compradora perfeita! Pagou na hora, sem enrolação. Comunicação excelente. Espero negociar novamente!",
      createdAt: daysAgo(9),
    }).onConflictDoNothing();
  }

  console.log("  ✅ 2 avaliações criadas (5 estrelas)\n");

  // ── 7. Resumo final ───────────────────────────────────────────────────────
  console.log("═══════════════════════════════════════════════════════");
  console.log("🎉 SEED DE DEMO CONCLUÍDO!");
  console.log("═══════════════════════════════════════════════════════\n");

  console.log("📱 LOGINS PARA APRESENTAÇÃO:\n");
  console.log("  👑 VENDEDOR PREMIUM (Lucas Mota)");
  console.log("     Telefone : 11988880001");
  console.log("     Senha    : Demo@123");
  console.log("     Tem: anúncios ativos, Ferrari em destaque, chat ativo\n");

  console.log("  🛍️  COMPRADORA (Fernanda Dias)");
  console.log("     Telefone : 11988880002");
  console.log("     Senha    : Demo@123");
  console.log("     Tem: negociação ativa (Mustang), histórico de compra concluída\n");

  console.log("  🔵 COMPRADOR (Rafael Santos)");
  console.log("     Telefone : 11988880003");
  console.log("     Senha    : Demo@123");
  console.log("     Tem: Ferrari em processo de compra (pix pendente)\n");

  console.log("  🏪 VENDEDORA AUTORIZADA (Bianca Costa)");
  console.log("     Telefone : 11988880004");
  console.log("     Senha    : Demo@123");
  console.log("     Tem: Bugatti + Porsche em destaque\n");

  console.log("  🛡️  ADMIN");
  console.log("     Telefone : 11988880000");
  console.log("     Senha    : Admin@123\n");

  console.log("═══════════════════════════════════════════════════════\n");

  process.exit(0);
}

seedDemo().catch((err) => {
  console.error("❌ Seed de demo falhou:", err);
  process.exit(1);
});
