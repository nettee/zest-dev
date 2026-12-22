import { Toasty } from '@cloudflare/kumo/components/toast';
import { TooltipProvider } from '@cloudflare/kumo/components/tooltip';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskDetailResponse, WorkspaceOverview } from '../../types/dashboard';
import { OverviewPage } from './OverviewPage';

function makeOverview(): WorkspaceOverview {
  return {
    generatedAt: '2026-12-20T10:00:00.000Z',
    roots: ['/Users/dev/workspace'],
    summary: {
      projectCount: 1,
      archivedProjectCount: 1,
      activeTaskCount: 1,
      archivedTaskCount: 0,
      completedTaskCount: 0,
      inProgressTaskCount: 1,
      notStartedTaskCount: 0,
      averageProgress: 60,
      milestonesDone: 1,
      milestonesTotal: 2
    },
    projects: [
      {
        slug: 'alpha',
        name: 'Project Alpha',
        path: '/Users/dev/workspace/alpha',
        archived: false,
        canArchive: true,
        hasAgentsMd: true,
        repos: ['api-core'],
        docsCount: 1,
        updatedAt: '2026-12-20T09:00:00.000Z',
        stats: {
          activeTasks: 1,
          archivedTasks: 0,
          completedTasks: 0,
          inProgressTasks: 1,
          notStartedTasks: 0,
          averageProgress: 60,
          milestonesDone: 1,
          milestonesTotal: 2
        },
        tasks: [
          {
            slug: 'ci-setup',
            projectSlug: 'alpha',
            archived: false,
            title: 'Setup CI Gates',
            path: '/Users/dev/workspace/alpha/tasks/ci-setup',
            files: { req: true, plan: true, progress: true },
            progress: 60,
            milestones: [
              { name: 'Lint', done: true },
              { name: 'Tests', done: false }
            ],
            humanInTheLoop: { decisions: [], actions: [] },
            checklist: { done: 1, total: 2 },
            warnings: [],
            updatedAt: '2026-12-20T09:00:00.000Z'
          }
        ]
      },
      {
        slug: 'legacy',
        name: 'Legacy Project',
        path: '/Users/dev/workspace/archived/legacy',
        archived: true,
        canArchive: true,
        hasAgentsMd: false,
        repos: [],
        docsCount: 0,
        updatedAt: '2026-12-01T09:00:00.000Z',
        stats: {
          activeTasks: 0,
          archivedTasks: 1,
          completedTasks: 0,
          inProgressTasks: 0,
          notStartedTasks: 0,
          averageProgress: null,
          milestonesDone: 0,
          milestonesTotal: 0
        },
        tasks: [
          {
            slug: 'old-task',
            projectSlug: 'legacy',
            archived: true,
            title: 'Old Migration',
            path: '/Users/dev/workspace/archived/legacy/tasks/old-task',
            files: { req: true, plan: true, progress: true },
            progress: 100,
            milestones: [],
            humanInTheLoop: { decisions: [], actions: [] },
            checklist: { done: 0, total: 0 },
            warnings: [],
            updatedAt: '2026-12-01T09:00:00.000Z'
          }
        ]
      }
    ]
  };
}

function makeTaskDetail(): TaskDetailResponse {
  return {
    project: {
      slug: 'alpha',
      archived: false,
      name: 'Project Alpha',
      path: '/Users/dev/workspace/alpha',
      repos: ['api-core']
    },
    task: makeOverview().projects[0].tasks[0],
    documents: {
      progress: '# Progress Doc\n\nAll good.\n\n## Checklist\n\n- [x] Configure linter\n- [ ] Write tests',
      plan: '# Plan Doc',
      req: '# Req Doc'
    },
    artifacts: [{ name: 'notes.md', type: 'file' }]
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function renderOverviewPage() {
  return render(
    <TooltipProvider>
      <Toasty>
        <OverviewPage isDark={false} onToggleTheme={vi.fn()} />
      </Toasty>
    </TooltipProvider>
  );
}

describe('OverviewPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('loads overview without summary metrics or top-level HITL banner, shows Warnings tab and clear HITL filter, and keeps archived projects collapsed', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeOverview())));

    renderOverviewPage();

    expect(await screen.findByText('Project Alpha')).toBeInTheDocument();
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Workspace summary' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Human in the Loop' })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Needs Alignment' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Warnings' })).toBeInTheDocument();

    const hitlFilterBtn = screen.getByRole('button', { name: /HITL/i });
    expect(hitlFilterBtn).toHaveAttribute('data-filter', 'hitl');
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'clear');
    expect(hitlFilterBtn).toHaveAttribute('aria-pressed', 'false');
    expect(within(hitlFilterBtn).getByText('0')).toBeInTheDocument();
    expect(screen.queryByText('Legacy Project')).not.toBeInTheDocument();

    const archivedSectionBtn = screen.getByRole('button', { name: /Archived Projects/i });
    expect(archivedSectionBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(archivedSectionBtn);
    expect(archivedSectionBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Legacy Project')).toBeInTheDocument();
  });

  it('keeps inline HITL collapsed by default on active and archived tasks and toggles without opening drawer', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    overview.projects[0].tasks.push(
      {
        slug: 'gate-task',
        projectSlug: 'alpha',
        archived: false,
        title: 'Release Gate',
        path: '/Users/dev/workspace/alpha/tasks/gate-task',
        files: { req: true, plan: true, progress: true },
        progress: 80,
        milestones: [{ name: 'Prep', done: true }],
        humanInTheLoop: {
          decisions: ['Approve canary window'],
          actions: ['Rotate `BUILD_TOKEN`']
        },
        checklist: { done: 4, total: 5 },
        warnings: [],
        updatedAt: '2026-12-20T09:30:00.000Z'
      },
      {
        slug: 'old-gate',
        projectSlug: 'alpha',
        archived: true,
        title: 'Archived Gate',
        path: '/Users/dev/workspace/alpha/tasks/archived/old-gate',
        files: { req: true, plan: true, progress: true },
        progress: 100,
        milestones: [],
        humanInTheLoop: {
          decisions: ['Old archived decision'],
          actions: []
        },
        checklist: { done: 0, total: 0 },
        warnings: [],
        updatedAt: '2026-12-10T09:30:00.000Z'
      }
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(overview)));

    renderOverviewPage();

    expect(await screen.findByText('Release Gate')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Setup CI Gates' })
    ).not.toBeInTheDocument();

    const expandBtn = screen.getByRole('button', {
      name: 'Expand 2 Human in the Loop items for Release Gate'
    });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');

    const hitlFilterBtn = screen.getByRole('button', { name: /^HITL\s+1 task$/i });
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'warning');

    // Toggle expand/collapse on Release Gate without opening detail drawer
    await user.click(expandBtn);
    const gateInline = screen.getByRole('region', {
      name: 'Human in the Loop for Release Gate'
    });
    expect(gateInline).toHaveAttribute('data-widget', 'task-inline-hitl');
    expect(gateInline).toHaveAttribute('data-tone', 'warning');
    expect(within(gateInline).getByText('Approve canary window')).toBeInTheDocument();
    expect(within(gateInline).getByText('BUILD_TOKEN')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Filter inline HITL between Needs Action, Needs Decision, and All
    await user.click(within(gateInline).getByRole('button', { name: /^Needs Action\s+1$/i }));
    expect(gateInline).toHaveAttribute('data-tone', 'info');
    expect(within(gateInline).queryByText('Approve canary window')).not.toBeInTheDocument();
    expect(within(gateInline).getByText('BUILD_TOKEN')).toBeInTheDocument();

    await user.click(within(gateInline).getByRole('button', { name: /^Needs Decision\s+1$/i }));
    expect(gateInline).toHaveAttribute('data-tone', 'warning');
    expect(within(gateInline).getByText('Approve canary window')).toBeInTheDocument();
    expect(within(gateInline).queryByText('BUILD_TOKEN')).not.toBeInTheDocument();

    await user.click(within(gateInline).getByRole('button', { name: /^All\s+2$/i }));
    expect(gateInline).toHaveAttribute('data-tone', 'warning');
    expect(within(gateInline).getByText('Approve canary window')).toBeInTheDocument();
    expect(within(gateInline).getByText('BUILD_TOKEN')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: 'Collapse 2 Human in the Loop items for Release Gate'
      })
    );
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Archived task inline HITL starts collapsed and expands on click
    await user.click(screen.getByRole('button', { name: /Archived tasks/i }));
    expect(screen.getByText('Archived Gate')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Archived Gate' })
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: 'Expand 1 Human in the Loop item for Archived Gate'
      })
    );
    expect(
      screen.getByRole('region', { name: 'Human in the Loop for Archived Gate' })
    ).toBeInTheDocument();
  });

  it('uses info tone on inline HITL and quick filter when only actions are pending', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    overview.projects[0].tasks[0].humanInTheLoop = {
      decisions: [],
      actions: ['Merge PR #2340']
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(overview)));

    renderOverviewPage();

    const hitlFilterBtn = await screen.findByRole('button', { name: /^HITL\s+1 task$/i });
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'info');
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Setup CI Gates' })
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole('button', {
        name: 'Expand 1 Human in the Loop item for Setup CI Gates'
      })
    );
    const inlineHitl = screen.getByRole('region', {
      name: 'Human in the Loop for Setup CI Gates'
    });
    expect(inlineHitl).toHaveAttribute('data-tone', 'info');
    expect(within(inlineHitl).getByText('Merge PR #2340')).toBeInTheDocument();
  });

  it('filters to only HITL tasks across By Project and By Time views and restores on toggle or reset', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    overview.projects[0].tasks.push({
      slug: 'gate-task',
      projectSlug: 'alpha',
      archived: false,
      title: 'Release Gate',
      path: '/Users/dev/workspace/alpha/tasks/gate-task',
      files: { req: true, plan: true, progress: true },
      progress: 80,
      milestones: [],
      humanInTheLoop: {
        decisions: ['Approve canary window'],
        actions: []
      },
      checklist: { done: 0, total: 0 },
      warnings: [],
      updatedAt: '2026-12-20T09:30:00.000Z'
    });
    overview.projects.push({
      slug: 'quiet',
      name: 'Quiet Project',
      path: '/Users/dev/workspace/quiet',
      archived: false,
      canArchive: true,
      hasAgentsMd: false,
      repos: [],
      docsCount: 0,
      updatedAt: '2026-12-20T08:00:00.000Z',
      stats: {
        activeTasks: 1,
        archivedTasks: 0,
        completedTasks: 0,
        inProgressTasks: 1,
        notStartedTasks: 0,
        averageProgress: 30,
        milestonesDone: 0,
        milestonesTotal: 0
      },
      tasks: [
        {
          slug: 'quiet-task',
          projectSlug: 'quiet',
          archived: false,
          title: 'Quiet Task',
          path: '/Users/dev/workspace/quiet/tasks/quiet-task',
          files: { req: true, plan: true, progress: true },
          progress: 30,
          milestones: [],
          humanInTheLoop: { decisions: [], actions: [] },
          checklist: { done: 0, total: 0 },
          warnings: [],
          updatedAt: '2026-12-20T08:00:00.000Z'
        }
      ]
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(overview)));

    renderOverviewPage();
    expect(await screen.findByText('Quiet Project')).toBeInTheDocument();
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: 'Expand 1 Human in the Loop item for Release Gate'
      })
    ).toHaveAttribute('aria-expanded', 'false');

    const hitlFilterBtn = screen.getByRole('button', { name: /^HITL\s+1 task$/i });
    await user.click(hitlFilterBtn);
    expect(hitlFilterBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Release Gate')).toBeInTheDocument();
    expect(screen.queryByText('Setup CI Gates')).not.toBeInTheDocument();
    expect(screen.queryByText('Quiet Project')).not.toBeInTheDocument();

    // Selecting HITL filter auto-expands inline HITL, and manual toggle still works
    expect(
      screen.getByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).toBeInTheDocument();
    expect(screen.getByText('Approve canary window')).toBeInTheDocument();
    const collapseInHitl = screen.getByRole('button', {
      name: 'Collapse 1 Human in the Loop item for Release Gate'
    });
    expect(collapseInHitl).toHaveAttribute('aria-expanded', 'true');
    await user.click(collapseInHitl);
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Expand 1 Human in the Loop item for Release Gate'
      })
    );
    expect(
      screen.getByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).toBeInTheDocument();

    // Persists filtering and default-expanded inline HITL when switching to By Time view
    await user.click(screen.getByRole('tab', { name: /By Time/i }));
    expect(screen.getByText('Release Gate')).toBeInTheDocument();
    expect(
      screen.getByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).toBeInTheDocument();
    expect(screen.queryByText('Setup CI Gates')).not.toBeInTheDocument();
    expect(screen.queryByText('Quiet Task')).not.toBeInTheDocument();

    // Clicking HITL button again restores all tasks and auto-collapses inline HITL
    await user.click(hitlFilterBtn);
    expect(hitlFilterBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(screen.getByText('Quiet Task')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).not.toBeInTheDocument();

    // Manual expand before toggling HITL on, then Reset, collapses inline HITL
    await user.click(
      screen.getByRole('button', {
        name: 'Expand 1 Human in the Loop item for Release Gate'
      })
    );
    expect(
      screen.getByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).toBeInTheDocument();
    await user.click(hitlFilterBtn);
    expect(screen.queryByText('Quiet Task')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reset/i }));
    expect(hitlFilterBtn).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Quiet Task')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Release Gate' })
    ).not.toBeInTheDocument();
  });

  it('auto-expands archived task inline HITL when Archived scope and HITL filter are selected', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    overview.projects[0].tasks.push({
      slug: 'old-gate',
      projectSlug: 'alpha',
      archived: true,
      title: 'Archived Gate',
      path: '/Users/dev/workspace/alpha/tasks/archived/old-gate',
      files: { req: true, plan: true, progress: true },
      progress: 100,
      milestones: [],
      humanInTheLoop: {
        decisions: ['Old archived decision'],
        actions: []
      },
      checklist: { done: 0, total: 0 },
      warnings: [],
      updatedAt: '2026-12-10T09:30:00.000Z'
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(overview)));

    renderOverviewPage();
    await screen.findByText('Project Alpha');

    await user.click(screen.getByRole('tab', { name: 'Archived' }));
    expect(await screen.findByText('Archived Gate')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Archived Gate' })
    ).not.toBeInTheDocument();

    const hitlFilterBtn = screen.getByRole('button', { name: /^HITL\s+1 task$/i });
    await user.click(hitlFilterBtn);
    expect(
      screen.getByRole('region', { name: 'Human in the Loop for Archived Gate' })
    ).toBeInTheDocument();
    expect(screen.getByText('Old archived decision')).toBeInTheDocument();

    await user.click(hitlFilterBtn);
    expect(
      screen.queryByRole('region', { name: 'Human in the Loop for Archived Gate' })
    ).not.toBeInTheDocument();
  });

  it('filters by search query, shows empty state, and resets filters', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeOverview())));

    renderOverviewPage();
    await screen.findByText('Setup CI Gates');

    const searchInput = screen.getByRole('searchbox', {
      name: 'Search projects, tasks, routines, milestones, repos'
    });
    await user.type(searchInput, 'does-not-exist');
    expect(screen.getByText('No matching projects or tasks')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset/i }));
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
  });

  it('switches to By Time view and persists timeline mode to localStorage', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeOverview())));

    renderOverviewPage();
    await screen.findByText('Setup CI Gates');

    await user.click(screen.getByRole('tab', { name: /By Time/i }));
    expect(screen.getByText('Today')).toBeInTheDocument();
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(localStorage.getItem('zest-dashboard-view-mode')).toBe('timeline');
  });

  it('opens task detail drawer and archives a task while reloading overview', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/overview') {
        return Promise.resolve(jsonResponse(overview));
      }
      if (url.startsWith('/api/task?')) {
        return Promise.resolve(jsonResponse(makeTaskDetail()));
      }
      if (url === '/api/archive' && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({
            ok: true,
            action: 'archive',
            type: 'task',
            slug: 'ci-setup',
            project: 'alpha',
            task: 'ci-setup',
            from: '/a',
            to: '/b',
            dryRun: false,
            updatedFiles: ['/b/req.md', '/docs/roadmap.md'],
            updatedLinks: 3
          })
        );
      }
      return Promise.resolve(jsonResponse({ error: `Unexpected ${url}` }, 500));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderOverviewPage();
    await screen.findByText('Setup CI Gates');

    await user.click(screen.getByRole('button', { name: /^Setup CI Gates/i }));
    expect(await screen.findByText('Lint')).toBeInTheDocument();
    expect(screen.getByText('Configure linter')).toBeInTheDocument();
    expect(screen.queryByText('Progress Doc')).not.toBeInTheDocument();
    expect(screen.queryByText('notes.md')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Documents/i }));
    expect(await screen.findByText('Progress Doc')).toBeInTheDocument();
    expect(screen.getByText('notes.md')).toBeInTheDocument();

    const dialog = screen.getByRole('dialog', { name: 'Setup CI Gates' });
    expect(
      within(dialog).queryByRole('button', { name: /Archive task Setup CI Gates/i })
    ).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Task actions' }));
    expect(fetchMock).not.toHaveBeenCalledWith('/api/archive', expect.anything());
    await user.click(await screen.findByRole('menuitem', { name: 'Archive task' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'task',
          project: 'alpha',
          task: 'ci-setup',
          projectArchived: false
        })
      });
    });
    expect(await screen.findByText('Updated 3 relative links in 2 files')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close drawer (Esc)' }));

    const archiveButtons = screen.getAllByRole('button', { name: /Archive task Setup CI Gates/i });
    await user.click(archiveButtons[0]);

    await waitFor(() => {
      const archiveCalls = fetchMock.mock.calls.filter(
        call => String(call[0]) === '/api/archive'
      );
      expect(archiveCalls).toHaveLength(2);
    });

    const overviewCalls = fetchMock.mock.calls.filter(call => String(call[0]) === '/api/overview');
    expect(overviewCalls.length).toBeGreaterThanOrEqual(2);
  });

  it('shows error banner when loading overview fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: 'Disk scan failed' }, 500))
    );

    renderOverviewPage();

    expect(await screen.findByText('Failed to scan workspace')).toBeInTheDocument();
    expect(screen.getByText('Disk scan failed')).toBeInTheDocument();
  });

  it('renders routines and tasks in the same project card with labels, expandable multi-line HITL, and routine archiving', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    overview.summary.activeRoutineCount = 1;
    overview.summary.archivedRoutineCount = 0;
    const routine = {
      kind: 'routine' as const,
      slug: 'feedback-triage',
      projectSlug: 'alpha',
      archived: false,
      title: 'Feedback Triage',
      path: '/Users/dev/workspace/alpha/routines/feedback-triage',
      files: { req: true, sop: true, status: true },
      status: 'active' as const,
      schedule: 'Daily 09:00',
      lastRun: '2026-12-20T09:00:00.000Z',
      summary: '1 escalation awaiting review.',
      metrics: [
        { label: 'Pending HITL', value: '1', tone: 'warn' as const },
        { label: 'Closed Today', value: '5', tone: 'ok' as const }
      ],
      progress: null,
      milestones: [],
      humanInTheLoop: {
        decisions: ['**H1** Escalate OPEND-8045\n- Evidence: trace 66a2'],
        actions: []
      },
      checklist: { done: 1, total: 3 },
      warnings: [],
      updatedAt: '2026-12-20T09:30:00.000Z'
    };
    overview.projects[0].routines = [routine];
    overview.projects[0].stats.activeRoutines = 1;
    overview.projects[0].stats.archivedRoutines = 0;

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/overview') return Promise.resolve(jsonResponse(overview));
      if (url.startsWith('/api/routine?')) {
        return Promise.resolve(
          jsonResponse({
            project: {
              slug: 'alpha',
              archived: false,
              name: 'Project Alpha',
              path: '/Users/dev/workspace/alpha',
              repos: ['api-core']
            },
            routine,
            documents: { status: '- [ ] Check queue', sop: '# SOP', req: '# Req' },
            artifacts: []
          })
        );
      }
      if (url === '/api/archive') {
        return Promise.resolve(jsonResponse({ ok: true }));
      }
      return Promise.resolve(jsonResponse({ error: `Unexpected ${url}` }, 500));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderOverviewPage();

    expect(await screen.findByText('Feedback Triage')).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByText('Routine')).toBeInTheDocument();
    expect(within(main).getByText('Task')).toBeInTheDocument();
    expect(screen.getByText('1 escalation awaiting review.')).toBeInTheDocument();
    expect(screen.getByText('Pending HITL:')).toBeInTheDocument();
    expect(screen.getByText('Closed Today:')).toBeInTheDocument();
    expect(screen.getByText('1 task · 1 routine')).toBeInTheDocument();

    // Routine inline HITL starts collapsed; expanding reveals headline while details stay collapsed
    expect(screen.queryByText(/Escalate OPEND-8045/)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', {
        name: 'Expand 1 Human in the Loop item for Feedback Triage'
      })
    );
    expect(screen.getByText(/Escalate OPEND-8045/)).toBeInTheDocument();
    expect(screen.queryByText(/Evidence: trace 66a2/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(await screen.findByText(/Evidence: trace 66a2/)).toBeInTheDocument();

    // Filter toolbar HITL button reports routine and auto-expands/collapses inline HITL
    const hitlFilterBtn = screen.getByRole('button', { name: /HITL/i });
    expect(hitlFilterBtn).toHaveTextContent('1 routine');
    await user.click(
      screen.getByRole('button', {
        name: 'Collapse 1 Human in the Loop item for Feedback Triage'
      })
    );
    expect(screen.queryByText(/Escalate OPEND-8045/)).not.toBeInTheDocument();
    await user.click(hitlFilterBtn);
    expect(screen.getByText(/Escalate OPEND-8045/)).toBeInTheDocument();
    await user.click(hitlFilterBtn);
    expect(screen.queryByText(/Escalate OPEND-8045/)).not.toBeInTheDocument();

    // Open routine detail drawer and verify Reference & Run Logs shows sop.md without status.md
    await user.click(screen.getByText('Feedback Triage'));
    const dialog = await screen.findByRole('dialog', { name: 'Feedback Triage' });
    expect(within(dialog).getAllByText('Routine').length).toBeGreaterThanOrEqual(1);
    await user.click(within(dialog).getByRole('button', { name: /Reference & Run Logs/i }));
    expect(within(dialog).queryByRole('tab', { name: 'status.md' })).not.toBeInTheDocument();
    expect(await within(dialog).findByRole('tab', { name: 'sop.md' })).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Routine actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Archive routine' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'routine',
          project: 'alpha',
          routine: 'feedback-triage',
          projectArchived: false
        })
      });
    });
  });

  it('filters between All, Task, and Routine across By Project and By Time views and resets', async () => {
    const user = userEvent.setup();
    const overview = makeOverview();
    overview.summary.activeRoutineCount = 1;
    overview.projects[0].tasks[0].humanInTheLoop = {
      decisions: [],
      actions: ['Merge CI PR']
    };
    overview.projects.push({
      slug: 'ops',
      name: 'Ops Routine Project',
      path: '/Users/dev/workspace/ops',
      archived: false,
      canArchive: true,
      hasAgentsMd: false,
      repos: [],
      docsCount: 0,
      updatedAt: '2026-12-20T09:30:00.000Z',
      stats: {
        activeTasks: 0,
        archivedTasks: 0,
        activeRoutines: 1,
        archivedRoutines: 0,
        completedTasks: 0,
        inProgressTasks: 0,
        notStartedTasks: 0,
        averageProgress: null,
        milestonesDone: 0,
        milestonesTotal: 0
      },
      tasks: [],
      routines: [
        {
          kind: 'routine',
          slug: 'ops-triage',
          projectSlug: 'ops',
          archived: false,
          title: 'Ops Triage',
          path: '/Users/dev/workspace/ops/routines/ops-triage',
          files: { req: true, sop: true, status: true },
          status: 'active',
          schedule: 'Daily 09:00',
          lastRun: '2026-12-20T09:00:00.000Z',
          progress: null,
          milestones: [],
          humanInTheLoop: {
            decisions: ['Escalate alert'],
            actions: []
          },
          checklist: { done: 0, total: 1 },
          warnings: [],
          updatedAt: '2026-12-20T09:30:00.000Z'
        }
      ]
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(overview)));

    renderOverviewPage();
    expect(await screen.findByText('Project Alpha')).toBeInTheDocument();
    expect(screen.getByText('Ops Routine Project')).toBeInTheDocument();

    const kindTabs = screen.getByRole('tablist', { name: 'Item type' });
    const allTab = within(kindTabs).getByRole('tab', { name: 'All' });
    const taskTab = within(kindTabs).getByRole('tab', { name: 'Task' });
    const routineTab = within(kindTabs).getByRole('tab', { name: 'Routine' });
    const hitlFilterBtn = screen.getByRole('button', { name: /HITL/i });
    expect(hitlFilterBtn).toHaveTextContent('2 items');
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'warning');

    // Routine filter hides task-only projects and updates HITL summary
    await user.click(routineTab);
    expect(routineTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Ops Routine Project')).toBeInTheDocument();
    expect(screen.getByText('Ops Triage')).toBeInTheDocument();
    expect(screen.queryByText('Project Alpha')).not.toBeInTheDocument();
    expect(screen.queryByText('Setup CI Gates')).not.toBeInTheDocument();
    expect(hitlFilterBtn).toHaveTextContent('1 routine');
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'warning');

    // Routine + Archived shows empty state with routine-specific text
    await user.click(screen.getByRole('tab', { name: 'Archived' }));
    expect(screen.getByText('No matching projects or routines')).toBeInTheDocument();
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'clear');
    expect(hitlFilterBtn).toHaveAttribute(
      'title',
      'No routines with pending Human in the Loop in current scope'
    );
    await user.click(
      within(screen.getByRole('tablist', { name: 'Archive scope' })).getByRole('tab', { name: 'All' })
    );
    expect(screen.getByText('Ops Triage')).toBeInTheDocument();

    // Task filter hides routines and routine-only projects and updates HITL summary & tone
    await user.click(taskTab);
    expect(taskTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Project Alpha')).toBeInTheDocument();
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(screen.queryByText('Ops Routine Project')).not.toBeInTheDocument();
    expect(screen.queryByText('Ops Triage')).not.toBeInTheDocument();
    expect(hitlFilterBtn).toHaveTextContent('1 task');
    expect(hitlFilterBtn).toHaveAttribute('data-tone', 'info');

    // Persists in By Time view
    await user.click(screen.getByRole('tab', { name: /By Time/i }));
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(screen.queryByText('Ops Triage')).not.toBeInTheDocument();

    await user.click(routineTab);
    expect(screen.getByText('Ops Triage')).toBeInTheDocument();
    expect(screen.queryByText('Setup CI Gates')).not.toBeInTheDocument();

    // Reset restores All and brings back both tasks and routines
    await user.click(screen.getByRole('button', { name: /Reset/i }));
    expect(allTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(screen.getByText('Ops Triage')).toBeInTheDocument();
    expect(hitlFilterBtn).toHaveTextContent('2 items');
  });
});
