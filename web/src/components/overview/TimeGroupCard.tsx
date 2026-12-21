import { Badge } from '@cloudflare/kumo/components/badge';
import { Surface } from '@cloudflare/kumo/components/surface';
import { CalendarBlankIcon, CaretDownIcon, ClockIcon } from '@phosphor-icons/react';
import type { TimeGroupBlock } from '../../lib/filters';
import type { ProjectItem, WorkItem } from '../../types/dashboard';
import { TaskRow } from './TaskRow';

export function TimeGroupCard({
  group,
  isCollapsed,
  archived = false,
  defaultHitlExpanded = false,
  now,
  busyKeys,
  onToggleCollapse,
  onSelectTask,
  onToggleTaskArchive
}: {
  group: TimeGroupBlock;
  isCollapsed: boolean;
  archived?: boolean;
  defaultHitlExpanded?: boolean;
  now?: Date;
  busyKeys: Set<string>;
  onToggleCollapse: () => void;
  onSelectTask: (project: ProjectItem, task: WorkItem) => void;
  onToggleTaskArchive: (project: ProjectItem, task: WorkItem) => void;
}) {
  const { stats } = group;
  const Icon = group.key === 'today' ? ClockIcon : CalendarBlankIcon;
  const projectLabel = stats.projectCount === 1 ? '1 project' : `${stats.projectCount} projects`;

  return (
    <Surface
      className={`overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-opacity ${
        archived ? 'opacity-85 hover:opacity-100 focus-within:opacity-100' : ''
      }`}
    >
      <button
        type="button"
        aria-expanded={!isCollapsed}
        onClick={onToggleCollapse}
        className="flex w-full cursor-pointer flex-col gap-1.5 px-4 py-3 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:flex-row sm:items-center sm:justify-between sm:gap-4 lg:px-5"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <CaretDownIcon
            size={14}
            weight="bold"
            className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
              isCollapsed ? '-rotate-90' : ''
            }`}
            aria-hidden="true"
          />
          <Icon
            size={15}
            className="shrink-0 text-kumo-subtle"
            aria-hidden="true"
          />
          <h2
            className={`m-0 truncate text-[15px] font-semibold tracking-tight ${
              archived ? 'text-kumo-subtle' : 'text-kumo-strong'
            }`}
          >
            {group.label}
          </h2>
          {group.subtitle && (
            <span className="shrink-0 text-xs text-kumo-subtle">
              {group.subtitle}
            </span>
          )}
          <Badge variant="secondary" className="shrink-0 px-1.5 py-0 text-[11px] tabular-nums">
            {stats.total}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-6 text-xs text-kumo-subtle tabular-nums sm:shrink-0 sm:pl-0">
          {!archived && stats.inProgress > 0 && <span>{stats.inProgress} in progress</span>}
          {!archived && stats.completed > 0 && <span>{stats.completed} done</span>}
          {!archived && stats.notStarted > 0 && <span>{stats.notStarted} not started</span>}
          <span>{projectLabel}</span>
        </div>
      </button>

      {!isCollapsed && (
        <div className="border-t border-kumo-line">
          {group.entries.map(entry => (
            <TaskRow
              key={entry.key}
              project={entry.project}
              task={entry.task}
              showProject
              defaultHitlExpanded={defaultHitlExpanded}
              now={now}
              busy={busyKeys.has(
                `${entry.task.kind ?? 'task'}:${entry.project.slug}:${entry.project.archived ? 1 : 0}:${entry.task.slug}`
              )}
              onSelect={() => onSelectTask(entry.project, entry.task)}
              onToggleArchive={() => onToggleTaskArchive(entry.project, entry.task)}
            />
          ))}
        </div>
      )}
    </Surface>
  );
}
