export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'link'; label: InlineNode[]; href: string; external: boolean }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] };

export type ListItemNode = {
  checked?: boolean;
  children: InlineNode[];
};

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4; children: InlineNode[] }
  | { type: 'paragraph'; lines: InlineNode[][] }
  | { type: 'code'; language: string | null; code: string }
  | { type: 'blockquote'; lines: InlineNode[][] }
  | { type: 'hr' }
  | { type: 'ul'; items: ListItemNode[] }
  | { type: 'ol'; items: InlineNode[][] }
  | { type: 'table'; headers: InlineNode[][]; rows: InlineNode[][][] };

export function sanitizeUrl(rawUrl: string): string {
  const url = String(rawUrl || '').trim();
  if (/^(https?:|mailto:|#)/i.test(url)) return url;
  return '#';
}

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const rest = text.slice(cursor);

    const codeMatch = rest.match(/^`([^`]+)`/);
    if (codeMatch) {
      nodes.push({ type: 'code', text: codeMatch[1] });
      cursor += codeMatch[0].length;
      continue;
    }

    const linkMatch = rest.match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      const href = sanitizeUrl(linkMatch[2]);
      nodes.push({
        type: 'link',
        label: parseInline(linkMatch[1]),
        href,
        external: /^https?:/i.test(href)
      });
      cursor += linkMatch[0].length;
      continue;
    }

    const strongMatch = rest.match(/^\*\*([^*]+)\*\*/);
    if (strongMatch) {
      nodes.push({ type: 'strong', children: parseInline(strongMatch[1]) });
      cursor += strongMatch[0].length;
      continue;
    }

    const emMatch = rest.match(/^\*([^*]+)\*/);
    if (emMatch) {
      nodes.push({ type: 'em', children: parseInline(emMatch[1]) });
      cursor += emMatch[0].length;
      continue;
    }

    const nextSpecial = rest.slice(1).search(/[`[*]/);
    const chunkEnd = nextSpecial === -1 ? rest.length : nextSpecial + 1;
    const chunk = rest.slice(0, chunkEnd);
    const prev = nodes[nodes.length - 1];
    if (prev && prev.type === 'text') {
      prev.text += chunk;
    } else {
      nodes.push({ type: 'text', text: chunk });
    }
    cursor += chunk.length;
  }

  return nodes;
}

const TABLE_SEP_RE = /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/;

function parseTableCells(row: string): InlineNode[][] {
  return row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(cell => parseInline(cell.trim()));
}

export function parseMarkdown(markdown: string): MarkdownBlock[] {
  if (!markdown || !markdown.trim()) return [];

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    const fenceMatch = line.match(/^```(\S*)/);
    if (fenceMatch) {
      const language = fenceMatch[1] ? fenceMatch[1].trim() : null;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (/^<!--[\s\S]*?-->$/.test(line.trim())) {
      i += 1;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      const level = heading[1].length as 1 | 2 | 3 | 4;
      blocks.push({ type: 'heading', level, children: parseInline(heading[2].trim()) });
      i += 1;
      continue;
    }

    if (line.trim().startsWith('>')) {
      const quoteLines: InlineNode[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(parseInline(lines[i].replace(/^\s*>\s?/, '')));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && TABLE_SEP_RE.test(lines[i + 1])) {
      const headers = parseTableCells(line);
      i += 2;
      const rows: InlineNode[][][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(parseTableCells(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: ListItemNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\s*[-*]\s+/, '');
        const check = itemText.match(/^\[([ xX])\]\s+(.*)$/);
        if (check) {
          items.push({
            checked: check[1].toLowerCase() === 'x',
            children: parseInline(check[2])
          });
        } else {
          items.push({ children: parseInline(itemText) });
        }
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: InlineNode[][] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(parseInline(lines[i].replace(/^\s*\d+\.\s+/, '')));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const paraLines: InlineNode[][] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|---+$|\s*[-*]\s|\s*\d+\.\s|\s*>)/.test(lines[i])
    ) {
      paraLines.push(parseInline(lines[i]));
      i += 1;
    }
    blocks.push({ type: 'paragraph', lines: paraLines });
  }

  return blocks;
}
