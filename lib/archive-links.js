const fs = require('fs');
const path = require('path');
const { isProjectDir } = require('./dashboard-scanner');

const FRONTMATTER_RE = /^(\uFEFF?---\r?\n)([\s\S]*?)(\r?\n---(?:\r?\n|$))/;
const FENCE_OPEN_RE = /^[ \t]*(?:>[ \t]*)*(`{3,}|~{3,})([^\r\n]*)$/;
const REF_DEF_RE = /^([ \t]*(?:>[ \t]*)*)\[((?:\\.|[^\]\\\r\n])+)\]:([ \t]+)(.*)$/;
const REF_TITLE_TAIL_RE = /^(?:[ \t]+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^()\\])*\)))?[ \t]*$/;
const IGNORED_WALK_DIRS = new Set(['repos', 'node_modules']);
const IGNORED_ROOT_DIRS = new Set(['node_modules', 'deprecated', 'archived']);
const HTML_TAG_OPEN_RE = /^<(a|img)(?=[ \t\r\n])/i;

function isWithin(candidate, dir) {
  const rel = path.relative(dir, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

function safeDecodeSegment(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function encodeNewSegment(segment) {
  return segment.replace(/[\s<>]/g, ch => encodeURIComponent(ch));
}

function rewriteRelativeDestination(
  rawDest,
  { oldFileDir, newFileDir, from, to, fileMoved, angleBracketed = false }
) {
  if (typeof rawDest !== 'string' || !rawDest) return null;

  const suffixIndex = rawDest.search(/[?#]/);
  const rawPath = suffixIndex === -1 ? rawDest : rawDest.slice(0, suffixIndex);
  const suffix = suffixIndex === -1 ? '' : rawDest.slice(suffixIndex);

  if (
    !rawPath ||
    rawPath.startsWith('/') ||
    rawPath.startsWith('\\') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(rawPath)
  ) {
    return null;
  }

  const hadTrailingSlash = rawPath.endsWith('/') && rawPath !== '/';
  const hadDotSlash = rawPath.startsWith('./');
  const trimmedPath = rawPath.replace(/\/+$/, '');
  const rawSegments = trimmedPath ? trimmedPath.split('/') : [];
  const decodedRawSegments = rawSegments.map(safeDecodeSegment);
  const decodedPath = decodedRawSegments.join('/');

  // Strictly lexical resolution so symlinked repos/* stay inside projects on project archive
  // while shifting depth on task/routine archive.
  const oldResolved = path.resolve(oldFileDir, decodedPath || '.');
  const targetInFrom = isWithin(oldResolved, from);

  if (fileMoved && targetInFrom) return null;
  if (!fileMoved && !targetInFrom) return null;

  const newTarget = targetInFrom ? path.join(to, path.relative(from, oldResolved)) : oldResolved;
  const relOs = path.relative(newFileDir, newTarget);
  const newDecodedSegments = relOs === '' ? ['.'] : relOs.split(path.sep);
  const outSegments = newDecodedSegments.slice();

  // Preserve original segment spelling (percent-encoding or raw UTF-8) from right to left.
  let rawIdx = rawSegments.length - 1;
  let newIdx = newDecodedSegments.length - 1;
  while (rawIdx >= 0 && newIdx >= 0) {
    const rawSeg = rawSegments[rawIdx];
    if (!rawSeg || rawSeg === '.' || rawSeg === '..') break;
    if (decodedRawSegments[rawIdx] !== newDecodedSegments[newIdx]) break;
    outSegments[newIdx] = rawSeg;
    rawIdx -= 1;
    newIdx -= 1;
  }

  if (!angleBracketed) {
    for (let idx = 0; idx <= newIdx; idx += 1) {
      outSegments[idx] = encodeNewSegment(outSegments[idx]);
    }
  }

  let out = outSegments.join('/');
  if (hadDotSlash && !out.startsWith('.')) {
    out = `./${out}`;
  }
  if (hadTrailingSlash && !out.endsWith('/')) {
    out = `${out}/`;
  }

  const finalDest = `${out}${suffix}`;
  return finalDest === rawDest ? null : finalDest;
}

function isBlankLineGap(text, pos, end) {
  if (text[pos] !== '\r' && text[pos] !== '\n') return false;
  let cursor = pos;
  if (text[cursor] === '\r' && text[cursor + 1] === '\n') {
    cursor += 2;
  } else {
    cursor += 1;
  }
  while (cursor < end && (text[cursor] === ' ' || text[cursor] === '\t')) {
    cursor += 1;
  }
  return cursor < end && (text[cursor] === '\r' || text[cursor] === '\n');
}

function countBackticks(text, pos, end) {
  let cursor = pos;
  while (cursor < end && text[cursor] === '`') {
    cursor += 1;
  }
  return cursor - pos;
}

function findCodeSpanEnd(text, openStart, openLen, end) {
  let cursor = openStart + openLen;
  while (cursor < end) {
    if (isBlankLineGap(text, cursor, end)) return -1;
    if (text[cursor] === '`') {
      const runLen = countBackticks(text, cursor, end);
      if (runLen === openLen) return cursor + runLen;
      cursor += runLen;
      continue;
    }
    cursor += 1;
  }
  return -1;
}

function findMatchingBracket(text, openBracket, end) {
  let cursor = openBracket + 1;
  let depth = 1;
  while (cursor < end) {
    if (isBlankLineGap(text, cursor, end)) return -1;
    const ch = text[cursor];
    if (ch === '\\') {
      cursor = Math.min(cursor + 2, end);
      continue;
    }
    if (ch === '`') {
      const runLen = countBackticks(text, cursor, end);
      const spanEnd = findCodeSpanEnd(text, cursor, runLen, end);
      cursor = spanEnd !== -1 ? spanEnd : cursor + runLen;
      continue;
    }
    if (ch === '[') {
      depth += 1;
      cursor += 1;
      continue;
    }
    if (ch === ']') {
      depth -= 1;
      if (depth === 0) return cursor;
      cursor += 1;
      continue;
    }
    cursor += 1;
  }
  return -1;
}

function skipOptionalWhitespaceWithSingleNewline(text, pos, end) {
  let cursor = pos;
  while (cursor < end && (text[cursor] === ' ' || text[cursor] === '\t')) {
    cursor += 1;
  }
  if (cursor < end && (text[cursor] === '\r' || text[cursor] === '\n')) {
    if (text[cursor] === '\r' && text[cursor + 1] === '\n') {
      cursor += 2;
    } else {
      cursor += 1;
    }
    while (cursor < end && (text[cursor] === ' ' || text[cursor] === '\t')) {
      cursor += 1;
    }
  }
  return cursor;
}

function skipHorizontalWhitespace(text, pos, end) {
  let cursor = pos;
  while (cursor < end && (text[cursor] === ' ' || text[cursor] === '\t')) {
    cursor += 1;
  }
  return cursor;
}

function parseLinkTitle(text, pos, end) {
  if (pos >= end) return -1;
  const open = text[pos];
  const close = open === '"' ? '"' : open === '\'' ? '\'' : open === '(' ? ')' : null;
  if (!close) return -1;

  let cursor = pos + 1;
  while (cursor < end) {
    if (isBlankLineGap(text, cursor, end)) return -1;
    const ch = text[cursor];
    if (ch === '\\') {
      cursor = Math.min(cursor + 2, end);
      continue;
    }
    if (open === '(' && ch === '(') return -1;
    if (ch === close) return cursor + 1;
    cursor += 1;
  }
  return -1;
}

function parseInlineLinkDestination(text, openParen, end) {
  let cursor = skipOptionalWhitespaceWithSingleNewline(text, openParen + 1, end);
  if (cursor >= end) return null;

  let destStart;
  let destEnd;
  let angleBracketed = false;

  if (text[cursor] === '<') {
    angleBracketed = true;
    destStart = cursor + 1;
    cursor = destStart;
    while (cursor < end) {
      const ch = text[cursor];
      if (ch === '\\') {
        cursor = Math.min(cursor + 2, end);
        continue;
      }
      if (ch === '<' || ch === '\r' || ch === '\n') return null;
      if (ch === '>') {
        destEnd = cursor;
        cursor += 1;
        break;
      }
      cursor += 1;
    }
    if (destEnd === undefined) return null;
  } else {
    destStart = cursor;
    let parenDepth = 0;
    while (cursor < end) {
      const ch = text[cursor];
      const code = text.charCodeAt(cursor);
      if (ch === '\\') {
        if (cursor + 1 < end) {
          const nextCode = text.charCodeAt(cursor + 1);
          if (nextCode > 0x20 && nextCode !== 0x7f) {
            cursor += 2;
            continue;
          }
        }
        break;
      }
      if (ch === '(') {
        parenDepth += 1;
        cursor += 1;
        continue;
      }
      if (ch === ')') {
        if (parenDepth === 0) break;
        parenDepth -= 1;
        cursor += 1;
        continue;
      }
      if (code <= 0x20 || code === 0x7f) break;
      cursor += 1;
    }
    destEnd = cursor;
  }

  const afterDest = skipOptionalWhitespaceWithSingleNewline(text, cursor, end);
  if (afterDest >= end) return null;

  if (text[afterDest] === ')') {
    return { destStart, destEnd, angleBracketed, linkEnd: afterDest + 1 };
  }

  if (afterDest === cursor) return null;
  const titleEnd = parseLinkTitle(text, afterDest, end);
  if (titleEnd === -1) return null;
  const afterTitle = skipOptionalWhitespaceWithSingleNewline(text, titleEnd, end);
  if (afterTitle < end && text[afterTitle] === ')') {
    return { destStart, destEnd, angleBracketed, linkEnd: afterTitle + 1 };
  }

  return null;
}

function scanHtmlTag(text, tagStart, end, rewriteDestFn, onEdit) {
  const match = text.slice(tagStart, Math.min(tagStart + 10, end)).match(HTML_TAG_OPEN_RE);
  if (!match) return -1;

  const tagName = match[1].toLowerCase();
  const targetAttr = tagName === 'a' ? 'href' : 'src';
  let cursor = tagStart + match[0].length;
  let quote = null;
  let tagEnd = -1;

  while (cursor < end) {
    if (isBlankLineGap(text, cursor, end)) return -1;
    const ch = text[cursor];
    if (quote) {
      if (ch === quote) quote = null;
      cursor += 1;
      continue;
    }
    if (ch === '"' || ch === '\'') {
      quote = ch;
      cursor += 1;
      continue;
    }
    if (ch === '>') {
      tagEnd = cursor;
      break;
    }
    cursor += 1;
  }
  if (tagEnd === -1) return -1;

  let attrCursor = tagStart + match[0].length;
  while (attrCursor < tagEnd) {
    while (attrCursor < tagEnd && /[ \t\r\n/]/.test(text[attrCursor])) {
      attrCursor += 1;
    }
    if (attrCursor >= tagEnd) break;

    const nameStart = attrCursor;
    while (attrCursor < tagEnd && !/[ \t\r\n=/>]/.test(text[attrCursor])) {
      attrCursor += 1;
    }
    if (attrCursor === nameStart) {
      attrCursor += 1;
      continue;
    }
    const attrName = text.slice(nameStart, attrCursor).toLowerCase();

    while (attrCursor < tagEnd && /[ \t\r\n]/.test(text[attrCursor])) {
      attrCursor += 1;
    }
    if (attrCursor >= tagEnd || text[attrCursor] !== '=') {
      continue;
    }
    attrCursor += 1;
    while (attrCursor < tagEnd && /[ \t\r\n]/.test(text[attrCursor])) {
      attrCursor += 1;
    }
    if (attrCursor >= tagEnd) break;

    let valStart;
    let valEnd;
    if (text[attrCursor] === '"' || text[attrCursor] === '\'') {
      const attrQuote = text[attrCursor];
      valStart = attrCursor + 1;
      const closeIdx = text.indexOf(attrQuote, valStart);
      if (closeIdx === -1 || closeIdx >= tagEnd) break;
      valEnd = closeIdx;
      attrCursor = closeIdx + 1;
    } else {
      valStart = attrCursor;
      while (attrCursor < tagEnd && !/[ \t\r\n>]/.test(text[attrCursor])) {
        attrCursor += 1;
      }
      valEnd = attrCursor;
    }

    if (attrName === targetAttr && valEnd > valStart) {
      const nextDest = rewriteDestFn(text.slice(valStart, valEnd), { angleBracketed: true });
      if (nextDest !== null) {
        onEdit(valStart, valEnd, nextDest);
      }
    }
  }

  return tagEnd + 1;
}

function scanInline(text, start, end, { allowHtml }, rewriteDestFn, onEdit) {
  let cursor = start;
  while (cursor < end) {
    const ch = text[cursor];

    if (ch === '\\') {
      cursor = Math.min(cursor + 2, end);
      continue;
    }

    if (ch === '`') {
      const runLen = countBackticks(text, cursor, end);
      const spanEnd = findCodeSpanEnd(text, cursor, runLen, end);
      cursor = spanEnd !== -1 ? spanEnd : cursor + runLen;
      continue;
    }

    if (allowHtml && ch === '<') {
      const nextPos = scanHtmlTag(text, cursor, end, rewriteDestFn, onEdit);
      if (nextPos !== -1) {
        cursor = nextPos;
        continue;
      }
      cursor += 1;
      continue;
    }

    if (ch === '[') {
      const closeBracket = findMatchingBracket(text, cursor, end);
      if (closeBracket !== -1 && closeBracket + 1 < end && text[closeBracket + 1] === '(') {
        const parsed = parseInlineLinkDestination(text, closeBracket + 1, end);
        if (parsed) {
          const inner = text.slice(cursor + 1, closeBracket);
          if (inner.includes('](') || (allowHtml && /<(?:a|img)[ \t\r\n]/i.test(inner))) {
            scanInline(text, cursor + 1, closeBracket, { allowHtml }, rewriteDestFn, onEdit);
          }
          if (parsed.destEnd > parsed.destStart) {
            const rawDest = text.slice(parsed.destStart, parsed.destEnd);
            const nextDest = rewriteDestFn(rawDest, { angleBracketed: parsed.angleBracketed });
            if (nextDest !== null) {
              onEdit(parsed.destStart, parsed.destEnd, nextDest);
            }
          }
          cursor = parsed.linkEnd;
          continue;
        }
      }
      cursor += 1;
      continue;
    }

    cursor += 1;
  }
}

function parseReferenceDefinitionLine(line, lineStart) {
  const match = line.match(REF_DEF_RE);
  if (!match) return null;

  const [, prefix, label, spaces, rest] = match;
  if (label.startsWith('^')) return null;

  const restOffset = lineStart + prefix.length + 1 + label.length + 2 + spaces.length;
  let destStartRel;
  let destEndRel;
  let angleBracketed = false;
  let after;

  if (rest.startsWith('<')) {
    angleBracketed = true;
    destStartRel = 1;
    let cursor = 1;
    while (cursor < rest.length) {
      const ch = rest[cursor];
      if (ch === '\\') {
        cursor += 2;
        continue;
      }
      if (ch === '<' || ch === '\r' || ch === '\n') return null;
      if (ch === '>') {
        destEndRel = cursor;
        after = rest.slice(cursor + 1);
        break;
      }
      cursor += 1;
    }
    if (destEndRel === undefined) return null;
  } else {
    destStartRel = 0;
    const endIdx = rest.search(/[ \t]/);
    if (endIdx === -1) {
      destEndRel = rest.length;
      after = '';
    } else {
      destEndRel = endIdx;
      after = rest.slice(endIdx);
    }
    if (destEndRel === 0) return null;
  }

  if (!REF_TITLE_TAIL_RE.test(after)) return null;

  return {
    destStart: restOffset + destStartRel,
    destEnd: restOffset + destEndRel,
    angleBracketed
  };
}

function isClosingFence(line, fenceChar, fenceLen) {
  const trimmed = line.replace(/^[ \t]*(?:>[ \t]*)*/, '');
  const endPos = skipHorizontalWhitespace(trimmed, 0, trimmed.length);
  let cursor = endPos;
  while (cursor < trimmed.length && trimmed[cursor] === fenceChar) {
    cursor += 1;
  }
  if (cursor - endPos < fenceLen) return false;
  const tailPos = skipHorizontalWhitespace(trimmed, cursor, trimmed.length);
  return tailPos === trimmed.length;
}

function applyEdits(content, edits) {
  if (edits.length === 0) return content;
  const sorted = edits.slice().sort((a, b) => b.start - a.start);
  let out = content;
  for (const edit of sorted) {
    out = out.slice(0, edit.start) + edit.value + out.slice(edit.end);
  }
  return out;
}

function rewriteMarkdownLinks(content, rewriteDestFn) {
  if (typeof content !== 'string' || !content) {
    return { content, count: 0 };
  }

  const edits = [];
  const onEdit = (start, end, value) => {
    edits.push({ start, end, value });
  };

  let bodyStart = 0;
  const fmMatch = content.match(FRONTMATTER_RE);
  if (fmMatch) {
    const fmContentStart = fmMatch[1].length;
    const fmContentEnd = fmContentStart + fmMatch[2].length;
    // Only scan inline links inside YAML frontmatter (e.g. human_in_the_loop entries).
    scanInline(content, fmContentStart, fmContentEnd, { allowHtml: false }, rewriteDestFn, onEdit);
    bodyStart = fmMatch[0].length;
  }

  let cursor = bodyStart;
  let chunkStart = bodyStart;
  let fenceChar = null;
  let fenceLen = 0;

  const flushChunk = chunkEnd => {
    if (chunkEnd > chunkStart) {
      scanInline(content, chunkStart, chunkEnd, { allowHtml: true }, rewriteDestFn, onEdit);
    }
  };

  while (cursor < content.length) {
    const lfIdx = content.indexOf('\n', cursor);
    const lineEndWithBreak = lfIdx === -1 ? content.length : lfIdx + 1;
    let lineEnd = lfIdx === -1 ? content.length : lfIdx;
    if (lineEnd > cursor && content[lineEnd - 1] === '\r') {
      lineEnd -= 1;
    }
    const line = content.slice(cursor, lineEnd);

    if (fenceChar) {
      if (isClosingFence(line, fenceChar, fenceLen)) {
        fenceChar = null;
        fenceLen = 0;
        chunkStart = lineEndWithBreak;
      }
      cursor = lineEndWithBreak;
      continue;
    }

    const fenceOpen = line.match(FENCE_OPEN_RE);
    if (fenceOpen) {
      const marker = fenceOpen[1];
      const infoString = fenceOpen[2];
      // Single-line ```code``` is an inline code span, not a fenced block opener.
      if (marker[0] !== '`' || !infoString.includes('`')) {
        flushChunk(cursor);
        fenceChar = marker[0];
        fenceLen = marker.length;
        chunkStart = lineEndWithBreak;
        cursor = lineEndWithBreak;
        continue;
      }
    }

    const refDef = parseReferenceDefinitionLine(line, cursor);
    if (refDef) {
      flushChunk(cursor);
      if (refDef.destEnd > refDef.destStart) {
        const rawDest = content.slice(refDef.destStart, refDef.destEnd);
        const nextDest = rewriteDestFn(rawDest, { angleBracketed: refDef.angleBracketed });
        if (nextDest !== null) {
          onEdit(refDef.destStart, refDef.destEnd, nextDest);
        }
      }
      chunkStart = lineEndWithBreak;
      cursor = lineEndWithBreak;
      continue;
    }

    cursor = lineEndWithBreak;
  }

  if (!fenceChar) {
    flushChunk(content.length);
  }

  return {
    content: applyEdits(content, edits),
    count: edits.length
  };
}

function collectMarkdownFiles(dir, { excludeDir } = {}) {
  const results = [];

  function walk(currentDir) {
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink() || entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (excludeDir && fullPath === excludeDir) continue;
      if (entry.isDirectory()) {
        if (IGNORED_WALK_DIRS.has(entry.name)) continue;
        walk(fullPath);
      } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
        results.push(fullPath);
      }
    }
  }

  walk(dir);
  return results.sort((a, b) => a.localeCompare(b));
}

function collectProjectDirsForSiblingScan(containerDir, { excludeDir, skipRootDirs = false }) {
  const projectDirs = [];
  let entries;
  try {
    entries = fs.readdirSync(containerDir, { withFileTypes: true });
  } catch {
    return projectDirs;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink() || entry.name.startsWith('.')) continue;
    if (skipRootDirs && IGNORED_ROOT_DIRS.has(entry.name)) continue;
    if (!entry.isDirectory()) continue;
    const child = path.join(containerDir, entry.name);
    if (excludeDir && child === excludeDir) continue;
    if (isProjectDir(child)) {
      projectDirs.push(child);
    }
  }
  return projectDirs;
}

function collectExternalMarkdownFiles({ type, from, base, projectDir }) {
  if (type === 'task' || type === 'routine') {
    return collectMarkdownFiles(projectDir, { excludeDir: from });
  }

  const fileSet = new Set();
  let rootEntries = [];
  try {
    rootEntries = fs.readdirSync(base, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const entry of rootEntries) {
    if (entry.isSymbolicLink() || entry.name.startsWith('.')) continue;
    if (entry.isFile() && /\.md$/i.test(entry.name)) {
      fileSet.add(path.join(base, entry.name));
    }
  }

  const activeProjects = collectProjectDirsForSiblingScan(base, {
    excludeDir: from,
    skipRootDirs: true
  });
  for (const sibling of activeProjects) {
    for (const file of collectMarkdownFiles(sibling)) {
      fileSet.add(file);
    }
  }

  const archivedRoot = path.join(base, 'archived');
  const archivedStat = fs.lstatSync(archivedRoot, { throwIfNoEntry: false });
  if (archivedStat && archivedStat.isDirectory()) {
    const archivedProjects = collectProjectDirsForSiblingScan(archivedRoot, {
      excludeDir: from,
      skipRootDirs: false
    });
    for (const sibling of archivedProjects) {
      for (const file of collectMarkdownFiles(sibling)) {
        fileSet.add(file);
      }
    }
  }

  return Array.from(fileSet).sort((a, b) => a.localeCompare(b));
}

function planArchiveLinkUpdates({ type, from, to, base, projectDir }) {
  const candidates = [];

  for (const oldPath of collectMarkdownFiles(from)) {
    const rel = path.relative(from, oldPath);
    candidates.push({
      oldPath,
      newPath: path.join(to, rel),
      fileMoved: true
    });
  }

  for (const extPath of collectExternalMarkdownFiles({ type, from, base, projectDir })) {
    candidates.push({
      oldPath: extPath,
      newPath: extPath,
      fileMoved: false
    });
  }

  const updates = [];
  for (const candidate of candidates) {
    let originalContent;
    try {
      originalContent = fs.readFileSync(candidate.oldPath, 'utf8');
    } catch {
      continue;
    }
    if (originalContent.includes('\0')) continue;

    const oldFileDir = path.dirname(candidate.oldPath);
    const newFileDir = path.dirname(candidate.newPath);
    const { content: nextContent, count } = rewriteMarkdownLinks(
      originalContent,
      (rawDest, { angleBracketed }) =>
        rewriteRelativeDestination(rawDest, {
          oldFileDir,
          newFileDir,
          from,
          to,
          fileMoved: candidate.fileMoved,
          angleBracketed
        })
    );

    if (count > 0 && nextContent !== originalContent) {
      updates.push({
        oldPath: candidate.oldPath,
        newPath: candidate.newPath,
        originalContent,
        nextContent,
        count
      });
    }
  }

  updates.sort((a, b) => a.newPath.localeCompare(b.newPath));
  return {
    updates,
    updatedFiles: updates.map(u => u.newPath),
    updatedLinks: updates.reduce((sum, u) => sum + u.count, 0)
  };
}

function rollbackArchiveLinkUpdates(written) {
  for (let i = written.length - 1; i >= 0; i -= 1) {
    const entry = written[i];
    try {
      fs.writeFileSync(entry.newPath, entry.originalContent, 'utf8');
    } catch {
      // Best-effort rollback for already modified files.
    }
  }
}

function applyArchiveLinkUpdates(updates) {
  const written = [];
  try {
    for (const update of updates) {
      fs.writeFileSync(update.newPath, update.nextContent, 'utf8');
      written.push(update);
    }
    return written;
  } catch (error) {
    rollbackArchiveLinkUpdates(written);
    throw error;
  }
}

module.exports = {
  isWithin,
  rewriteRelativeDestination,
  rewriteMarkdownLinks,
  collectMarkdownFiles,
  collectExternalMarkdownFiles,
  planArchiveLinkUpdates,
  applyArchiveLinkUpdates,
  rollbackArchiveLinkUpdates
};
