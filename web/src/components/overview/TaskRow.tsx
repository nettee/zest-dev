import { Badge } from '@cloudflare/kumo/components/badge';
import { FolderSimpleIcon } from '@phosphor-icons/react';
import { formatDateTime, formatTaskDate } from '../../lib/format';
import type { ProjectItem, TaskItem } from '../../types/dashboard';
import { ArchiveIconButton } from '../ArchiveButton';
import { ProgressBar } from '../ProgressBar';

export function TaskRow({
  project,
  task,
  busy = false,
  showProject = false,
  now,
  onSelect,
  onToggleArchive
}: {
  project: ProjectItem;
  task: TaskItem;
  busy?: boolean;
  showProject?: boolean;
  now?: Date;
  onSelect: () => void;
  onToggleArchive: () => void;
}) {
  const msDone = task.milestones.filter(m => m.done).length;
  const msTotal = task.milestones.length;
  const pendingDecisions = task.humanInTheLoop?.decisions?.length ?? 0;
  const pendingActions = task.humanInTheLoop?.actions?.length ?? 0;
  const pendingHitl = pendingDecisions + pendingActions;
  const isDone = !task.archived && task.progress === 100;
  const isMuted = task.archived || (showProject && project.archived);
  const formattedDate = formatTaskDate(task.updatedAt, now);

  return (
    <div
      className={`group flex flex-col gap-2 border-b border-kumo-hairline px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-kumo-info-tint/55 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_156px_76px_34px] lg:items-center lg:gap-4 lg:py-2.5 lg:pr-4 lg:pl-11 ${
        isMuted ? 'bg-kumo-recessed/45' : 'bg-transparent'
      }`}
    >
      {/* Interactive row region (excluding archive buttons so buttons are never nested in role="button") */}
      <div className="flex min-w-0 items-start justify-between gap-2 lg:contents">
        <div
          role="button"
          tabIndex={0}
          onClick={onSelect}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onSelect();
            }
          }}
          className="min-w-0 flex-1 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`min-w-0 break-words text-[13.5px] font-medium leading-snug lg:truncate ${
                isMuted ? 'text-kumo-subtle' : 'text-kumo-strong'
              }`}
            >
              {task.title}
            </span>
            {isDone && (
              <Badge variant="success" className="px-1.5 py-0 text-[11px]">
                Done
              </Badge>
            )}
            {task.archived && (
              <Badge variant="secondary" className="px-1.5 py-0 text-[11px]">
                Archived
              </Badge>
            )}
            {task.warnings.length > 0 && (
              <span title={task.warnings.join('; ')} className="inline-flex">
                <Badge variant="warning" className="px-1.5 py-0 text-[11px]">
                  {task.warnings.length} warn
                </Badge>
              </span>
            )}
            {pendingHitl > 0 && (
              <span
                title={`${pendingDecisions} pending ${pendingDecisions === 1 ? 'decision' : 'decisions'}, ${pendingActions} pending ${pendingActions === 1 ? 'action' : 'actions'}`}
                className="inline-flex"
              >
                <Badge
                  variant={pendingDecisions > 0 ? 'warning' : 'info'}
                  className="px-1.5 py-0 text-[11px] tabular-nums"
                >
                  {pendingHitl} HITL
                </Badge>
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-kumo-subtle">
            {showProject && (
              <span
                className="inline-flex max-w-full items-center gap-1 rounded-md border border-kumo-hairline bg-kumo-recessed px-1.5 py-0 font-sans text-[11px] text-kumo-subtle"
                title={project.archived ? `${project.name} (Archived)` : project.name}
              >
                <FolderSimpleIcon size={11} className="shrink-0 opacity-75" aria-hidden="true" />
                <span className="truncate">
                  {project.name}
                  {project.archived ? ' (Archived)' : ''}
                </span>
              </span>
            )}
            <span className="truncate">{task.slug}</span>
            <span className="inline-flex items-center gap-1 font-sans tabular-nums lg:hidden">
              MS {msDone}/{msTotal}
            </span>
            <span
              className="tabular-nums lg:hidden"
              title={`Updated ${formatDateTime(task.updatedAt)}`}
            >
              {formattedDate}
            </span>
          </div>
        </div>

        {/* Mobile archive button */}
        <div className="shrink-0 lg:hidden">
          <ArchiveIconButton
            archived={task.archived}
            label={`task ${task.title}`}
            busy={busy}
            size="sm"
            onClick={event => {
              event.stopPropagation();
              onToggleArchive();
            }}
          />
        </div>

        {/* Desktop milestone strip */}
        <div
          onClick={onSelect}
          className="hidden cursor-pointer items-center gap-2 lg:flex"
          title={msTotal > 0 ? `${msDone} of ${msTotal} milestones completed` : 'No milestones'}
        >
          <div className="flex items-center gap-1">
            {task.milestones.slice(0, 10).map((milestone, index) => (
              <span
                key={`${index}-${milestone.name}`}
                title={milestone.name}
                className={`h-2 w-2 rounded-full transition-colors ${
                  milestone.done
                    ? 'bg-emerald-500 dark:bg-emerald-400'
                    : 'bg-kumo-interact'
                }`}
              />
            ))}
          </div>
          <span className="min-w-[30px] text-right text-xs text-kumo-subtle tabular-nums">
            {msDone}/{msTotal}
          </span>
        </div>

        {/* Progress bar (full width on narrow, Col 3 on wide) */}
        <div onClick={onSelect} className="hidden cursor-pointer items-center gap-2.5 lg:flex">
          <ProgressBar value={task.progress} size="sm" />
          <span className="min-w-[36px] text-right text-xs font-semibold text-kumo-default tabular-nums">
            {task.progress !== null ? `${task.progress}%` : '—'}
          </span>
        </div>

        {/* Desktop date */}
        <div
          onClick={onSelect}
          className="hidden cursor-pointer text-right font-mono text-xs text-kumo-subtle tabular-nums lg:block"
          title={`Updated ${formatDateTime(task.updatedAt)}`}
        >
          {formattedDate}
        </div>

        {/* Desktop archive action */}
        <div className="hidden items-center justify-end lg:flex">
          <ArchiveIconButton
            archived={task.archived}
            label={`task ${task.title} (${project.slug})`}
            busy={busy}
            size="sm"
            className="opacity-65 group-hover:opacity-100 focus-visible:opacity-100"
            onClick={event => {
              event.stopPropagation();
              onToggleArchive();
            }}
          />
        </div>
      </div>

      {/* Narrow progress bar */}
      <div onClick={onSelect} className="flex cursor-pointer items-center gap-2.5 lg:hidden">
        <ProgressBar value={task.progress} size="sm" />
        <span className="min-w-[36px] text-right text-xs font-semibold text-kumo-default tabular-nums">
          {task.progress !== null ? `${task.progress}%` : '—'}
        </span>
      </div>
    </div>
  );
}
