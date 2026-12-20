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

export interface TaskItem {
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

export interface ProjectStats {
  activeTasks: number;
  archivedTasks: number;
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
  stats: ProjectStats;
  updatedAt: string | null;
}

export interface WorkspaceSummary {
  projectCount: number;
  archivedProjectCount: number;
  activeTaskCount: number;
  archivedTaskCount: number;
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
  progress: string | null;
  plan: string | null;
  req: string | null;
}

export interface TaskArtifact {
  name: string;
  type: 'file' | 'directory';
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
    };

export interface ArchiveResponse {
  ok: boolean;
  action: ArchiveAction;
  type: 'project' | 'task';
  slug: string;
  project: string;
  task: string | null;
  from: string;
  to: string;
  dryRun: boolean;
}

export interface TaskRoute {
  project: string;
  task: string;
  archived: boolean;
  projectArchived: boolean;
}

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

export type DocumentTabKey = 'progress' | 'plan' | 'req';

export type ThemeMode = 'light' | 'dark';

export type OverviewViewMode = 'projects' | 'timeline';

export type TimeGroupKey =
  | 'today'
  | 'yesterday'
  | 'last-7-days'
  | 'last-30-days'
  | 'earlier'
  | 'unknown';
