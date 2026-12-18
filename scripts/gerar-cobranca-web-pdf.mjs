import fs from "node:fs";
import path from "node:path";
import { jsPDF } from "jspdf";

const blocos = [
  {
    titulo: "Melhorias na aplicacao web",
    valor: 300,
    itens: [
      "Desenvolvimento de uma nova aba para gestao dos custos dos funcionarios, com cadastro de salarios e calculo do custo por hora e por dia de cada colaborador, permitindo utilizar essas informacoes como base para os orcamentos dos projetos.",
      "Implementacao de um botao para captura de fotos diretamente na area de anexos da aplicacao.",
      "Integracao das funcionalidades existentes, testes e ajustes necessarios para garantir o funcionamento.",
    ],
  },
  {
    titulo: "Controle de jornada e analiticos de custos",
    valor: 300,
    itens: [
      "Controle de entrada e saida (iniciar / finalizar jornada).",
      "Utilizacao dos dados registrados para analiticos de custos.",
    ],
  },
];

const total = blocos.reduce((sum, b) => sum + b.valor, 0);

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
doc.text("Cobranca - Evolucoes do sistema web", margin, 20);
y = 36;

body("Cliente: Capsula / gestao de projetos PDEF Soft");
body("Referencia: evolucoes entregues no sistema web do projeto");
body(`Valor total desta cobranca: ${money(total)}`);
line();

title("1. Contexto");
body(
  "Documento de cobranca referente a evolucoes desenvolvidas e integradas no sistema web do PDEF Soft, complementares a entrega original do projeto.",
);

title("2. Itens cobrados");

for (const [index, bloco] of blocos.entries()) {
  ensureSpace(36);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(22, 58, 95);
  doc.text(`${index + 1}. ${bloco.titulo}`, margin, y);
  y += 6;

  for (const item of bloco.itens) {
    ensureSpace(12);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    const lines = doc.splitTextToSize(`- ${item}`, contentW);
    doc.text(lines, margin, y);
    y += lines.length * 4.5 + 2;
  }

  ensureSpace(10);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(30, 41, 59);
  doc.text(`Valor do desenvolvimento: ${money(bloco.valor)}`, margin, y);
  y += 8;
  line();
}

ensureSpace(18);
doc.setFillColor(22, 58, 95);
doc.rect(margin, y - 3, contentW, 10, "F");
doc.setTextColor(255, 255, 255);
doc.setFont("helvetica", "bold");
doc.setFontSize(11);
doc.text(`TOTAL  ${money(total)}`, margin + 3, y + 3.5);
y += 14;

title("3. Resumo");
body(`1) Gestao de custos, captura de fotos e integracao — ${money(300)}`);
body(`2) Controle de entrada/saida e analiticos de custos — ${money(300)}`);
body(`Total a cobrar: ${money(total)}`, { bold: true });

title("4. Pagamento");
body("PIX (celular): (92) 99421-7006");
body("Chave: 92994217006", { bold: true });

line();
body("Documento comercial de cobranca do PDEF Soft. Nao substitui nota fiscal.", {
  size: 9,
  color: 100,
  colorG: 116,
  colorB: 139,
});

const outDir = path.join(process.cwd(), "docs");
fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, "Cobranca_Evolucoes_Web_PDEF_Soft.pdf");
fs.writeFileSync(outPath, Buffer.from(doc.output("arraybuffer")));

console.log(JSON.stringify({ outPath, total }));
