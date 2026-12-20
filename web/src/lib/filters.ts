import type {
  ArchiveScopeFilter,
  ProjectItem,
  TaskItem,
  TaskSortOption,
  TaskStatusFilter,
  TimeGroupKey
} from '../types/dashboard';
import { formatShortMonthDay } from './format';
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
      ? [
          task.slug,
          task.title,
          ...(task.milestones || []).map(m => m.name),
          ...(task.humanInTheLoop?.decisions || []),
          ...(task.humanInTheLoop?.actions || [])
        ]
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

export interface FlatTaskEntry {
  key: string;
  project: ProjectItem;
  task: TaskItem;
  effectivelyArchived: boolean;
}

export interface TimeGroupStats {
  total: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  projectCount: number;
}

export interface TimeGroupBlock {
  key: TimeGroupKey;
  label: string;
  subtitle: string | null;
  entries: FlatTaskEntry[];
  stats: TimeGroupStats;
  forceExpand: boolean;
}

export interface FilteredTimelineResult {
  activeGroups: TimeGroupBlock[];
  archivedGroups: TimeGroupBlock[];
  archivedTaskCount: number;
  autoExpandArchivedSection: boolean;
  hasAnyMatch: boolean;
}

export const TIME_GROUP_ORDER: TimeGroupKey[] = [
  'today',
  'yesterday',
  'last-7-days',
  'last-30-days',
  'earlier',
  'unknown'
];

const TIME_GROUP_LABELS: Record<TimeGroupKey, string> = {
  today: 'Today',
  yesterday: 'Yesterday',
  'last-7-days': 'Last 7 Days',
  'last-30-days': 'Last 30 Days',
  earlier: 'Earlier',
  unknown: 'Unknown Date'
};

export function classifyTimeGroup(
  updatedAt: string | null,
  now: Date = new Date()
): TimeGroupKey {
  if (!updatedAt) return 'unknown';
  const taskDate = new Date(updatedAt);
  if (Number.isNaN(taskDate.getTime())) return 'unknown';

  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const taskUtc = Date.UTC(
    taskDate.getFullYear(),
    taskDate.getMonth(),
    taskDate.getDate()
  );
  const dayDiff = Math.round((todayUtc - taskUtc) / 86_400_000);

  if (dayDiff <= 0) return 'today';
  if (dayDiff === 1) return 'yesterday';
  if (dayDiff <= 7) return 'last-7-days';
  if (dayDiff <= 30) return 'last-30-days';
  return 'earlier';
}

function flatEntryBucket(entry: FlatTaskEntry): number {
  if (entry.effectivelyArchived) return 2;
  if (entry.task.progress !== null && entry.task.progress >= 100) return 1;
  return 0;
}

function compareFlatEntryTieBreak(a: FlatTaskEntry, b: FlatTaskEntry): number {
  const timeDiff = timeMs(b.task.updatedAt) - timeMs(a.task.updatedAt);
  if (timeDiff !== 0) return timeDiff;
  const slugDiff = a.task.slug.localeCompare(b.task.slug);
  if (slugDiff !== 0) return slugDiff;
  return a.project.slug.localeCompare(b.project.slug);
}

export function sortFlatTaskEntries(
  entries: FlatTaskEntry[],
  sort: TaskSortOption
): FlatTaskEntry[] {
  const copy = entries.slice();
  if (sort === 'progress-desc') {
    copy.sort((a, b) => {
      const diff = (b.task.progress ?? -1) - (a.task.progress ?? -1);
      return diff !== 0 ? diff : compareFlatEntryTieBreak(a, b);
    });
  } else if (sort === 'progress-asc') {
    copy.sort((a, b) => {
      const diff = (a.task.progress ?? 101) - (b.task.progress ?? 101);
      return diff !== 0 ? diff : compareFlatEntryTieBreak(a, b);
    });
  } else if (sort === 'updated-desc') {
    copy.sort(compareFlatEntryTieBreak);
  } else if (sort === 'name-asc') {
    copy.sort((a, b) => {
      const slugDiff = a.task.slug.localeCompare(b.task.slug);
      if (slugDiff !== 0) return slugDiff;
      return a.project.slug.localeCompare(b.project.slug);
    });
  } else {
    copy.sort((a, b) => {
      const bucketDiff = flatEntryBucket(a) - flatEntryBucket(b);
      if (bucketDiff !== 0) return bucketDiff;
      return compareFlatEntryTieBreak(a, b);
    });
  }
  return copy;
}

function computeTimeGroupStats(entries: FlatTaskEntry[]): TimeGroupStats {
  let completed = 0;
  let inProgress = 0;
  let notStarted = 0;
  const projects = new Set<string>();

  for (const entry of entries) {
    projects.add(projectKey(entry.project));
    const progress = entry.task.progress;
    if (progress !== null && progress >= 100) {
      completed += 1;
    } else if (progress !== null && progress > 0) {
      inProgress += 1;
    } else {
      notStarted += 1;
    }
  }

  return {
    total: entries.length,
    completed,
    inProgress,
    notStarted,
    projectCount: projects.size
  };
}

function getTimeGroupSubtitle(key: TimeGroupKey, now: Date): string | null {
  if (key === 'today') {
    return formatShortMonthDay(now);
  }
  if (key === 'yesterday') {
    return formatShortMonthDay(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    );
  }
  return null;
}

function buildTimeGroups(
  entries: FlatTaskEntry[],
  sort: TaskSortOption,
  now: Date,
  forceExpand: boolean
): TimeGroupBlock[] {
  const buckets = new Map<TimeGroupKey, FlatTaskEntry[]>();
  for (const key of TIME_GROUP_ORDER) {
    buckets.set(key, []);
  }

  for (const entry of entries) {
    const groupKey = classifyTimeGroup(entry.task.updatedAt, now);
    buckets.get(groupKey)!.push(entry);
  }

  const groups: TimeGroupBlock[] = [];
  for (const key of TIME_GROUP_ORDER) {
    const rawEntries = buckets.get(key)!;
    if (rawEntries.length === 0) continue;
    const sorted = sortFlatTaskEntries(rawEntries, sort);
    groups.push({
      key,
      label: TIME_GROUP_LABELS[key],
      subtitle: getTimeGroupSubtitle(key, now),
      entries: sorted,
      stats: computeTimeGroupStats(sorted),
      forceExpand
    });
  }

  return groups;
}

export function filterTasksTimeline(
  projects: ProjectItem[],
  filters: ProjectFilterState,
  now: Date = new Date()
): FilteredTimelineResult {
  const query = filters.search.trim().toLowerCase();
  const hasSearch = Boolean(query);
  const hasStatusFilter = filters.status !== 'all';
  const selectedProject =
    filters.project && filters.project !== ALL_PROJECTS_VALUE
      ? filters.project
      : '';

  const primaryEntries: FlatTaskEntry[] = [];
  const archivedEntries: FlatTaskEntry[] = [];

  for (const project of projects) {
    const pKey = projectKey(project);
    if (selectedProject && pKey !== selectedProject) continue;

    for (const task of project.tasks) {
      if (!matchesStatus(task, filters.status)) continue;
      if (!matchesSearch(project, task, query)) continue;

      const effectivelyArchived = Boolean(task.archived || project.archived);
      const entry: FlatTaskEntry = {
        key: `${pKey}:${task.archived ? 'archived' : 'active'}:${task.slug}`,
        project,
        task,
        effectivelyArchived
      };

      if (filters.archive === 'active') {
        if (effectivelyArchived) continue;
        primaryEntries.push(entry);
      } else if (filters.archive === 'archived') {
        if (!effectivelyArchived) continue;
        primaryEntries.push(entry);
      } else if (effectivelyArchived) {
        archivedEntries.push(entry);
      } else {
        primaryEntries.push(entry);
      }
    }
  }

  const forceExpandPrimary =
    hasSearch || hasStatusFilter || filters.archive === 'archived';
  const activeGroups = buildTimeGroups(
    primaryEntries,
    filters.sort,
    now,
    forceExpandPrimary
  );
  const archivedGroups =
    filters.archive === 'all'
      ? buildTimeGroups(archivedEntries, filters.sort, now, true)
      : [];
  const archivedTaskCount =
    filters.archive === 'all' ? archivedEntries.length : 0;
  const autoExpandArchivedSection =
    hasSearch || hasStatusFilter || selectedProject.startsWith('archived:');

  return {
    activeGroups,
    archivedGroups,
    archivedTaskCount,
    autoExpandArchivedSection,
    hasAnyMatch: activeGroups.length > 0 || archivedGroups.length > 0
  };
}

export interface OverviewHitlItem {
  key: string;
  project: ProjectItem;
  task: TaskItem;
  text: string;
}

export interface OverviewReadyReviewItem {
  key: string;
  project: ProjectItem;
  task: TaskItem;
}

export interface OverviewHitlSummary {
  decisions: OverviewHitlItem[];
  actions: OverviewHitlItem[];
  readyForReview: OverviewReadyReviewItem[];
  hiddenByArchiveScope: boolean;
  totalCount: number;
}

export function collectOverviewHitl(
  projects: ProjectItem[],
  filters: Pick<ProjectFilterState, 'search' | 'project' | 'archive'>
): OverviewHitlSummary {
  const selectedProject =
    filters.project && filters.project !== ALL_PROJECTS_VALUE
      ? filters.project
      : '';

  if (
    filters.archive === 'archived' ||
    (selectedProject && selectedProject.startsWith('archived:'))
  ) {
    return {
      decisions: [],
      actions: [],
      readyForReview: [],
      hiddenByArchiveScope: true,
      totalCount: 0
    };
  }

  const query = filters.search.trim().toLowerCase();
  const candidates: Array<{ project: ProjectItem; task: TaskItem }> = [];

  for (const project of projects) {
    if (project.archived) continue;
    const pKey = projectKey(project);
    if (selectedProject && pKey !== selectedProject) continue;

    for (const task of project.tasks) {
      if (task.archived) continue;
      if (!matchesSearch(project, task, query)) continue;
      candidates.push({ project, task });
    }
  }

  candidates.sort((a, b) => {
    const timeDiff = timeMs(b.task.updatedAt) - timeMs(a.task.updatedAt);
    if (timeDiff !== 0) return timeDiff;
    const projectDiff = a.project.slug.localeCompare(b.project.slug);
    if (projectDiff !== 0) return projectDiff;
    return a.task.slug.localeCompare(b.task.slug);
  });

  const decisions: OverviewHitlItem[] = [];
  const actions: OverviewHitlItem[] = [];
  const readyForReview: OverviewReadyReviewItem[] = [];

  for (const { project, task } of candidates) {
    const taskDecisions = task.humanInTheLoop?.decisions ?? [];
    const taskActions = task.humanInTheLoop?.actions ?? [];

    taskDecisions.forEach((text, index) => {
      decisions.push({
        key: `d:${project.slug}:${task.slug}:${index}`,
        project,
        task,
        text
      });
    });

    taskActions.forEach((text, index) => {
      actions.push({
        key: `a:${project.slug}:${task.slug}:${index}`,
        project,
        task,
        text
      });
    });

    if (
      taskDecisions.length === 0 &&
      taskActions.length === 0 &&
      task.progress === 100
    ) {
      readyForReview.push({
        key: `r:${project.slug}:${task.slug}`,
        project,
        task
      });
    }
  }

  return {
    decisions,
    actions,
    readyForReview,
    hiddenByArchiveScope: false,
    totalCount: decisions.length + actions.length + readyForReview.length
  };
}
