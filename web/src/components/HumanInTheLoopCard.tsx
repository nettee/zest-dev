import { Badge } from '@cloudflare/kumo/components/badge';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Surface } from '@cloudflare/kumo/components/surface';
import {
  CaretDownIcon,
  CheckCircleIcon,
  ClipboardTextIcon,
  ScalesIcon,
  UserCheckIcon
} from '@phosphor-icons/react';
import { useState } from 'react';
import type { DocumentTabKey, HumanInTheLoop } from '../types/dashboard';
import { MarkdownView } from './MarkdownView';

export function HumanInTheLoopCard({
  humanInTheLoop,
  layout = 'adaptive',
  onOpenDocTab,
  onOpenArtifact,
  defaultOpen = true
}: {
  humanInTheLoop?: HumanInTheLoop | null;
  layout?: 'adaptive' | 'stacked';
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const decisions = humanInTheLoop?.decisions ?? [];
  const actions = humanInTheLoop?.actions ?? [];
  const hasPending = decisions.length > 0 || actions.length > 0;
  const hasDetailedItems = [...decisions, ...actions].some(item => item.includes('\n'));
  const useTwoColumns =
    layout === 'adaptive' &&
    decisions.length > 0 &&
    actions.length > 0 &&
    !hasDetailedItems;

  if (!hasPending) {
    return (
      <Surface
        data-widget="human-in-the-loop"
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
          <span className="text-xs text-kumo-subtle">No pending decisions or actions</span>
        </div>
      </Surface>
    );
  }

  const hasDecisions = decisions.length > 0;
  const tone = hasDecisions ? 'warning' : 'info';

  return (
    <div
      data-widget="human-in-the-loop"
      data-tone={tone}
      className={`overflow-hidden rounded-xl border ${
        hasDecisions
          ? 'border-amber-300 bg-amber-50/60 shadow-[0_2px_8px_rgba(245,158,11,0.10)] dark:border-amber-500/45 dark:bg-amber-950/25 dark:shadow-none'
          : 'border-blue-300 bg-blue-50/60 shadow-[0_2px_8px_rgba(59,130,246,0.10)] dark:border-blue-500/45 dark:bg-blue-950/25 dark:shadow-none'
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
              {decisions.length > 0 && (
                <Badge variant="warning" className="px-2 py-0 text-[11px] tabular-nums">
                  {decisions.length} {decisions.length === 1 ? 'Decision' : 'Decisions'}
                </Badge>
              )}
              {actions.length > 0 && (
                <Badge variant="info" className="px-2 py-0 text-[11px] tabular-nums">
                  {actions.length} {actions.length === 1 ? 'Action' : 'Actions'}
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
          <div className={useTwoColumns ? 'grid grid-cols-1 gap-4 md:grid-cols-2' : 'flex flex-col gap-4'}>
            {decisions.length > 0 && (
              <section className="flex min-w-0 flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300">
                    <ScalesIcon size={13} weight="bold" aria-hidden="true" />
                  </span>
                  <h3 className="m-0 text-xs font-semibold text-amber-900 dark:text-amber-200">
                    Needs Decision
                  </h3>
                  <span className="rounded-full bg-amber-500/15 px-1.5 py-0 text-[11px] font-semibold text-amber-800 tabular-nums dark:bg-amber-400/20 dark:text-amber-200">
                    {decisions.length}
                  </span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {decisions.map((item, idx) => (
                    <li
                      key={`d-${idx}`}
                      className="flex min-w-0 items-start gap-2.5 rounded-lg border border-amber-200/90 bg-kumo-base/95 px-3.5 py-2.5 shadow-[0_1px_2px_rgba(245,158,11,0.06)] transition-colors hover:border-amber-300 hover:bg-kumo-base dark:border-amber-500/30 dark:bg-kumo-base/85 dark:hover:border-amber-400/50"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 dark:bg-amber-400"
                      />
                      <div className="min-w-0 flex-1">
                        <MarkdownView
                          content={item}
                          compact
                          onOpenDocTab={onOpenDocTab}
                          onOpenArtifact={onOpenArtifact}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {actions.length > 0 && (
              <section className="flex min-w-0 flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-blue-500/15 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300">
                    <ClipboardTextIcon size={13} weight="bold" aria-hidden="true" />
                  </span>
                  <h3 className="m-0 text-xs font-semibold text-blue-900 dark:text-blue-200">
                    Needs Action
                  </h3>
                  <span className="rounded-full bg-blue-500/15 px-1.5 py-0 text-[11px] font-semibold text-blue-800 tabular-nums dark:bg-blue-400/20 dark:text-blue-200">
                    {actions.length}
                  </span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {actions.map((item, idx) => (
                    <li
                      key={`a-${idx}`}
                      className="flex min-w-0 items-start gap-2.5 rounded-lg border border-blue-200/90 bg-kumo-base/95 px-3.5 py-2.5 shadow-[0_1px_2px_rgba(59,130,246,0.06)] transition-colors hover:border-blue-300 hover:bg-kumo-base dark:border-blue-500/30 dark:bg-kumo-base/85 dark:hover:border-blue-400/50"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500 dark:bg-blue-400"
                      />
                      <div className="min-w-0 flex-1">
                        <MarkdownView
                          content={item}
                          compact
                          onOpenDocTab={onOpenDocTab}
                          onOpenArtifact={onOpenArtifact}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </Collapsible.Panel>
      </Collapsible.Root>
    </div>
  );
}
