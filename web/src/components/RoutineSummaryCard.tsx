import { Badge } from '@cloudflare/kumo/components/badge';
import { Surface } from '@cloudflare/kumo/components/surface';
import { ArrowsClockwiseIcon, CalendarBlankIcon, ClockIcon } from '@phosphor-icons/react';
import { formatDateTime } from '../lib/format';
import type { DocumentTabKey, RoutineItem, RoutineMetricTone } from '../types/dashboard';
import { InlineMarkdown } from './MarkdownView';

function formatLastRun(lastRun: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(lastRun)) {
    const parsed = Date.parse(lastRun);
    if (!Number.isNaN(parsed)) {
      return formatDateTime(lastRun);
    }
  }
  return lastRun;
}

const METRIC_TILE_TONE: Record<RoutineMetricTone, string> = {
  ok: 'border-emerald-200/90 bg-emerald-50/45 dark:border-emerald-500/30 dark:bg-emerald-950/20',
  warn: 'border-amber-200/90 bg-amber-50/50 dark:border-amber-500/30 dark:bg-amber-950/20',
  danger: 'border-red-200/90 bg-red-50/50 dark:border-red-500/30 dark:bg-red-950/20',
  info: 'border-blue-200/90 bg-blue-50/45 dark:border-blue-500/30 dark:bg-blue-950/20',
  neutral: 'border-kumo-hairline bg-kumo-recessed/45'
};

const METRIC_VALUE_TONE: Record<RoutineMetricTone, string> = {
  ok: 'text-emerald-800 dark:text-emerald-300',
  warn: 'text-amber-800 dark:text-amber-300',
  danger: 'text-red-800 dark:text-red-300',
  info: 'text-blue-800 dark:text-blue-300',
  neutral: 'text-kumo-strong'
};

const METRIC_DELTA_TONE: Record<RoutineMetricTone, string> = {
  ok: 'bg-emerald-500/15 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200',
  warn: 'bg-amber-500/15 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200',
  danger: 'bg-red-500/15 text-red-800 dark:bg-red-400/20 dark:text-red-200',
  info: 'bg-blue-500/15 text-blue-800 dark:bg-blue-400/20 dark:text-blue-200',
  neutral: 'bg-kumo-tint text-kumo-subtle'
};

function metricsGridClass(count: number): string {
  if (count <= 1) return 'grid grid-cols-1 gap-2.5 sm:grid-cols-2';
  if (count === 2) return 'grid grid-cols-2 gap-2.5';
  if (count === 3) return 'grid grid-cols-2 gap-2.5 sm:grid-cols-3';
  return 'grid grid-cols-2 gap-2.5 sm:grid-cols-4';
}

export function RoutineSummaryCard({
  routine,
  onOpenDocTab,
  onOpenArtifact
}: {
  routine: RoutineItem;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  const isPaused = routine.status === 'paused';
  const doneCount = routine.checklist.done;
  const totalCount = routine.checklist.total;
  const openCount = Math.max(0, totalCount - doneCount);
  const metrics = routine.metrics ?? [];
  const hasMetrics = metrics.length > 0;

  return (
    <Surface
      data-widget="routine-summary"
      className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-300/80 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-200">
            <ArrowsClockwiseIcon size={11} weight="bold" aria-hidden="true" />
            Routine
          </span>

          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-kumo-default">
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${
                isPaused
                  ? 'bg-amber-500 dark:bg-amber-400'
                  : 'bg-emerald-500 dark:bg-emerald-400'
              }`}
            />
            {isPaused ? 'Paused' : 'Active'}
          </span>

          {routine.schedule && (
            <>
              <span className="h-3.5 w-px shrink-0 bg-kumo-line" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-xs text-kumo-subtle">
                <CalendarBlankIcon size={13} aria-hidden="true" />
                <span>{routine.schedule}</span>
              </span>
            </>
          )}

          {routine.lastRun && (
            <>
              <span className="h-3.5 w-px shrink-0 bg-kumo-line" aria-hidden="true" />
              <span className="inline-flex items-center gap-1 text-xs text-kumo-subtle tabular-nums">
                <ClockIcon size={13} aria-hidden="true" />
                <span>Last run {formatLastRun(routine.lastRun)}</span>
              </span>
            </>
          )}
        </div>

        {!hasMetrics && totalCount > 0 && (
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge
              variant={openCount > 0 ? 'info' : 'success'}
              className="px-2 py-0 font-mono text-[11px] tabular-nums"
            >
              {openCount} open
            </Badge>
            <span className="font-mono text-[11px] text-kumo-subtle tabular-nums">
              {doneCount} done
            </span>
          </div>
        )}
      </div>

      {routine.summary && (
        <div className="border-t border-kumo-hairline px-4 py-2.5 sm:px-5">
          <p className="m-0 text-[13px] leading-relaxed text-kumo-default">
            <InlineMarkdown
              text={routine.summary}
              className="zest-inline-md"
              onOpenDocTab={onOpenDocTab}
              onOpenArtifact={onOpenArtifact}
            />
          </p>
        </div>
      )}

      {hasMetrics && (
        <div
          data-widget="routine-metrics"
          className="border-t border-kumo-hairline px-4 py-3 sm:px-5"
        >
          <div className={metricsGridClass(metrics.length)}>
            {metrics.map((metric, idx) => {
              const tone: RoutineMetricTone = metric.tone ?? 'neutral';
              return (
                <div
                  key={`${idx}-${metric.label}`}
                  className={`flex min-w-0 flex-col gap-1 rounded-lg border px-3 py-2.5 ${METRIC_TILE_TONE[tone]}`}
                >
                  <span className="truncate text-[11px] font-medium text-kumo-subtle">
                    {metric.label}
                  </span>
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <span
                      className={`text-base font-bold leading-tight tracking-tight tabular-nums ${METRIC_VALUE_TONE[tone]}`}
                    >
                      {metric.value}
                    </span>
                    {metric.delta && (
                      <span
                        className={`rounded px-1.5 py-0 font-mono text-[10.5px] font-medium tabular-nums ${METRIC_DELTA_TONE[tone]}`}
                      >
                        {metric.delta}
                      </span>
                    )}
                  </div>
                  {metric.target && (
                    <span className="truncate text-[11px] text-kumo-subtle tabular-nums">
                      Target {metric.target}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Surface>
  );
}
