import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { del } from "@vercel/blob";

const DEFAULT_CASH_CATEGORIES = [
  { name: "Vendas / Serviços", flowType: "in" },
  { name: "Recebimento de cliente", flowType: "in" },
  { name: "Aporte de sócio", flowType: "in" },
  { name: "Empréstimo", flowType: "in" },
  { name: "Rendimentos", flowType: "in" },
  { name: "Outras entradas", flowType: "in" },
  { name: "Fornecedores / Materiais", flowType: "out" },
  { name: "Impostos", flowType: "out" },
  { name: "Aluguel", flowType: "out" },
  { name: "Energia / Água", flowType: "out" },
  { name: "Internet / Telefone", flowType: "out" },
  { name: "Salário — Funcionário 1", flowType: "out" },
  { name: "Salário — Funcionário 2", flowType: "out" },
  { name: "Salário — Funcionário 3", flowType: "out" },
  { name: "Salários / Pró-labore (geral)", flowType: "out" },
  { name: "Retirada — Sócio 1", flowType: "out" },
  { name: "Retirada — Sócio 2", flowType: "out" },
  { name: "Retirada de sócio (geral)", flowType: "out" },
  { name: "Transporte / Combustível", flowType: "out" },
  { name: "Manutenção", flowType: "out" },
  { name: "Ferramentas / Equipamentos", flowType: "out" },
  { name: "Marketing", flowType: "out" },
  { name: "Tarifas bancárias", flowType: "out" },
  { name: "Outras saídas", flowType: "out" },
];

const DEFAULT_PAYMENT_METHODS = [
  "PIX",
  "Transferência / TED",
  "Boleto",
  "Dinheiro",
  "Cartão débito",
  "Cartão crédito",
  "Débito em conta",
];

function loadEnvLocal() {
  const envPath = resolve(process.cwd(), ".env.local");
  for (const line of readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index <= 0) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}

async function deleteAttachments(attachments) {
  for (const attachment of attachments) {
    if (!attachment.pathname) continue;
    try {
      await del(attachment.pathname);
    } catch {
      /* blob may already be gone */
    }
  }
}

async function main() {
  loadEnvLocal();
  const prisma = new PrismaClient();

  const [transactionCount, attachmentCount, categoryCount, methodCount, settings] =
    await Promise.all([
      prisma.cashTransaction.count(),
      prisma.cashTransactionAttachment.count(),
      prisma.cashCategory.count(),
      prisma.cashPaymentMethod.count(),
      prisma.cashSettings.findUnique({ where: { id: "default" } }),
    ]);

  console.log("Estado atual do Caixa:");
  console.log(`- Lançamentos: ${transactionCount}`);
  console.log(`- Anexos: ${attachmentCount}`);
  console.log(`- Categorias: ${categoryCount}`);
  console.log(`- Formas de pagamento: ${methodCount}`);
  console.log(`- Saldo inicial: ${settings?.openingBalance ?? 0}`);
  console.log(`- Empresa: ${settings?.companyName || "(vazio)"}`);

  const attachments = await prisma.cashTransactionAttachment.findMany({
    select: { pathname: true },
  });
  await deleteAttachments(attachments);

  await prisma.$transaction(async (tx) => {
    await tx.cashTransaction.deleteMany();
    await tx.cashCategory.deleteMany();
    await tx.cashPaymentMethod.deleteMany();
    await tx.cashSettings.upsert({
      where: { id: "default" },
      create: { id: "default", openingBalance: 0, companyName: "" },
      update: { openingBalance: 0, companyName: "" },
    });
    await tx.cashCategory.createMany({
      data: DEFAULT_CASH_CATEGORIES.map((item, index) => ({
        name: item.name,
        flowType: item.flowType,
        sortOrder: index,
      })),
    });
    await tx.cashPaymentMethod.createMany({
      data: DEFAULT_PAYMENT_METHODS.map((name, index) => ({
        name,
        sortOrder: index,
      })),
    });
  });

  const after = await Promise.all([
    prisma.cashTransaction.count(),
    prisma.cashCategory.count(),
    prisma.cashPaymentMethod.count(),
    prisma.cashSettings.findUnique({ where: { id: "default" } }),
  ]);

  console.log("\nCaixa resetado para uso do cliente:");
  console.log(`- Lançamentos: ${after[0]}`);
  console.log(`- Categorias padrão: ${after[1]}`);
  console.log(`- Formas de pagamento padrão: ${after[2]}`);
  console.log(`- Saldo inicial: ${after[3]?.openingBalance ?? 0}`);

  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
