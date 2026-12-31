/** Conversión sencilla de HTML del portapapeles a Markdown para «Pegar con formato». */

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec: string) => String.fromCodePoint(Number(dec)));
}

function stripTags(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, '')).trim();
}

function inlineHtml(html: string): string {
  let text = html;
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_m, code: string) => `\`${stripTags(code)}\``);
  text = text.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _tag: string, body: string) => `**${stripTags(body)}**`);
  text = text.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _tag: string, body: string) => `*${stripTags(body)}*`);
  text = text.replace(
    /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, label: string) => `[${stripTags(label)}](${href})`,
  );
  text = text.replace(
    /<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/gi,
    (_m, src: string, alt: string) => `![${alt}](${src})`,
  );
  text = text.replace(/<br\s*\/?>/gi, '\n');
  return stripTags(text);
}

/** Convierte HTML común (párrafos, encabezados, listas, énfasis, enlaces, código) a Markdown. */
export function htmlToMarkdown(html: string): string {
  if (!html.trim()) {
    return '';
  }
  let out = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '');
  out = out.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_m, body: string) => {
    const code = decodeEntities(
      body
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(code|span)[^>]*>/gi, '')
        .replace(/<[^>]*>/g, ''),
    ).replace(/\n$/, '');
    return `\n\n\`\`\`\n${code}\n\`\`\`\n\n`;
  });
  out = out.replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, body: string) => {
    return `\n\n${'#'.repeat(Number(level))} ${inlineHtml(body)}\n\n`;
  });
  out = out.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, body: string) => `- ${inlineHtml(body)}\n`);
  out = out.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, body: string) => {
    return `\n\n${inlineHtml(body)
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')}\n\n`;
  });
  out = out.replace(/<\/p>/gi, '\n\n').replace(/<p[^>]*>/gi, '');
  out = out.replace(/<br\s*\/?>/gi, '\n');
  out = inlineHtml(out);
  return out
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}
