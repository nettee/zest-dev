import type {
  ArchiveScopeFilter,
  ProjectItem,
  TaskItem,
  TaskSortOption,
  TaskStatusFilter
} from '../types/dashboard';
import { projectKey } from './routes';

export const ALL_PROJECTS_VALUE = '__all__';

export interface ProjectFilterState {
  search: string;
  project: string;
  archive: ArchiveScopeFilter;
  status: TaskStatusFilter;
  sort: TaskSortOption;
}

export interface FilteredProjectBlock {
  key: string;
  project: ProjectItem;
  activeTasks: TaskItem[];
  archivedTasks: TaskItem[];
  forceExpandCard: boolean;
  forceExpandArchivedTasks: boolean;
}

export interface FilteredProjectsResult {
  activeBlocks: FilteredProjectBlock[];
  archivedBlocks: FilteredProjectBlock[];
  autoExpandArchivedSection: boolean;
  hasAnyMatch: boolean;
}

export function matchesStatus(task: TaskItem, status: TaskStatusFilter): boolean {
  switch (status) {
    case 'completed':
      return task.progress !== null && task.progress >= 100;
    case 'in-progress':
      return task.progress !== null && task.progress > 0 && task.progress < 100;
    case 'not-started':
      return task.progress === null || task.progress === 0;
    case 'warning':
      return Array.isArray(task.warnings) && task.warnings.length > 0;
    default:
      return true;
  }
}

export function matchesSearch(
  project: ProjectItem,
  task: TaskItem | null,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    project.slug,
    project.name,
    ...(project.repos || []),
    ...(task
      ? [task.slug, task.title, ...(task.milestones || []).map(m => m.name)]
      : [])
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function taskBucket(task: TaskItem): number {
  if (task.archived) return 2;
  if (task.progress !== null && task.progress >= 100) return 1;
  return 0;
}

function timeMs(iso: string | null): number {
  if (!iso) return 0;
  return Date.parse(iso) || 0;
}

export function sortTasks(tasks: TaskItem[], sort: TaskSortOption): TaskItem[] {
  const copy = tasks.slice();
  if (sort === 'progress-desc') {
    copy.sort((a, b) => (b.progress ?? -1) - (a.progress ?? -1));
  } else if (sort === 'progress-asc') {
    copy.sort((a, b) => (a.progress ?? 101) - (b.progress ?? 101));
  } else if (sort === 'updated-desc') {
    copy.sort((a, b) => timeMs(b.updatedAt) - timeMs(a.updatedAt));
  } else if (sort === 'name-asc') {
    copy.sort((a, b) => a.slug.localeCompare(b.slug));
  } else {
    copy.sort((a, b) => {
      const bucketDiff = taskBucket(a) - taskBucket(b);
      if (bucketDiff !== 0) return bucketDiff;
      const timeDiff = timeMs(b.updatedAt) - timeMs(a.updatedAt);
      if (timeDiff !== 0) return timeDiff;
      return a.slug.localeCompare(b.slug);
    });
  }
  return copy;
}

export function filterProjects(
  projects: ProjectItem[],
  filters: ProjectFilterState
): FilteredProjectsResult {
  const query = filters.search.trim().toLowerCase();
  const hasSearch = Boolean(query);
  const hasStatusFilter = filters.status !== 'all';
  const selectedProject =
    filters.project && filters.project !== ALL_PROJECTS_VALUE
      ? filters.project
      : '';

  const activeBlocks: FilteredProjectBlock[] = [];
  const archivedBlocks: FilteredProjectBlock[] = [];

  for (const project of projects) {
    const key = projectKey(project);
    if (selectedProject && key !== selectedProject) continue;

    if (!project.archived) {
      const activeTasks =
        filters.archive === 'archived'
          ? []
          : sortTasks(
              project.tasks.filter(
                t =>
                  !t.archived &&
                  matchesStatus(t, filters.status) &&
                  matchesSearch(project, t, query)
              ),
              filters.sort
            );
      const archivedTasks =
        filters.archive === 'active'
          ? []
          : sortTasks(
              project.tasks.filter(
                t =>
                  t.archived &&
                  matchesStatus(t, filters.status) &&
                  matchesSearch(project, t, query)
              ),
              filters.sort
            );
      const projectMatchesQuery = matchesSearch(project, null, query);

      if (filters.archive === 'archived') {
        if (archivedTasks.length === 0) continue;
      } else if (activeTasks.length === 0 && archivedTasks.length === 0) {
        if (hasSearch && !projectMatchesQuery) continue;
        if (hasStatusFilter) continue;
      }

      const forceExpand =
        hasSearch || hasStatusFilter || filters.archive === 'archived';
      activeBlocks.push({
        key,
        project,
        activeTasks,
        archivedTasks,
        forceExpandCard: forceExpand,
        forceExpandArchivedTasks: forceExpand
      });
    } else {
      if (filters.archive === 'active') continue;

      const activeTasks = sortTasks(
        project.tasks.filter(
          t =>
            !t.archived &&
            matchesStatus(t, filters.status) &&
            matchesSearch(project, t, query)
        ),
        filters.sort
      );
      const archivedTasks = sortTasks(
        project.tasks.filter(
          t =>
            t.archived &&
            matchesStatus(t, filters.status) &&
            matchesSearch(project, t, query)
        ),
        filters.sort
      );
      const projectMatchesQuery = matchesSearch(project, null, query);
      const hasMatchingTasks = activeTasks.length > 0 || archivedTasks.length > 0;

      if (!hasMatchingTasks) {
        if (hasSearch && !projectMatchesQuery) continue;
        if (hasStatusFilter) continue;
      }

      archivedBlocks.push({
        key,
        project,
        activeTasks,
        archivedTasks,
        forceExpandCard:
          (hasSearch && hasMatchingTasks) ||
          hasStatusFilter ||
          selectedProject === key,
        forceExpandArchivedTasks:
          filters.archive === 'archived' || hasSearch || hasStatusFilter
      });
    }
  }

  const autoExpandArchivedSection =
    filters.archive === 'archived' ||
    hasSearch ||
    hasStatusFilter ||
    selectedProject.startsWith('archived:');

  return {
    activeBlocks,
    archivedBlocks,
    autoExpandArchivedSection,
    hasAnyMatch: activeBlocks.length > 0 || archivedBlocks.length > 0
  };
}
