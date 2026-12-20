import { describe, expect, it } from 'vitest';
import type { ProjectItem, TaskItem } from '../types/dashboard';
import {
  ALL_PROJECTS_VALUE,
  classifyTimeGroup,
  collectOverviewHitl,
  filterProjects,
  filterTasksTimeline,
  matchesSearch,
  matchesStatus,
  sortTasks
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

  describe('collectOverviewHitl', () => {
    it('aggregates waiting decisions/actions and ready-for-review tasks sorted by recency while excluding archived', () => {
      const projects = [
        makeProject({
          slug: 'alpha',
          name: 'Alpha',
          tasks: [
            makeTask({
              slug: 'done-clean-old',
              projectSlug: 'alpha',
              title: 'Clean Done Old',
              progress: 100,
              updatedAt: '2026-12-20T08:00:00.000Z'
            }),
            makeTask({
              slug: 'done-with-hitl',
              projectSlug: 'alpha',
              title: 'Done With Gate',
              progress: 100,
              humanInTheLoop: {
                decisions: ['Confirm final cutover'],
                actions: []
              },
              updatedAt: '2026-12-20T12:00:00.000Z'
            }),
            makeTask({
              slug: 'arch-hitl',
              projectSlug: 'alpha',
              archived: true,
              progress: 100,
              humanInTheLoop: {
                decisions: ['Ignored archived decision'],
                actions: ['Ignored archived action']
              },
              updatedAt: '2026-12-20T15:00:00.000Z'
            })
          ]
        }),
        makeProject({
          slug: 'beta',
          name: 'Beta',
          tasks: [
            makeTask({
              slug: 'needs-ops',
              projectSlug: 'beta',
              title: 'Needs Ops',
              progress: 45,
              humanInTheLoop: {
                decisions: ['Pick rollout window'],
                actions: ['Rotate build token', 'Verify DNS']
              },
              updatedAt: '2026-12-20T14:00:00.000Z'
            }),
            makeTask({
              slug: 'done-clean-new',
              projectSlug: 'beta',
              title: 'Clean Done New',
              progress: 100,
              updatedAt: '2026-12-20T13:00:00.000Z'
            })
          ]
        }),
        makeProject({
          slug: 'legacy',
          name: 'Legacy',
          archived: true,
          tasks: [
            makeTask({
              slug: 'legacy-done',
              projectSlug: 'legacy',
              archived: false,
              progress: 100,
              humanInTheLoop: { decisions: ['Legacy decision'], actions: [] },
              updatedAt: '2026-12-20T16:00:00.000Z'
            })
          ]
        })
      ];

      const all = collectOverviewHitl(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        archive: 'all'
      });
      expect(all.hiddenByArchiveScope).toBe(false);
      expect(all.decisions.map(d => d.text)).toEqual([
        'Pick rollout window',
        'Confirm final cutover'
      ]);
      expect(all.actions.map(a => a.text)).toEqual([
        'Rotate build token',
        'Verify DNS'
      ]);
      expect(all.readyForReview.map(r => r.task.slug)).toEqual([
        'done-clean-new',
        'done-clean-old'
      ]);
      expect(all.totalCount).toBe(6);

      const byProject = collectOverviewHitl(projects, {
        search: '',
        project: 'active:beta',
        archive: 'active'
      });
      expect(byProject.decisions.map(d => d.task.slug)).toEqual(['needs-ops']);
      expect(byProject.readyForReview.map(r => r.task.slug)).toEqual(['done-clean-new']);

      const bySearch = collectOverviewHitl(projects, {
        search: 'rotate build token',
        project: ALL_PROJECTS_VALUE,
        archive: 'all'
      });
      expect(bySearch.decisions.map(d => d.task.slug)).toEqual(['needs-ops']);
      expect(bySearch.actions).toHaveLength(2);
      expect(bySearch.readyForReview).toHaveLength(0);

      const archivedScope = collectOverviewHitl(projects, {
        search: '',
        project: ALL_PROJECTS_VALUE,
        archive: 'archived'
      });
      expect(archivedScope.hiddenByArchiveScope).toBe(true);
      expect(archivedScope.totalCount).toBe(0);

      const archivedProject = collectOverviewHitl(projects, {
        search: '',
        project: 'archived:legacy',
        archive: 'all'
      });
      expect(archivedProject.hiddenByArchiveScope).toBe(true);
      expect(archivedProject.totalCount).toBe(0);
    });
  });
});
