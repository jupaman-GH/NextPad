// Genera una muestra mínima por lenguaje en tests/fixtures/languages/<id>/sample.<ext>.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const languagesDir = path.join(root, 'languages');
const outDir = path.join(root, 'tests', 'fixtures', 'languages');

function sample(data) {
  const words = [];
  for (const group of Object.keys(data.keywords ?? {}).sort()) {
    for (const word of (data.keywords[group] ?? '').split(/\s+/)) {
      if (word && !word.startsWith('@')) words.push(word);
      if (words.length >= 3) break;
    }
    if (words.length >= 3) break;
  }
  const line = (data.comments?.line ?? '').trim();
  const lines = [];
  if (line) lines.push(`${line} comentario de muestra`);
  if (data.comments?.blockStart && data.comments?.blockEnd && data.comments.blockStart !== data.comments.blockEnd) {
    lines.push(`${data.comments.blockStart} bloque ${data.comments.blockEnd}`);
  }
  if (words.length > 0) lines.push(words.join(' '));
  lines.push(`"texto de muestra" 42 3.14`);
  lines.push('');
  return lines.join('\n');
}

if (!fs.existsSync(languagesDir)) {
  console.error('Falta la carpeta languages/. Ejecuta antes scripts/extract-languages.mjs.');
  process.exit(1);
}
let count = 0;
for (const file of fs.readdirSync(languagesDir).filter((name) => name.endsWith('.json')).sort()) {
  const data = JSON.parse(fs.readFileSync(path.join(languagesDir, file), 'utf8'));
  const ext = data.extensions.find((value) => value) ?? 'txt';
  const dir = path.join(outDir, data.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `sample.${ext}`), sample(data));
  count += 1;
}
console.log(`Generadas ${count} muestras en ${outDir}`);
