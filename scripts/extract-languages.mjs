// Extrae las 88 definiciones Lua de NotepadNext a languages/<id>.json.
// Uso: node scripts/extract-languages.mjs [carpeta_lua]
// Falla si algún estilo queda sin rol o si un lenguaje no tiene nombre conocido.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRole, ROLES } from './role-map.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const sourceDir = process.argv[2] ?? process.env.NEXTPAD_QT_LANGUAGES ?? 'E:/IA/Freebuff/NextPad/src/languages';
const outDir = path.join(root, 'languages');

const NAMES = {
  abaqus: 'Abaqus', actionscript: 'ActionScript', ada: 'ADA', asn1: 'ASN.1', asp: 'asp', asm: 'Assembly',
  autoit: 'autoIt', avs: 'AviSynth', baanc: 'BaanC', bash: 'bash', batch: 'Batch', blitzbasic: 'BlitzBasic',
  c: 'C', caml: 'Caml', cmake: 'CMakeFile', cobol: 'COBOL', coffeescript: 'CoffeeScript', cpp: 'C++',
  cs: 'C#', csound: 'Csound', css: 'CSS', cue: 'CUE Sheet', d: 'D', diff: 'DIFF', erlang: 'Erlang',
  escript: 'ESCRIPT', forth: 'Forth', fortran: 'Fortran (free form)', fortran77: 'Fortran (fixed form)',
  freebasic: 'FreeBasic', go: 'Go', gui4cli: 'GUI4CLI', haskell: 'Haskell', html: 'HTML', ihex: 'Intel HEX',
  ini: 'ini file', inno: 'InnoSetup', java: 'Java', javascript: 'JavaScript', json: 'JSON', kix: 'KiXtart',
  latex: 'LaTeX', less: 'Less', lisp: 'LISP', lua: 'Lua', makefile: 'Makefile', markdown: 'Markdown',
  matlab: 'Matlab', mmixal: 'MMIXAL', nfo: 'Dos Style', nimrod: 'Nimrod', nix: 'Nix',
  nncrontab: 'extended crontab', nsis: 'NSIS', objc: 'Objective-C', oscript: 'OScript', pascal: 'Pascal',
  perl: 'Perl', php: 'PHP', postscript: 'Postscript', powershell: 'PowerShell', props: 'Properties file',
  purebasic: 'PureBasic', python: 'Python', r: 'R', rc: 'RC', rebol: 'REBOL', registry: 'registry',
  ruby: 'Ruby', rust: 'Rust', scheme: 'Scheme', scss: 'SCSS', smalltalk: 'Smalltalk', spice: 'spice',
  sql: 'SQL', srec: 'S-Record', swift: 'Swift', tcl: 'TCL', tehex: 'Tektronix extended HEX', tex: 'TeX',
  text: 'Text', txt2tags: 'txt2tags', vb: 'VB / VBS', verilog: 'Verilog', vhdl: 'VHDL',
  visualprolog: 'Visual Prolog', xml: 'XML', yaml: 'YAML',
};

// Bloques de comentario que el lexer de Lexilla ya conoce aunque el Lua no los declare.
const BLOCKS = {
  cpp: ['/*', '*/'], c: ['/*', '*/'], cs: ['/*', '*/'], java: ['/*', '*/'], javascript: ['/*', '*/'],
  go: ['/*', '*/'], php: ['/*', '*/'], css: ['/*', '*/'], less: ['/*', '*/'], scss: ['/*', '*/'],
  rust: ['/*', '*/'], swift: ['/*', '*/'], d: ['/*', '*/'], objc: ['/*', '*/'], actionscript: ['/*', '*/'],
  sql: ['/*', '*/'], pascal: ['{', '}'], python: ['"""', '"""'], lua: ['--[[', ']]'],
  html: ['<!--', '-->'], xml: ['<!--', '-->'], markdown: ['<!--', '-->'],
  haskell: ['{-', '-}'], ml: ['(*', '*)'], caml: ['(*', '*)'], lisp: ['#|', '|#'],
  matlab: ['%{', '%}'], powershell: ['<#', '#>'], ruby: ['=begin', '=end'], perl: ['=pod', '=cut'],
  nsis: ['/*', '*/'], inno: ['{', '}'], dif: ['/*', '*/'], verilog: ['/*', '*/'], vhdl: ['--', '--'],
  tex: ['%', ''], latex: ['%', ''],
};

// Nombres exactos y extensiones extra para archivos sin extensión o modernos.
const EXTRA = {
  javascript: { extensions: ['js', 'mjs', 'cjs', 'jsm', 'jsx'] },
  makefile: { filenames: ['Makefile', 'GNUmakefile', 'makefile', 'BSDmakefile'] },
  html: { filenames: [] },
  latex: { extensions: ['tex', 'sty', 'ltx'] },
  tex: { extensions: ['tex'] },
};

function parseQuoted(value) {
  const body = value.replace(/^"|"$/g, '');
  return body.replace(/\\(x[0-9a-fA-F]{2}|.)/g, (match, escape) => {
    if (escape.startsWith('x')) return String.fromCharCode(parseInt(escape.slice(1), 16));
    if (escape === 'n') return '\n';
    if (escape === 't') return '\t';
    if (escape === 'r') return '\r';
    return escape;
  });
}

function parseColor(raw) {
  const match = /rgb\(0x([0-9a-fA-F]{6})\)/.exec(raw);
  if (!match) throw new Error(`Color no reconocido: ${raw}`);
  return `#${match[1].toUpperCase()}`;
}

function parseLua(file) {
  const text = fs.readFileSync(file, 'utf8');
  const id = path.basename(file, '.lua');
  const lexer = (text.match(/L\.lexer\s*=\s*"([^"]*)"/) ?? [])[1] ?? 'null';
  const name = (text.match(/L\.name\s*=\s*"([^"]*)"/) ?? [])[1] ?? NAMES[id];
  if (!name) throw new Error(`El lenguaje ${id} no tiene nombre conocido.`);
  const singleLine = (text.match(/L\.singleLineComment\s*=\s*"((?:[^"\\]|\\.)*)"/) ?? [])[1] ?? '';
  const tabSize = Number((text.match(/L\.tabSize\s*=\s*(\d+)/) ?? [])[1] ?? 4);
  const tabSettings = (text.match(/L\.tabSettings\s*=\s*"([^"]*)"/) ?? [])[1] ?? 'tabs';

  const extensions = [];
  const extBlock = text.match(/L\.extensions\s*=\s*\{([\s\S]*?)\}/);
  if (extBlock) {
    for (const match of extBlock[1].matchAll(/"([^"]*)"/g)) {
      if (match[1]) extensions.push(match[1]);
    }
  }

  const firstLine = [];
  const firstBlock = text.match(/L\.first_line\s*=\s*\{([\s\S]*?)\}/);
  if (firstBlock) {
    for (const match of firstBlock[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
      firstLine.push(parseQuoted(match[0]));
    }
  }

  const keywords = {};
  const kwBlock = text.match(/L\.keywords\s*=\s*\{([\s\S]*?)\n\}/);
  if (kwBlock) {
    for (const match of kwBlock[1].matchAll(/\[(\d+)\]\s*=\s*"((?:[^"\\]|\\.)*)"/g)) {
      keywords[match[1]] = parseQuoted(`"${match[2]}"`);
    }
  }

  const styles = {};
  const stylesStart = text.indexOf('L.styles');
  if (stylesStart < 0) throw new Error(`${file}: falta L.styles`);
  const block = text.slice(stylesStart);
  const styleRe = /\["((?:[^"\\]|\\.)*)"\]\s*=\s*\{([^}]*)\}/g;
  for (const match of block.matchAll(styleRe)) {
    const styleName = parseQuoted(`"${match[1]}"`);
    const body = match[2];
    const idMatch = body.match(/id\s*=\s*(\d+)/);
    if (!idMatch) continue;
    const style = { id: Number(idMatch[1]) };
    const fg = body.match(/fgColor\s*=\s*([^,\n}]+)/);
    if (fg) style.fg = parseColor(fg[1].trim());
    const bg = body.match(/bgColor\s*=\s*([^,\n}]+)/);
    if (bg) style.bg = parseColor(bg[1].trim());
    const font = body.match(/fontStyle\s*=\s*(\d+)/);
    if (font) {
      const bits = Number(font[1]);
      if (bits & 1) style.bold = true;
      if (bits & 2) style.italic = true;
      if (bits & 4) style.underline = true;
    }
    styles[styleName] = style;
  }
  if (Object.keys(styles).length === 0) throw new Error(`${file}: no se encontraron estilos`);

  const resolvedStyles = {};
  const unknown = [];
  for (const [styleName, style] of Object.entries(styles)) {
    const role = resolveRole(styleName, id);
    if (!role || !ROLES.includes(role)) {
      unknown.push(styleName);
      continue;
    }
    resolvedStyles[styleName] = { ...style, role };
  }
  if (unknown.length > 0) {
    throw new Error(`${id}: estilos sin rol: ${unknown.join(' | ')}`);
  }

  const extra = EXTRA[id] ?? {};
  const comments = { line: singleLine.trim() };
  if (BLOCKS[lexer] && BLOCKS[lexer][1]) {
    comments.blockStart = BLOCKS[lexer][0];
    comments.blockEnd = BLOCKS[lexer][1];
  }
  return {
    id,
    name,
    origin: 'notepadnext',
    source: `${id}.lua`,
    lexer,
    extensions: extra.extensions ?? extensions,
    filenames: extra.filenames ?? [],
    firstLine,
    tabSize,
    useTabs: tabSettings !== 'spaces',
    comments,
    keywords,
    styles: resolvedStyles,
  };
}

if (!fs.existsSync(sourceDir)) {
  console.error(`No existe la carpeta de lenguajes de NotepadNext: ${sourceDir}`);
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });
let count = 0;
const errors = [];
for (const file of fs.readdirSync(sourceDir).filter((name) => name.endsWith('.lua')).sort()) {
  try {
    const data = parseLua(path.join(sourceDir, file));
    fs.writeFileSync(path.join(outDir, `${data.id}.json`), `${JSON.stringify(data, null, 2)}\n`);
    count += 1;
  } catch (error) {
    errors.push(`${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (errors.length > 0) {
  console.error(`Fallaron ${errors.length} lenguaje(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(`Extraídos ${count} lenguajes en ${outDir}`);
