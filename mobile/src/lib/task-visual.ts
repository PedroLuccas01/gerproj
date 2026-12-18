import { Ionicons } from "@expo/vector-icons";

export type TaskVisual = {
  category: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
  cardBg: string;
  iconBg: string;
  tagBg: string;
};

type Palette = {
  accent: string;
  lightCard: string;
  darkCard: string;
  lightIcon: string;
  darkIcon: string;
};

type Rule = {
  keys: string[];
  category: string;
  icon: keyof typeof Ionicons.glyphMap;
  palette: Palette;
};

function fold(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function hasAny(haystack: string, keys: string[]) {
  return keys.some((key) => haystack.includes(key));
}

const PALETTE = {
  blue: {
    accent: "#2563EB",
    lightCard: "#EFF6FF",
    darkCard: "#0B1A33",
    lightIcon: "#DBEAFE",
    darkIcon: "rgba(37,99,235,0.28)",
  },
  amber: {
    accent: "#D97706",
    lightCard: "#FFFBEB",
    darkCard: "#2A1B08",
    lightIcon: "#FDE68A",
    darkIcon: "rgba(217,119,6,0.28)",
  },
  violet: {
    accent: "#7C3AED",
    lightCard: "#F5F3FF",
    darkCard: "#1C1333",
    lightIcon: "#DDD6FE",
    darkIcon: "rgba(124,58,237,0.28)",
  },
  teal: {
    accent: "#0D9488",
    lightCard: "#F0FDFA",
    darkCard: "#0B2422",
    lightIcon: "#99F6E4",
    darkIcon: "rgba(13,148,136,0.28)",
  },
  indigo: {
    accent: "#4F46E5",
    lightCard: "#EEF2FF",
    darkCard: "#14132F",
    lightIcon: "#C7D2FE",
    darkIcon: "rgba(79,70,229,0.28)",
  },
  rose: {
    accent: "#E11D48",
    lightCard: "#FFF1F2",
    darkCard: "#2A1016",
    lightIcon: "#FECDD3",
    darkIcon: "rgba(225,29,72,0.28)",
  },
  cyan: {
    accent: "#0891B2",
    lightCard: "#ECFEFF",
    darkCard: "#0A242C",
    lightIcon: "#A5F3FC",
    darkIcon: "rgba(8,145,178,0.28)",
  },
  orange: {
    accent: "#EA580C",
    lightCard: "#FFF7ED",
    darkCard: "#2A1608",
    lightIcon: "#FED7AA",
    darkIcon: "rgba(234,88,12,0.28)",
  },
  green: {
    accent: "#059669",
    lightCard: "#ECFDF5",
    darkCard: "#0C241B",
    lightIcon: "#A7F3D0",
    darkIcon: "rgba(5,150,105,0.28)",
  },
  slate: {
    accent: "#475569",
    lightCard: "#F8FAFC",
    darkCard: "#141414",
    lightIcon: "#E2E8F0",
    darkIcon: "rgba(148,163,184,0.22)",
  },
} as const satisfies Record<string, Palette>;

/** Regras mais especificas primeiro. */
const RULES: Rule[] = [
  {
    keys: ["esteira de retorno", "esteira retorno", "retorno"],
    category: "ESTEIRA RETORNO",
    icon: "repeat-outline",
    palette: PALETTE.teal,
  },
  {
    keys: ["sensor", "sensores", "fotoeletrico", "indutivo", "capacitivo", "ultrasson"],
    category: "SENSORES",
    icon: "radio-outline",
    palette: PALETTE.indigo,
  },
  {
    keys: ["acm", "acms", "fachada", "revestimento"],
    category: "ACM / FACHADA",
    icon: "business-outline",
    palette: PALETTE.violet,
  },
  {
    keys: [
      "painel eletrico",
      "paineis eletricos",
      "quadro eletrico",
      "quadro de comando",
      "eletrico",
      "eletrica",
      "fiacao",
      "cabeamento",
      "disjuntor",
      "inversor",
    ],
    category: "ELETRICA",
    icon: "flash-outline",
    palette: PALETTE.amber,
  },
  {
    keys: ["esteira", "esteiras", "transportador", "correia"],
    category: "MECANICA / ESTEIRAS",
    icon: "git-network-outline",
    palette: PALETTE.blue,
  },
  {
    keys: ["solda", "soldagem", "soldering", "welding"],
    category: "SOLDA",
    icon: "flame-outline",
    palette: PALETTE.orange,
  },
  {
    keys: ["pneumatic", "cilindro", "valvula", "ar comprimido"],
    category: "PNEUMATICA",
    icon: "git-commit-outline",
    palette: PALETTE.cyan,
  },
  {
    keys: ["hidraulic", "bomba", "oleo"],
    category: "HIDRAULICA",
    icon: "water-outline",
    palette: PALETTE.cyan,
  },
  {
    keys: ["clp", "plc", "ihm", "hmi", "scada", "programacao", "software", "firmware"],
    category: "AUTOMACAO",
    icon: "code-slash-outline",
    palette: PALETTE.cyan,
  },
  {
    keys: ["hardware", "placa", "cpu", "raspberry"],
    category: "HARDWARE",
    icon: "hardware-chip-outline",
    palette: PALETTE.indigo,
  },
  {
    keys: ["rede", "ethernet", "wifi", "comunicacao", "modbus", "profinet"],
    category: "REDE",
    icon: "wifi-outline",
    palette: PALETTE.blue,
  },
  {
    keys: ["compra", "cotacao", "fornecedor", "pedido de compra"],
    category: "COMPRAS",
    icon: "cart-outline",
    palette: PALETTE.green,
  },
  {
    keys: ["teste", "testes", "comissionamento", "validacao", "ensaio"],
    category: "TESTES",
    icon: "flask-outline",
    palette: PALETTE.violet,
  },
  {
    keys: ["documentacao", "manual", "as built", "as-built", "relatorio"],
    category: "DOCUMENTACAO",
    icon: "document-text-outline",
    palette: PALETTE.slate,
  },
  {
    keys: ["seguranca", "emergencia", "nr-12", "nr12", "protecao"],
    category: "SEGURANCA",
    icon: "shield-checkmark-outline",
    palette: PALETTE.rose,
  },
  {
    keys: ["suporte", "suportes", "fixar", "estrutura", "mecanica", "montagem", "parafuso"],
    category: "MECANICA",
    icon: "construct-outline",
    palette: PALETTE.blue,
  },
];

const FALLBACK_PALETTES: Palette[] = [
  PALETTE.blue,
  PALETTE.amber,
  PALETTE.violet,
  PALETTE.teal,
  PALETTE.indigo,
  PALETTE.orange,
  PALETTE.cyan,
  PALETTE.green,
];

function hashTitle(title: string) {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function toVisual(category: string, icon: keyof typeof Ionicons.glyphMap, palette: Palette, dark: boolean): TaskVisual {
  return {
    category,
    icon,
    accent: palette.accent,
    cardBg: dark ? palette.darkCard : palette.lightCard,
    iconBg: dark ? palette.darkIcon : palette.lightIcon,
    tagBg: dark ? palette.darkIcon : palette.lightIcon,
  };
}

export function classifyTaskVisual(title: string, dark: boolean): TaskVisual {
  const haystack = fold(title);

  for (const rule of RULES) {
    if (hasAny(haystack, rule.keys)) {
      return toVisual(rule.category, rule.icon, rule.palette, dark);
    }
  }

  const palette = FALLBACK_PALETTES[hashTitle(haystack) % FALLBACK_PALETTES.length];
  return toVisual("ATIVIDADE", "clipboard-outline", palette, dark);
}

export function taskProgressStatus(progress: number) {
  if (progress >= 100) return "Concluido";
  if (progress >= 85) return "Proximo da conclusao";
  if (progress > 0) return "Em andamento";
  return "Nao iniciado";
}
