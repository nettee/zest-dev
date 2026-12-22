import { Toasty } from '@cloudflare/kumo/components/toast';
import { TooltipProvider } from '@cloudflare/kumo/components/tooltip';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import type { TaskDetailResponse, WorkspaceOverview } from '../../types/dashboard';
import { StandaloneTaskPage } from './StandaloneTaskPage';

function makeTaskDetail(archived = false): TaskDetailResponse {
  return {
    project: {
      slug: 'alpha',
      archived: false,
      name: 'Project Alpha',
      path: '/Users/dev/workspace/alpha',
      repos: ['api-core']
    },
    task: {
      slug: 'task-one',
      projectSlug: 'alpha',
      archived,
      title: 'Implement CI',
      path: '/Users/dev/workspace/alpha/tasks/task-one',
      files: { req: true, plan: true, progress: true },
      progress: 75,
      milestones: [
        { name: 'Lint setup', done: true },
        { name: 'Unit tests', done: false }
      ],
      humanInTheLoop: { decisions: [], actions: [] },
      checklist: { done: 3, total: 4 },
      warnings: [],
      updatedAt: '2026-12-20T09:30:00.000Z'
    },
    documents: {
      progress: '# Progress Body\n\nTracking work.\n\n## Checklist\n\n- [x] Setup lint\n- [ ] Add unit tests',
      plan: '# Plan Body\n\nUse oxlint.',
      req: '# Req Body\n\nRequire gates.'
    },
    artifacts: []
  };
}

function makeOverview(): WorkspaceOverview {
  return {
    generatedAt: '2026-12-20T10:00:00.000Z',
    roots: ['/Users/dev/workspace'],
    summary: {
      projectCount: 1,
      archivedProjectCount: 0,
      activeTaskCount: 1,
      archivedTaskCount: 0,
      completedTaskCount: 0,
      inProgressTaskCount: 1,
      notStartedTaskCount: 0,
      averageProgress: 75,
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
        hasAgentsMd: false,
        repos: [],
        docsCount: 0,
        updatedAt: '2026-12-20T09:30:00.000Z',
        stats: {
          activeTasks: 1,
          archivedTasks: 0,
          completedTasks: 0,
          inProgressTasks: 1,
          notStartedTasks: 0,
          averageProgress: 75,
          milestonesDone: 1,
          milestonesTotal: 2
        },
        tasks: [makeTaskDetail(false).task]
      }
    ]
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function renderStandalone(onNavigate = vi.fn()) {
  return render(
    <TooltipProvider>
      <Toasty>
        <StandaloneTaskPage
          initialRoute={{
            project: 'alpha',
            task: 'task-one',
            archived: false,
            projectArchived: false
          }}
          isDark={false}
          onToggleTheme={vi.fn()}
          onNavigate={onNavigate}
        />
      </Toasty>
    </TooltipProvider>
  );
}

describe('StandaloneTaskPage', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/projects/alpha/tasks/task-one');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('loads task details, updates document.title, and expands document tabs', async () => {
    const user = userEvent.setup();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(makeTaskDetail(false))));

    renderStandalone();

    expect(await screen.findByRole('heading', { name: 'Implement CI' })).toBeInTheDocument();
    expect(screen.getByText('75%')).toBeInTheDocument();
    expect(screen.getAllByText('1/2')).toHaveLength(2);
    expect(screen.getByText('Lint setup')).toBeInTheDocument();
    expect(screen.getByText('Unit tests')).toBeInTheDocument();
    expect(screen.getByText('No pending decisions or actions')).toBeInTheDocument();
    expect(screen.getByText('Setup lint')).toBeInTheDocument();
    expect(screen.getByText('Add unit tests')).toBeInTheDocument();
    expect(screen.queryByText('Progress Body')).not.toBeInTheDocument();
    expect(document.title).toBe('Implement CI — alpha · Zest Dev');

    await user.click(screen.getByRole('button', { name: /Documents/i }));
    expect(await screen.findByText('Progress Body')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'plan.md' }));
    expect(await screen.findByText('Plan Body')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'req.md' }));
    expect(await screen.findByText('Req Body')).toBeInTheDocument();
  });

  it('toggles Live button aria-pressed and refreshes task manually', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(makeTaskDetail(false)));
    vi.stubGlobal('fetch', fetchMock);

    renderStandalone();
    await screen.findByRole('heading', { name: 'Implement CI' });
    const initialCalls = fetchMock.mock.calls.length;

    const liveBtn = screen.getByRole('button', { name: 'Live' });
    expect(liveBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(liveBtn);
    expect(liveBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'Refresh task' }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.length).toBeGreaterThan(initialCalls);
    });
  });

  it('archives task, updates URL pathname to archived route, and reloads detail', async () => {
    const user = userEvent.setup();
    let isArchived = false;
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/archive' && init?.method === 'POST') {
        isArchived = true;
        return Promise.resolve(
          jsonResponse({
            ok: true,
            action: 'archive',
            type: 'task',
            slug: 'task-one',
            project: 'alpha',
            task: 'task-one',
            from: '/a',
            to: '/b',
            dryRun: false,
            updatedFiles: ['/b/progress.md'],
            updatedLinks: 1
          })
        );
      }
      if (url.startsWith('/api/task?')) {
        return Promise.resolve(jsonResponse(makeTaskDetail(isArchived)));
      }
      return Promise.resolve(jsonResponse({ error: `Unexpected ${url}` }, 500));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderStandalone();
    await screen.findByRole('heading', { name: 'Implement CI' });

    expect(
      screen.queryByRole('button', { name: 'Archive task Implement CI' })
    ).not.toBeInTheDocument();

    const liveBtn = screen.getByRole('button', { name: 'Live' });
    const refreshBtn = screen.getByRole('button', { name: 'Refresh task' });
    expect(liveBtn.nextElementSibling).toBe(refreshBtn);

    await user.click(screen.getByRole('button', { name: 'Task actions' }));
    expect(fetchMock).not.toHaveBeenCalledWith('/api/archive', expect.anything());

    await user.click(await screen.findByRole('menuitem', { name: 'Archive task' }));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/projects/alpha/tasks/archived/task-one');
    });
    expect(await screen.findByText('Archived')).toBeInTheDocument();
    expect(await screen.findByText('Updated 1 relative link in 1 file')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Task actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Unarchive task' })).toBeInTheDocument();
  });

  it('displays Task Unavailable when task fetch fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ error: 'Task not found' }, 404))
    );

    renderStandalone();

    expect(await screen.findByRole('heading', { name: 'Task Unavailable' })).toBeInTheDocument();
    expect(screen.getByText('Task not found')).toBeInTheDocument();
    expect(document.title).toBe('Task Unavailable · Zest Dev');
  });
});

describe('App route dispatch', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.history.replaceState(null, '', '/');
  });

  it('renders StandaloneTaskPage for task routes and navigates back to OverviewPage via All link', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/projects/alpha/tasks/task-one');

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith('/api/task?')) {
          return Promise.resolve(jsonResponse(makeTaskDetail(false)));
        }
        if (url === '/api/overview') {
          return Promise.resolve(jsonResponse(makeOverview()));
        }
        return Promise.resolve(jsonResponse({ error: `Unexpected ${url}` }, 500));
      })
    );

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Implement CI' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'All' }));
    expect(window.location.pathname).toBe('/');
    expect(await screen.findByText('Project Alpha')).toBeInTheDocument();
  });

  it('renders StandaloneTaskPage for routine routes with sop.md tab and routine archiving', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', '/projects/alpha/routines/triage');

    const routine = {
      kind: 'routine' as const,
      slug: 'triage',
      projectSlug: 'alpha',
      archived: false,
      title: 'Feedback Triage',
      path: '/Users/dev/workspace/alpha/routines/triage',
      files: { req: true, sop: true, status: true },
      status: 'active' as const,
      schedule: 'Daily 09:00 BJT',
      lastRun: '2026-12-21T09:00:00.000Z',
      progress: null,
      milestones: [],
      humanInTheLoop: {
        decisions: ['**H1** Pick route\n- Evidence: trace 1'],
        actions: []
      },
      checklist: { done: 1, total: 2 },
      warnings: [],
      updatedAt: '2026-12-21T09:00:00.000Z'
    };

    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/routine?')) {
        const isArchived = url.includes('archived=1');
        return Promise.resolve(
          jsonResponse({
            project: {
              slug: 'alpha',
              archived: false,
              name: 'Project Alpha',
              path: '/Users/dev/workspace/alpha',
              repos: []
            },
            routine: { ...routine, archived: isArchived },
            documents: {
              status: '## Open\n- [ ] Check ticket\n\n## Done\n- [x] Old ticket',
              sop: '# SOP Runbook',
              req: '# Goal'
            },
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

    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Feedback Triage' })).toBeInTheDocument();
    expect(screen.getByText('Daily 09:00 BJT')).toBeInTheDocument();
    expect(screen.getByText('Check ticket')).toBeInTheDocument();
    expect(screen.queryByText('Old ticket')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reference & Run Logs/i }));
    expect(screen.queryByRole('tab', { name: 'status.md' })).not.toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'sop.md' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'req.md' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Routine actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Archive routine' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/archive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'routine',
          project: 'alpha',
          routine: 'triage',
          projectArchived: false
        })
      });
    });
    expect(window.location.pathname).toBe('/projects/alpha/routines/archived/triage');
  });
});
