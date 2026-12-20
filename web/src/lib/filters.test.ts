import { describe, expect, it } from 'vitest';
import type { ProjectItem, TaskItem } from '../types/dashboard';
import {
  ALL_PROJECTS_VALUE,
  filterProjects,
  matchesSearch,
  matchesStatus,
  sortTasks
} from './filters';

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
});
