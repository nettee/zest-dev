import { describe, expect, it } from 'vitest';
import { extractChecklist } from './checklist';

describe('extractChecklist', () => {
  it('returns empty result for blank or null markdown', () => {
    expect(extractChecklist(null)).toEqual({ groups: [], done: 0, total: 0 });
    expect(extractChecklist('   \n  ')).toEqual({ groups: [], done: 0, total: 0 });
  });

  it('extracts phased checklist with milestone, gate, cancelled note, nested details, and strips changelog', () => {
    const md = [
      '# Task Title',
      '',
      '- **Plan**: [plan.md](./plan.md)',
      '',
      '---',
      '',
      '## Checklist',
      '',
      '### P0 · Prep',
      '> Short note for prep.',
      '- [x] **P0.1** Landed PR #1',
      '  - [x] Sub-task done',
      '  - [ ] Sub-task pending',
      '  1. Ordered verification step',
      '- ~~P0.2~~ Cancelled item without checkbox',
      '',
      '### P1 · Delivery',
      '#### P1-a · Sub-phase',
      '- [ ] **P1.1** Deploy service',
      '- [ ] 🏁 **M1**：First milestone',
      '',
      '### 🚦 Gate 1 · Approval',
      '- [ ] 🚦 **G1** Confirm rollout',
      '- [x] 🚪 **G0** Earlier gate',
      '',
      '```md',
      '- [ ] Ignore checkbox inside code fence',
      '```',
      '',
      '<!-- ignored comment -->',
      '---',
      '',
      '## 变更记录',
      '- [ ] Should not be extracted from changelog'
    ].join('\n');

    const result = extractChecklist(md);
    expect(result.done).toBe(3);
    expect(result.total).toBe(7);
    expect(result.groups).toHaveLength(4);

    const [p0, p1, p1a, gate] = result.groups;
    expect(p0.title).toBe('P0 · Prep');
    expect(p0.level).toBe(3);
    expect(p0.kind).toBe('default');
    expect(p0.description).toEqual(['Short note for prep.']);
    expect(p0.done).toBe(2);
    expect(p0.total).toBe(3);
    expect(p0.items[0].checked).toBe(true);
    expect(p0.items[0].kind).toBe('default');
    expect(p0.items[0].details).toEqual([
      { checked: true, text: 'Sub-task done' },
      { checked: false, text: 'Sub-task pending' },
      { orderedMarker: '1.', text: 'Ordered verification step' }
    ]);
    expect(p0.items[1]).toEqual({
      checked: undefined,
      kind: 'note',
      text: '~~P0.2~~ Cancelled item without checkbox',
      details: []
    });

    expect(p1.title).toBe('P1 · Delivery');
    expect(p1.level).toBe(3);
    expect(p1.items).toEqual([]);

    expect(p1a.title).toBe('P1-a · Sub-phase');
    expect(p1a.level).toBe(4);
    expect(p1a.items[1].kind).toBe('milestone');

    expect(gate.title).toBe('🚦 Gate 1 · Approval');
    expect(gate.kind).toBe('gate');
    expect(gate.items[0].kind).toBe('gate');
    expect(gate.items[1].kind).toBe('gate');
    expect(gate.done).toBe(1);
    expect(gate.total).toBe(2);
  });

  it('falls back to sections containing checkboxes when no Checklist heading exists', () => {
    const md = [
      '# Ad-hoc Task',
      '',
      '- **Req**: [req.md](./req.md)',
      '',
      '- [x] Prelude task',
      '- [ ] Second prelude task',
      '',
      '## Follow-up',
      '- [x] Extra check',
      '',
      '## Changelog',
      '- [ ] Ignored history check'
    ].join('\n');

    const result = extractChecklist(md);
    expect(result.done).toBe(2);
    expect(result.total).toBe(3);
    expect(result.groups).toHaveLength(2);
    expect(result.groups[0].title).toBeNull();
    expect(result.groups[0].items.map(i => i.text)).toEqual([
      'Prelude task',
      'Second prelude task'
    ]);
    expect(result.groups[1].title).toBe('Follow-up');
    expect(result.groups[1].items[0].text).toBe('Extra check');
  });

  it('returns empty groups for table-only progress docs without checkboxes', () => {
    const md = [
      '# Metrics Task',
      '',
      '## Summary',
      '',
      '| Item | Status |',
      '| --- | --- |',
      '| A | Done |'
    ].join('\n');

    expect(extractChecklist(md)).toEqual({ groups: [], done: 0, total: 0 });
  });

  it('supports explicit empty Checklist heading cleanly', () => {
    const md = ['# Empty Task', '', '## Checklist', '', '## 变更记录', '- Done'].join('\n');
    expect(extractChecklist(md)).toEqual({ groups: [], done: 0, total: 0 });
  });

  it('attaches indented continuation lines to the preceding item details', () => {
    const md = [
      '## Open Items',
      '- [ ] Follow up ticket',
      '  - Evidence line',
      '  Continuation text on next line'
    ].join('\n');
    const result = extractChecklist(md);
    expect(result.groups[0].description).toEqual([]);
    expect(result.groups[0].items[0].details).toEqual([
      { text: 'Evidence line' },
      { text: 'Continuation text on next line' }
    ]);
  });
});
