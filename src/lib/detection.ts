import { getLanguage } from '../languages/registry';

export interface DetectedSection {
  from: number;
  to: number;
  languageId: string;
}

interface Detector {
  id: string;
  patterns: Array<{ re: RegExp; score: number }>;
}

/** Patrones por lenguaje para reconocer texto sin extensión (o secciones dentro de un .txt). */
const DETECTORS: Detector[] = [
  {
    id: 'html',
    patterns: [
      { re: /^\s*<!DOCTYPE\s+html/i, score: 5 },
      { re: /<html[\s>]/i, score: 4 },
      { re: /<\/html>/i, score: 4 },
      { re: /<(body|head|div|span|p|a|h[1-6]|table|ul|ol|li|script|style|form|input|button|section|article|header|footer|nav|main|img|link|meta|title)(\s|>|\/)/i, score: 3 },
      { re: /<\/[a-z][\w-]*>/i, score: 2 },
    ],
  },
  {
    id: 'xml',
    patterns: [
      { re: /^\s*<\?xml\b/i, score: 5 },
      { re: /<([a-zA-Z][\w:-]*)[^>]*>.*<\/[a-zA-Z][\w:-]*>/, score: 1 },
      { re: /<\/?[a-zA-Z][\w:-]*(\s+[\w:-]+="[^"]*")*\s*\/?>/, score: 1 },
    ],
  },
  {
    id: 'css',
    patterns: [
      { re: /\b(color|background(-color)?|margin(-top|-bottom|-left|-right)?|padding(-top|-bottom|-left|-right)?|font-size|font-family|display|border(-radius)?|width|height|flex|grid-template[\w-]*)\s*:\s*[^;{}]+;/i, score: 4 },
      { re: /^\s*[.#]?[\w-]+(\s*[,>+~]\s*[.#]?[\w-]+)*\s*\{\s*$/ , score: 1 },
      { re: /@(media|import|keyframes|font-face)\b/i, score: 3 },
    ],
  },
  {
    id: 'typescript',
    patterns: [
      { re: /\b(interface|type|enum)\s+\w+\s*(=|\{|extends)/, score: 4 },
      { re: /:\s*(string|number|boolean|any|void|unknown|never|object)\b/, score: 3 },
      { re: /\bexport\s+(interface|type)\b/, score: 4 },
    ],
  },
  {
    id: 'javascript',
    patterns: [
      { re: /\bconsole\.(log|error|warn|info)\s*\(/, score: 4 },
      { re: /\b(const|let|var)\s+\w+\s*=/, score: 2 },
      { re: /=>\s*[{(]?/, score: 2 },
      { re: /\bfunction\s+\w*\s*\(/, score: 2 },
      { re: /\b(document|window)\.\w+/, score: 3 },
      { re: /\brequire\s*\(\s*['"]/, score: 3 },
      { re: /\bmodule\.exports\b/, score: 3 },
      { re: /\bimport\s+.*\s+from\s+['"]/, score: 4 },
      { re: /\bexport\s+(default|const|function|class)\b/, score: 3 },
      { re: /\bJSON\.(parse|stringify)\s*\(/, score: 3 },
    ],
  },
  {
    id: 'jsx',
    patterns: [
      { re: /\bclassName=/, score: 4 },
      { re: /\buse(State|Effect|Ref|Memo|Callback)\s*\(/, score: 5 },
      { re: /return\s*\(\s*<[A-Za-z]/, score: 5 },
    ],
  },
  {
    id: 'cs',
    patterns: [
      { re: /^\s*using\s+System(\.|;)/, score: 6 },
      { re: /^\s*using\s+[A-Z][\w.]*\s*;/, score: 3 },
      { re: /\bConsole\.(Write|WriteLine|ReadLine|Read)\b/, score: 6 },
      { re: /\bpublic\s+static\s+void\s+Main\s*\(/, score: 4 },
      { re: /\b(public|private|protected|internal)\s+(static\s+|sealed\s+|abstract\s+|partial\s+)*(class|struct|interface|record)\s+\w+/, score: 3 },
      { re: /\bnamespace\s+[\w.]+\s*[;{]/, score: 3 },
      { re: /\b(get|set)\s*\{\s*(get|set|return|\})/, score: 2 },
      { re: /\bvar\s+\w+\s*=\s*new\s+\w+/, score: 2 },
      { re: /\bstring\[\]\s+args\b/, score: 4 },
      { re: /\busing\s+static\b/, score: 3 },
    ],
  },
  {
    id: 'java',
    patterns: [
      { re: /^\s*import\s+java(x)?\./, score: 6 },
      { re: /^\s*import\s+[\w.]+\s*;/, score: 2 },
      { re: /\bpackage\s+[\w.]+\s*;/, score: 4 },
      { re: /\bSystem\.(out|err)\./, score: 6 },
      { re: /\bpublic\s+static\s+void\s+main\s*\(\s*String/, score: 4 },
      { re: /@Override\b/, score: 5 },
      { re: /\b(ArrayList|HashMap|HashSet|Scanner)\s*</, score: 3 },
      { re: /\bnew\s+(ArrayList|HashMap|Scanner|StringBuilder)\s*[<(]/, score: 3 },
      { re: /\bString\[\]\s+args\b/, score: 3 },
    ],
  },
  {
    id: 'vb',
    patterns: [
      { re: /^\s*(Public|Private|Friend|Protected)?\s*(Shared\s+)?(Sub|Function)\s+\w+/i, score: 4 },
      { re: /^\s*End\s+(Sub|Function|If|Class|Module|With|Select|Property|Try)\b/i, score: 4 },
      { re: /^\s*Dim\s+\w+\s+As\s+\w+/i, score: 4 },
      { re: /^\s*(Private|Public|Friend)\s+\w+\s+As\s+(String|Integer|Long|Boolean|Double|Object|Variant)\b/i, score: 4 },
      { re: /^\s*Option\s+Explicit\b/i, score: 5 },
      { re: /^\s*Attribute\s+VB_/i, score: 5 },
      { re: /^\s*MsgBox\s*\(/i, score: 4 },
      { re: /^\s*Module\s+\w+/i, score: 3 },
      { re: /^\s*(Set|Let)\s+\w+\s*=/i, score: 2 },
    ],
  },
  {
    id: 'python',
    patterns: [
      { re: /^\s*def\s+\w+\s*\(.*\)\s*:/, score: 5 },
      { re: /^\s*class\s+\w+(\(.*\))?\s*:/, score: 5 },
      { re: /^\s*(from\s+[\w.]+\s+)?import\s+[\w., ]+/, score: 3 },
      { re: /^\s*(if|elif|else|for|while|try|except|with|def|class)\b.*:\s*$/, score: 3 },
      { re: /\bprint\s*\(/, score: 2 },
      { re: /\bself\.\w+/, score: 4 },
      { re: /\b(True|False|None)\b/, score: 1 },
    ],
  },
  {
    id: 'cpp',
    patterns: [
      { re: /^\s*#include\s*[<"]/, score: 5 },
      { re: /\bstd::/, score: 4 },
      { re: /\busing\s+namespace\s+std\b/, score: 5 },
      { re: /\bint\s+main\s*\(/, score: 3 },
      { re: /\b(cout|cin|cerr)\s*(<<|>>)/, score: 5 },
      { re: /\b(vector|string|map|set)\s*</, score: 2 },
      { re: /\bnullptr\b/, score: 2 },
    ],
  },
  {
    id: 'php',
    patterns: [
      { re: /<\?php/, score: 6 },
      { re: /\$\w+\s*=/, score: 2 },
    ],
  },
  {
    id: 'sql',
    patterns: [
      { re: /^\s*(SELECT|INSERT\s+INTO|UPDATE|DELETE\s+FROM|CREATE\s+(TABLE|DATABASE|VIEW|INDEX)|ALTER\s+TABLE|DROP\s+TABLE)\b/i, score: 5 },
      { re: /\b(FROM|WHERE|JOIN|GROUP\s+BY|ORDER\s+BY|VALUES|INNER\s+JOIN|LEFT\s+JOIN)\b/i, score: 2 },
    ],
  },
  {
    id: 'rust',
    patterns: [
      { re: /\bfn\s+\w+\s*\(/, score: 4 },
      { re: /\blet\s+mut\b/, score: 5 },
      { re: /\bprintln!\s*\(/, score: 5 },
      { re: /\buse\s+std::/, score: 5 },
      { re: /\bimpl\b.*\{/, score: 3 },
      { re: /->\s*(Self|i32|u32|i64|u64|String)\b/, score: 3 },
    ],
  },
  {
    id: 'go',
    patterns: [
      { re: /\bpackage\s+main\b/, score: 5 },
      { re: /\bfunc\s+\w+\s*\(/, score: 4 },
      { re: /\bfmt\.(Print|Sprint|Errorf)/, score: 5 },
      { re: /:=/, score: 2 },
      { re: /^\s*import\s*\(/, score: 3 },
    ],
  },
  {
    id: 'bash',
    patterns: [
      { re: /^#!.*\b(bash|sh|zsh)\b/, score: 6 },
      { re: /^\s*(if|for|while)\s+\[\[?/, score: 4 },
      { re: /^\s*(fi|done|esac)\b/, score: 3 },
      { re: /^\s*echo\s+/, score: 1 },
    ],
  },
  {
    id: 'powershell',
    patterns: [
      { re: /\b(Get|Set|New|Remove|Write|Test|Select|Where|ForEach)-\w+/, score: 5 },
      { re: /^\s*param\s*\(/i, score: 3 },
    ],
  },
];

function isJson(text: string): boolean {
  const trimmed = text.trim();
  if (!/^[\[{]/.test(trimmed)) {
    return false;
  }
  try {
    JSON.parse(trimmed);
    return true;
  } catch {
    return false;
  }
}

/** Puntaje de una línea para cada lenguaje (solo lenguajes con puntaje > 0). */
export function scoreLine(line: string): Record<string, number> {
  const scores: Record<string, number> = {};
  if (!line.trim()) {
    return scores;
  }
  for (const detector of DETECTORS) {
    let total = 0;
    for (const pattern of detector.patterns) {
      if (pattern.re.test(line)) {
        total += pattern.score;
      }
    }
    if (total > 0) {
      scores[detector.id] = total;
    }
  }
  return scores;
}

/** Ordena los puntajes; en empate gana el lenguaje preferido (el bloque actual). */
function ranked(scores: Record<string, number>, preferred?: string): Array<{ id: string; score: number }> {
  return Object.entries(scores)
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || (a.id === preferred ? -1 : b.id === preferred ? 1 : 0));
}

/**
 * Reconoce el lenguaje de un texto corto (pegado o selección).
 * Devuelve `text` si no hay señales suficientes.
 */
export function detectLanguageOfText(text: string): string {
  if (!text.trim()) {
    return 'text';
  }
  if (isJson(text)) {
    return 'json';
  }
  const totals: Record<string, number> = {};
  for (const line of text.split(/\r?\n/)) {
    for (const [id, score] of Object.entries(scoreLine(line))) {
      totals[id] = (totals[id] ?? 0) + score;
    }
  }
  const top = ranked(totals)[0];
  if (!top || top.score < 3) {
    return 'text';
  }
  // Si hay dos señales fuertes, el lenguaje debe existir en el registro.
  return getLanguage(top.id).id === top.id ? top.id : 'text';
}

/**
 * Divide un texto en secciones por lenguaje. Las secciones sin lenguaje
 * reconocido se omiten (quedan como texto plano).
 */
export function detectSections(text: string): DetectedSection[] {
  const lines = text.split('\n');
  const offsets: number[] = [];
  let position = 0;
  for (const line of lines) {
    offsets.push(position);
    position += line.length + 1;
  }
  const perLine = lines.map((line) => scoreLine(line.replace(/\r$/, '')));

  interface Block {
    languageId: string;
    score: number;
    startLine: number;
    endLine: number;
  }
  const blocks: Block[] = [];
  let current: Block | null = null;
  const flush = () => {
    if (current) {
      blocks.push(current);
      current = null;
    }
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const blank = line.trim() === '';
    const scores = perLine[index];
    if (blank) {
      if (current) {
        current.endLine = index;
      }
      continue;
    }
    if (!current) {
      const top: { id: string; score: number } | undefined = ranked(scores)[0];
      current = {
        languageId: top && top.score >= 1 ? top.id : 'text',
        score: top ? top.score : 0,
        startLine: index,
        endLine: index,
      };
      continue;
    }
    const top: { id: string; score: number } | undefined = ranked(scores, current.languageId)[0];
    if (current.languageId === 'text') {
      if (top && top.score >= 2) {
        flush();
        current = { languageId: top.id, score: top.score, startLine: index, endLine: index };
      } else {
        current.endLine = index;
      }
      continue;
    }
    const sameScore = scores[current.languageId] ?? 0;
    if (top && top.id !== current.languageId && top.score >= 3 && top.score > sameScore) {
      flush();
      current = { languageId: top.id, score: top.score, startLine: index, endLine: index };
      continue;
    }
    current.score += sameScore;
    current.endLine = index;
  }
  flush();

  const sections: DetectedSection[] = [];
  for (const block of blocks) {
    if (block.languageId === 'text') {
      continue;
    }
    // Se recortan las líneas vacías del final de la sección.
    let endLine = block.endLine;
    while (endLine > block.startLine && lines[endLine].trim() === '') {
      endLine -= 1;
    }
    const from = offsets[block.startLine];
    const lastLine = lines[endLine];
    const to = offsets[endLine] + lastLine.length;
    if (to > from) {
      sections.push({ from, to, languageId: block.languageId });
    }
  }
  return sections;
}

/** Agrupa las secciones por lenguaje, en orden de aparición. */
export function groupSectionsByLanguage(
  text: string,
  sections: DetectedSection[],
): Array<{ languageId: string; text: string }> {
  const order: string[] = [];
  const parts = new Map<string, string[]>();
  for (const section of sections) {
    if (section.languageId === 'text') {
      continue;
    }
    if (!parts.has(section.languageId)) {
      parts.set(section.languageId, []);
      order.push(section.languageId);
    }
    parts.get(section.languageId)?.push(text.slice(section.from, section.to));
  }
  return order.map((languageId) => ({
    languageId,
    text: (parts.get(languageId) ?? []).join('\n\n'),
  }));
}

/** Lenguajes distintos reconocidos en un documento (sin contar texto plano). */
export function distinctLanguages(sections: DetectedSection[]): string[] {
  const seen: string[] = [];
  for (const section of sections) {
    if (section.languageId !== 'text' && !seen.includes(section.languageId)) {
      seen.push(section.languageId);
    }
  }
  return seen;
}

/** Indica si el texto se puede analizar según el límite en KB de los ajustes. */
export function withinDetectionLimit(text: string, maxKb: number): boolean {
  const limit = Math.max(1, maxKb) * 1024;
  return text.length <= limit;
}
