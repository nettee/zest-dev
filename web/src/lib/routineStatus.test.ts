import { describe, expect, it } from 'vitest';
import { parseRoutineStatus } from './routineStatus';

describe('parseRoutineStatus', () => {
  it('returns empty prelude and sections for blank or null input', () => {
    expect(parseRoutineStatus(null)).toEqual({ prelude: null, sections: [] });
    expect(parseRoutineStatus('   \n  ')).toEqual({ prelude: null, sections: [] });
  });

  it('strips leading H1 and preserves prelude-only content without sections', () => {
    const parsed = parseRoutineStatus('# Routine Title\n\n[req.md](req.md) · [sop.md](sop.md)\n');
    expect(parsed.prelude).toBe('[req.md](req.md) · [sop.md](sop.md)');
    expect(parsed.sections).toEqual([]);
  });

  it('ignores H2 headings inside backtick and tilde fenced code blocks', () => {
    const md = [
      '# Routine Title',
      '',
      '[req.md](req.md)',
      '',
      '## 最新一轮（2026-12-22 14:27）',
      '',
      '```md',
      '## Fake Heading In Backticks',
      '```',
      '',
      '~~~md',
      '## Fake Heading In Tildes',
      '~~~',
      '',
      '- Real bullet'
    ].join('\n');

    const parsed = parseRoutineStatus(md);
    expect(parsed.prelude).toBe('[req.md](req.md)');
    expect(parsed.sections).toHaveLength(1);
    expect(parsed.sections[0].title).toBe('最新一轮（2026-12-22 14:27）');
    expect(parsed.sections[0].kind).toBe('latest');
    expect(parsed.sections[0].defaultCollapsed).toBe(false);
    expect(parsed.sections[0].content).toContain('## Fake Heading In Backticks');
    expect(parsed.sections[0].content).toContain('## Fake Heading In Tildes');
  });

  it('classifies real-world Chinese and English headings and computes default collapse', () => {
    const cases: Array<{ title: string; kind: string; collapsed: boolean }> = [
      { title: '指标现状', kind: 'metrics', collapsed: false },
      { title: '优化前后实测对比台账', kind: 'metrics', collapsed: false },
      { title: '待推进队列', kind: 'queue', collapsed: false },
      { title: '待完成优化（按优先级 P0 → P1 → P2）', kind: 'queue', collapsed: false },
      { title: '待处理 / 跟进中', kind: 'queue', collapsed: false },
      { title: 'Open Items', kind: 'queue', collapsed: false },
      { title: '最新一轮（2026-12-22 14:27）', kind: 'latest', collapsed: false },
      { title: 'v2 迭代记录', kind: 'latest', collapsed: false },
      { title: '已完成归档（2026-12-22）', kind: 'completed', collapsed: true },
      { title: '已完成项归档', kind: 'completed', collapsed: true },
      { title: 'Recently Resolved', kind: 'completed', collapsed: true },
      { title: 'Done', kind: 'completed', collapsed: true },
      { title: '历史变更记录', kind: 'history', collapsed: true },
      { title: 'Changelog', kind: 'history', collapsed: true },
      { title: 'v1 历史基线总览（2026-12-02 ~ 2026-12-18）', kind: 'history', collapsed: true }
    ];

    const md = cases.map(c => `## ${c.title}\n\n- sample`).join('\n\n');
    const parsed = parseRoutineStatus(md);

    expect(parsed.sections).toHaveLength(cases.length);
    cases.forEach((expected, index) => {
      expect(parsed.sections[index].kind).toBe(expected.kind);
      expect(parsed.sections[index].defaultCollapsed).toBe(expected.collapsed);
    });
  });

  it('counts table rows, list items, and H3 subsections', () => {
    const md = [
      '## 指标现状',
      '| Metric | Value |',
      '| --- | --- |',
      '| P50 | 104s |',
      '| P90 | 172s |',
      '',
      '## 待处理 / 跟进中',
      '- First',
      '- Second',
      '- Third',
      '',
      '## 备注',
      '### Sub A',
      'Paragraph A',
      '### Sub B',
      'Paragraph B',
      '',
      '## 纯说明',
      'Single paragraph only.'
    ].join('\n');

    const parsed = parseRoutineStatus(md);
    expect(parsed.sections.map(s => [s.itemCount, s.itemUnit])).toEqual([
      [2, 'rows'],
      [3, 'items'],
      [2, 'sections'],
      [0, null]
    ]);
  });
});
