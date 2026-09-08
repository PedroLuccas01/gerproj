import type { CashFlowType } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const DEFAULT_CASH_CATEGORIES: Array<{ name: string; flowType: CashFlowType }> = [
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

export const DEFAULT_PAYMENT_METHODS = [
  "PIX",
  "Transferência / TED",
  "Boleto",
  "Dinheiro",
  "Cartão débito",
  "Cartão crédito",
  "Débito em conta",
];

export async function ensureCashSeed() {
  await prisma.cashSettings.upsert({
    where: { id: "default" },
    create: { id: "default" },
    update: {},
  });

  const categoryCount = await prisma.cashCategory.count();
  if (categoryCount === 0) {
    await prisma.cashCategory.createMany({
      data: DEFAULT_CASH_CATEGORIES.map((item, index) => ({
        name: item.name,
        flowType: item.flowType,
        sortOrder: index,
      })),
    });
  }

  const methodCount = await prisma.cashPaymentMethod.count();
  if (methodCount === 0) {
    await prisma.cashPaymentMethod.createMany({
      data: DEFAULT_PAYMENT_METHODS.map((name, index) => ({
        name,
        sortOrder: index,
      })),
    });
  }
}
