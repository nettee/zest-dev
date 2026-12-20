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
  defaultOpen = true
}: {
  humanInTheLoop?: HumanInTheLoop | null;
  layout?: 'adaptive' | 'stacked';
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const decisions = humanInTheLoop?.decisions ?? [];
  const actions = humanInTheLoop?.actions ?? [];
  const hasPending = decisions.length > 0 || actions.length > 0;
  const useTwoColumns =
    layout === 'adaptive' && decisions.length > 0 && actions.length > 0;

  if (!hasPending) {
    return (
      <Surface
        data-widget="human-in-the-loop"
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

  return (
    <Surface
      data-widget="human-in-the-loop"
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
            className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
              open ? '' : '-rotate-90'
            }`}
            aria-hidden="true"
          />
        </Collapsible.Trigger>

        <Collapsible.Panel className="border-t border-kumo-hairline p-4 sm:p-5">
          <div className={useTwoColumns ? 'grid grid-cols-1 gap-4 md:grid-cols-2' : 'flex flex-col gap-4'}>
            {decisions.length > 0 && (
              <section className="flex min-w-0 flex-col gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-kumo-warning-tint text-kumo-warning">
                    <ScalesIcon size={13} weight="bold" aria-hidden="true" />
                  </span>
                  <h3 className="m-0 text-xs font-semibold text-kumo-strong">Needs Decision</h3>
                  <span className="text-[11px] text-kumo-subtle tabular-nums">
                    {decisions.length}
                  </span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {decisions.map((item, idx) => (
                    <li
                      key={`d-${idx}`}
                      className="flex min-w-0 items-start gap-2.5 rounded-lg border border-kumo-hairline bg-kumo-recessed/60 px-3.5 py-2.5"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500/80 dark:bg-amber-400/80"
                      />
                      <div className="min-w-0 flex-1">
                        <MarkdownView
                          content={item}
                          compact
                          onOpenDocTab={onOpenDocTab}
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
                  <span className="inline-grid h-5 w-5 shrink-0 place-items-center rounded-md bg-kumo-info-tint text-kumo-info">
                    <ClipboardTextIcon size={13} weight="bold" aria-hidden="true" />
                  </span>
                  <h3 className="m-0 text-xs font-semibold text-kumo-strong">Needs Action</h3>
                  <span className="text-[11px] text-kumo-subtle tabular-nums">
                    {actions.length}
                  </span>
                </div>
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {actions.map((item, idx) => (
                    <li
                      key={`a-${idx}`}
                      className="flex min-w-0 items-start gap-2.5 rounded-lg border border-kumo-hairline bg-kumo-recessed/60 px-3.5 py-2.5"
                    >
                      <span
                        aria-hidden="true"
                        className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500/80 dark:bg-blue-400/80"
                      />
                      <div className="min-w-0 flex-1">
                        <MarkdownView
                          content={item}
                          compact
                          onOpenDocTab={onOpenDocTab}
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
    </Surface>
  );
}
