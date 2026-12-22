export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'code'; text: string }
  | { type: 'br' }
  | { type: 'link'; label: InlineNode[]; href: string; external: boolean; localPath?: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'del'; children: InlineNode[] };

export type ListItemNode = {
  checked?: boolean;
  children: InlineNode[];
  subItems?: ListItemNode[];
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

export function extractLocalPath(rawUrl: string): string | undefined {
  const url = String(rawUrl || '').trim();
  if (!url || url.startsWith('#') || url.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(url)) {
    return undefined;
  }
  if (
    /^(?:\.\.?\/|[^/\s]+\/)/.test(url) ||
    /^(?:req|plan|sop|progress|status)\.md(?:[?#].*)?$/i.test(url) ||
    /^[^/\s?#]+\.md(?:[?#].*)?$/i.test(url)
  ) {
    return url;
  }
  return undefined;
}

export function resolveTaskDocTab(localPath: string): 'progress' | 'status' | 'plan' | 'sop' | 'req' | null {
  const match = localPath.trim().match(/^(?:\.\/)?(req|plan|sop|progress|status)\.md(?:[?#].*)?$/i);
  if (!match) return null;
  return match[1].toLowerCase() as 'progress' | 'status' | 'plan' | 'sop' | 'req';
}

export function isPreviewableMarkdownArtifact(localPath: string): boolean {
  const cleaned = localPath.trim().replace(/[?#].*$/, '').replace(/^\.\//, '');
  if (!cleaned || cleaned.includes('\\') || cleaned.startsWith('/')) return false;
  const segments = cleaned.split('/');
  if (segments.some(seg => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    return false;
  }
  if (!/\.md$/i.test(cleaned)) return false;
  return resolveTaskDocTab(cleaned) === null;
}

export function splitHitlEntry(markdown: string): { headline: string; detail: string | null } {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized.includes('\n')) {
    return { headline: normalized, detail: null };
  }
  const blankIndex = normalized.indexOf('\n\n');
  const firstNewline = normalized.indexOf('\n');
  if (blankIndex !== -1 && blankIndex === firstNewline) {
    const headline = normalized.slice(0, blankIndex).trim();
    const detail = normalized.slice(blankIndex + 2).trim();
    return detail ? { headline, detail } : { headline: normalized, detail: null };
  }
  const headline = normalized.slice(0, firstNewline).trim();
  const detail = normalized.slice(firstNewline + 1).trim();
  if (!detail) {
    return { headline: normalized, detail: null };
  }
  return { headline, detail };
}

function findClosingDelimiter(
  text: string,
  fromIndex: number,
  delimiter: '**' | '*' | '~~'
): number {
  let i = fromIndex;
  while (i < text.length) {
    const ch = text[i];

    // Skip over inline code spans so characters inside backticks do not close emphasis.
    if (ch === '`') {
      const closeTick = text.indexOf('`', i + 1);
      if (closeTick !== -1) {
        i = closeTick + 1;
        continue;
      }
      i += 1;
      continue;
    }

    // Skip over inline markdown links [label](url).
    if (ch === '[') {
      const linkMatch = text.slice(i).match(/^\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        i += linkMatch[0].length;
        continue;
      }
    }

    if (delimiter === '*') {
      // Skip over balanced **...** spans while searching for a single closing *.
      if (text.startsWith('**', i)) {
        const innerClose = findClosingDelimiter(text, i + 2, '**');
        if (innerClose !== -1) {
          i = innerClose + 2;
          continue;
        }
        // Unbalanced ** — skip both asterisks so neither acts as a single *.
        i += 2;
        continue;
      }
      if (ch === '*' && text[i - 1] !== '*' && text[i + 1] !== '*') {
        return i;
      }
      i += 1;
      continue;
    }

    if (text.startsWith(delimiter, i)) {
      return i;
    }
    i += 1;
  }

  return -1;
}

function isBalancedEmphasisInner(inner: string): boolean {
  return inner.length > 0 && !/^\s/.test(inner) && !/\s$/.test(inner);
}

export function parseInline(text: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const rest = text.slice(cursor);

    const brMatch = rest.match(/^<br\s*\/?>/i);
    if (brMatch) {
      nodes.push({ type: 'br' });
      cursor += brMatch[0].length;
      continue;
    }

    const codeMatch = rest.match(/^`([^`]+)`/);
    if (codeMatch) {
      nodes.push({ type: 'code', text: codeMatch[1] });
      cursor += codeMatch[0].length;
      continue;
    }

    const linkMatch = rest.match(/^\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      const rawHref = linkMatch[2];
      const href = sanitizeUrl(rawHref);
      const localPath = extractLocalPath(rawHref);
      nodes.push({
        type: 'link',
        label: parseInline(linkMatch[1]),
        href,
        external: /^https?:/i.test(href),
        ...(localPath ? { localPath } : {})
      });
      cursor += linkMatch[0].length;
      continue;
    }

    if (rest.startsWith('**')) {
      const closeRel = findClosingDelimiter(rest, 2, '**');
      if (closeRel !== -1) {
        const inner = rest.slice(2, closeRel);
        if (isBalancedEmphasisInner(inner)) {
          nodes.push({ type: 'strong', children: parseInline(inner) });
          cursor += closeRel + 2;
          continue;
        }
      }
    }

    if (rest.startsWith('*') && !rest.startsWith('**')) {
      const closeRel = findClosingDelimiter(rest, 1, '*');
      if (closeRel !== -1) {
        const inner = rest.slice(1, closeRel);
        if (isBalancedEmphasisInner(inner)) {
          nodes.push({ type: 'em', children: parseInline(inner) });
          cursor += closeRel + 1;
          continue;
        }
      }
    }

    if (rest.startsWith('~~')) {
      const closeRel = findClosingDelimiter(rest, 2, '~~');
      if (closeRel !== -1) {
        const inner = rest.slice(2, closeRel);
        if (isBalancedEmphasisInner(inner)) {
          nodes.push({ type: 'del', children: parseInline(inner) });
          cursor += closeRel + 2;
          continue;
        }
      }
    }

    const nextSpecial = rest.slice(1).search(/[`[*~<]/);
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
const UNORDERED_ITEM_RE = /^([ \t]*)([-*])\s+(.*)$/;

function measureIndent(prefix: string): number {
  let width = 0;
  for (const ch of prefix) {
    width += ch === '\t' ? 2 : 1;
  }
  return width;
}

function parseUnorderedList(
  lines: string[],
  startIndex: number
): { items: ListItemNode[]; nextIndex: number } {
  const firstMatch = lines[startIndex].match(UNORDERED_ITEM_RE);
  if (!firstMatch) {
    return { items: [], nextIndex: startIndex };
  }

  let baseIndent = measureIndent(firstMatch[1]);
  const items: ListItemNode[] = [];
  let i = startIndex;

  while (i < lines.length) {
    const match = lines[i].match(UNORDERED_ITEM_RE);
    if (!match) break;

    const indent = measureIndent(match[1]);
    if (indent < baseIndent) break;

    if (indent > baseIndent) {
      if (items.length > 0) {
        const nested = parseUnorderedList(lines, i);
        const parent = items[items.length - 1];
        parent.subItems = [...(parent.subItems ?? []), ...nested.items];
        i = nested.nextIndex;
        continue;
      }
      baseIndent = indent;
    }

    const itemText = match[3];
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

  return { items, nextIndex: i };
}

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

    if (UNORDERED_ITEM_RE.test(line)) {
      const parsed = parseUnorderedList(lines, i);
      blocks.push({ type: 'ul', items: parsed.items });
      i = parsed.nextIndex;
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
