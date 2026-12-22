import { describe, expect, it } from 'vitest';
import type { ProjectItem, TaskItem } from '../types/dashboard';
import {
  ALL_PROJECTS_VALUE,
  classifyTimeGroup,
  countTaskHitl,
  filterProjects,
  filterTasksTimeline,
  hasTaskHitl,
  matchesKind,
  matchesSearch,
  matchesStatus,
  sortTasks,
  summarizeHitlTasks
} from './filters';

function localIso(y: number, m: number, d: number, hh = 12, mm = 0): string {
  return new Date(y, m - 1, d, hh, mm).toISOString();
}

function makeTask(overrides: Partial<TaskItem>): TaskItem {
  return {
    slug: 'task-a',
    projectSlug: 'proj-a',
    archived: false,
    title: 'Task A',
    path: '/tmp/proj-a/tasks/task-a',
    files: { req: true, plan: true, progress: true },
    progress: 50,
    milestones: [{ name: 'Design', done: true }],
    humanInTheLoop: { decisions: [], actions: [] },
    checklist: { done: 1, total: 2 },
    warnings: [],
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides
  };
}

function makeProject(overrides: Partial<ProjectItem>): ProjectItem {
  return {
    slug: 'proj-a',
    name: 'Project Alpha',
    path: '/tmp/proj-a',
    archived: false,
    canArchive: true,
    hasAgentsMd: true,
    repos: ['api-core'],
    docsCount: 1,
    tasks: [],
    stats: {
      activeTasks: 0,
      archivedTasks: 0,
      completedTasks: 0,
      inProgressTasks: 0,
      notStartedTasks: 0,
      averageProgress: null,
      milestonesDone: 0,
      milestonesTotal: 0
    },
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides
  };
}

function makeFixtureProjects(): ProjectItem[] {
  return [
    makeProject({
      slug: 'alpha',
      name: 'Alpha',
      repos: ['alpha-api'],
      tasks: [
        makeTask({
          slug: 'shared-slug',
          projectSlug: 'alpha',
          title: 'Alpha Shared',
          progress: 40,
          updatedAt: localIso(2026, 12, 20, 15, 0)
        }),
        makeTask({
          slug: 'done-today',
          projectSlug: 'alpha',
          title: 'Done Today',
          progress: 100,
          updatedAt: localIso(2026, 12, 20, 16, 0)
        }),
        makeTask({
          slug: 'not-started-week',
          projectSlug: 'alpha',
          title: 'Not Started Week',
          progress: 0,
          updatedAt: localIso(2026, 12, 16, 9, 0)
        }),
        makeTask({
          slug: 'arch-task',
          projectSlug: 'alpha',
          archived: true,
          title: 'Archived Task',
          progress: 100,
          updatedAt: localIso(2026, 12, 19, 10, 0)
        })
      ]
    }),
    makeProject({
      slug: 'beta',
      name: 'Beta',
      tasks: [
        makeTask({
          slug: 'shared-slug',
          projectSlug: 'beta',
          title: 'Beta Shared',
          progress: 80,
          milestones: [{ name: 'Deploy Check', done: false }],
          updatedAt: localIso(2026, 12, 20, 14, 0)
        }),
        makeTask({
          slug: 'no-date',
          projectSlug: 'beta',
          title: 'Undated Task',
          progress: null,
          warnings: ['Missing progress.md'],
          updatedAt: null
        })
      ]
    }),
    makeProject({
      slug: 'legacy',
      name: 'Legacy',
      archived: true,
      tasks: [
        makeTask({
          slug: 'legacy-active-flag',
          projectSlug: 'legacy',
          archived: false,
          title: 'Inside Archived Project',
          progress: 100,
          updatedAt: localIso(2026, 12, 20, 11, 0)
        })
      ]
    })
  ];
}

function makeHitlProjects(): ProjectItem[] {
  return [
    makeProject({
      slug: 'alpha',
      name: 'Alpha',
      tasks: [
        makeTask({
          slug: 'clean-task',
          projectSlug: 'alpha',
          title: 'Clean Task',
          progress: 100,
          updatedAt: localIso(2026, 12, 20, 10, 0)
        }),
        makeTask({
          slug: 'gate-task',
          projectSlug: 'alpha',
          title: 'Gate Task',
          progress: 60,
          humanInTheLoop: {
            decisions: ['Confirm final cutover'],
            actions: ['Verify metrics']
          },
          updatedAt: localIso(2026, 12, 20, 12, 0)
        }),
        makeTask({
          slug: 'arch-hitl',
          projectSlug: 'alpha',
          archived: true,
          title: 'Archived HITL',
          progress: 100,
          humanInTheLoop: {
            decisions: ['Archived decision'],
            actions: []
          },
          updatedAt: localIso(2026, 12, 19, 15, 0)
        })
      ]
    }),
    makeProject({
      slug: 'beta',
      name: 'Beta',
      tasks: [
        makeTask({
          slug: 'action-only',
          projectSlug: 'beta',
          title: 'Action Only',
          progress: 40,
          humanInTheLoop: {
            decisions: [],
            actions: ['Rotate build token']
          },
          updatedAt: localIso(2026, 12, 20, 14, 0)
        })
      ]
    }),
    makeProject({
      slug: 'gamma',
      name: 'Gamma',
      tasks: [
        makeTask({
          slug: 'no-hitl',
          projectSlug: 'gamma',
          title: 'No HITL Task',
          progress: 25,
          updatedAt: localIso(2026, 12, 20, 11, 0)
        })
      ]
    }),
    makeProject({
      slug: 'legacy',
      name: 'Legacy',
      archived: true,
      tasks: [
        makeTask({
          slug: 'legacy-hitl',
          projectSlug: 'legacy',
          archived: false,
          title: 'Legacy HITL',
          progress: 100,
          humanInTheLoop: {
            decisions: ['Legacy decision'],
            actions: []
          },
          updatedAt: localIso(2026, 12, 20, 16, 0)
        })
      ]
    })
  ];
}

describe('filters', () => {
  it('matches all task status filters', () => {
    const inProgress = makeTask({ progress: 40 });
    const done = makeTask({ progress: 100 });
    const empty = makeTask({ progress: null });
    const zero = makeTask({ progress: 0 });
    const warned = makeTask({ warnings: ['Missing req.md'] });

    expect(matchesStatus(inProgress, 'in-progress')).toBe(true);
    expect(matchesStatus(done, 'completed')).toBe(true);
    expect(matchesStatus(empty, 'not-started')).toBe(true);
    expect(matchesStatus(zero, 'not-started')).toBe(true);
    expect(matchesStatus(warned, 'warning')).toBe(true);
    expect(matchesStatus(inProgress, 'warning')).toBe(false);
    expect(matchesStatus(empty, 'all')).toBe(true);
  });

  it('sorts tasks with default bucket + recency + slug order', () => {
    const tasks = [
      makeTask({ slug: 'arch-new', archived: true, progress: 100, updatedAt: '2026-12-20T15:00:00Z' }),
      makeTask({ slug: 'done-new', progress: 100, updatedAt: '2026-12-20T14:00:00Z' }),
      makeTask({ slug: 'inc-old', progress: 20, updatedAt: '2026-12-20T11:00:00Z' }),
      makeTask({ slug: 'inc-new-b', progress: 40, updatedAt: '2026-12-20T12:00:00Z' }),
      makeTask({ slug: 'inc-new-a', progress: 40, updatedAt: '2026-12-20T12:00:00Z' }),
      makeTask({ slug: 'done-old', progress: 100, updatedAt: '2026-12-20T13:00:00Z' })
    ];

    expect(sortTasks(tasks, 'default').map(t => t.slug)).toEqual([
      'inc-new-a',
      'inc-new-b',
      'inc-old',
      'done-new',
      'done-old',
      'arch-new'
    ]);
    expect(sortTasks(tasks, 'progress-desc').map(t => t.slug)[0]).toBe('arch-new');
    expect(sortTasks(tasks, 'progress-asc').map(t => t.slug)[0]).toBe('inc-old');
    expect(sortTasks(tasks, 'updated-desc').map(t => t.slug)[0]).toBe('arch-new');
    expect(sortTasks(tasks, 'name-asc').map(t => t.slug)[0]).toBe('arch-new');
  });

  it('matches search across project metadata, repos, tasks, and milestones', () => {
    const project = makeProject({ repos: ['billing-svc'] });
    const task = makeTask({
      slug: 'invoice-flow',
      title: 'Invoice Flow',
      milestones: [{ name: 'Stripe Webhook', done: false }]
    });

    expect(matchesSearch(project, task, 'billing-svc')).toBe(true);
    expect(matchesSearch(project, task, 'stripe webhook')).toBe(true);
    expect(matchesSearch(project, task, 'nonexistent')).toBe(false);
  });

  it('matches search across human-in-the-loop decision and action entries', () => {
    const project = makeProject({});
    const task = makeTask({
      humanInTheLoop: {
        decisions: ['Approve legacy app retirement after [PR #2094](https://example.com)'],
        actions: ['Rotate Forgejo build token for `core/amr`']
      }
    });

    expect(matchesSearch(project, task, 'legacy app retirement')).toBe(true);
    expect(matchesSearch(project, task, 'forgejo build token')).toBe(true);
  });

  it('partitions active and archived projects and sets auto-expand flags', () => {
    const activeProj = makeProject({
      slug: 'alpha',
      archived: false,
      tasks: [
        makeTask({ slug: 'live', archived: false, progress: 50 }),
        makeTask({ slug: 'old', archived: true, progress: 100 })
      ]
    });
    const archivedProj = makeProject({
      slug: 'alpha',
      name: 'Archived Alpha',
      archived: true,
      tasks: [makeTask({ slug: 'legacy', archived: true, progress: 100 })]
    });

    const allResult = filterProjects([activeProj, archivedProj], {
      search: '',
      project: ALL_PROJECTS_VALUE,
      archive: 'all',
      status: 'all',
      sort: 'default'
    });
    expect(allResult.activeBlocks).toHaveLength(1);
    expect(allResult.archivedBlocks).toHaveLength(1);
    expect(allResult.autoExpandArchivedSection).toBe(false);

    const activeOnly = filterProjects([activeProj, archivedProj], {
      search: '',
      project: ALL_PROJECTS_VALUE,
      archive: 'active',
      status: 'all',
      sort: 'default'
    });
    expect(activeOnly.activeBlocks[0].archivedTasks).toHaveLength(0);
    expect(activeOnly.archivedBlocks).toHaveLength(0);

    const selectedArchived = filterProjects([activeProj, archivedProj], {
      search: '',
      project: 'archived:alpha',
      archive: 'all',
      status: 'all',
      sort: 'default'
    });
    expect(selectedArchived.activeBlocks).toHaveLength(0);
    expect(selectedArchived.archivedBlocks).toHaveLength(1);
    expect(selectedArchived.archivedBlocks[0].forceExpandCard).toBe(true);
    expect(selectedArchived.autoExpandArchivedSection).toBe(true);

    const archivedScope = filterProjects([activeProj, archivedProj], {
      search: '',
      project: ALL_PROJECTS_VALUE,
      archive: 'archived',
      status: 'all',
      sort: 'default'
    });
    expect(archivedScope.activeBlocks[0].activeTasks).toHaveLength(0);
    expect(archivedScope.activeBlocks[0].archivedTasks).toHaveLength(1);
    expect(archivedScope.activeBlocks[0].forceExpandArchivedTasks).toBe(true);
    expect(archivedScope.autoExpandArchivedSection).toBe(true);
  });

  describe('classifyTimeGroup', () => {
    it('classifies local calendar days accurately including skew, boundaries, and invalid input', () => {
      const now = new Date(2026, 11, 20, 18, 30);

      expect(classifyTimeGroup(localIso(2026, 12, 20, 0, 5), now)).toBe('today');
      expect(classifyTimeGroup(localIso(2026, 12, 20, 18, 29), now)).toBe('today');
      // Future clock skew absorbs into today
      expect(classifyTimeGroup(localIso(2026, 12, 21, 0, 1), now)).toBe('today');

      expect(classifyTimeGroup(localIso(2026, 12, 19, 23, 59), now)).toBe('yesterday');
      expect(classifyTimeGroup(localIso(2026, 12, 18, 12, 0), now)).toBe('last-7-days');
      expect(classifyTimeGroup(localIso(2026, 12, 13, 0, 0), now)).toBe('last-7-days');
      expect(classifyTimeGroup(localIso(2026, 12, 12, 23, 59), now)).toBe('last-30-days');
      expect(classifyTimeGroup(localIso(2026, 11, 20, 0, 0), now)).toBe('last-30-days');
      expect(classifyTimeGroup(localIso(2026, 11, 19, 23, 59), now)).toBe('earlier');

      expect(classifyTimeGroup(null, now)).toBe('unknown');
      expect(classifyTimeGroup('not-a-date', now)).toBe('unknown');
    });

    it('handles year boundary for yesterday', () => {
      const janFirst = new Date(2027, 0, 1, 0, 10);
      expect(classifyTimeGroup(localIso(2026, 12, 31, 23, 50), janFirst)).toBe('yesterday');
      expect(classifyTimeGroup(localIso(2026, 12, 25, 10, 0), janFirst)).toBe('last-7-days');
    });
  });

  describe('filterTasksTimeline', () => {
    const now = new Date(2026, 11, 20, 18, 30);

    it('flattens tasks across projects, computes stats/subtitles, keeps unique keys, and separates effectively archived tasks', () => {
      const result = filterTasksTimeline(
        makeFixtureProjects(),
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'all',
          sort: 'default'
        },
        now
      );

      expect(result.hasAnyMatch).toBe(true);
      expect(result.autoExpandArchivedSection).toBe(false);
      expect(result.activeGroups.map(g => g.key)).toEqual(['today', 'last-7-days', 'unknown']);
      expect(result.archivedGroups.map(g => g.key)).toEqual(['today', 'yesterday']);
      expect(result.archivedTaskCount).toBe(2);

      const today = result.activeGroups[0];
      expect(today.label).toBe('Today');
      expect(today.subtitle).toBe('Dec 20');
      expect(today.forceExpand).toBe(false);
      expect(today.stats).toEqual({
        total: 3,
        completed: 1,
        inProgress: 2,
        notStarted: 0,
        projectCount: 2
      });
      // Default sort: incomplete active first (recency desc), then completed active
      expect(today.entries.map(e => `${e.project.slug}:${e.task.slug}`)).toEqual([
        'alpha:shared-slug',
        'beta:shared-slug',
        'alpha:done-today'
      ]);
      // Unique keys even when task slugs collide across projects
      expect(new Set(today.entries.map(e => e.key)).size).toBe(3);

      const archivedYesterday = result.archivedGroups[1];
      expect(archivedYesterday.label).toBe('Yesterday');
      expect(archivedYesterday.subtitle).toBe('Dec 19');
      expect(archivedYesterday.forceExpand).toBe(true);
    });

    it('respects active and archived scope filters', () => {
      const projects = makeFixtureProjects();

      const activeOnly = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'active',
          status: 'all',
          sort: 'default'
        },
        now
      );
      expect(activeOnly.archivedGroups).toHaveLength(0);
      expect(activeOnly.archivedTaskCount).toBe(0);
      expect(
        activeOnly.activeGroups.flatMap(g => g.entries).every(e => !e.effectivelyArchived)
      ).toBe(true);

      const archivedOnly = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'archived',
          status: 'all',
          sort: 'default'
        },
        now
      );
      expect(archivedOnly.archivedGroups).toHaveLength(0);
      expect(archivedOnly.archivedTaskCount).toBe(0);
      expect(archivedOnly.activeGroups.map(g => g.key)).toEqual(['today', 'yesterday']);
      expect(archivedOnly.activeGroups.every(g => g.forceExpand)).toBe(true);
      expect(
        archivedOnly.activeGroups.flatMap(g => g.entries).map(e => e.task.slug)
      ).toEqual(['legacy-active-flag', 'arch-task']);
    });

    it('applies search, status, and project filters and auto-expands archived section', () => {
      const projects = makeFixtureProjects();

      const bySearch = filterTasksTimeline(
        projects,
        {
          search: 'deploy check',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'all',
          sort: 'default'
        },
        now
      );
      expect(bySearch.autoExpandArchivedSection).toBe(true);
      expect(bySearch.activeGroups).toHaveLength(1);
      expect(bySearch.activeGroups[0].forceExpand).toBe(true);
      expect(bySearch.activeGroups[0].entries.map(e => e.task.slug)).toEqual(['shared-slug']);
      expect(bySearch.activeGroups[0].entries[0].project.slug).toBe('beta');

      const byStatus = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'warning',
          sort: 'default'
        },
        now
      );
      expect(byStatus.activeGroups.map(g => g.key)).toEqual(['unknown']);
      expect(byStatus.autoExpandArchivedSection).toBe(true);

      const byArchivedProject = filterTasksTimeline(
        projects,
        {
          search: '',
          project: 'archived:legacy',
          archive: 'all',
          status: 'all',
          sort: 'default'
        },
        now
      );
      expect(byArchivedProject.activeGroups).toHaveLength(0);
      expect(byArchivedProject.archivedGroups).toHaveLength(1);
      expect(byArchivedProject.autoExpandArchivedSection).toBe(true);
    });

    it('supports all sort modes with deterministic cross-project tie-breakers', () => {
      const projects = [
        makeProject({
          slug: 'zeta',
          name: 'Zeta',
          tasks: [
            makeTask({
              slug: 'same',
              projectSlug: 'zeta',
              progress: 50,
              updatedAt: localIso(2026, 12, 20, 12, 0)
            }),
            makeTask({
              slug: 'high',
              projectSlug: 'zeta',
              progress: 90,
              updatedAt: localIso(2026, 12, 20, 10, 0)
            })
          ]
        }),
        makeProject({
          slug: 'alpha',
          name: 'Alpha',
          tasks: [
            makeTask({
              slug: 'same',
              projectSlug: 'alpha',
              progress: 50,
              updatedAt: localIso(2026, 12, 20, 12, 0)
            }),
            makeTask({
              slug: 'low',
              projectSlug: 'alpha',
              progress: 10,
              updatedAt: localIso(2026, 12, 20, 13, 0)
            })
          ]
        })
      ];

      const run = (sort: 'progress-desc' | 'progress-asc' | 'updated-desc' | 'name-asc') =>
        filterTasksTimeline(
          projects,
          { search: '', project: ALL_PROJECTS_VALUE, archive: 'all', status: 'all', sort },
          now
        ).activeGroups[0].entries.map(e => `${e.project.slug}:${e.task.slug}`);

      expect(run('progress-desc')).toEqual(['zeta:high', 'alpha:same', 'zeta:same', 'alpha:low']);
      expect(run('progress-asc')).toEqual(['alpha:low', 'alpha:same', 'zeta:same', 'zeta:high']);
      expect(run('updated-desc')).toEqual(['alpha:low', 'alpha:same', 'zeta:same', 'zeta:high']);
      expect(run('name-asc')).toEqual(['zeta:high', 'alpha:low', 'alpha:same', 'zeta:same']);
    });
  });

  describe('HITL helpers and hitlOnly filtering', () => {
    const now = new Date(2026, 11, 20, 18, 30);

    it('counts and detects task HITL entries accurately', () => {
      const clean = makeTask({ humanInTheLoop: { decisions: [], actions: [] } });
      const active = makeTask({
        humanInTheLoop: { decisions: ['D1'], actions: ['A1', 'A2'] }
      });

      expect(countTaskHitl(clean)).toEqual({ decisions: 0, actions: 0, total: 0 });
      expect(hasTaskHitl(clean)).toBe(false);
      expect(countTaskHitl(active)).toEqual({ decisions: 1, actions: 2, total: 3 });
      expect(hasTaskHitl(active)).toBe(true);
    });

    it('summarizes HITL tasks across archive, project, status, and search scopes', () => {
      const projects = makeHitlProjects();

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'all'
        })
      ).toEqual({
        taskCount: 2,
        decisionCount: 1,
        actionCount: 2,
        totalCount: 3
      });

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: 'active:beta',
          archive: 'active',
          status: 'all'
        })
      ).toEqual({
        taskCount: 1,
        decisionCount: 0,
        actionCount: 1,
        totalCount: 1
      });

      expect(
        summarizeHitlTasks(projects, {
          search: 'rotate build token',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'all'
        })
      ).toEqual({
        taskCount: 1,
        decisionCount: 0,
        actionCount: 1,
        totalCount: 1
      });

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'completed'
        })
      ).toEqual({
        taskCount: 0,
        decisionCount: 0,
        actionCount: 0,
        totalCount: 0
      });

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'archived',
          status: 'all'
        })
      ).toEqual({
        taskCount: 2,
        decisionCount: 2,
        actionCount: 0,
        totalCount: 2
      });

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: 'archived:legacy',
          archive: 'all',
          status: 'all'
        })
      ).toEqual({
        taskCount: 1,
        decisionCount: 1,
        actionCount: 0,
        totalCount: 1
      });
    });

    it('filters projects with hitlOnly while respecting archive scopes and hiding empty projects', () => {
      const projects = makeHitlProjects();

      const allActive = filterProjects(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        archive: 'all',
        status: 'all',
        sort: 'default',
        hitlOnly: true
      });
      expect(allActive.activeBlocks.map(b => b.project.slug)).toEqual(['alpha', 'beta']);
      expect(allActive.activeBlocks[0].activeTasks.map(t => t.slug)).toEqual(['gate-task']);
      expect(allActive.activeBlocks[0].archivedTasks).toHaveLength(0);
      expect(allActive.activeBlocks[0].forceExpandCard).toBe(true);
      expect(allActive.archivedBlocks).toHaveLength(0);
      expect(allActive.autoExpandArchivedSection).toBe(false);

      const archivedScope = filterProjects(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        archive: 'archived',
        status: 'all',
        sort: 'default',
        hitlOnly: true
      });
      expect(archivedScope.activeBlocks.map(b => b.project.slug)).toEqual(['alpha']);
      expect(archivedScope.activeBlocks[0].archivedTasks.map(t => t.slug)).toEqual(['arch-hitl']);
      expect(archivedScope.archivedBlocks.map(b => b.project.slug)).toEqual(['legacy']);
      expect(archivedScope.archivedBlocks[0].activeTasks.map(t => t.slug)).toEqual(['legacy-hitl']);
      expect(archivedScope.autoExpandArchivedSection).toBe(true);

      const selectedArchived = filterProjects(projects, {
        search: '',
        project: 'archived:legacy',
        archive: 'all',
        status: 'all',
        sort: 'default',
        hitlOnly: true
      });
      expect(selectedArchived.activeBlocks).toHaveLength(0);
      expect(selectedArchived.archivedBlocks).toHaveLength(1);
      expect(selectedArchived.archivedBlocks[0].forceExpandCard).toBe(true);
      expect(selectedArchived.autoExpandArchivedSection).toBe(true);

      const searchNoHitlProject = filterProjects(projects, {
        search: 'gamma',
        project: ALL_PROJECTS_VALUE,
        archive: 'all',
        status: 'all',
        sort: 'default',
        hitlOnly: true
      });
      expect(searchNoHitlProject.hasAnyMatch).toBe(false);
    });

    it('filters timeline view with hitlOnly while respecting archive scopes', () => {
      const projects = makeHitlProjects();

      const allActive = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'all',
          status: 'all',
          sort: 'default',
          hitlOnly: true
        },
        now
      );
      expect(allActive.activeGroups.map(g => g.key)).toEqual(['today']);
      expect(allActive.activeGroups[0].entries.map(e => e.task.slug)).toEqual([
        'action-only',
        'gate-task'
      ]);
      expect(allActive.activeGroups[0].forceExpand).toBe(true);
      expect(allActive.archivedGroups).toHaveLength(0);
      expect(allActive.archivedTaskCount).toBe(0);
      expect(allActive.autoExpandArchivedSection).toBe(false);

      const archivedScope = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'archived',
          status: 'all',
          sort: 'default',
          hitlOnly: true
        },
        now
      );
      expect(archivedScope.activeGroups.map(g => g.key)).toEqual(['today', 'yesterday']);
      expect(archivedScope.activeGroups.flatMap(g => g.entries.map(e => e.task.slug))).toEqual([
        'legacy-hitl',
        'arch-hitl'
      ]);
      expect(archivedScope.autoExpandArchivedSection).toBe(true);

      const selectedArchived = filterTasksTimeline(
        projects,
        {
          search: '',
          project: 'archived:legacy',
          archive: 'all',
          status: 'all',
          sort: 'default',
          hitlOnly: true
        },
        now
      );
      expect(selectedArchived.activeGroups).toHaveLength(0);
      expect(selectedArchived.archivedGroups).toHaveLength(1);
      expect(selectedArchived.archivedGroups[0].entries.map(e => e.task.slug)).toEqual([
        'legacy-hitl'
      ]);
      expect(selectedArchived.autoExpandArchivedSection).toBe(true);
    });
  });

  describe('routines mixed with tasks', () => {
    it('filters, searches, sorts, and avoids slug collisions between tasks and routines', () => {
      const routineActive = {
        kind: 'routine' as const,
        slug: 'shared-slug',
        projectSlug: 'alpha',
        archived: false,
        title: 'User Feedback Triage',
        path: '/tmp/alpha/routines/shared-slug',
        files: { req: true, sop: true, status: true },
        status: 'active' as const,
        schedule: 'Daily 09:00 BJT',
        lastRun: '2026-12-21T09:00:00.000Z',
        progress: null,
        milestones: [],
        humanInTheLoop: {
          decisions: ['**H1** Decide vendor escalation'],
          actions: []
        },
        checklist: { done: 2, total: 5 },
        warnings: [],
        updatedAt: localIso(2026, 12, 20, 17, 0)
      };
      const routinePaused = {
        ...routineActive,
        slug: 'paused-loop',
        title: 'Paused Alert Loop',
        status: 'paused' as const,
        schedule: null,
        humanInTheLoop: { decisions: [], actions: [] },
        updatedAt: localIso(2026, 12, 18, 10, 0)
      };
      const taskSameSlug = makeTask({
        slug: 'shared-slug',
        projectSlug: 'alpha',
        title: 'Shared Task',
        progress: 50,
        updatedAt: localIso(2026, 12, 20, 15, 0)
      });
      const projects = [
        makeProject({
          slug: 'alpha',
          name: 'Alpha',
          tasks: [taskSameSlug],
          routines: [routineActive, routinePaused],
          stats: {
            activeTasks: 1,
            archivedTasks: 0,
            activeRoutines: 2,
            archivedRoutines: 0,
            completedTasks: 0,
            inProgressTasks: 1,
            notStartedTasks: 0,
            averageProgress: 50,
            milestonesDone: 1,
            milestonesTotal: 1
          }
        })
      ];

      expect(matchesStatus(routineActive, 'in-progress')).toBe(true);
      expect(matchesStatus(routineActive, 'completed')).toBe(false);
      expect(matchesStatus(routinePaused, 'not-started')).toBe(true);
      expect(matchesSearch(projects[0], routineActive, 'daily 09:00')).toBe(true);
      expect(matchesSearch(projects[0], routineActive, 'routine')).toBe(true);

      const res = filterProjects(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        archive: 'active',
        status: 'all',
        sort: 'default'
      });
      expect(res.activeBlocks[0].activeTasks).toHaveLength(3);
      expect(res.activeBlocks[0].activeTasks.map(i => `${i.kind ?? 'task'}:${i.slug}`)).toEqual([
        'routine:shared-slug',
        'task:shared-slug',
        'routine:paused-loop'
      ]);

      const hitlSummary = summarizeHitlTasks(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        archive: 'all',
        status: 'all'
      });
      expect(hitlSummary).toEqual({
        taskCount: 1,
        routineCount: 1,
        decisionCount: 1,
        actionCount: 0,
        totalCount: 1
      });

      const timeline = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          archive: 'active',
          status: 'all',
          sort: 'default'
        },
        new Date(2026, 11, 20, 18, 0)
      );
      const keys = timeline.activeGroups.flatMap(g => g.entries.map(e => e.key));
      expect(keys).toContain('active:alpha:routine:active:shared-slug');
      expect(keys).toContain('active:alpha:task:active:shared-slug');
    });

    it('filters by item kind across projects, timeline, and HITL summary without forcing expansion', () => {
      const routineActive = {
        kind: 'routine' as const,
        slug: 'daily-triage',
        projectSlug: 'routine-only',
        archived: false,
        title: 'Daily Triage',
        path: '/tmp/routine-only/routines/daily-triage',
        files: { req: true, sop: true, status: true },
        status: 'active' as const,
        schedule: 'Daily 09:00',
        lastRun: '2026-12-20T09:00:00.000Z',
        progress: null,
        milestones: [],
        humanInTheLoop: { decisions: ['Decide escalation'], actions: [] },
        checklist: { done: 0, total: 1 },
        warnings: [],
        updatedAt: localIso(2026, 12, 20, 17, 0)
      };
      const taskNoKind = makeTask({
        slug: 'plain-task',
        projectSlug: 'task-only',
        title: 'Plain Task',
        progress: 40,
        humanInTheLoop: { decisions: [], actions: ['Merge PR'] },
        updatedAt: localIso(2026, 12, 20, 15, 0)
      });
      const archivedTask = makeTask({
        slug: 'old-task',
        projectSlug: 'task-only',
        archived: true,
        title: 'Old Task',
        progress: 100,
        updatedAt: localIso(2026, 12, 18, 10, 0)
      });
      const archivedProj = makeProject({
        slug: 'legacy',
        name: 'Legacy',
        archived: true,
        tasks: [
          makeTask({
            slug: 'legacy-task',
            projectSlug: 'legacy',
            archived: true,
            title: 'Legacy Task',
            updatedAt: localIso(2026, 12, 10, 10, 0)
          })
        ]
      });

      expect(matchesKind(taskNoKind)).toBe(true);
      expect(matchesKind(taskNoKind, 'all')).toBe(true);
      expect(matchesKind(taskNoKind, 'task')).toBe(true);
      expect(matchesKind(taskNoKind, 'routine')).toBe(false);
      expect(matchesKind(routineActive, 'all')).toBe(true);
      expect(matchesKind(routineActive, 'routine')).toBe(true);
      expect(matchesKind(routineActive, 'task')).toBe(false);

      const projects = [
        makeProject({
          slug: 'routine-only',
          name: 'Routine Only',
          routines: [routineActive],
          tasks: []
        }),
        makeProject({
          slug: 'task-only',
          name: 'Task Only',
          tasks: [taskNoKind, archivedTask],
          routines: []
        }),
        archivedProj
      ];
      const now = new Date(2026, 11, 20, 18, 0);

      const routinesOnlyProjects = filterProjects(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        kind: 'routine',
        archive: 'all',
        status: 'all',
        sort: 'default'
      });
      expect(routinesOnlyProjects.activeBlocks.map(b => b.project.slug)).toEqual(['routine-only']);
      expect(routinesOnlyProjects.archivedBlocks).toHaveLength(0);
      expect(routinesOnlyProjects.activeBlocks[0].forceExpandCard).toBe(false);
      expect(routinesOnlyProjects.activeBlocks[0].forceExpandArchivedTasks).toBe(false);
      expect(routinesOnlyProjects.autoExpandArchivedSection).toBe(false);

      const routinesSearchProjectName = filterProjects(projects, {
        search: 'Task Only',
        project: ALL_PROJECTS_VALUE,
        kind: 'routine',
        archive: 'all',
        status: 'all',
        sort: 'default'
      });
      expect(routinesSearchProjectName.hasAnyMatch).toBe(false);

      const tasksOnlyProjects = filterProjects(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        kind: 'task',
        archive: 'all',
        status: 'all',
        sort: 'default'
      });
      expect(tasksOnlyProjects.activeBlocks.map(b => b.project.slug)).toEqual(['task-only']);
      expect(tasksOnlyProjects.archivedBlocks.map(b => b.project.slug)).toEqual(['legacy']);
      expect(tasksOnlyProjects.activeBlocks[0].forceExpandCard).toBe(false);
      expect(tasksOnlyProjects.activeBlocks[0].forceExpandArchivedTasks).toBe(false);
      expect(tasksOnlyProjects.autoExpandArchivedSection).toBe(false);

      const routinesTimeline = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          kind: 'routine',
          archive: 'all',
          status: 'all',
          sort: 'default'
        },
        now
      );
      expect(routinesTimeline.activeGroups.flatMap(g => g.entries.map(e => e.task.slug))).toEqual([
        'daily-triage'
      ]);
      expect(routinesTimeline.activeGroups[0].forceExpand).toBe(false);
      expect(routinesTimeline.archivedGroups).toHaveLength(0);
      expect(routinesTimeline.autoExpandArchivedSection).toBe(false);

      const tasksTimeline = filterTasksTimeline(
        projects,
        {
          search: '',
          project: ALL_PROJECTS_VALUE,
          kind: 'task',
          archive: 'all',
          status: 'all',
          sort: 'default'
        },
        now
      );
      expect(tasksTimeline.activeGroups.flatMap(g => g.entries.map(e => e.task.slug))).toEqual([
        'plain-task'
      ]);
      expect(tasksTimeline.archivedGroups.flatMap(g => g.entries.map(e => e.task.slug))).toEqual([
        'old-task',
        'legacy-task'
      ]);
      expect(tasksTimeline.activeGroups[0].forceExpand).toBe(false);
      expect(tasksTimeline.autoExpandArchivedSection).toBe(false);

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: ALL_PROJECTS_VALUE,
          kind: 'routine',
          archive: 'all',
          status: 'all'
        })
      ).toEqual({
        taskCount: 1,
        routineCount: 1,
        decisionCount: 1,
        actionCount: 0,
        totalCount: 1
      });

      expect(
        summarizeHitlTasks(projects, {
          search: '',
          project: ALL_PROJECTS_VALUE,
          kind: 'task',
          archive: 'all',
          status: 'all'
        })
      ).toEqual({
        taskCount: 1,
        decisionCount: 0,
        actionCount: 1,
        totalCount: 1
      });
    });
  });
});
