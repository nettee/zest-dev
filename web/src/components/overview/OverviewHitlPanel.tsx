import { Badge } from '@cloudflare/kumo/components/badge';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Surface } from '@cloudflare/kumo/components/surface';
import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  CheckCircleIcon,
  ClipboardTextIcon,
  ScalesIcon,
  UserCheckIcon
} from '@phosphor-icons/react';
import { useState } from 'react';
import type { OverviewHitlItem, OverviewHitlSummary } from '../../lib/filters';
import { formatDateTime, formatTaskDate } from '../../lib/format';
import { buildTaskUrl } from '../../lib/routes';
import type { ProjectItem, TaskItem } from '../../types/dashboard';
import { ArchiveIconButton } from '../ArchiveButton';
import { MarkdownView } from '../MarkdownView';

function HitlEntryCard({
  item,
  tone,
  now,
  onSelectTask
}: {
  item: OverviewHitlItem;
  tone: 'decision' | 'action';
  now?: Date;
  onSelectTask: (project: ProjectItem, task: TaskItem) => void;
}) {
  const standaloneHref = buildTaskUrl(
    item.project.slug,
    item.task.slug,
    false,
    false
  );
  const dotClass =
    tone === 'decision'
      ? 'bg-amber-500/80 dark:bg-amber-400/80'
      : 'bg-blue-500/80 dark:bg-blue-400/80';

  return (
    <li className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-kumo-hairline bg-kumo-recessed/55 px-3.5 py-2.5">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectTask(item.project, item.task)}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
        >
          <span
            title={item.project.name}
            className="max-w-[160px] shrink-0 truncate rounded border border-kumo-hairline bg-kumo-base px-1.5 py-0 font-mono text-[11px] text-kumo-subtle"
          >
            {item.project.slug}
          </span>
          <span className="min-w-0 truncate text-xs font-semibold text-kumo-strong group-hover:text-kumo-link">
            {item.task.title}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-kumo-subtle tabular-nums">
          {item.task.progress !== null && <span>{item.task.progress}%</span>}
          <span title={`Updated ${formatDateTime(item.task.updatedAt)}`}>
            {formatTaskDate(item.task.updatedAt, now)}
          </span>
          <a
            href={standaloneHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open ${item.task.title} standalone`}
            title="Open standalone view"
            className="inline-flex rounded text-kumo-subtle transition-colors hover:text-kumo-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
          >
            <ArrowSquareOutIcon size={13} aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="flex min-w-0 items-start gap-2.5">
        <span
          aria-hidden="true"
          className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`}
        />
        <div className="min-w-0 flex-1">
          <MarkdownView content={item.text} compact />
        </div>
      </div>
    </li>
  );
}

export function OverviewHitlPanel({
  summary,
  hasFilter,
  now,
  busyKeys,
  onSelectTask,
  onToggleTaskArchive,
  defaultOpen = true
}: {
  summary: OverviewHitlSummary;
  hasFilter: boolean;
  now?: Date;
  busyKeys: Set<string>;
  onSelectTask: (project: ProjectItem, task: TaskItem) => void;
  onToggleTaskArchive: (project: ProjectItem, task: TaskItem) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  if (summary.hiddenByArchiveScope) {
    return null;
  }

  if (summary.totalCount === 0) {
    if (hasFilter) return null;
    return (
      <section aria-label="Human in the Loop" className="mb-5">
        <Surface
          data-widget="overview-hitl"
          className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
            <CheckCircleIcon
              size={15}
              weight="fill"
              className="shrink-0 text-emerald-500 dark:text-emerald-400"
              aria-hidden="true"
            />
            <span className="text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
              Human in the Loop
            </span>
            <span className="text-xs text-kumo-inactive" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-kumo-subtle">
              All clear — no items waiting on you or ready for review
            </span>
          </div>
        </Surface>
      </section>
    );
  }

  const hasDecisions = summary.decisions.length > 0;
  const hasActions = summary.actions.length > 0;
  const hasWaiting = hasDecisions || hasActions;
  const hasReady = summary.readyForReview.length > 0;
  const useTwoColumns = hasDecisions && hasActions;

  return (
    <section aria-label="Human in the Loop" className="mb-5">
      <Surface
        data-widget="overview-hitl"
        className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <Collapsible.Root open={open} onOpenChange={setOpen}>
          <Collapsible.Trigger className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 bg-kumo-recessed/45 px-4 py-2.5 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <UserCheckIcon
                size={15}
                weight="duotone"
                className="shrink-0 text-kumo-strong"
                aria-hidden="true"
              />
              <span className="text-xs font-semibold uppercase tracking-wider text-kumo-strong">
                Human in the Loop
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {hasDecisions && (
                  <Badge variant="warning" className="px-2 py-0 text-[11px] tabular-nums">
                    {summary.decisions.length}{' '}
                    {summary.decisions.length === 1 ? 'Decision' : 'Decisions'}
                  </Badge>
                )}
                {hasActions && (
                  <Badge variant="info" className="px-2 py-0 text-[11px] tabular-nums">
                    {summary.actions.length}{' '}
                    {summary.actions.length === 1 ? 'Action' : 'Actions'}
                  </Badge>
                )}
                {hasReady && (
                  <Badge variant="success" className="px-2 py-0 text-[11px] tabular-nums">
                    {summary.readyForReview.length} Ready for Review
                  </Badge>
                )}
              </div>
            </div>

            <CaretDownIcon
              size={13}
              weight="bold"
              className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
                open ? '' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </Collapsible.Trigger>

          <Collapsible.Panel className="flex flex-col gap-4 border-t border-kumo-hairline p-4 sm:p-5">
            {hasWaiting && (
              <div
                className={
                  useTwoColumns
                    ? 'grid grid-cols-1 gap-4 lg:grid-cols-2'
                    : 'flex flex-col gap-3'
                }
              >
                {hasDecisions && (
                  <section className="flex min-w-0 flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-kumo-warning-tint text-kumo-warning">
                        <ScalesIcon size={13} weight="bold" aria-hidden="true" />
                      </span>
                      <h3 className="m-0 text-xs font-semibold text-kumo-strong">
                        Needs Decision
                      </h3>
                      <span className="text-[11px] text-kumo-subtle tabular-nums">
                        {summary.decisions.length}
                      </span>
                    </div>
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {summary.decisions.map(item => (
                        <HitlEntryCard
                          key={item.key}
                          item={item}
                          tone="decision"
                          now={now}
                          onSelectTask={onSelectTask}
                        />
                      ))}
                    </ul>
                  </section>
                )}

                {hasActions && (
                  <section className="flex min-w-0 flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-kumo-info-tint text-kumo-info">
                        <ClipboardTextIcon size={13} weight="bold" aria-hidden="true" />
                      </span>
                      <h3 className="m-0 text-xs font-semibold text-kumo-strong">
                        Needs Action
                      </h3>
                      <span className="text-[11px] text-kumo-subtle tabular-nums">
                        {summary.actions.length}
                      </span>
                    </div>
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {summary.actions.map(item => (
                        <HitlEntryCard
                          key={item.key}
                          item={item}
                          tone="action"
                          now={now}
                          onSelectTask={onSelectTask}
                        />
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            )}

            {hasReady && (
              <section
                className={`flex min-w-0 flex-col gap-2.5 ${
                  hasWaiting ? 'border-t border-kumo-hairline pt-4' : ''
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-kumo-success-tint text-kumo-success">
                    <CheckCircleIcon size={13} weight="fill" aria-hidden="true" />
                  </span>
                  <h3 className="m-0 text-xs font-semibold text-kumo-strong">
                    Ready for Review
                  </h3>
                  <span className="text-[11px] text-kumo-subtle tabular-nums">
                    {summary.readyForReview.length}
                  </span>
                  <span className="text-[11px] text-kumo-subtle">
                    Completed active tasks
                  </span>
                </div>

                <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 md:grid-cols-2">
                  {summary.readyForReview.map(item => {
                    const msDone = item.task.milestones.filter(m => m.done).length;
                    const msTotal = item.task.milestones.length;
                    const isBusy = busyKeys.has(
                      `task:${item.project.slug}:0:${item.task.slug}`
                    );
                    const standaloneHref = buildTaskUrl(
                      item.project.slug,
                      item.task.slug,
                      false,
                      false
                    );

                    return (
                      <li
                        key={item.key}
                        className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border border-kumo-hairline bg-kumo-recessed/50 px-3 py-2 transition-colors hover:bg-kumo-info-tint/45"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTask(item.project, item.task)}
                          className="min-w-0 flex-1 cursor-pointer rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
                        >
                          <div className="truncate text-[13px] font-medium text-kumo-strong">
                            {item.task.title}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] text-kumo-subtle tabular-nums">
                            <span className="truncate font-sans">{item.project.name}</span>
                            {msTotal > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  MS {msDone}/{msTotal}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span title={`Updated ${formatDateTime(item.task.updatedAt)}`}>
                              {formatTaskDate(item.task.updatedAt, now)}
                            </span>
                          </div>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <a
                            href={standaloneHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${item.task.title} standalone`}
                            title="Open standalone view"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-kumo-subtle transition-colors hover:bg-kumo-tint hover:text-kumo-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
                          >
                            <ArrowSquareOutIcon size={14} aria-hidden="true" />
                          </a>
                          <ArchiveIconButton
                            archived={false}
                            label={`task ${item.task.title} (${item.project.slug})`}
                            busy={isBusy}
                            size="sm"
                            onClick={() => onToggleTaskArchive(item.project, item.task)}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </Collapsible.Panel>
        </Collapsible.Root>
      </Surface>
    </section>
  );
}
