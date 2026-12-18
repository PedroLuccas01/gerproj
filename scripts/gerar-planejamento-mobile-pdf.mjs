import fs from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";

const pacotesMigracao = [
  {
    id: "1",
    dia: "Dia 1 — manha",
    titulo: "Base do app, login e navegacao",
    valor: 300,
    atividades: [
      "Criar estrutura do aplicativo Android.",
      "Tela de login integrada ao mesmo usuario/senha do sistema web.",
      "Sessao autenticada e regras de permissao (gestao / admin).",
      "Menu e navegacao principal espelhando o sistema atual.",
      "Conexao com o mesmo banco e as mesmas APIs ja usadas no web.",
    ],
  },
  {
    id: "2",
    dia: "Dia 1 — tarde",
    titulo: "Entregas, atividades e jornada",
    valor: 300,
    atividades: [
      "Tela de Entregas (painel principal) no celular.",
      "Minhas Atividades com status, filtros e acompanhamento.",
      "Iniciar e Finalizar jornada (entrada/saida) linkados ao web.",
      "Ajustes de layout para uso em tela de celular.",
    ],
  },
  {
    id: "3",
    dia: "Dia 2 — manha",
    titulo: "Projetos, cronograma e anexos",
    valor: 300,
    atividades: [
      "Listagem e detalhe de projetos.",
      "Cronograma / atividades do projeto em visualizacao mobile.",
      "Comentarios do projeto.",
      "Anexos e captura de fotos na area de anexos.",
      "Historico do projeto acessivel no app.",
    ],
  },
  {
    id: "4",
    dia: "Dia 2 — tarde",
    titulo: "Gestao, custos, testes e APK",
    valor: 300,
    atividades: [
      "Telas de Colaboradores e Clientes.",
      "Burndown e Historico geral.",
      "Custos (salarios / custo hora-dia) e Caixa, conforme permissao.",
      "Integracao final, testes de fluxo e correcoes.",
      "Geracao do APK Android instalavel para o cliente.",
    ],
  },
];

const pacotesPos = [
  {
    id: "5",
    titulo: "Fabricas, localizacao e inicio automatico de projeto",
    valor: 300,
    atividades: [
      "Cadastro de fabricas com localizacao (coordenadas / endereco).",
      "Vinculo da fabrica aos projetos correspondentes.",
      "Monitoramento de localizacao do colaborador no celular.",
      "Quando a localizacao bater com a fabrica do projeto em que o usuario esta alocado, dispara notificacao pedindo para iniciar o projeto.",
      "Se a mesma fabrica/local tiver mais de um projeto e o usuario estiver nos dois, exibe a lista para ele escolher em qual iniciar.",
    ],
  },
  {
    id: "6",
    titulo: "Notificacoes na barra do celular",
    valor: 300,
    atividades: [
      "Levar todas as notificacoes ja existentes no sistema web para a barra de notificacao do Android.",
      "Push no aparelho com abertura na tela correta do app.",
      "Registro do token do dispositivo e sincronizacao com o usuario logado.",
      "Testes dos alertas principais (projetos, jornada, comentarios e demais avisos atuais).",
    ],
  },
  {
    id: "7",
    titulo: "Open Finance — ITAU Empresas via Openi",
    valor: 500,
    atividades: [
      "Integracao com a Openi para leitura de entradas e saidas da conta ITAU Empresas.",
      "Fluxo de consentimento/conexao da conta bancaria pelo titular.",
      "Sincronizacao automatica das movimentacoes (credito/debito) para o modulo de Caixa.",
      "Evitar duplicidade de lancamentos e permitir revisao antes de confirmar no caixa.",
      "Testes com a conta ITAU Empresas do cliente.",
    ],
  },
];

const totalMigracao = pacotesMigracao.reduce((sum, p) => sum + p.valor, 0);
const totalPos = pacotesPos.reduce((sum, p) => sum + p.valor, 0);
const totalGeral = totalMigracao + totalPos;

function money(value) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  });
}

const doc = new jsPDF({ unit: "mm", format: "a4" });
const pageW = doc.internal.pageSize.getWidth();
const margin = 16;
const contentW = pageW - margin * 2;
let y = 18;

function ensureSpace(needed) {
  if (y + needed > 280) {
    doc.addPage();
    y = 18;
  }
}

function title(text) {
  ensureSpace(10);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(22, 58, 95);
  doc.text(text, margin, y);
  y += 7;
}

function body(text, opts = {}) {
  ensureSpace(8);
  doc.setFont("helvetica", opts.bold ? "bold" : "normal");
  doc.setFontSize(opts.size ?? 10);
  doc.setTextColor(opts.color ?? 40, opts.colorG ?? 40, opts.colorB ?? 40);
  const lines = doc.splitTextToSize(text, contentW);
  doc.text(lines, margin, y);
  y += lines.length * (opts.lh ?? 5) + (opts.after ?? 2);
}

function line() {
  ensureSpace(4);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageW - margin, y);
  y += 5;
}

function renderPacote(pacote, subtitle) {
  ensureSpace(40);
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y - 4, contentW, 11, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(22, 58, 95);
  doc.text(
    `Pacote ${pacote.id}  ·  ${subtitle}  ·  ${money(pacote.valor)}`,
    margin + 2,
    y + 3,
  );
  y += 12;

  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text(pacote.titulo, margin, y);
  y += 5;

  for (const atividade of pacote.atividades) {
    ensureSpace(8);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    const lines = doc.splitTextToSize(`- ${atividade}`, contentW);
    doc.text(lines, margin, y);
    y += lines.length * 4.3 + 1.5;
  }
  y += 3;
}

doc.setFillColor(22, 58, 95);
doc.rect(0, 0, pageW, 28, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(16);
doc.text("PDEF Soft / Capsula", margin, 12);
doc.setFont("helvetica", "normal");
doc.setFontSize(10);
doc.text("Planejamento - App Mobile Android + evolucoes", margin, 20);
y = 36;

body("Cliente: Capsula / gestao de projetos PDEF Soft");
body("Objetivo: migrar o sistema web para app Android e evoluir com localizacao, push e Open Finance");
body(
  `Investimento total: ${money(totalGeral)}  ·  Fase 1 (migracao): 2 dias  ·  Fase 2: apos a migracao`,
);
line();

title("1. Objetivo");
body(
  "Entregar um aplicativo Android com as mesmas funcionalidades do sistema web atual, usando o mesmo banco de dados e as mesmas regras de negocio. Em seguida, evoluir o app com fabricas/localizacao, notificacoes nativas no celular e integracao de extrato bancario (ITAU Empresas) via Openi.",
);
body("Entrega da Fase 1: APK Android instalavel, pronto para uso pela equipe.");

title("2. Premissas");
body("- Reaproveitamento total das APIs e do banco ja existentes.");
body("- App Android com as telas e fluxos equivalentes ao web.");
body("- Permissoes mantidas (colaborador, gestao e admin).");
body("- Sem recriar o produto: e a mesma aplicacao, em formato mobile.");
body("- Open Finance: leitura de entradas e saidas (extrato). Sem iniciar pagamentos nesta etapa.");
body(
  "- Mensalidade da Openi (provedor de Open Finance) e de responsabilidade do cliente, fora deste orcamento.",
);
body("- Fora deste escopo: publicacao nas lojas (Play Store / App Store).");

title("3. Escopo funcional — Fase 1 (migracao)");
body("- Login, sessao e perfil.");
body("- Entregas (painel principal).");
body("- Minhas Atividades.");
body("- Projetos, detalhe, cronograma, comentarios, anexos e historico.");
body("- Burndown.");
body("- Colaboradores e Clientes.");
body("- Custos e Caixa (conforme permissao).");
body("- Historico geral.");
body("- Controle de entrada/saida (iniciar e finalizar jornada).");

title("4. Cronograma — Fase 1 (2 dias)");
body(
  "A migracao esta organizada em 4 pacotes de atualizacao (R$ 300,00 cada), dois por dia.",
  { after: 4 },
);

for (const pacote of pacotesMigracao) {
  renderPacote(pacote, pacote.dia);
}

ensureSpace(18);
doc.setFillColor(22, 58, 95);
doc.rect(margin, y - 3, contentW, 10, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(11);
doc.text(`SUBTOTAL FASE 1  ${money(totalMigracao)}`, margin + 3, y + 3.5);
y += 14;

title("5. Fase 2 — Evolucoes apos a migracao");
body(
  "Pacotes executados depois do APK da Fase 1 estar entregue e validado. Ordem sugerida: localizacao, depois push, depois Open Finance.",
  { after: 4 },
);

for (const pacote of pacotesPos) {
  renderPacote(pacote, "apos a migracao");
}

ensureSpace(12);
doc.setFillColor(254, 243, 199);
doc.rect(margin, y - 3, contentW, 18, "F");
doc.setFont("helvetica", "bold");
doc.setFontSize(9.5);
doc.setTextColor(120, 53, 15);
doc.text("Importante — Open Finance / Openi", margin + 2, y + 2);
doc.setFont("helvetica", "normal");
const openiLines = doc.splitTextToSize(
  "O valor de R$ 500,00 cobre apenas a implantacao tecnica no PDEF Soft. A mensalidade da Openi (plano contratado pelo cliente, tipicamente a partir de R$ 279,90/mes) sera paga diretamente pelo cliente ao provedor.",
  contentW - 4,
);
doc.text(openiLines, margin + 2, y + 7);
y += 22;

ensureSpace(18);
doc.setFillColor(22, 58, 95);
doc.rect(margin, y - 3, contentW, 10, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(11);
doc.text(`SUBTOTAL FASE 2  ${money(totalPos)}`, margin + 3, y + 3.5);
y += 14;

title("6. Investimento consolidado");
ensureSpace(20);
doc.setFillColor(241, 245, 249);
doc.rect(margin, y - 4, contentW, 14, "F");
doc.setFont("helvetica", "bold");
doc.setFontSize(12);
doc.setTextColor(22, 58, 95);
doc.text(`Total geral: ${money(totalGeral)}`, margin + 3, y + 4);
y += 16;

body("Fase 1 — Migracao para Android:");
for (const pacote of pacotesMigracao) {
  body(`Pacote ${pacote.id} — ${pacote.titulo}: ${money(pacote.valor)}`, {
    size: 9.5,
    after: 1,
  });
}
body(`Subtotal Fase 1: ${money(totalMigracao)}`, { bold: true, after: 4 });

body("Fase 2 — Evolucoes:");
for (const pacote of pacotesPos) {
  body(`Pacote ${pacote.id} — ${pacote.titulo}: ${money(pacote.valor)}`, {
    size: 9.5,
    after: 1,
  });
}
body(`Subtotal Fase 2: ${money(totalPos)}`, { bold: true, after: 4 });
body(
  "Nao incluso: mensalidade Openi (pago pelo cliente ao provedor).",
  { size: 9.5, color: 120, colorG: 53, colorB: 15 },
);

ensureSpace(14);
doc.setFillColor(22, 58, 95);
doc.rect(margin, y - 3, contentW, 10, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(11);
doc.text(`TOTAL GERAL  ${money(totalGeral)}`, margin + 3, y + 3.5);
y += 14;

title("7. Entregaveis");
body("- APK Android com os modulos do sistema web (Fase 1).");
body("- Cadastro de fabricas/localizacao e aviso para iniciar projeto no local (Fase 2).");
body("- Notificacoes do sistema na barra de notificacao do celular (Fase 2).");
body("- Extrato ITAU Empresas (entradas/saidas) no Caixa via Openi (Fase 2).");
body("- Integracao com o mesmo banco e APIs do web em todas as fases.");

title("8. Pagamento");
body("PIX (celular): (92) 99421-7006");
body("Chave: 92994217006", { bold: true });
body(
  `Sugestao Fase 1: ${money(600)} ao iniciar e ${money(600)} na entrega do APK.`,
);
body(
  `Sugestao Fase 2: pagamento por pacote na entrega de cada evolucao (${money(300)} + ${money(300)} + ${money(500)}).`,
);

line();
body("Validade deste planejamento: 15 dias.", { bold: true });
body(
  "Documento de planejamento e orcamento comercial. Nao substitui contrato nem nota fiscal.",
  { size: 9, color: 100, colorG: 116, colorB: 139 },
);

const outDir = path.join(process.cwd(), "docs");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "Planejamento_App_Mobile_Android_PDEF_Soft.pdf");
fs.writeFileSync(outPath, Buffer.from(doc.output("arraybuffer")));

console.log(
  JSON.stringify({
    outPath,
    totalMigracao,
    totalPos,
    totalGeral,
    pacotes: pacotesMigracao.length + pacotesPos.length,
  }),
);
