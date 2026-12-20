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

  it('loads overview without summary metrics, shows calm HITL bar, and keeps archived projects collapsed', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeOverview())));

    renderOverviewPage();

    expect(await screen.findByText('Project Alpha')).toBeInTheDocument();
    expect(screen.getByText('Setup CI Gates')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Workspace summary' })).not.toBeInTheDocument();
    const hitlRegion = screen.getByRole('region', { name: 'Human in the Loop' });
    expect(hitlRegion.querySelector('[data-widget="overview-hitl"]')).toHaveAttribute(
      'data-tone',
      'clear'
    );
    expect(screen.getByText('No pending decisions or actions')).toBeInTheDocument();
    expect(screen.queryByText('Legacy Project')).not.toBeInTheDocument();

    const archivedSectionBtn = screen.getByRole('button', { name: /Archived Projects/i });
    expect(archivedSectionBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(archivedSectionBtn);
    expect(archivedSectionBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Legacy Project')).toBeInTheDocument();
  });

  it('aggregates cross-project HITL decisions and actions, excludes 100% clean tasks, opens drawer, and toggles collapse', async () => {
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
        slug: 'ready-task',
        projectSlug: 'alpha',
        archived: false,
        title: 'Finished Migration',
        path: '/Users/dev/workspace/alpha/tasks/ready-task',
        files: { req: true, plan: true, progress: true },
        progress: 100,
        milestones: [{ name: 'Done', done: true }],
        humanInTheLoop: { decisions: [], actions: [] },
        checklist: { done: 2, total: 2 },
        warnings: [],
        updatedAt: '2026-12-20T09:45:00.000Z'
      }
    );

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/overview') {
        return Promise.resolve(jsonResponse(overview));
      }
      if (url.startsWith('/api/task?')) {
        return Promise.resolve(
          jsonResponse({
            ...makeTaskDetail(),
            task: overview.projects[0].tasks[1]
          })
        );
      }
      return Promise.resolve(jsonResponse({ error: `Unexpected ${url}` }, 500));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderOverviewPage();

    const hitlRegion = await screen.findByRole('region', { name: 'Human in the Loop' });
    expect(hitlRegion.querySelector('[data-widget="overview-hitl"]')).toHaveAttribute(
      'data-tone',
      'warning'
    );
    expect(within(hitlRegion).getByText('1 Decision')).toBeInTheDocument();
    expect(within(hitlRegion).getByText('1 Action')).toBeInTheDocument();
    expect(within(hitlRegion).getByText('Approve canary window')).toBeInTheDocument();
    expect(within(hitlRegion).getByText('BUILD_TOKEN')).toBeInTheDocument();
    expect(within(hitlRegion).queryByText('Ready for Review')).not.toBeInTheDocument();
    expect(within(hitlRegion).queryByText('Finished Migration')).not.toBeInTheDocument();

    // Clicking a HITL item opens the task detail drawer
    const decisionBtns = within(hitlRegion).getAllByRole('button', { name: /Release Gate/i });
    await user.click(decisionBtns[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Release Gate' });
    expect(within(dialog).getByText('Approve canary window')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close drawer (Esc)' }));

    // Collapse and re-expand the HITL aggregation panel
    const toggleBtn = within(hitlRegion).getByRole('button', { name: /Human in the Loop/i });
    await user.click(toggleBtn);
    expect(within(hitlRegion).queryByText('Approve canary window')).not.toBeInTheDocument();
    await user.click(toggleBtn);
    expect(await within(hitlRegion).findByText('Approve canary window')).toBeInTheDocument();
  });

  it('uses info tone on overview HITL panel when only actions are pending', async () => {
    const overview = makeOverview();
    overview.projects[0].tasks[0].humanInTheLoop = {
      decisions: [],
      actions: ['Merge PR #2340']
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(overview)));

    renderOverviewPage();

    const hitlRegion = await screen.findByRole('region', { name: 'Human in the Loop' });
    expect(hitlRegion.querySelector('[data-widget="overview-hitl"]')).toHaveAttribute(
      'data-tone',
      'info'
    );
    expect(within(hitlRegion).getByText('1 Action')).toBeInTheDocument();
    expect(within(hitlRegion).getByText('Merge PR #2340')).toBeInTheDocument();
  });

  it('filters by search query, shows empty state, and resets filters', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeOverview())));

    renderOverviewPage();
    await screen.findByText('Setup CI Gates');

    const searchInput = screen.getByRole('searchbox', {
      name: 'Search projects, tasks, milestones, repos'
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
            dryRun: false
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
});
