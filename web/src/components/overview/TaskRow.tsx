import { Badge } from '@cloudflare/kumo/components/badge';
import {
  ArrowsClockwiseIcon,
  CalendarBlankIcon,
  CaretDownIcon,
  ClipboardTextIcon,
  FolderSimpleIcon,
  ScalesIcon
} from '@phosphor-icons/react';
import { useState } from 'react';
import { formatDateTime, formatTaskDate } from '../../lib/format';
import { splitHitlEntry } from '../../lib/markdown';
import { isRoutineItem, type ProjectItem, type WorkItem } from '../../types/dashboard';
import { ArchiveIconButton } from '../ArchiveButton';
import { MarkdownView } from '../MarkdownView';
import { ProgressBar } from '../ProgressBar';

function InlineHitlEntry({
  item,
  tone
}: {
  item: string;
  tone: 'decision' | 'action';
}) {
  const { headline, detail } = splitHitlEntry(item);
  const [expanded, setExpanded] = useState(false);

  const cardClass =
    tone === 'decision'
      ? 'border-amber-200/80 bg-kumo-base/95 dark:border-amber-500/25 dark:bg-kumo-base/85'
      : 'border-blue-200/80 bg-kumo-base/95 dark:border-blue-500/25 dark:bg-kumo-base/85';
  const dotClass =
    tone === 'decision'
      ? 'bg-amber-500 dark:bg-amber-400'
      : 'bg-blue-500 dark:bg-blue-400';
  const toggleClass =
    tone === 'decision'
      ? 'text-amber-800 hover:bg-amber-100/80 dark:text-amber-300 dark:hover:bg-amber-500/20'
      : 'text-blue-800 hover:bg-blue-100/80 dark:text-blue-300 dark:hover:bg-blue-500/20';

  if (detail === null) {
    return (
      <li className={`flex min-w-0 items-start gap-2 rounded-md border px-2.5 py-1.5 ${cardClass}`}>
        <span
          aria-hidden="true"
          className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
        />
        <div className="min-w-0 flex-1">
          <MarkdownView content={item} compact />
        </div>
      </li>
    );
  }

  return (
    <li className={`flex min-w-0 flex-col gap-1.5 rounded-md border px-2.5 py-1.5 ${cardClass}`}>
      <div className="flex min-w-0 items-start gap-2">
        <span
          aria-hidden="true"
          className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
        />
        <div className="min-w-0 flex-1">
          <MarkdownView content={headline} compact />
        </div>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(prev => !prev)}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand ${toggleClass}`}
        >
          <span>{expanded ? 'Hide' : 'Details'}</span>
          <CaretDownIcon
            size={10}
            weight="bold"
            className={`transition-transform duration-150 ${expanded ? '' : '-rotate-90'}`}
            aria-hidden="true"
          />
        </button>
      </div>
      {expanded && (
        <div className="ml-3.5 border-l-2 border-kumo-hairline pl-2.5">
          <MarkdownView content={detail} compact />
        </div>
      )}
    </li>
  );
}

function TaskInlineHitl({
  taskTitle,
  decisions,
  actions
}: {
  taskTitle: string;
  decisions: string[];
  actions: string[];
}) {
  const hasDecisions = decisions.length > 0;
  const hasActions = actions.length > 0;
  const hasDetailedItems = [...decisions, ...actions].some(item => item.includes('\n'));
  const useTwoColumns = hasDecisions && hasActions && !hasDetailedItems;
  const tone = hasDecisions ? 'warning' : 'info';

  return (
    <div className="px-4 pb-3 lg:pr-4 lg:pl-11">
      <div
        role="region"
        aria-label={`Human in the Loop for ${taskTitle}`}
        data-widget="task-inline-hitl"
        data-tone={tone}
        className={`rounded-lg border p-3 ${
          hasDecisions
            ? 'border-amber-200/90 bg-amber-50/55 dark:border-amber-500/35 dark:bg-amber-950/20'
            : 'border-blue-200/90 bg-blue-50/55 dark:border-blue-500/35 dark:bg-blue-950/20'
        }`}
      >
        <div
          className={
            useTwoColumns
              ? 'grid grid-cols-1 gap-3 lg:grid-cols-2'
              : 'flex flex-col gap-2'
          }
        >
          {hasDecisions && (
            <section className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-grid h-4.5 w-4.5 shrink-0 place-items-center rounded bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300">
                  <ScalesIcon size={12} weight="bold" aria-hidden="true" />
                </span>
                <h3 className="m-0 text-[11.5px] font-semibold text-amber-900 dark:text-amber-200">
                  Needs Decision
                </h3>
                <span className="rounded-full bg-amber-500/15 px-1.5 py-0 text-[10.5px] font-semibold text-amber-800 tabular-nums dark:bg-amber-400/20 dark:text-amber-200">
                  {decisions.length}
                </span>
              </div>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {decisions.map((item, idx) => (
                  <InlineHitlEntry key={`d-${idx}`} item={item} tone="decision" />
                ))}
              </ul>
            </section>
          )}

          {hasActions && (
            <section className="flex min-w-0 flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-grid h-4.5 w-4.5 shrink-0 place-items-center rounded bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300">
                  <ClipboardTextIcon size={12} weight="bold" aria-hidden="true" />
                </span>
                <h3 className="m-0 text-[11.5px] font-semibold text-blue-900 dark:text-blue-200">
                  Needs Action
                </h3>
                <span className="rounded-full bg-blue-500/15 px-1.5 py-0 text-[10.5px] font-semibold text-blue-800 tabular-nums dark:bg-blue-400/20 dark:text-blue-200">
                  {actions.length}
                </span>
              </div>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {actions.map((item, idx) => (
                  <InlineHitlEntry key={`a-${idx}`} item={item} tone="action" />
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export function TaskRow({
  project,
  task,
  busy = false,
  showProject = false,
  defaultHitlExpanded = false,
  now,
  onSelect,
  onToggleArchive
}: {
  project: ProjectItem;
  task: WorkItem;
  busy?: boolean;
  showProject?: boolean;
  defaultHitlExpanded?: boolean;
  now?: Date;
  onSelect: () => void;
  onToggleArchive: () => void;
}) {
  const isRoutine = isRoutineItem(task);
  const msDone = isRoutine ? 0 : task.milestones.filter(m => m.done).length;
  const msTotal = isRoutine ? 0 : task.milestones.length;
  const openCount = Math.max(0, task.checklist.total - task.checklist.done);
  const decisions = task.humanInTheLoop?.decisions ?? [];
  const actions = task.humanInTheLoop?.actions ?? [];
  const pendingDecisions = decisions.length;
  const pendingActions = actions.length;
  const pendingHitl = pendingDecisions + pendingActions;
  const isDone = !isRoutine && !task.archived && task.progress === 100;
  const isPaused = isRoutine && task.status === 'paused';
  const isMuted = task.archived || (showProject && project.archived);
  const formattedDate = formatTaskDate(task.updatedAt, now);
  const [hitlExpanded, setHitlExpanded] = useState(defaultHitlExpanded);
  const [prevDefaultHitlExpanded, setPrevDefaultHitlExpanded] = useState(defaultHitlExpanded);
  if (prevDefaultHitlExpanded !== defaultHitlExpanded) {
    setPrevDefaultHitlExpanded(defaultHitlExpanded);
    setHitlExpanded(defaultHitlExpanded);
  }

  return (
    <div
      className={`border-b border-kumo-hairline last:border-b-0 ${
        isMuted ? 'bg-kumo-recessed/45' : 'bg-transparent'
      }`}
    >
      <div className="group flex flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-kumo-info-tint/55 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_156px_76px_34px] lg:items-center lg:gap-4 lg:py-2.5 lg:pr-4 lg:pl-11">
        {/* Interactive row region (title button and HITL toggle button are siblings, never nested) */}
        <div className="flex min-w-0 items-start justify-between gap-2 lg:contents">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onSelect}
                className="flex min-w-0 max-w-full cursor-pointer flex-wrap items-center gap-1.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
              >
                <span
                  className={`min-w-0 break-words text-[13.5px] font-medium leading-snug lg:truncate ${
                    isMuted ? 'text-kumo-subtle' : 'text-kumo-strong'
                  }`}
                >
                  {task.title}
                </span>
                {isRoutine ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-300/80 bg-violet-50 px-1.5 py-0 text-[10.5px] font-semibold text-violet-800 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-200">
                    <ArrowsClockwiseIcon size={10} weight="bold" aria-hidden="true" />
                    Routine
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center rounded-full border border-kumo-line bg-kumo-recessed px-1.5 py-0 text-[10.5px] font-medium text-kumo-subtle">
                    Task
                  </span>
                )}
                {isPaused && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-[11px]">
                    Paused
                  </Badge>
                )}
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
              </button>

              {pendingHitl > 0 && (
                <button
                  type="button"
                  aria-expanded={hitlExpanded}
                  aria-label={`${hitlExpanded ? 'Collapse' : 'Expand'} ${pendingHitl} Human in the Loop ${pendingHitl === 1 ? 'item' : 'items'} for ${task.title}`}
                  title={`${pendingDecisions} pending ${pendingDecisions === 1 ? 'decision' : 'decisions'}, ${pendingActions} pending ${pendingActions === 1 ? 'action' : 'actions'}`}
                  onClick={() => setHitlExpanded(prev => !prev)}
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2 py-0 text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand ${
                    pendingDecisions > 0
                      ? 'border-amber-300/90 bg-amber-100/80 text-amber-900 hover:bg-amber-200/80 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30'
                      : 'border-blue-300/90 bg-blue-100/80 text-blue-900 hover:bg-blue-200/80 dark:border-blue-500/40 dark:bg-blue-500/20 dark:text-blue-200 dark:hover:bg-blue-500/30'
                  }`}
                >
                  <span>{pendingHitl} HITL</span>
                  <CaretDownIcon
                    size={10}
                    weight="bold"
                    className={`transition-transform duration-150 ${
                      hitlExpanded ? '' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>
            <div
              onClick={onSelect}
              className="mt-0.5 flex cursor-pointer flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-kumo-subtle"
            >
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
              {!isRoutine ? (
                <span className="inline-flex items-center gap-1 font-sans tabular-nums lg:hidden">
                  MS {msDone}/{msTotal}
                </span>
              ) : (
                task.schedule && (
                  <span className="inline-flex items-center gap-1 font-sans lg:hidden">
                    <CalendarBlankIcon size={11} aria-hidden="true" />
                    {task.schedule}
                  </span>
                )
              )}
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
              label={`${isRoutine ? 'routine' : 'task'} ${task.title}`}
              busy={busy}
              size="sm"
              onClick={event => {
                event.stopPropagation();
                onToggleArchive();
              }}
            />
          </div>

          {/* Desktop milestone / schedule slot */}
          {isRoutine ? (
            <div
              onClick={onSelect}
              className="hidden cursor-pointer items-center justify-end lg:flex"
            >
              {task.schedule && (
                <span className="inline-flex items-center gap-1 rounded-md border border-kumo-hairline bg-kumo-recessed px-1.5 py-0.5 text-[11px] text-kumo-subtle">
                  <CalendarBlankIcon size={11} aria-hidden="true" />
                  {task.schedule}
                </span>
              )}
            </div>
          ) : (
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
          )}

          {/* Desktop progress / open-items slot */}
          {isRoutine ? (
            <div
              onClick={onSelect}
              className="hidden cursor-pointer items-center justify-end lg:flex"
              title={
                task.checklist.total > 0
                  ? `${openCount} open, ${task.checklist.done} done`
                  : undefined
              }
            >
              {task.checklist.total > 0 ? (
                <Badge
                  variant={openCount > 0 ? 'info' : 'success'}
                  className="px-2 py-0 font-mono text-[11px] tabular-nums"
                >
                  {openCount} open
                </Badge>
              ) : (
                <span className="text-xs font-medium text-kumo-subtle">
                  {isPaused ? 'Paused' : 'Active'}
                </span>
              )}
            </div>
          ) : (
            <div onClick={onSelect} className="hidden cursor-pointer items-center gap-2.5 lg:flex">
              <ProgressBar value={task.progress} size="sm" />
              <span className="min-w-[36px] text-right text-xs font-semibold text-kumo-default tabular-nums">
                {task.progress !== null ? `${task.progress}%` : '—'}
              </span>
            </div>
          )}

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
              label={`${isRoutine ? 'routine' : 'task'} ${task.title} (${project.slug})`}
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

        {/* Narrow progress / open-items slot */}
        {isRoutine ? (
          <div onClick={onSelect} className="flex cursor-pointer items-center gap-2 lg:hidden">
            {task.checklist.total > 0 ? (
              <Badge
                variant={openCount > 0 ? 'info' : 'success'}
                className="px-2 py-0 font-mono text-[11px] tabular-nums"
              >
                {openCount} open
              </Badge>
            ) : (
              <span className="text-xs font-medium text-kumo-subtle">
                {isPaused ? 'Paused' : 'Active'}
              </span>
            )}
          </div>
        ) : (
          <div onClick={onSelect} className="flex cursor-pointer items-center gap-2.5 lg:hidden">
            <ProgressBar value={task.progress} size="sm" />
            <span className="min-w-[36px] text-right text-xs font-semibold text-kumo-default tabular-nums">
              {task.progress !== null ? `${task.progress}%` : '—'}
            </span>
          </div>
        )}
      </div>

      {pendingHitl > 0 && hitlExpanded && (
        <TaskInlineHitl
          taskTitle={task.title}
          decisions={decisions}
          actions={actions}
        />
      )}
    </div>
  );
}
