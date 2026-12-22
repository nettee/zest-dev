export interface Milestone {
  name: string;
  done: boolean;
}

export interface HumanInTheLoop {
  decisions: string[];
  actions: string[];
}

export interface ChecklistCount {
  done: number;
  total: number;
}

export interface TaskFiles {
  req: boolean;
  plan: boolean;
  progress: boolean;
}

export type WorkItemKind = 'task' | 'routine';

export type RoutineStatus = 'active' | 'paused';

export type RoutineMetricTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

export interface RoutineMetric {
  label: string;
  value: string;
  target?: string;
  delta?: string;
  tone?: RoutineMetricTone;
}

export interface RoutineFiles {
  req: boolean;
  sop: boolean;
  status: boolean;
}

export interface TaskItem {
  kind?: 'task';
  slug: string;
  projectSlug: string;
  archived: boolean;
  title: string;
  path: string;
  files: TaskFiles;
  progress: number | null;
  milestones: Milestone[];
  humanInTheLoop: HumanInTheLoop;
  checklist: ChecklistCount;
  warnings: string[];
  updatedAt: string | null;
}

export interface RoutineItem {
  kind: 'routine';
  slug: string;
  projectSlug: string;
  archived: boolean;
  title: string;
  path: string;
  files: RoutineFiles;
  status: RoutineStatus;
  schedule: string | null;
  lastRun: string | null;
  summary?: string | null;
  metrics?: RoutineMetric[];
  progress: null;
  milestones: Milestone[];
  humanInTheLoop: HumanInTheLoop;
  checklist: ChecklistCount;
  warnings: string[];
  updatedAt: string | null;
}

export type WorkItem = TaskItem | RoutineItem;

export function isRoutineItem(item: WorkItem): item is RoutineItem {
  return item.kind === 'routine';
}

export interface ProjectStats {
  activeTasks: number;
  archivedTasks: number;
  activeRoutines?: number;
  archivedRoutines?: number;
  completedTasks: number;
  inProgressTasks: number;
  notStartedTasks: number;
  averageProgress: number | null;
  milestonesDone: number;
  milestonesTotal: number;
}

export interface ProjectItem {
  slug: string;
  name: string;
  path: string;
  archived: boolean;
  canArchive: boolean;
  hasAgentsMd: boolean;
  repos: string[];
  docsCount: number;
  tasks: TaskItem[];
  routines?: RoutineItem[];
  stats: ProjectStats;
  updatedAt: string | null;
}

export interface WorkspaceSummary {
  projectCount: number;
  archivedProjectCount: number;
  activeTaskCount: number;
  archivedTaskCount: number;
  activeRoutineCount?: number;
  archivedRoutineCount?: number;
  completedTaskCount: number;
  inProgressTaskCount: number;
  notStartedTaskCount: number;
  averageProgress: number | null;
  milestonesDone: number;
  milestonesTotal: number;
}

export interface WorkspaceOverview {
  generatedAt: string;
  roots: string[];
  summary: WorkspaceSummary;
  projects: ProjectItem[];
}

export interface TaskDocuments {
  progress?: string | null;
  status?: string | null;
  plan?: string | null;
  sop?: string | null;
  req: string | null;
}

export interface TaskArtifact {
  name: string;
  type: 'file' | 'directory';
  children?: TaskArtifact[];
}

export interface TaskDetailResponse {
  project: {
    slug: string;
    archived: boolean;
    name: string;
    path: string;
    repos: string[];
  };
  task: TaskItem;
  documents: TaskDocuments;
  artifacts: TaskArtifact[];
}

export interface RoutineDetailResponse {
  project: TaskDetailResponse['project'];
  routine: RoutineItem;
  documents: TaskDocuments;
  artifacts: TaskArtifact[];
}

export interface WorkItemDetail {
  kind: WorkItemKind;
  project: TaskDetailResponse['project'];
  item: WorkItem;
  documents: TaskDocuments;
  artifacts: TaskArtifact[];
}

export interface ArtifactContentResponse {
  path: string;
  content: string;
}

export interface ProjectDetailResponse {
  project: ProjectItem;
  agentsMd: string | null;
}

export type ArchiveAction = 'archive' | 'unarchive';

export type ArchiveRequest =
  | {
      type: 'project';
      project: string;
    }
  | {
      type: 'task';
      project: string;
      task: string;
      projectArchived?: boolean;
    }
  | {
      type: 'routine';
      project: string;
      routine: string;
      projectArchived?: boolean;
    };

export interface ArchiveResponse {
  ok: boolean;
  action: ArchiveAction;
  type: 'project' | 'task' | 'routine';
  slug: string;
  project: string;
  task: string | null;
  routine?: string | null;
  from: string;
  to: string;
  dryRun: boolean;
  updatedFiles?: string[];
  updatedLinks?: number;
}

export interface TaskRoute {
  project: string;
  task: string;
  archived: boolean;
  projectArchived: boolean;
}

export interface DetailRoute {
  kind: WorkItemKind;
  project: string;
  slug: string;
  archived: boolean;
  projectArchived: boolean;
}

export type WorkItemKindFilter = 'all' | WorkItemKind;

export type ArchiveScopeFilter = 'all' | 'active' | 'archived';

export type TaskStatusFilter =
  | 'all'
  | 'in-progress'
  | 'completed'
  | 'not-started'
  | 'warning';

export type TaskSortOption =
  | 'default'
  | 'progress-desc'
  | 'progress-asc'
  | 'updated-desc'
  | 'name-asc';

export type DocumentTabKey = 'progress' | 'status' | 'plan' | 'sop' | 'req';

export type ThemeMode = 'light' | 'dark';

export type OverviewViewMode = 'projects' | 'timeline';

export type TimeGroupKey =
  | 'today'
  | 'yesterday'
  | 'last-7-days'
  | 'last-30-days'
  | 'earlier'
  | 'unknown';
