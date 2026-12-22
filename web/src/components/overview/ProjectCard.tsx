import { Badge } from '@cloudflare/kumo/components/badge';
import { Button } from '@cloudflare/kumo/components/button';
import { Surface } from '@cloudflare/kumo/components/surface';
import { ArchiveIcon, CaretDownIcon, FileTextIcon } from '@phosphor-icons/react';
import { countTaskHitl } from '../../lib/filters';
import { isRoutineItem, type ProjectItem, type WorkItem } from '../../types/dashboard';
import { ArchiveIconButton } from '../ArchiveButton';
import { ProgressBar } from '../ProgressBar';
import { TaskRow } from './TaskRow';

export function ProjectCard({
  project,
  activeTasks,
  archivedTasks,
  isCollapsed,
  isArchivedTasksExpanded,
  defaultHitlExpanded = false,
  now,
  busyKeys,
  onToggleCollapse,
  onToggleArchivedTasks,
  onOpenAgents,
  onToggleProjectArchive,
  onSelectTask,
  onToggleTaskArchive
}: {
  project: ProjectItem;
  activeTasks: WorkItem[];
  archivedTasks: WorkItem[];
  isCollapsed: boolean;
  isArchivedTasksExpanded: boolean;
  defaultHitlExpanded?: boolean;
  now?: Date;
  busyKeys: Set<string>;
  onToggleCollapse: () => void;
  onToggleArchivedTasks: () => void;
  onOpenAgents: () => void;
  onToggleProjectArchive: () => void;
  onSelectTask: (task: WorkItem) => void;
  onToggleTaskArchive: (task: WorkItem) => void;
}) {
  const isArchivedProject = Boolean(project.archived);
  const canArchive = project.canArchive !== false;
  const stats = project.stats;
  const activeRoutines = stats.activeRoutines ?? 0;
  const archivedRoutines = stats.archivedRoutines ?? 0;
  const archivedTotal = stats.archivedTasks + archivedRoutines;
  const hasArchivedRoutines = archivedTasks.some(isRoutineItem);
  const onlyArchivedRoutines =
    archivedTasks.length > 0 && archivedTasks.every(isRoutineItem);
  const pct = stats.averageProgress;
  const projBusy = busyKeys.has(`project:${project.slug}:${isArchivedProject ? 1 : 0}`);

  const visibleRepos = (project.repos || []).slice(0, 8);
  const hiddenReposCount = Math.max(0, (project.repos || []).length - 8);
  let projectHitlDecisions = 0;
  let projectHitlActions = 0;
  for (const task of activeTasks) {
    const counts = countTaskHitl(task);
    projectHitlDecisions += counts.decisions;
    projectHitlActions += counts.actions;
  }
  const projectHitlTotal = projectHitlDecisions + projectHitlActions;

  return (
    <Surface
      className={`overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-opacity ${
        isArchivedProject ? 'opacity-85 hover:opacity-100 focus-within:opacity-100' : ''
      }`}
    >
      {/* Responsive Project Header */}
      <div className="flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-kumo-recessed/70 lg:flex-row lg:items-center lg:justify-between lg:gap-4 lg:px-5">
        {/* Top row on narrow / left column on wide */}
        <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <button
            type="button"
            aria-expanded={!isCollapsed}
            onClick={onToggleCollapse}
            className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
          >
            <CaretDownIcon
              size={14}
              weight="bold"
              className={`mt-1 shrink-0 text-kumo-subtle transition-transform duration-150 ${
                isCollapsed ? '-rotate-90' : ''
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h2
                  className={`m-0 text-[15px] font-semibold tracking-tight sm:text-base ${
                    isArchivedProject ? 'text-kumo-subtle' : 'text-kumo-strong'
                  }`}
                >
                  {project.name}
                </h2>
                <span className="font-mono text-[11px] text-kumo-subtle">{project.slug}</span>
                {isCollapsed && projectHitlTotal > 0 && (
                  <Badge
                    variant={projectHitlDecisions > 0 ? 'warning' : 'info'}
                    className="px-1.5 py-0 text-[11px] tabular-nums"
                  >
                    {projectHitlTotal} HITL
                  </Badge>
                )}
                {isArchivedProject && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-[11px]">
                    Archived
                  </Badge>
                )}
              </div>

              {(visibleRepos.length > 0 || project.docsCount > 0) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {visibleRepos.map(repo => (
                    <span
                      key={repo}
                      className="rounded-md border border-kumo-hairline bg-kumo-recessed px-1.5 py-0.5 font-mono text-[11px] text-kumo-subtle"
                    >
                      {repo}
                    </span>
                  ))}
                  {hiddenReposCount > 0 && (
                    <span className="text-[11px] text-kumo-subtle">+{hiddenReposCount}</span>
                  )}
                  {project.docsCount > 0 && (
                    <span className="text-[11px] text-kumo-subtle">
                      {project.docsCount} docs
                    </span>
                  )}
                </div>
              )}
            </div>
          </button>

          {/* Mobile action buttons */}
          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            {project.hasAgentsMd && (
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={event => {
                  event.stopPropagation();
                  onOpenAgents();
                }}
                icon={<FileTextIcon size={12} />}
                aria-label={`Open AGENTS.md for ${project.name}`}
              >
                AGENTS
              </Button>
            )}
            {canArchive && (
              <ArchiveIconButton
                archived={isArchivedProject}
                label={`project ${project.name}`}
                busy={projBusy}
                size="sm"
                onClick={event => {
                  event.stopPropagation();
                  onToggleProjectArchive();
                }}
              />
            )}
          </div>
        </div>

        {/* Stats & progress row on narrow / right column on wide */}
        <div className="flex flex-col gap-2 pl-6 lg:shrink-0 lg:flex-row lg:items-center lg:gap-4 lg:pl-0">
          <div
            onClick={onToggleCollapse}
            className="flex cursor-pointer flex-col gap-2 lg:flex-row lg:items-center lg:gap-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-kumo-subtle tabular-nums">
              {activeRoutines > 0 ? (
                <span>
                  {stats.activeTasks} {stats.activeTasks === 1 ? 'task' : 'tasks'} · {activeRoutines}{' '}
                  {activeRoutines === 1 ? 'routine' : 'routines'}
                </span>
              ) : (
                <span>{stats.activeTasks} active</span>
              )}
              {archivedTotal > 0 && <span>{archivedTotal} archived</span>}
              {(stats.activeTasks > 0 || stats.milestonesTotal > 0) && (
                <span>
                  MS {stats.milestonesDone}/{stats.milestonesTotal}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 lg:w-32">
              <ProgressBar value={pct} size="sm" />
              <span className="min-w-[36px] text-right text-xs font-semibold text-kumo-strong tabular-nums">
                {pct !== null ? `${pct}%` : '—'}
              </span>
            </div>
          </div>

          {/* Desktop action buttons */}
          <div className="hidden items-center gap-1.5 lg:flex">
            {project.hasAgentsMd && (
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={event => {
                  event.stopPropagation();
                  onOpenAgents();
                }}
              >
                AGENTS.md
              </Button>
            )}
            {canArchive && (
              <ArchiveIconButton
                archived={isArchivedProject}
                label={`project ${project.name}`}
                busy={projBusy}
                size="sm"
                onClick={event => {
                  event.stopPropagation();
                  onToggleProjectArchive();
                }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Task List Body */}
      {!isCollapsed && (
        <div className="border-t border-kumo-line">
          {activeTasks.length === 0 && archivedTasks.length === 0 ? (
            <div className="px-4 py-4 text-xs text-kumo-subtle lg:pl-11">
              No matching tasks.
            </div>
          ) : (
            <>
              {activeTasks.map(task => {
                const itemKind = task.kind ?? 'task';
                return (
                  <TaskRow
                    key={`active:${itemKind}:${task.slug}`}
                    project={project}
                    task={task}
                    defaultHitlExpanded={defaultHitlExpanded}
                    now={now}
                    busy={busyKeys.has(
                      `${itemKind}:${project.slug}:${isArchivedProject ? 1 : 0}:${task.slug}`
                    )}
                    onSelect={() => onSelectTask(task)}
                    onToggleArchive={() => onToggleTaskArchive(task)}
                  />
                );
              })}

              {archivedTasks.length > 0 && (
                <div className={activeTasks.length > 0 ? 'border-t border-kumo-hairline' : ''}>
                  <button
                    type="button"
                    aria-expanded={isArchivedTasksExpanded}
                    onClick={onToggleArchivedTasks}
                    className="flex w-full cursor-pointer items-center gap-2 bg-kumo-recessed/75 px-4 py-2 text-left text-xs font-medium text-kumo-subtle transition-colors hover:text-kumo-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand lg:pl-11"
                  >
                    <CaretDownIcon
                      size={12}
                      weight="bold"
                      className={`shrink-0 transition-transform duration-150 ${
                        isArchivedTasksExpanded ? '' : '-rotate-90'
                      }`}
                      aria-hidden="true"
                    />
                    <ArchiveIcon size={13} aria-hidden="true" />
                    <span>
                      {onlyArchivedRoutines
                        ? 'Archived routines'
                        : hasArchivedRoutines
                          ? 'Archived items'
                          : 'Archived tasks'}
                    </span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[11px] tabular-nums">
                      {archivedTasks.length}
                    </Badge>
                  </button>

                  {isArchivedTasksExpanded && (
                    <div className="border-t border-kumo-hairline">
                      {archivedTasks.map(task => {
                        const itemKind = task.kind ?? 'task';
                        return (
                          <TaskRow
                            key={`archived:${itemKind}:${task.slug}`}
                            project={project}
                            task={task}
                            defaultHitlExpanded={defaultHitlExpanded}
                            now={now}
                            busy={busyKeys.has(
                              `${itemKind}:${project.slug}:${isArchivedProject ? 1 : 0}:${task.slug}`
                            )}
                            onSelect={() => onSelectTask(task)}
                            onToggleArchive={() => onToggleTaskArchive(task)}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </Surface>
  );
}
