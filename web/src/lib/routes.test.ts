import { describe, expect, it } from 'vitest';
import {
  buildItemUrl,
  buildTaskUrl,
  isOverviewRoute,
  parseDetailRoute,
  parseTaskRoute,
  projectKey
} from './routes';

describe('routes', () => {
  it('parses all four valid task route shapes', () => {
    expect(parseTaskRoute('/projects/alpha/tasks/task-one')).toEqual({
      project: 'alpha',
      task: 'task-one',
      archived: false,
      projectArchived: false
    });
    expect(parseTaskRoute('/projects/alpha/tasks/archived/task-one/')).toEqual({
      project: 'alpha',
      task: 'task-one',
      archived: true,
      projectArchived: false
    });
    expect(parseTaskRoute('/projects/archived/alpha/tasks/task-one')).toEqual({
      project: 'alpha',
      task: 'task-one',
      archived: false,
      projectArchived: true
    });
    expect(parseTaskRoute('/projects/archived/alpha/tasks/archived/task-one')).toEqual({
      project: 'alpha',
      task: 'task-one',
      archived: true,
      projectArchived: true
    });
  });

  it('decodes encoded slugs and rejects invalid task routes', () => {
    expect(parseTaskRoute('/projects/my%20proj/tasks/item%201')).toEqual({
      project: 'my proj',
      task: 'item 1',
      archived: false,
      projectArchived: false
    });
    expect(parseTaskRoute('/projects/alpha/tasks/archived')).toBeNull();
    expect(parseTaskRoute('/projects/archived/tasks/task-one')).toBeNull();
    expect(parseTaskRoute('/projects/archived/alpha/tasks/archived')).toBeNull();
    expect(parseTaskRoute('/unknown')).toBeNull();
    expect(parseTaskRoute('/projects/%E0%A4%A/tasks/x')).toBeNull();
  });

  it('builds encoded URLs matching route parser', () => {
    expect(buildTaskUrl('alpha', 'task-one', false, false)).toBe(
      '/projects/alpha/tasks/task-one'
    );
    expect(buildTaskUrl('alpha', 'old task', true, false)).toBe(
      '/projects/alpha/tasks/archived/old%20task'
    );
    expect(buildTaskUrl('alpha', 'task-one', false, true)).toBe(
      '/projects/archived/alpha/tasks/task-one'
    );
    expect(buildTaskUrl('alpha', 'task-one', true, true)).toBe(
      '/projects/archived/alpha/tasks/archived/task-one'
    );
  });

  it('builds project keys and recognizes overview paths', () => {
    expect(projectKey({ slug: 'alpha', archived: false })).toBe('active:alpha');
    expect(projectKey({ slug: 'alpha', archived: true })).toBe('archived:alpha');
    expect(isOverviewRoute('/')).toBe(true);
    expect(isOverviewRoute('/index.html')).toBe(true);
    expect(isOverviewRoute('/projects/alpha/tasks/one')).toBe(false);
    expect(isOverviewRoute('/projects/alpha/routines/triage')).toBe(false);
  });

  it('parses and builds routine routes for all four archive combinations', () => {
    expect(parseDetailRoute('/projects/alpha/routines/triage')).toEqual({
      kind: 'routine',
      project: 'alpha',
      slug: 'triage',
      archived: false,
      projectArchived: false
    });
    expect(parseDetailRoute('/projects/alpha/routines/archived/triage/')).toEqual({
      kind: 'routine',
      project: 'alpha',
      slug: 'triage',
      archived: true,
      projectArchived: false
    });
    expect(parseDetailRoute('/projects/archived/alpha/routines/triage')).toEqual({
      kind: 'routine',
      project: 'alpha',
      slug: 'triage',
      archived: false,
      projectArchived: true
    });
    expect(parseDetailRoute('/projects/archived/alpha/routines/archived/triage')).toEqual({
      kind: 'routine',
      project: 'alpha',
      slug: 'triage',
      archived: true,
      projectArchived: true
    });
    expect(parseDetailRoute('/projects/alpha/routines/archived')).toBeNull();
    expect(parseTaskRoute('/projects/alpha/routines/triage')).toBeNull();

    expect(buildItemUrl('routine', 'alpha', 'triage', false, false)).toBe(
      '/projects/alpha/routines/triage'
    );
    expect(buildItemUrl('routine', 'alpha', 'old triage', true, false)).toBe(
      '/projects/alpha/routines/archived/old%20triage'
    );
    expect(buildItemUrl('routine', 'alpha', 'triage', false, true)).toBe(
      '/projects/archived/alpha/routines/triage'
    );
    expect(buildItemUrl('routine', 'alpha', 'triage', true, true)).toBe(
      '/projects/archived/alpha/routines/archived/triage'
    );
  });
});
