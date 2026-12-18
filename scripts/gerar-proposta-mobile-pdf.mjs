import fs from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";

const fases = [
  {
    id: "1",
    nome: "App base + mesmo banco do web",
    valor: 1850,
    inclui:
      "Estrutura mobile, login, navegacao, telas principais, Iniciar/Finalizar jornada pelas APIs atuais, builds de teste EAS, ambiente Apple para publicacao de app (custo). Montar toda a base web para mobile.",
  },
  {
    id: "2",
    nome: "Locais de trabalho + geofence + aviso",
    valor: 250,
    inclui:
      "Cadastro de locais no web, raio no mapa, notificacao \"Iniciar Jornada?\" ao chegar, vinculo com o ponto.",
  },
  {
    id: "3",
    nome: "Notificacoes push no celular",
    valor: 250,
    inclui:
      "Tokens do aparelho, push das notificacoes ja existentes no sistema, abertura na tela certa.",
  },
  {
    id: "4",
    nome: "Login biometrico do aparelho",
    valor: 500,
    inclui: "Face ID / digital apos o primeiro login, sessao segura no aparelho.",
  },
  {
    id: "5",
    nome: "Captura facial (foto de evidencia)",
    valor: 150,
    inclui:
      "Ao confirmar Iniciar Jornada, captura a foto, envia ao storage e vincula no registro de ponto.",
  },
];

const total = 3000;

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

doc.setFillColor(22, 58, 95);
doc.rect(0, 0, pageW, 28, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(16);
doc.text("PDEF Soft / Capsula", margin, 12);
doc.setFont("helvetica", "normal");
doc.setFontSize(10);
doc.text("Orcamento - Atualizacao Mobile Nativo", margin, 20);
y = 36;

body("Cliente: Capsula / gestao de projetos PDEF Soft");
body("Base: aplicacao web ja entregue (R$ 3.500,00)");
body(`Valor total desta atualizacao: ${money(total)}`);
line();

title("1. Contexto");
body(
  "A aplicacao web ja foi vendida e entregue por R$ 3.500,00. Este orcamento cobre a evolucao para um app mobile nativo, integrado ao mesmo banco e as mesmas APIs do sistema web, sem recriar o produto.",
);
body(
  "O app fica linkado ao web: jornada, projetos, notificacoes e cadastros continuam no banco atual. O que o funcionario fizer no celular aparece no painel web.",
);

title("2. Premissas");
body("- Reaproveitamento das APIs e regras ja existentes no web.");
body("- Entrega com builds instalaveis (EAS).");
body("- Android: envio de arquivo de instalacao (APK).");
body(
  "- iOS: distribuicao via TestFlight / ambiente Apple (custo da conta Apple Developer a cargo do cliente, cerca de US$ 99/ano).",
);
body("- Captura facial nesta proposta e foto de evidencia, sem reconhecimento por IA.");

title("3. Resumo do investimento");
ensureSpace(20);
doc.setFillColor(241, 245, 249);
doc.rect(margin, y - 4, contentW, 14, "F");
doc.setFont("helvetica", "bold");
doc.setFontSize(12);
doc.setTextColor(22, 58, 95);
doc.text(`Total: ${money(total)}`, margin + 3, y + 4);
y += 16;

title("4. Detalhamento por fase");
for (const fase of fases) {
  ensureSpace(24);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(22, 58, 95);
  doc.text(`Fase ${fase.id} - ${fase.nome}`, margin, y);
  y += 5;
  doc.setFont("helvetica", "bold");
  doc.setTextColor(30, 41, 59);
  doc.text(money(fase.valor), margin, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.setTextColor(71, 85, 105);
  const lines = doc.splitTextToSize(fase.inclui, contentW);
  doc.text(lines, margin, y);
  y += lines.length * 4.5 + 4;
}

ensureSpace(18);
doc.setFillColor(22, 58, 95);
doc.rect(margin, y - 3, contentW, 10, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(11);
doc.text(`TOTAL  ${money(total)}`, margin + 3, y + 3.5);
y += 14;

title("5. Entregaveis");
body("- App mobile com a base do web (login, navegacao e telas principais).");
body("- Iniciar e Finalizar jornada linkados ao sistema atual.");
body("- Cadastro de locais, geofence e aviso \"Iniciar Jornada?\".");
body("- Notificacoes push no celular.");
body("- Login biometrico do aparelho.");
body("- Captura facial de evidencia na batida de ponto.");
body("- Builds de teste/instalacao para Android e fluxo Apple para iOS.");

title("6. Fora do escopo");
body("- Publicacao aberta na App Store / Play Store para o publico geral (se solicitada depois, orcar a parte).");
body("- Conta Apple Developer (~US$ 99/ano) e Google Play (~US$ 25 taxa unica), a cargo do cliente.");
body("- Reconhecimento facial com IA / face match.");

title("7. Prazo estimado");
body("Estimativa: 3 semanas.");

line();
body("Validade da proposta: 30 dias.", { bold: true });
body(
  "Documento comercial de atualizacao do PDEF Soft. Nao substitui contrato.",
  { size: 9, color: 100, colorG: 116, colorB: 139 },
);

const outDir = path.join(process.cwd(), "docs");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "Orcamento_App_Mobile_PDEF_Soft.pdf");
fs.writeFileSync(outPath, Buffer.from(doc.output("arraybuffer")));

for (const file of ["_pdf_page_1.png", "_pdf_page_2.png"]) {
  const full = path.join(outDir, file);
  if (fs.existsSync(full)) fs.unlinkSync(full);
}

console.log(JSON.stringify({ outPath, total }));
