/** Esquema (outline) de símbolos por lenguaje, por líneas y sin dependencias del editor. */

export interface OutlineItem {
  label: string;
  line: number;
  level: number;
  kind: string;
}

interface Rule {
  pattern: RegExp;
  kind: string;
  labelGroup?: number;
}

const MARKDOWN_RULE: Rule = { pattern: /^(#{1,6})\s+(.+?)\s*#*\s*$/, kind: 'heading', labelGroup: 2 };

const PYTHON_RULES: Rule[] = [
  { pattern: /^(\s*)(?:async\s+)?def\s+([A-Za-z_]\w*)\s*\(/, kind: 'function', labelGroup: 2 },
  { pattern: /^(\s*)class\s+([A-Za-z_]\w*)/, kind: 'class', labelGroup: 2 },
];

const RUST_RULES: Rule[] = [
  { pattern: /^(\s*)(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?fn\s+([A-Za-z_]\w*)/, kind: 'function', labelGroup: 2 },
  { pattern: /^(\s*)(?:pub(?:\([^)]*\))?\s+)?(struct|enum|trait|union)\s+([A-Za-z_]\w*)/, kind: 'type', labelGroup: 3 },
  { pattern: /^(\s*)(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z_]\w*)/, kind: 'module', labelGroup: 2 },
  { pattern: /^(\s*)impl(?:<[^>]*>)?\s+(?:[A-Za-z_]\w*(?:<[^>]*>)?\s+for\s+)?([A-Za-z_]\w*)/, kind: 'impl', labelGroup: 2 },
];

const JS_TS_RULES: Rule[] = [
  { pattern: /^(\s*)(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/, kind: 'function', labelGroup: 2 },
  { pattern: /^(\s*)(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/, kind: 'class', labelGroup: 2 },
  { pattern: /^(\s*)(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/, kind: 'interface', labelGroup: 2 },
  { pattern: /^(\s*)(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=/, kind: 'type', labelGroup: 2 },
  { pattern: /^(\s*)(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/, kind: 'function', labelGroup: 2 },
];

const C_LIKE_RULES: Rule[] = [
  { pattern: /^(\s*)(?:(?:public|private|protected|static|final|abstract|virtual|inline|extern|const|async|override|synchronized|export)\s+)*(?:[\w:<>,\[\]*&]+\s+)+([A-Za-z_~][\w:~]*)\s*\([^;]*\)\s*(?:const\s*)?(?:override\s*)?\{?\s*$/, kind: 'function', labelGroup: 1 },
  { pattern: /^(\s*)(?:typedef\s+)?(?:class|struct|interface|enum|namespace)\s+([A-Za-z_]\w*)/, kind: 'type', labelGroup: 2 },
];

const GO_RULES: Rule[] = [
  { pattern: /^(\s*)func\s+(?:\([^)]*\)\s*)?([A-Za-z_]\w*)\s*\(/, kind: 'function', labelGroup: 2 },
  { pattern: /^(\s*)type\s+([A-Za-z_]\w*)\s+(?:struct|interface)/, kind: 'type', labelGroup: 2 },
];

const PHP_RULES: Rule[] = [
  { pattern: /^(\s*)(?:(?:public|private|protected|static|abstract|final)\s+)*function\s+&?\s*([A-Za-z_]\w*)\s*\(/, kind: 'function', labelGroup: 2 },
  { pattern: /^(\s*)(?:abstract\s+|final\s+)?(?:class|interface|trait)\s+([A-Za-z_]\w*)/, kind: 'type', labelGroup: 2 },
];

const RUBY_RULES: Rule[] = [
  { pattern: /^(\s*)def\s+(?:self\.)?([A-Za-z_]\w*[?!]?)/, kind: 'function', labelGroup: 2 },
  { pattern: /^(\s*)(?:class|module)\s+([A-Za-z_]\w*)/, kind: 'type', labelGroup: 2 },
];

const LUA_RULES: Rule[] = [
  { pattern: /^(\s*)(?:local\s+)?function\s+([A-Za-z_][\w.:]*)/, kind: 'function', labelGroup: 2 },
];

const RULES: Record<string, Rule[]> = {
  python: PYTHON_RULES,
  rust: RUST_RULES,
  javascript: JS_TS_RULES,
  typescript: JS_TS_RULES,
  c: C_LIKE_RULES,
  cpp: C_LIKE_RULES,
  java: C_LIKE_RULES,
  csharp: C_LIKE_RULES,
  go: GO_RULES,
  php: PHP_RULES,
  ruby: RUBY_RULES,
  lua: LUA_RULES,
};

/** Extrae los símbolos principales de un documento para el panel Esquema. */
export function outlineFor(languageId: string, text: string): OutlineItem[] {
  if (!text) {
    return [];
  }
  const lines = text.split(/\r?\n/);
  const items: OutlineItem[] = [];
  if (languageId === 'markdown') {
    let inFence = false;
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) {
        continue;
      }
      const match = MARKDOWN_RULE.pattern.exec(line);
      if (match) {
        items.push({
          label: match[2].trim(),
          line: index + 1,
          level: match[1].length,
          kind: 'heading',
        });
      }
    }
    return items;
  }
  const rules = RULES[languageId];
  if (!rules) {
    return [];
  }
  for (let index = 0; index < lines.length && items.length < 500; index += 1) {
    const line = lines[index];
    if (!line.trim()) {
      continue;
    }
    for (const rule of rules) {
      const match = rule.pattern.exec(line);
      if (match) {
        const indent = (match[1] ?? '').replace(/\t/g, '    ').length;
        items.push({
          label: match[rule.labelGroup ?? 1],
          line: index + 1,
          level: Math.min(4, Math.floor(indent / 2) + 1),
          kind: rule.kind,
        });
        break;
      }
    }
  }
  return items;
}
