import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Surface } from '@cloudflare/kumo/components/surface';
import { CaretDownIcon, CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import type { ChecklistCount, Milestone } from '../types/dashboard';
import { MilestoneList } from './MilestoneList';
import { ProgressBar } from './ProgressBar';

export function ProgressMilestonesCard({
  progress,
  milestones,
  checklist,
  defaultOpen = false
}: {
  progress: number | null;
  milestones: Milestone[];
  checklist: ChecklistCount;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const msDone = milestones.filter(m => m.done).length;
  const msTotal = milestones.length;
  const isComplete = progress !== null && progress >= 100;

  return (
    <Surface
      data-widget="progress-milestones"
      className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger className="flex w-full cursor-pointer flex-col gap-2 px-4 py-3 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5">
          <div className="flex w-full items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5">
              <strong
                className={`text-lg font-bold leading-none tracking-tight tabular-nums sm:text-xl ${
                  isComplete ? 'text-kumo-success' : 'text-kumo-strong'
                }`}
              >
                {progress !== null ? `${progress}%` : '—'}
              </strong>

              <span className="h-3.5 w-px shrink-0 bg-kumo-line" aria-hidden="true" />

              {msTotal > 0 ? (
                <div
                  className="flex min-w-0 flex-wrap items-center gap-1.5"
                  aria-label={`${msDone} of ${msTotal} milestones completed`}
                >
                  <div className="flex items-center gap-1">
                    {milestones.slice(0, 10).map((milestone, index) => (
                      <span
                        key={`${index}-${milestone.name}`}
                        title={`${milestone.done ? '✓' : '○'} ${milestone.name}`}
                        className="inline-flex"
                      >
                        {milestone.done ? (
                          <CheckCircleIcon
                            size={15}
                            weight="fill"
                            className="shrink-0 text-emerald-500 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <CircleIcon
                            size={15}
                            weight="regular"
                            className="shrink-0 text-kumo-inactive"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    ))}
                    {msTotal > 10 && (
                      <span className="text-[11px] text-kumo-subtle tabular-nums">
                        +{msTotal - 10}
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-medium text-kumo-subtle tabular-nums">
                    {msDone}/{msTotal}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-kumo-subtle">No milestones</span>
              )}
            </div>

            <CaretDownIcon
              size={13}
              weight="bold"
              className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
                open ? '' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </div>

          <ProgressBar value={progress} size="xs" />
        </Collapsible.Trigger>

        <Collapsible.Panel className="border-t border-kumo-hairline px-4 pt-3.5 pb-4 sm:px-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-kumo-subtle tabular-nums">
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              Milestones{msTotal > 0 ? ` · ${msDone}/${msTotal}` : ''}
            </span>
            {checklist.total > 0 && (
              <span>
                Checklist {checklist.done}/{checklist.total}
              </span>
            )}
          </div>
          <MilestoneList milestones={milestones} />
        </Collapsible.Panel>
      </Collapsible.Root>
    </Surface>
  );
}
