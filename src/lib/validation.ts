import { t } from './i18n';
import { parser as yamlParser } from '@lezer/yaml';
import type { Tree } from '@lezer/common';

export type ProblemSeverity = 'error' | 'warning';

export interface Problem {
  from: number;
  to: number;
  line: number;
  column: number;
  message: string;
  severity: ProblemSeverity;
}

export const VALIDATED_LANGUAGES = new Set(['json', 'jsonl', 'yaml', 'xml']);

const MAX_PROBLEMS = 100;

function positionAt(text: string, offset: number): { line: number; column: number } {
  const safe = Math.max(0, Math.min(offset, text.length));
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < safe; i += 1) {
    if (text.charCodeAt(i) === 10) {
      line += 1;
      lineStart = i + 1;
    }
  }
  return { line, column: safe - lineStart + 1 };
}

function problemAt(text: string, from: number, to: number, message: string): Problem {
  const start = Math.max(0, Math.min(from, text.length));
  const end = Math.max(start + 1, Math.min(to, text.length));
  const { line, column } = positionAt(text, start);
  return {
    from: start,
    to: Math.max(start, Math.min(end, text.length)),
    line,
    column,
    message,
    severity: 'error',
  };
}

function translateJsonError(message: string): string {
  if (/Unexpected end of JSON input|Unterminated/i.test(message)) {
    return t("JSON incompleto: falta cerrar una estructura o una cadena.");
  }
  if (/Unexpected token/i.test(message)) {
    return t("JSON inválido: {0}", [message]);
  }
  if (/Expected property name|double-quoted/i.test(message)) {
    return t("JSON inválido: se esperaba un nombre de propiedad entre comillas dobles.");
  }
  return t("JSON inválido: {0}", [message]);
}

/** Posición del error de JSON.parse (los motores usan "position N" o "line X column Y"). */
function jsonErrorOffset(text: string, message: string): number {
  const posMatch = /position (\d+)/i.exec(message);
  if (posMatch) {
    return Number(posMatch[1]);
  }
  const lineCol = /line (\d+) column (\d+)/i.exec(message);
  if (lineCol) {
    const line = Number(lineCol[1]);
    const column = Number(lineCol[2]);
    const lines = text.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(line - 1, lines.length); i += 1) {
      offset += lines[i].length + 1;
    }
    return offset + Math.max(0, column - 1);
  }
  return Math.max(0, text.length - 1);
}

function validateJson(text: string): Problem[] {
  if (!text.trim()) {
    return [];
  }
  try {
    JSON.parse(text);
    return [];
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const offset = jsonErrorOffset(text, message);
    return [problemAt(text, offset, offset + 1, translateJsonError(message))];
  }
}

function validateJsonLines(text: string): Problem[] {
  const problems: Problem[] = [];
  let offset = 0;
  const lines = text.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index].replace(/\r$/, '');
    if (raw.trim()) {
      try {
        JSON.parse(raw);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const local = jsonErrorOffset(raw, message);
        problems.push(
          problemAt(text, offset + local, offset + local + 1, t("Línea {0}: {1}", [index + 1, translateJsonError(message)])),
        );
        if (problems.length >= MAX_PROBLEMS) {
          break;
        }
      }
    }
    offset += lines[index].length + 1;
  }
  return problems;
}

function validateXml(text: string): Problem[] {
  const problems: Problem[] = [];
  const stack: { name: string; offset: number }[] = [];
  let index = 0;
  while (index < text.length && problems.length < MAX_PROBLEMS) {
    const open = text.indexOf('<', index);
    if (open < 0) {
      break;
    }
    if (text.startsWith('<!--', open)) {
      const end = text.indexOf('-->', open + 4);
      if (end < 0) {
        problems.push(problemAt(text, open, open + 4, t("Comentario XML sin cerrar.")));
        break;
      }
      index = end + 3;
      continue;
    }
    if (text.startsWith('<![CDATA[', open)) {
      const end = text.indexOf(']]>', open + 9);
      if (end < 0) {
        problems.push(problemAt(text, open, open + 9, t("Sección CDATA sin cerrar.")));
        break;
      }
      index = end + 3;
      continue;
    }
    if (text.startsWith('<?', open)) {
      const end = text.indexOf('?>', open + 2);
      if (end < 0) {
        problems.push(problemAt(text, open, open + 2, t("Instrucción de procesamiento sin cerrar.")));
        break;
      }
      index = end + 2;
      continue;
    }
    if (text.startsWith('<!', open)) {
      const end = text.indexOf('>', open + 2);
      if (end < 0) {
        problems.push(problemAt(text, open, open + 2, t("Declaración XML sin cerrar.")));
        break;
      }
      index = end + 1;
      continue;
    }
    const close = text.indexOf('>', open + 1);
    if (close < 0) {
      problems.push(problemAt(text, open, open + 1, t("Etiqueta sin cerrar: falta «>».")));
      break;
    }
    const raw = text.slice(open + 1, close).trim();
    if (raw.startsWith('/')) {
      const name = raw.slice(1).trim();
      const top = stack.pop();
      if (!top) {
        problems.push(problemAt(text, open, close + 1, t("Cierre inesperado </{0}>: no hay etiqueta abierta.", [name])));
      } else if (top.name !== name) {
        problems.push(
          problemAt(text, open, close + 1, t("La etiqueta </{0}> no coincide con <{1}> (línea {2}).", [name, top.name, positionAt(text, top.offset).line])),
        );
      }
    } else {
      const selfClosing = raw.endsWith('/');
      const name = raw.replace(/\/$/, '').trim().split(/\s+/, 1)[0] ?? '';
      if (!/^[A-Za-z_:][\w:.\-]*$/.test(name)) {
        problems.push(problemAt(text, open, close + 1, t("Nombre de etiqueta XML inválido.")));
      } else if (!selfClosing) {
        stack.push({ name, offset: open });
      }
    }
    index = close + 1;
  }
  for (const unclosed of stack) {
    if (problems.length >= MAX_PROBLEMS) {
      break;
    }
    problems.push(problemAt(text, unclosed.offset, unclosed.offset + 1, t("Falta cerrar la etiqueta <{0}>.", [unclosed.name])));
  }
  return problems.sort((a, b) => a.from - b.from).slice(0, MAX_PROBLEMS);
}

function validateWithLezer(parser: { parse(input: string): Tree }, text: string): Problem[] {
  let tree: Tree;
  try {
    tree = parser.parse(text);
  } catch {
    return [];
  }
  const problems: Problem[] = [];
  tree.iterate({
    enter(node) {
      if (node.type.isError) {
        problems.push(problemAt(text, node.from, node.to, t("Error de sintaxis.")));
        return false;
      }
      return true;
    },
  });
  return problems.slice(0, MAX_PROBLEMS).sort((a, b) => a.from - b.from);
}

/** Valida JSON, JSONL, YAML y XML y devuelve los problemas con su posición. */
export function validateDocument(languageId: string, text: string): Problem[] {
  switch (languageId) {
    case 'json':
      return validateJson(text);
    case 'jsonl':
      return validateJsonLines(text);
    case 'xml':
      return validateXml(text);
    case 'yaml':
      return validateWithLezer(yamlParser, text);
    default:
      return [];
  }
}
