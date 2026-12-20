import { describe, expect, it } from 'vitest';
import { buildTaskUrl, isOverviewRoute, parseTaskRoute, projectKey } from './routes';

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
  });
});
