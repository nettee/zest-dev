import {
  isRoutineItem,
  type ArchiveScopeFilter,
  type ProjectItem,
  type TaskSortOption,
  type TaskStatusFilter,
  type TimeGroupKey,
  type WorkItem,
  type WorkItemKind,
  type WorkItemKindFilter
} from '../types/dashboard';
import { formatShortMonthDay } from './format';
import { projectKey } from './routes';

export const ALL_PROJECTS_VALUE = '__all__';

export function getProjectItems(project: ProjectItem): WorkItem[] {
  return [...(project.routines ?? []), ...project.tasks];
}

export interface ProjectFilterState {
  search: string;
  project: string;
  kind?: WorkItemKindFilter;
  archive: ArchiveScopeFilter;
  status: TaskStatusFilter;
  sort: TaskSortOption;
  hitlOnly?: boolean;
}

export function matchesKind(
  item: WorkItem,
  kind: WorkItemKindFilter = 'all'
): boolean {
  if (kind === 'all') return true;
  const itemKind: WorkItemKind = isRoutineItem(item) ? 'routine' : 'task';
  return itemKind === kind;
}

export interface FilteredProjectBlock {
  key: string;
  project: ProjectItem;
  activeTasks: WorkItem[];
  archivedTasks: WorkItem[];
  forceExpandCard: boolean;
  forceExpandArchivedTasks: boolean;
}

export interface FilteredProjectsResult {
  activeBlocks: FilteredProjectBlock[];
  archivedBlocks: FilteredProjectBlock[];
  autoExpandArchivedSection: boolean;
  hasAnyMatch: boolean;
}

export function matchesStatus(item: WorkItem, status: TaskStatusFilter): boolean {
  if (isRoutineItem(item)) {
    switch (status) {
      case 'completed':
        return false;
      case 'in-progress':
        return item.status !== 'paused';
      case 'not-started':
        return item.status === 'paused';
      case 'warning':
        return Array.isArray(item.warnings) && item.warnings.length > 0;
      default:
        return true;
    }
  }
  switch (status) {
    case 'completed':
      return item.progress !== null && item.progress >= 100;
    case 'in-progress':
      return item.progress !== null && item.progress > 0 && item.progress < 100;
    case 'not-started':
      return item.progress === null || item.progress === 0;
    case 'warning':
      return Array.isArray(item.warnings) && item.warnings.length > 0;
    default:
      return true;
  }
}

export function matchesSearch(
  project: ProjectItem,
  item: WorkItem | null,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return true;
  const haystack = [
    project.slug,
    project.name,
    ...(project.repos || []),
    ...(item
      ? [
          item.kind ?? 'task',
          item.slug,
          item.title,
          ...(isRoutineItem(item)
            ? [
                item.status,
                item.schedule ?? '',
                item.summary ?? '',
                ...(item.metrics ?? []).flatMap(m => [m.label, m.value])
              ]
            : (item.milestones || []).map(m => m.name)),
          ...(item.humanInTheLoop?.decisions || []),
          ...(item.humanInTheLoop?.actions || [])
        ]
      : [])
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function taskBucket(item: WorkItem): number {
  if (item.archived) return 2;
  if (!isRoutineItem(item) && item.progress !== null && item.progress >= 100) return 1;
  return 0;
}

function timeMs(iso: string | null): number {
  if (!iso) return 0;
  return Date.parse(iso) || 0;
}

export function sortTasks(tasks: WorkItem[], sort: TaskSortOption): WorkItem[] {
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
  const kindFilter: WorkItemKindFilter = filters.kind ?? 'all';
  const hasKindFilter = kindFilter !== 'all';
  const hasSearch = Boolean(query);
  const hasStatusFilter = filters.status !== 'all';
  const hasHitlFilter = Boolean(filters.hitlOnly);
  const hasTaskFilter = hasStatusFilter || hasHitlFilter;
  const selectedProject =
    filters.project && filters.project !== ALL_PROJECTS_VALUE
      ? filters.project
      : '';
  const includeArchivedForHitl =
    filters.archive === 'archived' || selectedProject.startsWith('archived:');
  const matchesHitl = (t: WorkItem) => !hasHitlFilter || hasTaskHitl(t);

  const activeBlocks: FilteredProjectBlock[] = [];
  const archivedBlocks: FilteredProjectBlock[] = [];

  for (const project of projects) {
    const key = projectKey(project);
    if (selectedProject && key !== selectedProject) continue;
    const allItems = getProjectItems(project);

    if (!project.archived) {
      const activeTasks =
        filters.archive === 'archived'
          ? []
          : sortTasks(
              allItems.filter(
                t =>
                  !t.archived &&
                  matchesKind(t, kindFilter) &&
                  matchesStatus(t, filters.status) &&
                  matchesHitl(t) &&
                  matchesSearch(project, t, query)
              ),
              filters.sort
            );
      const archivedTasks =
        filters.archive === 'active' || (hasHitlFilter && !includeArchivedForHitl)
          ? []
          : sortTasks(
              allItems.filter(
                t =>
                  t.archived &&
                  matchesKind(t, kindFilter) &&
                  matchesStatus(t, filters.status) &&
                  matchesHitl(t) &&
                  matchesSearch(project, t, query)
              ),
              filters.sort
            );
      const projectMatchesQuery = matchesSearch(project, null, query);

      if (filters.archive === 'archived') {
        if (archivedTasks.length === 0) continue;
      } else if (activeTasks.length === 0 && archivedTasks.length === 0) {
        if (hasSearch && !projectMatchesQuery) continue;
        if (hasKindFilter || hasTaskFilter) continue;
      }

      const forceExpand =
        hasSearch || hasTaskFilter || filters.archive === 'archived';
      activeBlocks.push({
        key,
        project,
        activeTasks,
        archivedTasks,
        forceExpandCard: forceExpand,
        forceExpandArchivedTasks: forceExpand
      });
    } else {
      if (filters.archive === 'active' || (hasHitlFilter && !includeArchivedForHitl)) continue;

      const activeTasks = sortTasks(
        allItems.filter(
          t =>
            !t.archived &&
            matchesKind(t, kindFilter) &&
            matchesStatus(t, filters.status) &&
            matchesHitl(t) &&
            matchesSearch(project, t, query)
        ),
        filters.sort
      );
      const archivedTasks = sortTasks(
        allItems.filter(
          t =>
            t.archived &&
            matchesKind(t, kindFilter) &&
            matchesStatus(t, filters.status) &&
            matchesHitl(t) &&
            matchesSearch(project, t, query)
        ),
        filters.sort
      );
      const projectMatchesQuery = matchesSearch(project, null, query);
      const hasMatchingTasks = activeTasks.length > 0 || archivedTasks.length > 0;

      if (!hasMatchingTasks) {
        if (hasSearch && !projectMatchesQuery) continue;
        if (hasKindFilter || hasTaskFilter) continue;
      }

      archivedBlocks.push({
        key,
        project,
        activeTasks,
        archivedTasks,
        forceExpandCard:
          (hasSearch && hasMatchingTasks) ||
          hasTaskFilter ||
          selectedProject === key,
        forceExpandArchivedTasks:
          filters.archive === 'archived' || hasSearch || hasTaskFilter
      });
    }
  }

  const autoExpandArchivedSection =
    filters.archive === 'archived' ||
    hasSearch ||
    hasStatusFilter ||
    (hasHitlFilter && includeArchivedForHitl) ||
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
  task: WorkItem;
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
  if (!isRoutineItem(entry.task) && entry.task.progress !== null && entry.task.progress >= 100) {
    return 1;
  }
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
    if (isRoutineItem(entry.task)) {
      if (entry.task.status !== 'paused') {
        inProgress += 1;
      } else {
        notStarted += 1;
      }
      continue;
    }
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
  const kindFilter: WorkItemKindFilter = filters.kind ?? 'all';
  const hasSearch = Boolean(query);
  const hasStatusFilter = filters.status !== 'all';
  const hasHitlFilter = Boolean(filters.hitlOnly);
  const hasTaskFilter = hasStatusFilter || hasHitlFilter;
  const selectedProject =
    filters.project && filters.project !== ALL_PROJECTS_VALUE
      ? filters.project
      : '';
  const includeArchivedForHitl =
    filters.archive === 'archived' || selectedProject.startsWith('archived:');

  const primaryEntries: FlatTaskEntry[] = [];
  const archivedEntries: FlatTaskEntry[] = [];

  for (const project of projects) {
    const pKey = projectKey(project);
    if (selectedProject && pKey !== selectedProject) continue;

    for (const task of getProjectItems(project)) {
      if (!matchesKind(task, kindFilter)) continue;
      if (!matchesStatus(task, filters.status)) continue;
      if (hasHitlFilter && !hasTaskHitl(task)) continue;
      if (!matchesSearch(project, task, query)) continue;

      const effectivelyArchived = Boolean(task.archived || project.archived);
      if (hasHitlFilter && !includeArchivedForHitl && effectivelyArchived) continue;

      const entry: FlatTaskEntry = {
        key: `${pKey}:${task.kind ?? 'task'}:${task.archived ? 'archived' : 'active'}:${task.slug}`,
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
    hasSearch || hasTaskFilter || filters.archive === 'archived';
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
    hasSearch ||
    hasStatusFilter ||
    (hasHitlFilter && includeArchivedForHitl) ||
    selectedProject.startsWith('archived:');

  return {
    activeGroups,
    archivedGroups,
    archivedTaskCount,
    autoExpandArchivedSection,
    hasAnyMatch: activeGroups.length > 0 || archivedGroups.length > 0
  };
}

export interface HitlFilterSummary {
  taskCount: number;
  routineCount?: number;
  decisionCount: number;
  actionCount: number;
  totalCount: number;
}

export function countTaskHitl(task: WorkItem): {
  decisions: number;
  actions: number;
  total: number;
} {
  const decisions = task.humanInTheLoop?.decisions?.length ?? 0;
  const actions = task.humanInTheLoop?.actions?.length ?? 0;
  return { decisions, actions, total: decisions + actions };
}

export function hasTaskHitl(task: WorkItem): boolean {
  return countTaskHitl(task).total > 0;
}

export function summarizeHitlTasks(
  projects: ProjectItem[],
  filters: Pick<ProjectFilterState, 'search' | 'project' | 'kind' | 'archive' | 'status'>
): HitlFilterSummary {
  const selectedProject =
    filters.project && filters.project !== ALL_PROJECTS_VALUE
      ? filters.project
      : '';
  const includeArchivedHitl =
    filters.archive === 'archived' || selectedProject.startsWith('archived:');
  const query = filters.search.trim().toLowerCase();

  let taskCount = 0;
  let routineCount = 0;
  let decisionCount = 0;
  let actionCount = 0;

  for (const project of projects) {
    const pKey = projectKey(project);
    if (selectedProject && pKey !== selectedProject) continue;

    for (const task of getProjectItems(project)) {
      const effectivelyArchived = Boolean(task.archived || project.archived);
      if (filters.archive === 'active' && effectivelyArchived) continue;
      if (filters.archive === 'archived' && !effectivelyArchived) continue;
      if (filters.archive === 'all' && !includeArchivedHitl && effectivelyArchived) continue;
      if (!matchesKind(task, filters.kind)) continue;
      if (!matchesStatus(task, filters.status)) continue;
      if (!matchesSearch(project, task, query)) continue;

      const counts = countTaskHitl(task);
      if (counts.total === 0) continue;

      taskCount += 1;
      if (isRoutineItem(task)) {
        routineCount += 1;
      }
      decisionCount += counts.decisions;
      actionCount += counts.actions;
    }
  }

  return {
    taskCount,
    ...(routineCount > 0 ? { routineCount } : {}),
    decisionCount,
    actionCount,
    totalCount: decisionCount + actionCount
  };
}
