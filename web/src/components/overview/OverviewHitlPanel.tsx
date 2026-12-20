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
  const cardToneClass =
    tone === 'decision'
      ? 'border-amber-200/90 border-l-[3px] border-l-amber-500 bg-kumo-base/95 shadow-[0_1px_2px_rgba(245,158,11,0.06)] hover:border-amber-300 hover:bg-kumo-base dark:border-amber-500/30 dark:border-l-amber-400 dark:bg-kumo-base/85 dark:hover:border-amber-400/50'
      : 'border-blue-200/90 border-l-[3px] border-l-blue-500 bg-kumo-base/95 shadow-[0_1px_2px_rgba(59,130,246,0.06)] hover:border-blue-300 hover:bg-kumo-base dark:border-blue-500/30 dark:border-l-blue-400 dark:bg-kumo-base/85 dark:hover:border-blue-400/50';
  const slugToneClass =
    tone === 'decision'
      ? 'border-amber-200/90 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200'
      : 'border-blue-200/90 bg-blue-50 text-blue-800 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-200';
  const dotClass =
    tone === 'decision'
      ? 'bg-amber-500 dark:bg-amber-400'
      : 'bg-blue-500 dark:bg-blue-400';

  return (
    <li className={`flex min-w-0 flex-col gap-1.5 rounded-lg border px-3.5 py-2.5 transition-colors ${cardToneClass}`}>
      <div className="flex min-w-0 items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelectTask(item.project, item.task)}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
        >
          <span
            title={item.project.name}
            className={`max-w-[160px] shrink-0 truncate rounded border px-1.5 py-0 font-mono text-[11px] ${slugToneClass}`}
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
  onSelectTask,
  defaultOpen = true
}: {
  summary: OverviewHitlSummary;
  hasFilter: boolean;
  now?: Date;
  onSelectTask: (project: ProjectItem, task: TaskItem) => void;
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
          data-tone="clear"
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
              No pending decisions or actions
            </span>
          </div>
        </Surface>
      </section>
    );
  }

  const hasDecisions = summary.decisions.length > 0;
  const hasActions = summary.actions.length > 0;
  const useTwoColumns = hasDecisions && hasActions;
  const tone = hasDecisions ? 'warning' : 'info';

  return (
    <section aria-label="Human in the Loop" className="mb-5">
      <div
        data-widget="overview-hitl"
        data-tone={tone}
        className={`overflow-hidden rounded-xl border border-l-4 ${
          hasDecisions
            ? 'border-amber-300 border-l-amber-500 bg-amber-50/60 shadow-[0_2px_8px_rgba(245,158,11,0.10)] dark:border-amber-500/45 dark:border-l-amber-400 dark:bg-amber-950/25 dark:shadow-none'
            : 'border-blue-300 border-l-blue-500 bg-blue-50/60 shadow-[0_2px_8px_rgba(59,130,246,0.10)] dark:border-blue-500/45 dark:border-l-blue-400 dark:bg-blue-950/25 dark:shadow-none'
        }`}
      >
        <Collapsible.Root open={open} onOpenChange={setOpen}>
          <Collapsible.Trigger
            className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5 ${
              hasDecisions
                ? 'bg-amber-100/75 hover:bg-amber-100 dark:bg-amber-500/18 dark:hover:bg-amber-500/25'
                : 'bg-blue-100/75 hover:bg-blue-100 dark:bg-blue-500/18 dark:hover:bg-blue-500/25'
            }`}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span
                className={`inline-grid h-5.5 w-5.5 shrink-0 place-items-center rounded-md ${
                  hasDecisions
                    ? 'bg-amber-500/20 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300'
                    : 'bg-blue-500/20 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300'
                }`}
              >
                <UserCheckIcon size={14} weight="bold" aria-hidden="true" />
              </span>
              <span
                className={`text-xs font-bold uppercase tracking-wider ${
                  hasDecisions
                    ? 'text-amber-950 dark:text-amber-100'
                    : 'text-blue-950 dark:text-blue-100'
                }`}
              >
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
              </div>
            </div>

            <CaretDownIcon
              size={13}
              weight="bold"
              className={`shrink-0 transition-transform duration-150 ${
                hasDecisions
                  ? 'text-amber-700/80 dark:text-amber-300/80'
                  : 'text-blue-700/80 dark:text-blue-300/80'
              } ${open ? '' : '-rotate-90'}`}
              aria-hidden="true"
            />
          </Collapsible.Trigger>

          <Collapsible.Panel
            className={`border-t p-4 sm:p-5 ${
              hasDecisions
                ? 'border-amber-200/90 dark:border-amber-500/25'
                : 'border-blue-200/90 dark:border-blue-500/25'
            }`}
          >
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
                    <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300">
                      <ScalesIcon size={13} weight="bold" aria-hidden="true" />
                    </span>
                    <h3 className="m-0 text-xs font-semibold text-amber-900 dark:text-amber-200">
                      Needs Decision
                    </h3>
                    <span className="rounded-full bg-amber-500/15 px-1.5 py-0 text-[11px] font-semibold text-amber-800 tabular-nums dark:bg-amber-400/20 dark:text-amber-200">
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
                    <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300">
                      <ClipboardTextIcon size={13} weight="bold" aria-hidden="true" />
                    </span>
                    <h3 className="m-0 text-xs font-semibold text-blue-900 dark:text-blue-200">
                      Needs Action
                    </h3>
                    <span className="rounded-full bg-blue-500/15 px-1.5 py-0 text-[11px] font-semibold text-blue-800 tabular-nums dark:bg-blue-400/20 dark:text-blue-200">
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
          </Collapsible.Panel>
        </Collapsible.Root>
      </div>
    </section>
  );
}
