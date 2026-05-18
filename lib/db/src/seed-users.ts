import { db } from "./index";
import { usersTable } from "./schema";
import bcrypt from "bcrypt";

const SALT_ROUNDS = 10;

async function seedUsers() {
  console.log("🌱 Criando usuários de teste...");

  const testHash  = await bcrypt.hash("Teste@123", SALT_ROUNDS);
  const adminHash = await bcrypt.hash("Admin@123", SALT_ROUNDS);

  // Usuário comum (verificado, pronto para usar o app)
  await db
    .insert(usersTable)
    .values({
      name: "Gabriel Teste",
      phone: "11999990001",
      cpf: "12345678900",
      passwordHash: testHash,
      role: "user",
      verificationStatus: "approved",
      verifiedAt: new Date(),
      referralCode: "TESTE001",
      xp: 150,
      sellerBadge: "bronze",
    })
    .onConflictDoNothing();

  // Usuário admin
  await db
    .insert(usersTable)
    .values({
      name: "Admin MercadoGame",
      phone: "11999990000",
      cpf: "00000000000",
      passwordHash: adminHash,
      role: "admin",
      verificationStatus: "approved",
      verifiedAt: new Date(),
      referralCode: "ADMIN001",
      xp: 9999,
      sellerBadge: "legendary",
    })
    .onConflictDoNothing();

  console.log("");
  console.log("✅ Usuários criados com sucesso!");
  console.log("");
  console.log("👤 USUÁRIO TESTE:");
  console.log("   Telefone : 11999990001");
  console.log("   Senha    : Teste@123");
  console.log("");
  console.log("🛡️  ADMIN:");
  console.log("   Telefone : 11999990000");
  console.log("   Senha    : Admin@123");
  console.log("");

  process.exit(0);
}

seedUsers().catch((err) => {
  console.error("❌ Falhou:", err);
  process.exit(1);
});
