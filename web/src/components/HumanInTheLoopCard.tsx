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

export type HitlCategoryFilter = 'all' | 'decisions' | 'actions';

export function HitlFilterBar({
  value,
  decisionsCount,
  actionsCount,
  tone,
  size = 'sm',
  className,
  onChange
}: {
  value: HitlCategoryFilter;
  decisionsCount: number;
  actionsCount: number;
  tone: 'warning' | 'info';
  size?: 'sm' | 'xs';
  className?: string;
  onChange: (next: HitlCategoryFilter) => void;
}) {
  const iconSize = size === 'xs' ? 11 : 12;
  const buttonSizeClass =
    size === 'xs' ? 'gap-1 px-1.5 py-0.5 text-[11px]' : 'gap-1.5 px-2 py-0.5 text-[11.5px]';
  const pillBaseClass =
    'rounded-full px-1.5 py-0 text-[10.5px] font-semibold leading-tight tabular-nums';
  const buttonBaseClass =
    `inline-flex cursor-pointer items-center rounded-md font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand ${buttonSizeClass}`;
  const trackToneClass =
    tone === 'warning'
      ? 'border-amber-300/75 bg-white/65 dark:border-amber-500/30 dark:bg-black/25'
      : 'border-blue-300/75 bg-white/65 dark:border-blue-500/30 dark:bg-black/25';

  const total = decisionsCount + actionsCount;

  return (
    <div
      role="group"
      aria-label="Filter Human in the Loop items"
      data-widget="hitl-filter"
      className={`inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border p-0.5 ${trackToneClass}${className ? ` ${className}` : ''}`}
    >
      <button
        type="button"
        aria-pressed={value === 'all'}
        data-hitl-filter="all"
        onClick={() => onChange('all')}
        className={`${buttonBaseClass} ${
          value === 'all'
            ? 'bg-kumo-base text-kumo-strong shadow-[0_1px_2px_rgba(0,0,0,0.08)] ring-1 ring-black/6 dark:bg-kumo-base dark:text-kumo-strong dark:ring-white/10'
            : 'text-kumo-subtle hover:bg-white/65 hover:text-kumo-strong dark:hover:bg-white/10'
        }`}
      >
        <span>All</span>
        <span
          className={`${pillBaseClass} ${
            value === 'all'
              ? 'bg-kumo-recessed text-kumo-strong'
              : 'bg-black/6 text-kumo-subtle dark:bg-white/10'
          }`}
        >
          {total}
        </span>
      </button>

      <button
        type="button"
        aria-pressed={value === 'decisions'}
        data-hitl-filter="decisions"
        onClick={() => onChange('decisions')}
        className={`${buttonBaseClass} ${
          value === 'decisions'
            ? 'bg-amber-600 text-white shadow-[0_1px_2px_rgba(217,119,6,0.28)] dark:bg-amber-500 dark:text-amber-950'
            : 'text-amber-900 hover:bg-amber-500/12 dark:text-amber-200 dark:hover:bg-amber-400/15'
        }`}
      >
        <ScalesIcon size={iconSize} weight="bold" aria-hidden="true" className="shrink-0" />
        <span>Needs Decision</span>
        <span
          className={`${pillBaseClass} ${
            value === 'decisions'
              ? 'bg-white/20 text-current dark:bg-black/15'
              : 'bg-amber-500/15 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200'
          }`}
        >
          {decisionsCount}
        </span>
      </button>

      <button
        type="button"
        aria-pressed={value === 'actions'}
        data-hitl-filter="actions"
        onClick={() => onChange('actions')}
        className={`${buttonBaseClass} ${
          value === 'actions'
            ? 'bg-blue-600 text-white shadow-[0_1px_2px_rgba(37,99,235,0.28)] dark:bg-blue-500 dark:text-blue-950'
            : 'text-blue-900 hover:bg-blue-500/12 dark:text-blue-200 dark:hover:bg-blue-400/15'
        }`}
      >
        <ClipboardTextIcon size={iconSize} weight="bold" aria-hidden="true" className="shrink-0" />
        <span>Needs Action</span>
        <span
          className={`${pillBaseClass} ${
            value === 'actions'
              ? 'bg-white/20 text-current dark:bg-black/15'
              : 'bg-blue-500/15 text-blue-900 dark:bg-blue-400/20 dark:text-blue-200'
          }`}
        >
          {actionsCount}
        </span>
      </button>
    </div>
  );
}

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
  const [filter, setFilter] = useState<HitlCategoryFilter>('all');
  const decisions = humanInTheLoop?.decisions ?? [];
  const actions = humanInTheLoop?.actions ?? [];
  const hasDecisions = decisions.length > 0;
  const hasActions = actions.length > 0;
  const hasPending = hasDecisions || hasActions;
  const hasBoth = hasDecisions && hasActions;
  const effectiveFilter: HitlCategoryFilter = hasBoth ? filter : 'all';
  const showDecisions = hasDecisions && effectiveFilter !== 'actions';
  const showActions = hasActions && effectiveFilter !== 'decisions';
  const hasDetailedItems = [...decisions, ...actions].some(item => item.includes('\n'));
  const useTwoColumns =
    layout === 'adaptive' &&
    showDecisions &&
    showActions &&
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

  const displayTone: 'warning' | 'info' =
    effectiveFilter === 'actions'
      ? 'info'
      : effectiveFilter === 'decisions'
        ? 'warning'
        : hasDecisions
          ? 'warning'
          : 'info';
  const useWarningTone = displayTone === 'warning';

  const headerTitle = (
    <>
      <span
        className={`inline-grid h-5.5 w-5.5 shrink-0 place-items-center rounded-md ${
          useWarningTone
            ? 'bg-amber-500/20 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300'
            : 'bg-blue-500/20 text-blue-700 dark:bg-blue-400/20 dark:text-blue-300'
        }`}
      >
        <UserCheckIcon size={14} weight="bold" aria-hidden="true" />
      </span>
      <span
        className={`text-xs font-bold uppercase tracking-wider ${
          useWarningTone
            ? 'text-amber-950 dark:text-amber-100'
            : 'text-blue-950 dark:text-blue-100'
        }`}
      >
        Human in the Loop
      </span>
    </>
  );

  return (
    <div
      data-widget="human-in-the-loop"
      data-tone={displayTone}
      className={`overflow-hidden rounded-xl border ${
        useWarningTone
          ? 'border-amber-300 bg-amber-50/60 shadow-[0_2px_8px_rgba(245,158,11,0.10)] dark:border-amber-500/45 dark:bg-amber-950/25 dark:shadow-none'
          : 'border-blue-300 bg-blue-50/60 shadow-[0_2px_8px_rgba(59,130,246,0.10)] dark:border-blue-500/45 dark:bg-blue-950/25 dark:shadow-none'
      }`}
    >
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        {hasBoth ? (
          <div
            className={`flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 transition-colors sm:px-5 ${
              useWarningTone
                ? 'bg-amber-100/75 dark:bg-amber-500/18'
                : 'bg-blue-100/75 dark:bg-blue-500/18'
            }`}
          >
            <Collapsible.Trigger className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md py-0.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand">
              {headerTitle}
            </Collapsible.Trigger>

            <div className="order-3 w-full sm:order-2 sm:w-auto">
              <HitlFilterBar
                value={effectiveFilter}
                decisionsCount={decisions.length}
                actionsCount={actions.length}
                tone={displayTone}
                onChange={next => {
                  setFilter(next);
                  setOpen(true);
                }}
              />
            </div>

            <button
              type="button"
              aria-expanded={open}
              aria-label={open ? 'Collapse section' : 'Expand section'}
              title={open ? 'Collapse' : 'Expand'}
              onClick={() => setOpen(prev => !prev)}
              className={`order-2 inline-grid h-6 w-6 shrink-0 cursor-pointer place-items-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand sm:order-3 ${
                useWarningTone
                  ? 'text-amber-700/80 hover:bg-amber-200/60 dark:text-amber-300/80 dark:hover:bg-amber-500/25'
                  : 'text-blue-700/80 hover:bg-blue-200/60 dark:text-blue-300/80 dark:hover:bg-blue-500/25'
              }`}
            >
              <CaretDownIcon
                size={13}
                weight="bold"
                className={`shrink-0 transition-transform duration-150 ${open ? '' : '-rotate-90'}`}
                aria-hidden="true"
              />
            </button>
          </div>
        ) : (
          <Collapsible.Trigger
            className={`flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5 ${
              useWarningTone
                ? 'bg-amber-100/75 hover:bg-amber-100 dark:bg-amber-500/18 dark:hover:bg-amber-500/25'
                : 'bg-blue-100/75 hover:bg-blue-100 dark:bg-blue-500/18 dark:hover:bg-blue-500/25'
            }`}
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {headerTitle}
              <div className="flex flex-wrap items-center gap-1.5">
                {hasDecisions && (
                  <Badge variant="warning" className="px-2 py-0 text-[11px] tabular-nums">
                    {decisions.length} {decisions.length === 1 ? 'Decision' : 'Decisions'}
                  </Badge>
                )}
                {hasActions && (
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
                useWarningTone
                  ? 'text-amber-700/80 dark:text-amber-300/80'
                  : 'text-blue-700/80 dark:text-blue-300/80'
              } ${open ? '' : '-rotate-90'}`}
              aria-hidden="true"
            />
          </Collapsible.Trigger>
        )}

        <Collapsible.Panel
          className={`border-t p-4 sm:p-5 ${
            useWarningTone
              ? 'border-amber-200/90 dark:border-amber-500/25'
              : 'border-blue-200/90 dark:border-blue-500/25'
          }`}
        >
          <div className={useTwoColumns ? 'grid grid-cols-1 gap-4 md:grid-cols-2' : 'flex flex-col gap-4'}>
            {showDecisions && (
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

            {showActions && (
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
