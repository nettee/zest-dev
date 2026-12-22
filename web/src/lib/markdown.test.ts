import { describe, expect, it } from 'vitest';
import {
  extractLocalPath,
  isPreviewableMarkdownArtifact,
  parseInline,
  parseMarkdown,
  resolveTaskDocTab,
  sanitizeUrl,
  splitHitlEntry
} from './markdown';

describe('markdown parser', () => {
  it('sanitizes unsafe link URLs', () => {
    expect(sanitizeUrl('https://example.com')).toBe('https://example.com');
    expect(sanitizeUrl('http://localhost:4177')).toBe('http://localhost:4177');
    expect(sanitizeUrl('mailto:dev@example.com')).toBe('mailto:dev@example.com');
    expect(sanitizeUrl('#section')).toBe('#section');
    expect(sanitizeUrl('javascript:alert(1)')).toBe('#');
    expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBe('#');
  });

  it('parses headings, checklists, tables, quotes, code fences, and strips HTML comments', () => {
    const md = [
      '# Title',
      '<!-- ignored comment -->',
      'Paragraph with `code`, **bold**, *em*, and [link](https://example.com).',
      '',
      '- [x] Done task',
      '- [ ] Open task',
      '- Plain bullet',
      '',
      '1. First',
      '2. Second',
      '',
      '> Quoted line',
      '',
      '| Key | Value |',
      '| --- | --- |',
      '| a | b |',
      '',
      '```ts',
      'const x = 1;',
      '```',
      '',
      '---'
    ].join('\n');

    const blocks = parseMarkdown(md);
    expect(blocks.map(b => b.type)).toEqual([
      'heading',
      'paragraph',
      'ul',
      'ol',
      'blockquote',
      'table',
      'code',
      'hr'
    ]);

    const ul = blocks[2];
    if (ul.type !== 'ul') {
      throw new Error(`Expected ul block, got ${ul.type}`);
    }
    expect(ul.items[0].checked).toBe(true);
    expect(ul.items[1].checked).toBe(false);
    expect(ul.items[2].checked).toBeUndefined();

    const code = blocks[6];
    expect(code).toEqual({
      type: 'code',
      language: 'ts',
      code: 'const x = 1;'
    });
  });

  it('neutralizes javascript links inside inline parsing', () => {
    const nodes = parseInline('[click](javascript:void)');
    expect(nodes).toEqual([
      {
        type: 'link',
        label: [{ type: 'text', text: 'click' }],
        href: '#',
        external: false
      }
    ]);
  });

  it('parses strikethrough inline spans with nested formatting', () => {
    const nodes = parseInline('Keep ~~removed `code`~~ active');
    expect(nodes).toEqual([
      { type: 'text', text: 'Keep ' },
      {
        type: 'del',
        children: [
          { type: 'text', text: 'removed ' },
          { type: 'code', text: 'code' }
        ]
      },
      { type: 'text', text: ' active' }
    ]);
  });

  it('parses nested emphasis and ignores unmatched glob asterisks', () => {
    const nested = parseInline('*已完成（已 **Active**；`30.corporate`）*');
    expect(nested).toEqual([
      {
        type: 'em',
        children: [
          { type: 'text', text: '已完成（已 ' },
          { type: 'strong', children: [{ type: 'text', text: 'Active' }] },
          { type: 'text', text: '；' },
          { type: 'code', text: '30.corporate' },
          { type: 'text', text: '）' }
        ]
      }
    ]);

    const boldWithStarCode = parseInline('**match `*` glob**');
    expect(boldWithStarCode).toEqual([
      {
        type: 'strong',
        children: [
          { type: 'text', text: 'match ' },
          { type: 'code', text: '*' },
          { type: 'text', text: ' glob' }
        ]
      }
    ]);

    const globs = parseInline('preview-* / s3-*');
    expect(globs).toEqual([{ type: 'text', text: 'preview-* / s3-*' }]);
  });

  it('extracts relative local paths and resolves core task document tabs', () => {
    expect(extractLocalPath('./req.md')).toBe('./req.md');
    expect(extractLocalPath('../other/plan.md#sec')).toBe('../other/plan.md#sec');
    expect(extractLocalPath('plan.md')).toBe('plan.md');
    expect(extractLocalPath('docs/arch.md')).toBe('docs/arch.md');
    expect(extractLocalPath('https://example.com')).toBeUndefined();
    expect(extractLocalPath('javascript:alert(1)')).toBeUndefined();
    expect(extractLocalPath('#section')).toBeUndefined();
    expect(extractLocalPath('//cdn.example.com/a.js')).toBeUndefined();

    expect(resolveTaskDocTab('./req.md')).toBe('req');
    expect(resolveTaskDocTab('./plan.md#details')).toBe('plan');
    expect(resolveTaskDocTab('./sop.md')).toBe('sop');
    expect(resolveTaskDocTab('./status.md')).toBe('status');
    expect(resolveTaskDocTab('progress.md')).toBe('progress');
    expect(resolveTaskDocTab('./baseline.md')).toBeNull();
    expect(resolveTaskDocTab('../../docs/arch.md')).toBeNull();

    expect(extractLocalPath('pilot-run-2026-12-21.md')).toBe('pilot-run-2026-12-21.md');
    expect(isPreviewableMarkdownArtifact('pilot-run-2026-12-21.md')).toBe(true);
    expect(isPreviewableMarkdownArtifact('./runs/2026-12-21.md#top')).toBe(true);
    expect(isPreviewableMarkdownArtifact('sop.md')).toBe(false);
    expect(isPreviewableMarkdownArtifact('status.md')).toBe(false);
    expect(isPreviewableMarkdownArtifact('../escape.md')).toBe(false);
    expect(isPreviewableMarkdownArtifact('evidence.json')).toBe(false);
  });

  it('splits single-line and multi-line HITL entries', () => {
    expect(splitHitlEntry('**H1** Merge PR #1')).toEqual({
      headline: '**H1** Merge PR #1',
      detail: null
    });
    expect(
      splitHitlEntry('**H2** OPEND-8045\n- Evidence: trace 66a2\n- Recommendation: file ticket')
    ).toEqual({
      headline: '**H2** OPEND-8045',
      detail: '- Evidence: trace 66a2\n- Recommendation: file ticket'
    });
    expect(splitHitlEntry('**H3** Headline\n\nParagraph detail.')).toEqual({
      headline: '**H3** Headline',
      detail: 'Paragraph detail.'
    });
  });

  it('parses inline <br> tags in paragraphs and tables and keeps plain < text intact', () => {
    const nodes = parseInline('Target <100s<br>line two<br />line three');
    expect(nodes).toEqual([
      { type: 'text', text: 'Target <100s' },
      { type: 'br' },
      { type: 'text', text: 'line two' },
      { type: 'br' },
      { type: 'text', text: 'line three' }
    ]);

    const blocks = parseMarkdown('| Col A | Col B |\n| --- | --- |\n| a<br>b<br/>c | ok |');
    expect(blocks).toHaveLength(1);
    const table = blocks[0];
    if (table.type !== 'table') throw new Error('Expected table');
    expect(table.rows[0][0]).toEqual([
      { type: 'text', text: 'a' },
      { type: 'br' },
      { type: 'text', text: 'b' },
      { type: 'br' },
      { type: 'text', text: 'c' }
    ]);
  });

  it('parses recursive nested unordered and checkbox bullet lists', () => {
    const md = [
      '- [ ] Parent task',
      '  - Child note',
      '    - Grandchild note',
      '  - [x] Child done',
      '- Plain top item',
      '  - Plain child'
    ].join('\n');

    const blocks = parseMarkdown(md);
    expect(blocks).toHaveLength(1);
    const ul = blocks[0];
    if (ul.type !== 'ul') throw new Error('Expected ul');
    expect(ul.items).toHaveLength(2);
    expect(ul.items[0].checked).toBe(false);
    expect(ul.items[0].subItems).toHaveLength(2);
    expect(ul.items[0].subItems?.[0].subItems).toHaveLength(1);
    expect(ul.items[0].subItems?.[1].checked).toBe(true);
    expect(ul.items[1].subItems).toHaveLength(1);
  });
});
