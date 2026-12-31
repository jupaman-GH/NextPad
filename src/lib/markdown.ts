/** Renderizador Markdown mínimo y seguro para la vista previa del panel lateral. */

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeUrl(url: string): string | null {
  const trimmed = url.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function renderInline(raw: string): string {
  const tokens: string[] = [];
  const hold = (html: string): string => {
    tokens.push(html);
    return `\u0000${tokens.length - 1}\u0000`;
  };
  let text = escapeHtml(raw);
  // Código inline: `codigo`
  text = text.replace(/`([^`]+)`/g, (_match, code: string) => hold(`<code>${code}</code>`));
  // Imágenes: ![alt](url)
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (match, alt: string, url: string) => {
    const safe = safeUrl(url);
    return safe ? hold(`<img src="${escapeHtml(safe)}" alt="${alt}" />`) : match;
  });
  // Enlaces: [texto](url)
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label: string, url: string) => {
    const safe = safeUrl(url);
    return safe
      ? hold(`<a href="${escapeHtml(safe)}" target="_blank" rel="noreferrer">${label}</a>`)
      : match;
  });
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
  text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  text = text.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  text = text.replace(/(^|[^_])_([^_]+)_/g, '$1<em>$2</em>');
  return text.replace(/\u0000(\d+)\u0000/g, (_match, index: string) => tokens[Number(index)] ?? '');
}

const LIST_RE = /^\s*([-*+]|\d+[.)])\s+(.*)$/;

/** Convierte Markdown en HTML: encabezados, listas, citas, código, tablas simples y énfasis. */
export function renderMarkdown(source: string): string {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let paragraph: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let quote: string[] = [];
  let codeFence: { lang: string; lines: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      out.push(`<p>${paragraph.map(renderInline).join('<br />')}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (listType) {
      out.push(`</${listType}>`);
      listType = null;
    }
  };
  const flushQuote = () => {
    if (quote.length > 0) {
      out.push(`<blockquote>${renderMarkdown(quote.join('\n'))}</blockquote>`);
      quote = [];
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushList();
    flushQuote();
  };

  for (const line of lines) {
    if (codeFence) {
      if (/^\s*```/.test(line)) {
        out.push(
          `<pre><code${codeFence.lang ? ` class="lang-${escapeHtml(codeFence.lang)}"` : ''}>${escapeHtml(
            codeFence.lines.join('\n'),
          )}</code></pre>`,
        );
        codeFence = null;
      } else {
        codeFence.lines.push(line);
      }
      continue;
    }

    const fence = /^\s*```(\S*)\s*$/.exec(line);
    if (fence) {
      flushAll();
      codeFence = { lang: fence[1] ?? '', lines: [] };
      continue;
    }

    if (/^\s*$/.test(line)) {
      flushAll();
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) {
      flushAll();
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushAll();
      out.push('<hr />');
      continue;
    }

    const quoteMatch = /^\s*>\s?(.*)$/.exec(line);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      quote.push(quoteMatch[1]);
      continue;
    }
    flushQuote();

    const listMatch = LIST_RE.exec(line);
    if (listMatch) {
      flushParagraph();
      const type: 'ul' | 'ol' = /\d/.test(listMatch[1]) ? 'ol' : 'ul';
      if (listType && listType !== type) {
        flushList();
      }
      if (!listType) {
        out.push(`<${type}>`);
        listType = type;
      }
      const indent = Math.min(3, Math.floor((line.length - line.trimStart().length) / 2));
      const content = `${'  '.repeat(indent)}${renderInline(listMatch[2])}`;
      out.push(`<li>${content}</li>`);
      continue;
    }
    flushList();
    paragraph.push(line);
  }

  if (codeFence) {
    out.push(`<pre><code>${escapeHtml(codeFence.lines.join('\n'))}</code></pre>`);
  }
  flushAll();
  return out.join('\n');
}
