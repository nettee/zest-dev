import { parseMarkdown } from './markdown';

export type RoutineSectionKind =
  | 'metrics'
  | 'queue'
  | 'latest'
  | 'completed'
  | 'history'
  | 'general';

export interface RoutineStatusSection {
  id: string;
  title: string;
  kind: RoutineSectionKind;
  defaultCollapsed: boolean;
  content: string;
  itemCount: number;
  itemUnit: 'rows' | 'items' | 'sections' | null;
}

export interface ParsedRoutineStatus {
  prelude: string | null;
  sections: RoutineStatusSection[];
}

const FENCE_RE = /^[ \t]*(`{3,}|~{3,})/;
const H1_RE = /^#\s+.+$/;
const H2_RE = /^##\s+(.+?)\s*$/;
const HR_RE = /^(?:---+|\*\*\*+|___+)$/;

const ACTIVE_PENDING_RE =
  /(?:待处理|待推进|待完成|跟进中|进行中|open|pending|in[- ]progress|latest|最新|本轮)/i;
const COMPLETED_RE =
  /(?:已完成|已闭环|已解决|已归档|\bcompleted\b|\bdone\b|\bresolved\b|\barchived\b)/i;
const HISTORY_RE = /(?:历史|变更记录|更新日志|\bchangelog\b|\bhistor(?:y|ical)\b)/i;
const METRICS_RE = /(?:指标|基线|对比|现状|健康|metrics?|baseline|kpi|overview|snapshot)/i;
const LATEST_RE = /(?:最新|本轮|近期|latest|last run|recent run|iteration|迭代)/i;
const QUEUE_RE =
  /(?:待推进|待完成|待处理|跟进|队列|优先级|backlog|queue|open|active|todo|next|pending|in[- ]progress)/i;

function classifySection(title: string): {
  kind: RoutineSectionKind;
  defaultCollapsed: boolean;
} {
  if (!ACTIVE_PENDING_RE.test(title) && COMPLETED_RE.test(title)) {
    return { kind: 'completed', defaultCollapsed: true };
  }
  if (!ACTIVE_PENDING_RE.test(title) && HISTORY_RE.test(title)) {
    return { kind: 'history', defaultCollapsed: true };
  }
  if (METRICS_RE.test(title)) {
    return { kind: 'metrics', defaultCollapsed: false };
  }
  if (LATEST_RE.test(title)) {
    return { kind: 'latest', defaultCollapsed: false };
  }
  if (QUEUE_RE.test(title)) {
    return { kind: 'queue', defaultCollapsed: false };
  }
  return { kind: 'general', defaultCollapsed: false };
}

function trimEdgeBlankAndHr(lines: string[]): string[] {
  let start = 0;
  let end = lines.length;
  while (start < end) {
    const trimmed = lines[start].trim();
    if (!trimmed || HR_RE.test(trimmed)) {
      start += 1;
    } else {
      break;
    }
  }
  while (end > start) {
    const trimmed = lines[end - 1].trim();
    if (!trimmed || HR_RE.test(trimmed)) {
      end -= 1;
    } else {
      break;
    }
  }
  return lines.slice(start, end);
}

function stripLeadingH1(lines: string[]): string[] {
  let idx = 0;
  while (idx < lines.length && !lines[idx].trim()) {
    idx += 1;
  }
  if (idx < lines.length && H1_RE.test(lines[idx].trim())) {
    return lines.slice(idx + 1);
  }
  return lines;
}

function countSectionItems(content: string): {
  itemCount: number;
  itemUnit: 'rows' | 'items' | 'sections' | null;
} {
  const blocks = parseMarkdown(content);
  let tableRows = 0;
  let listItems = 0;
  let h3Count = 0;

  for (const block of blocks) {
    if (block.type === 'table') {
      tableRows += block.rows.length;
    } else if (block.type === 'ul' || block.type === 'ol') {
      listItems += block.items.length;
    } else if (block.type === 'heading' && block.level === 3) {
      h3Count += 1;
    }
  }

  if (tableRows > 0 && tableRows >= listItems) {
    return { itemCount: tableRows, itemUnit: 'rows' };
  }
  if (listItems > 0) {
    return { itemCount: listItems, itemUnit: 'items' };
  }
  if (h3Count > 0) {
    return { itemCount: h3Count, itemUnit: 'sections' };
  }
  return { itemCount: 0, itemUnit: null };
}

export function parseRoutineStatus(markdown: string | null | undefined): ParsedRoutineStatus {
  if (!markdown || !markdown.trim()) {
    return { prelude: null, sections: [] };
  }

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const preludeLines: string[] = [];
  const rawSections: { title: string; lines: string[] }[] = [];

  let activeFence: { char: string; len: number } | null = null;
  let current: { title: string; lines: string[] } | null = null;

  for (const line of lines) {
    const fenceMatch = line.match(FENCE_RE);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      const char = marker[0];
      const len = marker.length;
      if (!activeFence) {
        activeFence = { char, len };
      } else if (activeFence.char === char && len >= activeFence.len && line.trim() === marker) {
        activeFence = null;
      }
      if (current) current.lines.push(line);
      else preludeLines.push(line);
      continue;
    }

    if (!activeFence) {
      const h2Match = line.match(H2_RE);
      if (h2Match) {
        current = { title: h2Match[1].trim(), lines: [] };
        rawSections.push(current);
        continue;
      }
    }

    if (current) current.lines.push(line);
    else preludeLines.push(line);
  }

  const cleanedPrelude = trimEdgeBlankAndHr(stripLeadingH1(preludeLines)).join('\n').trim();

  const sections: RoutineStatusSection[] = rawSections.map((raw, index) => {
    const content = trimEdgeBlankAndHr(raw.lines).join('\n').trim();
    const { kind, defaultCollapsed } = classifySection(raw.title);
    const { itemCount, itemUnit } = countSectionItems(content);
    return {
      id: `section-${index}`,
      title: raw.title,
      kind,
      defaultCollapsed,
      content,
      itemCount,
      itemUnit
    };
  });

  return {
    prelude: cleanedPrelude || null,
    sections
  };
}
