from pathlib import Path
import re

files = [
  Path("mobile/app/(app)/burndown.tsx"),
  Path("mobile/app/(app)/atividades.tsx"),
  Path("mobile/app/(app)/carga.tsx"),
  Path("mobile/app/(app)/clientes.tsx"),
  Path("mobile/app/(app)/historico.tsx"),
  Path("mobile/app/(app)/notificacoes.tsx"),
  Path("mobile/app/(app)/caixa.tsx"),
  Path("mobile/app/(app)/colaboradores.tsx"),
  Path("mobile/app/(app)/custos.tsx"),
  Path("mobile/app/(app)/projetos/index.tsx"),
  Path("mobile/app/(app)/projetos/[id].tsx"),
  Path("mobile/src/ui/Screen.tsx"),
]

for path in files:
    text = path.read_text(encoding="utf-8")
    if "function makeStyles(colors: ThemeColors)" in text:
        print("skip already", path)
        continue

    m = re.search(r'import \{ colors \} from ("[^"]+");', text)
    if not m:
        print("no colors import", path)
        continue
    colors_path = m.group(1).strip('"')
    if not colors_path.endswith("/theme"):
        print("unexpected", colors_path, path)
        continue
    ctx_path = colors_path + "/ThemeContext"
    type_path = colors_path

    text = text.replace(
        f'import {{ colors }} from "{colors_path}";',
        f'import type {{ ThemeColors }} from "{type_path}";\nimport {{ useTheme }} from "{ctx_path}";',
    )

    # ensure useMemo from react
    react_import = re.search(r'import \{([^}]+)\} from "react";', text)
    if react_import and "useMemo" not in react_import.group(1):
        inner = react_import.group(1).strip()
        text = text.replace(
            react_import.group(0),
            f'import {{ useMemo, {inner} }} from "react";',
            1,
        )
    elif 'from "react"' not in text:
        text = 'import { useMemo } from "react";\n' + text

    fm = re.search(r"export default function \w+\([^\)]*\) \{\n", text)
    if not fm:
        # Screen.tsx uses named export
        fm = re.search(r"export function Screen\([^\)]*\) \{\n", text)
    if not fm:
        print("no fn", path)
        continue
    if "const { colors } = useTheme()" not in text:
        text = text[: fm.end()] + "  const { colors } = useTheme();\n  const styles = useMemo(() => makeStyles(colors), [colors]);\n" + text[fm.end() :]

    sm = re.search(r"\nconst styles = StyleSheet\.create\(\{", text)
    if not sm:
        print("no stylesheet", path)
        continue
    text = text[: sm.start()] + "\nfunction makeStyles(colors: ThemeColors) {\n  return StyleSheet.create({" + text[sm.end() :]
    text = re.sub(r"\}\);\s*$", "});\n}\n", text)

    text = text.replace('backgroundColor: "#E8EEF5"', "backgroundColor: colors.secondaryBtn")
    text = text.replace('backgroundColor: "#E2E8F0"', "backgroundColor: colors.surface2")

    path.write_text(text, encoding="utf-8")
    print("updated", path)
