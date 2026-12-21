export type ChecklistItemKind = 'default' | 'milestone' | 'gate' | 'note';
export type ChecklistGroupKind = 'default' | 'gate';

export interface ChecklistDetailLine {
  checked?: boolean;
  orderedMarker?: string;
  text: string;
}

export interface ChecklistEntry {
  checked?: boolean;
  kind: ChecklistItemKind;
  text: string;
  details: ChecklistDetailLine[];
}

export interface ChecklistGroup {
  title: string | null;
  level: 3 | 4 | null;
  kind: ChecklistGroupKind;
  description: string[];
  items: ChecklistEntry[];
  done: number;
  total: number;
}

export interface ParsedChecklist {
  groups: ChecklistGroup[];
  done: number;
  total: number;
}

const CHECKLIST_HEADING_RE = /checklist|清单/i;
const CHANGELOG_HEADING_RE = /变更记录|changelog|history|更新日志/i;
const CHECKBOX_LINE_RE = /^\s*[-*]\s+\[[ xX]\]\s+/;
const CHECKBOX_PREFIX_RE = /^\[([ xX])\]\s+(.*)$/;
const HR_RE = /^(?:---+|\*\*\*+|___+)$/;
const HTML_COMMENT_RE = /^<!--[\s\S]*?-->$/;
const H12_RE = /^(#{1,2})\s+(.+?)\s*$/;
const H2_RE = /^##\s+(.+?)\s*$/;
const H3_RE = /^###\s+(.+?)\s*$/;
const H4_RE = /^####\s+(.+?)\s*$/;
const TOP_BULLET_RE = /^[-*]\s+(.*)$/;
const INDENTED_BULLET_RE = /^(?:\s{2,}|\t)[-*]\s+(.*)$/;
const INDENTED_ORDERED_RE = /^(?:\s{2,}|\t)(\d+\.)\s+(.*)$/;

function stripLeadingFormatting(text: string): string {
  return text.trim().replace(/^[`*_]+/, '').trim();
}

function detectGroupKind(title: string): ChecklistGroupKind {
  const cleaned = stripLeadingFormatting(title);
  if (cleaned.startsWith('🚦') || cleaned.startsWith('🚪') || /^gate\b/i.test(cleaned)) {
    return 'gate';
  }
  return 'default';
}

function detectItemKind(text: string): ChecklistItemKind {
  const trimmed = text.trim();
  if (/^(?:\*{1,2})?🏁/.test(trimmed)) {
    return 'milestone';
  }
  if (/^(?:\*{1,2})?(?:🚦|🚪)/.test(trimmed)) {
    return 'gate';
  }
  return 'default';
}

function isIgnorableLine(trimmed: string): boolean {
  return !trimmed || HR_RE.test(trimmed) || HTML_COMMENT_RE.test(trimmed);
}

function createGroup(
  title: string | null,
  level: 3 | 4 | null,
  kind: ChecklistGroupKind = 'default'
): ChecklistGroup {
  return {
    title,
    level,
    kind,
    description: [],
    items: [],
    done: 0,
    total: 0
  };
}

function stripCodeFences(lines: string[]): { line: string; inCode: boolean }[] {
  let inFence = false;
  return lines.map(line => {
    if (line.trimStart().startsWith('```')) {
      inFence = !inFence;
      return { line, inCode: true };
    }
    return { line, inCode: inFence };
  });
}

function parseEntry(rawText: string): ChecklistEntry {
  const checkMatch = rawText.match(CHECKBOX_PREFIX_RE);
  if (checkMatch) {
    const itemText = checkMatch[2].trim();
    return {
      checked: checkMatch[1].toLowerCase() === 'x',
      kind: detectItemKind(itemText),
      text: itemText,
      details: []
    };
  }
  return {
    checked: undefined,
    kind: 'note',
    text: rawText.trim(),
    details: []
  };
}

function parseDetailBullet(rawText: string): ChecklistDetailLine {
  const checkMatch = rawText.match(CHECKBOX_PREFIX_RE);
  if (checkMatch) {
    return {
      checked: checkMatch[1].toLowerCase() === 'x',
      text: checkMatch[2].trim()
    };
  }
  return {
    text: rawText.trim()
  };
}

function parseRegionLines(
  entries: { line: string; inCode: boolean }[],
  seedGroup: ChecklistGroup,
  options: { allowDescription: boolean; skipPreludeUntilCheckbox: boolean }
): ChecklistGroup[] {
  const groups: ChecklistGroup[] = [seedGroup];
  let current = seedGroup;
  let seenCheckboxInPrelude = !options.skipPreludeUntilCheckbox;

  for (const { line, inCode } of entries) {
    if (inCode) continue;
    const trimmed = line.trim();
    if (isIgnorableLine(trimmed)) continue;

    const h3Match = line.match(H3_RE);
    if (h3Match) {
      const title = h3Match[1].trim();
      current = createGroup(title, 3, detectGroupKind(title));
      groups.push(current);
      seenCheckboxInPrelude = true;
      continue;
    }

    const h4Match = line.match(H4_RE);
    if (h4Match) {
      const title = h4Match[1].trim();
      current = createGroup(title, 4, detectGroupKind(title));
      groups.push(current);
      seenCheckboxInPrelude = true;
      continue;
    }

    const indentedBullet = line.match(INDENTED_BULLET_RE);
    if (indentedBullet) {
      if (options.skipPreludeUntilCheckbox && !seenCheckboxInPrelude) {
        if (!CHECKBOX_PREFIX_RE.test(indentedBullet[1])) continue;
        seenCheckboxInPrelude = true;
      }
      const lastItem = current.items[current.items.length - 1];
      if (lastItem) {
        lastItem.details.push(parseDetailBullet(indentedBullet[1]));
      } else {
        current.items.push(parseEntry(indentedBullet[1]));
      }
      continue;
    }

    const indentedOrdered = line.match(INDENTED_ORDERED_RE);
    if (indentedOrdered) {
      const lastItem = current.items[current.items.length - 1];
      if (lastItem) {
        lastItem.details.push({
          orderedMarker: indentedOrdered[1],
          text: indentedOrdered[2].trim()
        });
      }
      continue;
    }

    const topBullet = line.match(TOP_BULLET_RE);
    if (topBullet) {
      if (options.skipPreludeUntilCheckbox && !seenCheckboxInPrelude) {
        if (!CHECKBOX_PREFIX_RE.test(topBullet[1])) continue;
        seenCheckboxInPrelude = true;
      }
      current.items.push(parseEntry(topBullet[1]));
      continue;
    }

    if (/^(?:\s{2,}|\t)\S/.test(line) && current.items.length > 0) {
      current.items[current.items.length - 1].details.push({ text: trimmed });
      continue;
    }

    if (options.allowDescription && (!options.skipPreludeUntilCheckbox || seenCheckboxInPrelude)) {
      const text = trimmed.replace(/^>\s?/, '').trim();
      if (text) {
        current.description.push(text);
      }
    }
  }

  return groups;
}

function finalizeGroups(groups: ChecklistGroup[]): ParsedChecklist {
  const cleaned: ChecklistGroup[] = [];
  let totalDone = 0;
  let totalCount = 0;

  for (const group of groups) {
    if (group.title === null && group.items.length === 0 && group.description.length === 0) {
      continue;
    }

    let groupDone = 0;
    let groupTotal = 0;
    for (const item of group.items) {
      if (item.checked !== undefined) {
        groupTotal += 1;
        if (item.checked) groupDone += 1;
      }
      for (const detail of item.details) {
        if (detail.checked !== undefined) {
          groupTotal += 1;
          if (detail.checked) groupDone += 1;
        }
      }
    }

    group.done = groupDone;
    group.total = groupTotal;
    totalDone += groupDone;
    totalCount += groupTotal;
    cleaned.push(group);
  }

  return {
    groups: cleaned,
    done: totalDone,
    total: totalCount
  };
}

export function extractChecklist(markdown: string | null | undefined): ParsedChecklist {
  if (!markdown || !markdown.trim()) {
    return { groups: [], done: 0, total: 0 };
  }

  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const tagged = stripCodeFences(lines);

  // 1. Primary path: extract the first explicit H2 Checklist section.
  let checklistHeadingIndex = -1;
  for (let i = 0; i < tagged.length; i += 1) {
    const { line, inCode } = tagged[i];
    if (inCode) continue;
    const h2Match = line.match(H2_RE);
    if (h2Match && CHECKLIST_HEADING_RE.test(h2Match[1])) {
      checklistHeadingIndex = i;
      break;
    }
  }

  if (checklistHeadingIndex !== -1) {
    let endIndex = tagged.length;
    for (let i = checklistHeadingIndex + 1; i < tagged.length; i += 1) {
      const { line, inCode } = tagged[i];
      if (inCode) continue;
      if (H12_RE.test(line)) {
        endIndex = i;
        break;
      }
    }

    const slice = tagged.slice(checklistHeadingIndex + 1, endIndex);
    const groups = parseRegionLines(slice, createGroup(null, null), {
      allowDescription: true,
      skipPreludeUntilCheckbox: false
    });
    return finalizeGroups(groups);
  }

  // 2. Fallback path: scan prelude & H2 sections that contain checkboxes.
  interface Section {
    title: string | null;
    lines: { line: string; inCode: boolean }[];
  }
  const sections: Section[] = [{ title: null, lines: [] }];

  for (const entry of tagged) {
    if (!entry.inCode) {
      const h2Match = entry.line.match(H2_RE);
      if (h2Match) {
        sections.push({ title: h2Match[1].trim(), lines: [] });
        continue;
      }
      if (/^#\s+/.test(entry.line)) {
        continue;
      }
    }
    sections[sections.length - 1].lines.push(entry);
  }

  const collectedGroups: ChecklistGroup[] = [];
  for (const section of sections) {
    if (section.title && CHANGELOG_HEADING_RE.test(section.title)) {
      continue;
    }
    const hasCheckbox = section.lines.some(
      entry => !entry.inCode && CHECKBOX_LINE_RE.test(entry.line)
    );
    if (!hasCheckbox) continue;

    const isPrelude = section.title === null;
    const seed = isPrelude
      ? createGroup(null, null)
      : createGroup(section.title, 3, detectGroupKind(section.title ?? ''));

    collectedGroups.push(
      ...parseRegionLines(section.lines, seed, {
        allowDescription: !isPrelude,
        skipPreludeUntilCheckbox: isPrelude
      })
    );
  }

  return finalizeGroups(collectedGroups);
}
