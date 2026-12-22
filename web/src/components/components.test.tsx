import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ArchiveActionMenu, ArchiveIconButton } from './ArchiveButton';
import { ChecklistCard } from './ChecklistCard';
import { HumanInTheLoopCard } from './HumanInTheLoopCard';
import { MarkdownView } from './MarkdownView';
import { MilestoneList } from './MilestoneList';
import { ProgressBar } from './ProgressBar';
import { ProgressMilestonesCard } from './ProgressMilestonesCard';
import { RoutineSummaryCard } from './RoutineSummaryCard';
import { TaskDetailContent } from './TaskDetailContent';
import { TaskDocumentsCard } from './TaskDocumentsCard';
import { ThemeToggle } from './ThemeToggle';
import { WarningsBanner } from './WarningsBanner';

describe('ProgressBar', () => {
  it('renders clamped progress values and omits aria-valuenow when null', () => {
    const { rerender } = render(<ProgressBar value={-15} />);
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuenow', '0');

    rerender(<ProgressBar value={145} />);
    expect(bar).toHaveAttribute('aria-valuenow', '100');

    rerender(<ProgressBar value={null} />);
    expect(bar).not.toHaveAttribute('aria-valuenow');
  });
});

describe('MilestoneList', () => {
  it('renders empty state when no milestones exist', () => {
    render(<MilestoneList milestones={[]} />);
    expect(screen.getByText('No milestones defined in frontmatter.')).toBeInTheDocument();
  });

  it('renders done and pending milestones', () => {
    render(
      <MilestoneList
        milestones={[
          { name: 'Design', done: true },
          { name: 'Verify', done: false }
        ]}
      />
    );
    expect(screen.getByText('Design')).toBeInTheDocument();
    expect(screen.getByText('Verify')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});

describe('WarningsBanner', () => {
  it('renders nothing when warnings list is empty', () => {
    const { container } = render(<WarningsBanner warnings={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders custom title and all warning items', () => {
    render(
      <WarningsBanner
        title="Custom alert"
        warnings={['Missing req.md', 'Invalid frontmatter']}
      />
    );
    expect(screen.getByText('Custom alert')).toBeInTheDocument();
    expect(screen.getByText('Missing req.md')).toBeInTheDocument();
    expect(screen.getByText('Invalid frontmatter')).toBeInTheDocument();
  });
});

describe('ThemeToggle', () => {
  it('updates accessible label based on theme and fires onToggle', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const { rerender } = render(<ThemeToggle isDark={false} onToggle={onToggle} />);

    const darkButton = screen.getByRole('button', { name: 'Switch to dark mode' });
    await user.click(darkButton);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<ThemeToggle isDark={true} onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument();
  });
});

describe('ArchiveIconButton', () => {
  it('renders archive and unarchive labels, handles clicks, and disables when busy', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(
      <ArchiveIconButton archived={false} label="task Demo" onClick={onClick} />
    );

    const archiveBtn = screen.getByRole('button', { name: 'Archive task Demo' });
    await user.click(archiveBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<ArchiveIconButton archived={true} label="task Demo" busy={true} onClick={onClick} />);
    const restoreBtn = screen.getByRole('button', { name: 'Unarchive task Demo' });
    expect(restoreBtn).toHaveAttribute('aria-disabled', 'true');
    expect(restoreBtn).toHaveAttribute('aria-busy', 'true');
  });
});

describe('ArchiveActionMenu', () => {
  it('opens menu before firing archive action, supports unarchive project, and disables when busy', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    const { rerender } = render(
      <ArchiveActionMenu archived={false} entityType="task" onToggle={onToggle} />
    );

    const taskTrigger = screen.getByRole('button', { name: 'Task actions' });
    await user.click(taskTrigger);
    expect(onToggle).not.toHaveBeenCalled();

    const archiveItem = await screen.findByRole('menuitem', { name: 'Archive task' });
    await user.click(archiveItem);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<ArchiveActionMenu archived={true} entityType="project" onToggle={onToggle} />);
    const projectTrigger = screen.getByRole('button', { name: 'Project actions' });
    await user.click(projectTrigger);
    expect(await screen.findByRole('menuitem', { name: 'Unarchive project' })).toBeInTheDocument();

    rerender(
      <ArchiveActionMenu archived={true} entityType="project" busy={true} onToggle={onToggle} />
    );
    const busyTrigger = screen.getByRole('button', { name: 'Project actions' });
    expect(busyTrigger).toHaveAttribute('aria-disabled', 'true');
    expect(busyTrigger).toHaveAttribute('aria-busy', 'true');
  });
});

describe('MarkdownView', () => {
  it('renders fallback text for null or blank content', () => {
    const { rerender } = render(<MarkdownView content={null} />);
    expect(screen.getByText('No content.')).toBeInTheDocument();

    rerender(<MarkdownView content="   " />);
    expect(screen.getByText('No content.')).toBeInTheDocument();
  });

  it('renders markdown blocks and sanitizes unsafe links', () => {
    const md = [
      '# Heading One',
      '',
      '- [x] Completed item',
      '- [ ] Pending item',
      '',
      '```ts',
      'const value = 42;',
      '```',
      '',
      '| Col A | Col B |',
      '| --- | --- |',
      '| 1 | 2 |',
      '',
      'See [Docs](https://example.com) and [Bad](javascript:alert(1)).'
    ].join('\n');

    render(<MarkdownView content={md} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Heading One' })).toBeInTheDocument();
    expect(screen.getByText('Completed item')).toBeInTheDocument();
    expect(screen.getByText('Pending item')).toBeInTheDocument();
    expect(screen.getByText('const value = 42;')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Col A' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '2' })).toBeInTheDocument();

    const externalLink = screen.getByRole('link', { name: 'Docs' });
    expect(externalLink).toHaveAttribute('href', 'https://example.com');
    expect(externalLink).toHaveAttribute('target', '_blank');
    expect(externalLink).toHaveAttribute('rel', 'noopener noreferrer');

    const unsafeLink = screen.getByRole('link', { name: 'Bad' });
    expect(unsafeLink).toHaveAttribute('href', '#');
    expect(unsafeLink).not.toHaveAttribute('target');
  });

  it('renders strikethrough inline syntax', () => {
    render(<MarkdownView content="Old ~~deprecated~~ text" />);
    const del = screen.getByText('deprecated');
    expect(del.tagName).toBe('DEL');
  });

  it('renders nested italic, bold, code, and relative non-core local file references', () => {
    const { container } = render(
      <MarkdownView content="*已完成（已 **Active**；`30.corporate`）* and [baseline.md](./baseline.md)" />
    );
    const em = container.querySelector('em');
    expect(em).toBeInTheDocument();
    expect(em?.querySelector('strong')).toHaveTextContent('Active');
    expect(em?.querySelector('code')).toHaveTextContent('30.corporate');

    const localRef = screen.getByText('baseline.md');
    expect(localRef).toHaveClass('zest-local-ref');
    expect(localRef).toHaveAttribute('title', './baseline.md');
    expect(screen.queryByRole('link', { name: 'baseline.md' })).not.toBeInTheDocument();
  });

  it('renders <br> inside table cells and nested unordered lists', () => {
    const md = [
      '| Stage | Timing |',
      '| --- | --- |',
      '| RDS | `migrate`: 2s<br>`provision`: 4s |',
      '',
      '- [ ] Parent item',
      '  - Nested detail',
      '    - Deep detail'
    ].join('\n');

    const { container } = render(<MarkdownView content={md} />);
    expect(container.querySelector('td br')).toBeInTheDocument();
    expect(container.querySelector('ul ul ul')).toBeInTheDocument();
    expect(screen.getByText('Nested detail')).toBeInTheDocument();
    expect(screen.getByText('Deep detail')).toBeInTheDocument();
  });
});

describe('ProgressMilestonesCard', () => {
  it('expands by default when milestones exist and collapses on click', async () => {
    const user = userEvent.setup();
    render(
      <ProgressMilestonesCard
        progress={71}
        milestones={[
          { name: 'Phase 1', done: true },
          { name: 'Phase 2', done: false }
        ]}
      />
    );

    expect(screen.getByText('71%')).toBeInTheDocument();
    expect(screen.getByText('1/2')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '71');
    expect(screen.getByText('Phase 1')).toBeInTheDocument();
    expect(screen.getByText('Phase 2')).toBeInTheDocument();
    expect(screen.queryByText(/Checklist/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /71%/i }));
    expect(screen.queryByText('Phase 1')).not.toBeInTheDocument();
  });

  it('stays collapsed by default when milestones list is empty', () => {
    render(<ProgressMilestonesCard progress={null} milestones={[]} />);

    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getByText('No milestones')).toBeInTheDocument();
    expect(screen.queryByText('No milestones defined in frontmatter.')).not.toBeInTheDocument();
  });
});

describe('HumanInTheLoopCard', () => {
  it('renders calm empty state when there are no decisions or actions', () => {
    const { container } = render(
      <HumanInTheLoopCard humanInTheLoop={{ decisions: [], actions: [] }} />
    );
    expect(container.querySelector('[data-widget="human-in-the-loop"]')).toHaveAttribute(
      'data-tone',
      'clear'
    );
    expect(screen.getByText('No pending decisions or actions')).toBeInTheDocument();
    expect(screen.queryByText('Needs Decision')).not.toBeInTheDocument();
    expect(screen.queryByText('Needs Action')).not.toBeInTheDocument();
  });

  it('renders decisions and actions open by default and toggles collapse on click', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: ['Approve [PR #2094](https://example.com/pr/2094) for `prod`.'],
          actions: ['Rotate `ORBIT_BUILD_TOKEN` in Forgejo settings.']
        }}
      />
    );

    expect(container.querySelector('[data-widget="human-in-the-loop"]')).toHaveAttribute(
      'data-tone',
      'warning'
    );
    const allFilter = screen.getByRole('button', { name: /^All\s+2$/i });
    const decisionFilter = screen.getByRole('button', { name: /^Needs Decision\s+1$/i });
    const actionFilter = screen.getByRole('button', { name: /^Needs Action\s+1$/i });
    expect(allFilter).toHaveAttribute('aria-pressed', 'true');
    expect(decisionFilter).toHaveAttribute('aria-pressed', 'false');
    expect(actionFilter).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('heading', { name: 'Needs Decision' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs Action' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'PR #2094' })).toHaveAttribute(
      'href',
      'https://example.com/pr/2094'
    );
    expect(screen.getByText('prod')).toBeInTheDocument();
    expect(screen.getByText('ORBIT_BUILD_TOKEN')).toBeInTheDocument();

    const trigger = screen.getByRole('button', { name: /Human in the Loop/i });
    await user.click(trigger);
    expect(screen.queryByRole('heading', { name: 'Needs Decision' })).not.toBeInTheDocument();

    await user.click(trigger);
    expect(await screen.findByRole('heading', { name: 'Needs Decision' })).toBeInTheDocument();
  });

  it('filters between Decisions, Actions, and All, auto-expands on filter click, and degrades cleanly when a category clears', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: ['Choose alert threshold.'],
          actions: ['Approve APE proposal.']
        }}
      />
    );

    const card = container.querySelector('[data-widget="human-in-the-loop"]');
    const allFilter = screen.getByRole('button', { name: /^All\s+2$/i });
    const decisionFilter = screen.getByRole('button', { name: /^Needs Decision\s+1$/i });
    const actionFilter = screen.getByRole('button', { name: /^Needs Action\s+1$/i });

    await user.click(actionFilter);
    expect(actionFilter).toHaveAttribute('aria-pressed', 'true');
    expect(decisionFilter).toHaveAttribute('aria-pressed', 'false');
    expect(allFilter).toHaveAttribute('aria-pressed', 'false');
    expect(card).toHaveAttribute('data-tone', 'info');
    expect(screen.queryByRole('heading', { name: 'Needs Decision' })).not.toBeInTheDocument();
    expect(screen.queryByText('Choose alert threshold.')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs Action' })).toBeInTheDocument();
    expect(screen.getByText('Approve APE proposal.')).toBeInTheDocument();

    await user.click(decisionFilter);
    expect(decisionFilter).toHaveAttribute('aria-pressed', 'true');
    expect(card).toHaveAttribute('data-tone', 'warning');
    expect(screen.queryByRole('heading', { name: 'Needs Action' })).not.toBeInTheDocument();
    expect(screen.queryByText('Approve APE proposal.')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs Decision' })).toBeInTheDocument();
    expect(screen.getByText('Choose alert threshold.')).toBeInTheDocument();

    await user.click(allFilter);
    expect(allFilter).toHaveAttribute('aria-pressed', 'true');
    expect(card).toHaveAttribute('data-tone', 'warning');
    expect(screen.getByRole('heading', { name: 'Needs Decision' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Needs Action' })).toBeInTheDocument();

    // Collapse card, then click Needs Action -> auto-expands showing only Needs Action
    await user.click(screen.getByRole('button', { name: 'Collapse section' }));
    expect(screen.queryByRole('heading', { name: 'Needs Action' })).not.toBeInTheDocument();

    await user.click(actionFilter);
    expect(await screen.findByRole('heading', { name: 'Needs Action' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Needs Decision' })).not.toBeInTheDocument();

    // Filter to Needs Decision, then simulate live refresh removing all decisions
    await user.click(decisionFilter);
    expect(screen.getByRole('heading', { name: 'Needs Decision' })).toBeInTheDocument();

    rerender(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: [],
          actions: ['Approve APE proposal.']
        }}
      />
    );
    expect(container.querySelector('[data-widget="hitl-filter"]')).not.toBeInTheDocument();
    expect(screen.getByText('1 Action')).toBeInTheDocument();
    expect(card).toHaveAttribute('data-tone', 'info');
    expect(screen.getByRole('heading', { name: 'Needs Action' })).toBeInTheDocument();
    expect(screen.getByText('Approve APE proposal.')).toBeInTheDocument();
  });

  it('renders only the non-empty section with action-only info tone and hides filter bar', () => {
    const { rerender, container } = render(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: ['Pick rollout window.'],
          actions: []
        }}
      />
    );

    expect(container.querySelector('[data-widget="human-in-the-loop"]')).toHaveAttribute(
      'data-tone',
      'warning'
    );
    expect(container.querySelector('[data-widget="hitl-filter"]')).not.toBeInTheDocument();
    expect(screen.getByText('1 Decision')).toBeInTheDocument();
    expect(screen.queryByText('Needs Action')).not.toBeInTheDocument();
    expect(screen.getByText('Pick rollout window.')).toBeInTheDocument();

    rerender(
      <HumanInTheLoopCard
        humanInTheLoop={{
          decisions: [],
          actions: ['Merge PR #2340.']
        }}
      />
    );

    expect(container.querySelector('[data-widget="human-in-the-loop"]')).toHaveAttribute(
      'data-tone',
      'info'
    );
    expect(container.querySelector('[data-widget="hitl-filter"]')).not.toBeInTheDocument();
    expect(screen.getByText('1 Action')).toBeInTheDocument();
    expect(screen.queryByText('Needs Decision')).not.toBeInTheDocument();
    expect(screen.getByText('Merge PR #2340.')).toBeInTheDocument();
  });
});

describe('ChecklistCard', () => {
  it('renders calm empty state when progress markdown has no checklist', () => {
    render(<ChecklistCard progressMarkdown="# Task\n\nJust notes." />);
    expect(screen.getByText('No checklist items')).toBeInTheDocument();
  });

  it('renders phased checklist open by default with rolled-up counts, special rows, and collapse toggle', async () => {
    const user = userEvent.setup();
    const md = [
      '## Checklist',
      '',
      '### P0 · Prep',
      '#### P0-a · Setup',
      '- [x] **P0.1** Configure repo',
      '  - [x] Nested check',
      '- [ ] 🏁 **M1** Milestone reached',
      '- [ ] 🚦 **G1** Wait for approval',
      '- ~~P0.2~~ Cancelled note'
    ].join('\n');

    render(<ChecklistCard progressMarkdown={md} />);

    expect(screen.getAllByText('2/4')).toHaveLength(3);
    expect(screen.getByText('P0 · Prep')).toBeInTheDocument();
    expect(screen.getByText('P0-a · Setup')).toBeInTheDocument();
    expect(screen.getByText(/Configure repo/)).toBeInTheDocument();
    expect(screen.getByText('Nested check')).toBeInTheDocument();
    expect(screen.getByText(/Milestone reached/)).toBeInTheDocument();
    expect(screen.getByText(/Wait for approval/)).toBeInTheDocument();
    expect(screen.getByText('P0.2').tagName).toBe('DEL');

    const trigger = screen.getByRole('button', { name: /Checklist/i });
    await user.click(trigger);
    expect(screen.queryByText(/Configure repo/)).not.toBeInTheDocument();
  });
});

describe('TaskDocumentsCard and TaskDetailContent', () => {
  it('keeps documents and sibling artifacts collapsed by default and expands to show tabs', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();

    render(
      <TaskDocumentsCard
        documents={{ progress: '# Progress', plan: '# Plan', req: '# Req' }}
        artifacts={[{ name: 'notes.md', type: 'file' }]}
        activeTab="progress"
        onTabChange={onTabChange}
      />
    );

    expect(screen.queryByText('Progress')).not.toBeInTheDocument();
    expect(screen.queryByText('notes.md')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Documents/i }));
    expect(await screen.findByText('Progress')).toBeInTheDocument();
    expect(screen.getByText('notes.md')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'plan.md' }));
    expect(onTabChange).toHaveBeenCalledWith('plan');
  });

  it('orders all four task detail sections consistently with first three open and documents collapsed', () => {
    const { container } = render(
      <TaskDetailContent
        detail={{
          project: {
            slug: 'alpha',
            archived: false,
            name: 'Project Alpha',
            path: '/alpha',
            repos: []
          },
          task: {
            slug: 'demo',
            projectSlug: 'alpha',
            archived: false,
            title: 'Demo Task',
            path: '/alpha/tasks/demo',
            files: { req: true, plan: true, progress: true },
            progress: 50,
            milestones: [{ name: 'M1', done: true }],
            humanInTheLoop: { decisions: ['Approve deploy'], actions: [] },
            checklist: { done: 1, total: 2 },
            warnings: [],
            updatedAt: '2026-12-20T09:00:00.000Z'
          },
          documents: {
            progress: '## Checklist\n\n- [x] First step\n- [ ] Second step',
            plan: '# Plan Doc',
            req: '# Req Doc'
          },
          artifacts: []
        }}
        activeDocTab="progress"
        onDocTabChange={vi.fn()}
      />
    );

    const widgets = Array.from(container.querySelectorAll('[data-widget]')).map(el =>
      el.getAttribute('data-widget')
    );
    expect(widgets).toEqual([
      'progress-milestones',
      'human-in-the-loop',
      'checklist',
      'documents'
    ]);
    expect(screen.getByText('M1')).toBeInTheDocument();
    expect(screen.getByText('Approve deploy')).toBeInTheDocument();
    expect(screen.getByText('First step')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'plan.md' })).not.toBeInTheDocument();
  });

  it('expands Documents and switches tabs when clicking a core task doc link inside ChecklistCard', async () => {
    const user = userEvent.setup();
    const onDocTabChange = vi.fn();

    render(
      <TaskDetailContent
        detail={{
          project: {
            slug: 'alpha',
            archived: false,
            name: 'Project Alpha',
            path: '/alpha',
            repos: []
          },
          task: {
            slug: 'demo',
            projectSlug: 'alpha',
            archived: false,
            title: 'Demo Task',
            path: '/alpha/tasks/demo',
            files: { req: true, plan: true, progress: true },
            progress: 50,
            milestones: [{ name: 'M1', done: true }],
            humanInTheLoop: { decisions: [], actions: [] },
            checklist: { done: 1, total: 1 },
            warnings: [],
            updatedAt: '2026-12-20T09:00:00.000Z'
          },
          documents: {
            progress: '## Checklist\n\n- [x] Review [plan.md](./plan.md) and [notes.md](./notes.md)',
            plan: '# Plan Doc',
            req: '# Req Doc'
          },
          artifacts: []
        }}
        activeDocTab="progress"
        onDocTabChange={onDocTabChange}
      />
    );

    expect(screen.queryByRole('tab', { name: 'plan.md' })).not.toBeInTheDocument();
    const localRef = screen.getByRole('button', { name: 'notes.md' });
    expect(localRef).toHaveClass('zest-doc-link');
    expect(localRef).toHaveAttribute('title', 'notes.md');

    await user.click(screen.getByRole('button', { name: 'plan.md' }));
    expect(onDocTabChange).toHaveBeenCalledWith('plan');
    expect(await screen.findByRole('tab', { name: 'plan.md' })).toBeInTheDocument();
  });

  it('renders RoutineSummaryCard, stacked multi-line HITL, independent status cards, sop.md/req.md reference card, and run log preview', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ path: 'runs/2026-12-21.md', content: '# Run Ledger\n\nAll 26 checked.' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    try {
      const { container } = render(
        <TaskDetailContent
          detail={{
            kind: 'routine',
            project: {
              slug: 'model-router',
              archived: false,
              name: 'Model Router',
              path: '/model-router',
              repos: []
            },
            item: {
              kind: 'routine',
              slug: 'user-feedback-triage',
              projectSlug: 'model-router',
              archived: false,
              title: 'User Feedback Triage',
              path: '/model-router/routines/user-feedback-triage',
              files: { req: true, sop: true, status: true },
              status: 'active',
              schedule: 'Daily 09:00 BJT',
              lastRun: '2026-12-21T08:58:00.000Z',
              summary: 'Queue healthy; 1 decision waiting for sign-off.',
              metrics: [
                { label: 'AMR Lane P50', value: '104.6s', target: '<100s', delta: '-62.5%', tone: 'ok' },
                { label: 'Pending HITL', value: '1', tone: 'warn' }
              ],
              progress: null,
              milestones: [],
              humanInTheLoop: {
                decisions: [
                  '**H2** OPEND-8045\n- **Evidence**: Trace 66a2\n- See [2026-12-21.md](runs/2026-12-21.md)'
                ],
                actions: ['**H6** Merge PR #2356']
              },
              checklist: { done: 1, total: 2 },
              warnings: [],
              updatedAt: '2026-12-21T09:00:00.000Z'
            },
            documents: {
              status: [
                '# User Feedback Triage',
                '',
                '[req.md](req.md) · [sop.md](sop.md)',
                '',
                '## Open Items',
                '| Ticket | State |',
                '| --- | --- |',
                '| OPEND-8045 | Follow up |',
                '',
                '## Recently Resolved',
                '- OPEND-8091 closed',
                '',
                '## Changelog',
                '- 2026-12-21 pilot completed'
              ].join('\n'),
              sop: '# SOP Runbook\n\nCheck Loki first.',
              req: '# Routine Goal'
            },
            artifacts: [
              { name: 'pilot-run.md', type: 'file' },
              { name: 'runs', type: 'directory', children: [{ name: 'runs/2026-12-21.md', type: 'file' }] }
            ]
          }}
          activeDocTab="sop"
          onDocTabChange={vi.fn()}
        />
      );

      const widgets = Array.from(container.querySelectorAll('[data-widget]')).map(el =>
        el.getAttribute('data-widget')
      );
      expect(widgets).toEqual([
        'routine-summary',
        'routine-metrics',
        'human-in-the-loop',
        'hitl-filter',
        'routine-status',
        'routine-status-prelude',
        'routine-status-section',
        'routine-status-section',
        'routine-status-section',
        'documents'
      ]);
      expect(screen.getByText('Daily 09:00 BJT')).toBeInTheDocument();
      expect(screen.getByText('Queue healthy; 1 decision waiting for sign-off.')).toBeInTheDocument();
      expect(screen.getByText('104.6s')).toBeInTheDocument();
      expect(screen.getByText('-62.5%')).toBeInTheDocument();
      expect(screen.getByText('Target <100s')).toBeInTheDocument();
      expect(screen.queryByText('1 open')).not.toBeInTheDocument();
      expect(screen.getByText('Evidence')).toBeInTheDocument();
      expect(screen.getByRole('cell', { name: 'OPEND-8045' })).toBeInTheDocument();
      // Completed and history sections start collapsed by default
      expect(screen.queryByText('OPEND-8091 closed')).not.toBeInTheDocument();
      expect(screen.queryByText('2026-12-21 pilot completed')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Recently Resolved/i }));
      expect(await screen.findByText('OPEND-8091 closed')).toBeInTheDocument();

      // Clicking nested run log link inside HITL expands Reference & Run Logs and previews artifact
      await user.click(screen.getByRole('button', { name: '2026-12-21.md' }));
      expect(await screen.findByText('Run Ledger')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Reference & Run Logs/i })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'status.md' })).not.toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'sop.md' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'req.md' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Run Logs' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'pilot-run.md' })).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/artifact?kind=routine&project=model-router&slug=user-feedback-triage'),
        { cache: 'no-store' }
      );
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('path=runs%2F2026-12-21.md'),
        { cache: 'no-store' }
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders RoutineSummaryCard paused state and legacy open/done counts when metrics are absent', () => {
    render(
      <RoutineSummaryCard
        routine={{
          kind: 'routine',
          slug: 'paused-r',
          projectSlug: 'alpha',
          archived: false,
          title: 'Paused Routine',
          path: '/alpha/routines/paused-r',
          files: { req: true, sop: true, status: true },
          status: 'paused',
          schedule: null,
          lastRun: null,
          summary: null,
          metrics: [],
          progress: null,
          milestones: [],
          humanInTheLoop: { decisions: [], actions: [] },
          checklist: { done: 1, total: 3 },
          warnings: [],
          updatedAt: null
        }}
      />
    );
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText('Routine')).toBeInTheDocument();
    expect(screen.getByText('2 open')).toBeInTheDocument();
    expect(screen.getByText('1 done')).toBeInTheDocument();
  });
});
