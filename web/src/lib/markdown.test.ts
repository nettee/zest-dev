import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown, sanitizeUrl } from './markdown';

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
});
