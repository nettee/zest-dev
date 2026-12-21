import { Badge } from '@cloudflare/kumo/components/badge';
import { Surface } from '@cloudflare/kumo/components/surface';
import { ArrowsClockwiseIcon, CalendarBlankIcon, ClockIcon } from '@phosphor-icons/react';
import { formatDateTime } from '../lib/format';
import type { RoutineItem } from '../types/dashboard';

function formatLastRun(lastRun: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(lastRun)) {
    const parsed = Date.parse(lastRun);
    if (!Number.isNaN(parsed)) {
      return formatDateTime(lastRun);
    }
  }
  return lastRun;
}

export function RoutineSummaryCard({ routine }: { routine: RoutineItem }) {
  const isPaused = routine.status === 'paused';
  const doneCount = routine.checklist.done;
  const totalCount = routine.checklist.total;
  const openCount = Math.max(0, totalCount - doneCount);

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

        {totalCount > 0 && (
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
    </Surface>
  );
}
