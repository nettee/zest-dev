import { Badge } from '@cloudflare/kumo/components/badge';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Surface } from '@cloudflare/kumo/components/surface';
import {
  CaretDownIcon,
  CheckCircleIcon,
  CheckIcon,
  ListChecksIcon,
  MinusIcon
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import {
  extractChecklist,
  type ChecklistDetailLine,
  type ChecklistEntry,
  type ChecklistGroup
} from '../lib/checklist';
import type { DocumentTabKey } from '../types/dashboard';
import { InlineMarkdown } from './MarkdownView';

function computeGroupCounts(groups: ChecklistGroup[]): { done: number; total: number }[] {
  return groups.map((group, index) => {
    if (group.level === 3 && group.items.length === 0) {
      let childDone = 0;
      let childTotal = 0;
      for (let j = index + 1; j < groups.length; j += 1) {
        const next = groups[j];
        if (next.level !== 4) break;
        childDone += next.done;
        childTotal += next.total;
      }
      if (childTotal > 0) {
        return { done: childDone, total: childTotal };
      }
    }
    return { done: group.done, total: group.total };
  });
}

function CheckboxGlyph({ checked, size = 'md' }: { checked?: boolean; size?: 'sm' | 'md' }) {
  const boxClass = size === 'sm' ? 'mt-[3px] h-3.5 w-3.5 rounded-[3px]' : 'mt-[3px] h-[15px] w-[15px] rounded-[4px]';
  const iconSize = size === 'sm' ? 9 : 10;

  if (checked === undefined) {
    return (
      <span
        aria-hidden="true"
        className={`inline-grid shrink-0 place-items-center border border-kumo-line bg-kumo-recessed text-kumo-subtle ${boxClass}`}
      >
        <MinusIcon size={iconSize} weight="bold" />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center border ${boxClass} ${
        checked
          ? 'border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-neutral-950'
          : 'border-kumo-interact bg-kumo-base'
      }`}
    >
      {checked && <CheckIcon size={iconSize} weight="bold" />}
    </span>
  );
}

function DetailRow({
  detail,
  onOpenDocTab,
  onOpenArtifact
}: {
  detail: ChecklistDetailLine;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  return (
    <li className="flex min-w-0 items-start gap-2">
      {detail.checked !== undefined ? (
        <CheckboxGlyph checked={detail.checked} size="sm" />
      ) : detail.orderedMarker ? (
        <span className="mt-px shrink-0 font-mono text-[11.5px] font-medium text-kumo-subtle tabular-nums">
          {detail.orderedMarker}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="mt-[8px] h-1 w-1 shrink-0 rounded-full bg-kumo-inactive"
        />
      )}
      <div className="min-w-0 flex-1 break-words text-[12.5px] leading-relaxed text-kumo-subtle">
        <InlineMarkdown
          text={detail.text}
          className="zest-inline-md"
          onOpenDocTab={onOpenDocTab}
          onOpenArtifact={onOpenArtifact}
        />
      </div>
    </li>
  );
}

function ChecklistRow({
  item,
  disableSpecialItems = false,
  onOpenDocTab,
  onOpenArtifact
}: {
  item: ChecklistEntry;
  disableSpecialItems?: boolean;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  const isDone = item.checked === true;
  const isNote = item.checked === undefined;

  let containerClass = 'px-1 py-0.5';
  if (!disableSpecialItems && item.kind === 'milestone') {
    containerClass = isDone
      ? 'rounded-lg border border-emerald-500/25 bg-kumo-success-tint/35 px-2.5 py-1.5'
      : 'rounded-lg border border-kumo-line bg-kumo-recessed/55 px-2.5 py-1.5';
  } else if (!disableSpecialItems && item.kind === 'gate') {
    containerClass = isDone
      ? 'rounded-lg border border-kumo-hairline bg-kumo-recessed/55 px-2.5 py-1.5'
      : 'rounded-lg border border-amber-500/25 bg-kumo-warning-tint/40 px-2.5 py-1.5';
  }

  let textClass = 'text-kumo-default';
  if (isDone || isNote) {
    textClass = 'text-kumo-subtle';
  } else if (!disableSpecialItems && item.kind === 'milestone') {
    textClass = 'font-medium text-kumo-strong';
  }

  return (
    <li className={`flex min-w-0 items-start gap-2.5 ${containerClass}`}>
      <CheckboxGlyph checked={item.checked} />
      <div className="min-w-0 flex-1">
        <div className={`break-words text-[13px] leading-relaxed ${textClass}`}>
          <InlineMarkdown
            text={item.text}
            className="zest-inline-md"
            onOpenDocTab={onOpenDocTab}
            onOpenArtifact={onOpenArtifact}
          />
        </div>
        {item.details.length > 0 && (
          <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 border-l-2 border-kumo-hairline pl-3">
            {item.details.map((detail, detailIndex) => (
              <DetailRow
                key={detailIndex}
                detail={detail}
                onOpenDocTab={onOpenDocTab}
                onOpenArtifact={onOpenArtifact}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

function GroupCountLabel({ done, total }: { done: number; total: number }) {
  if (total === 0) return null;
  const allDone = done === total;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] tabular-nums ${
        allDone ? 'font-medium text-kumo-success' : 'text-kumo-subtle'
      }`}
    >
      {allDone && (
        <CheckCircleIcon
          size={13}
          weight="fill"
          className="shrink-0 text-emerald-500 dark:text-emerald-400"
          aria-hidden="true"
        />
      )}
      {done}/{total}
    </span>
  );
}

export function ChecklistCard({
  progressMarkdown,
  collapseCompletedGroups = false,
  disableSpecialItems = false,
  onOpenDocTab,
  onOpenArtifact,
  defaultOpen = true
}: {
  progressMarkdown: string | null | undefined;
  collapseCompletedGroups?: boolean;
  disableSpecialItems?: boolean;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [expandedCompleted, setExpandedCompleted] = useState<Set<number>>(() => new Set());
  const parsed = useMemo(() => extractChecklist(progressMarkdown), [progressMarkdown]);
  const counts = useMemo(() => computeGroupCounts(parsed.groups), [parsed.groups]);
  const openCount = Math.max(0, parsed.total - parsed.done);

  const toggleCompletedGroup = (groupIndex: number) => {
    setExpandedCompleted(prev => {
      const next = new Set(prev);
      if (next.has(groupIndex)) next.delete(groupIndex);
      else next.add(groupIndex);
      return next;
    });
  };

  if (parsed.groups.length === 0) {
    return (
      <Surface
        data-widget="checklist"
        className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
          <ListChecksIcon
            size={15}
            weight="duotone"
            className="shrink-0 text-kumo-subtle"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
            Checklist
          </span>
          <span className="text-xs text-kumo-inactive" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-kumo-subtle">No checklist items</span>
        </div>
      </Surface>
    );
  }

  return (
    <Surface
      data-widget="checklist"
      className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5">
          <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
            <ListChecksIcon size={15} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>Checklist</span>
            {parsed.total > 0 && (
              <>
                {collapseCompletedGroups && (
                  <Badge
                    variant={openCount > 0 ? 'info' : 'success'}
                    className="px-1.5 py-0 font-mono text-[11px] normal-case tabular-nums"
                  >
                    {openCount} open
                  </Badge>
                )}
                <Badge
                  variant={parsed.done === parsed.total ? 'success' : 'secondary'}
                  className="px-1.5 py-0 font-mono text-[11px] normal-case tabular-nums"
                >
                  {parsed.done}/{parsed.total}
                </Badge>
              </>
            )}
          </span>
          <CaretDownIcon
            size={13}
            weight="bold"
            className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
              open ? '' : '-rotate-90'
            }`}
            aria-hidden="true"
          />
        </Collapsible.Trigger>

        <Collapsible.Panel className="border-t border-kumo-hairline px-4 pt-3.5 pb-4 sm:px-5">
          <div className="flex flex-col gap-4">
            {parsed.groups.map((group, groupIndex) => {
              const count = counts[groupIndex];
              const isLevel4 = group.level === 4;
              const isGateGroup = !disableSpecialItems && group.kind === 'gate';
              const isCollapsibleCompleted =
                collapseCompletedGroups &&
                Boolean(group.title) &&
                count.total > 0 &&
                count.done === count.total;
              const isGroupExpanded =
                !isCollapsibleCompleted || expandedCompleted.has(groupIndex);

              return (
                <section
                  key={`${groupIndex}-${group.title ?? 'untitled'}`}
                  className={
                    isLevel4
                      ? 'flex flex-col gap-2 border-l-2 border-kumo-line pl-3'
                      : 'flex flex-col gap-2'
                  }
                >
                  {group.title && (
                    isCollapsibleCompleted ? (
                      <button
                        type="button"
                        aria-expanded={isGroupExpanded}
                        onClick={() => toggleCompletedGroup(groupIndex)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border-b border-kumo-hairline/70 px-1 py-1 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand`}
                      >
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <CaretDownIcon
                            size={11}
                            weight="bold"
                            className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
                              isGroupExpanded ? '' : '-rotate-90'
                            }`}
                            aria-hidden="true"
                          />
                          <span
                            className={
                              isLevel4
                                ? 'min-w-0 break-words text-xs font-medium text-kumo-subtle'
                                : 'min-w-0 break-words text-xs font-semibold text-kumo-subtle'
                            }
                          >
                            <InlineMarkdown
                              text={group.title}
                              className="zest-inline-md"
                              onOpenDocTab={onOpenDocTab}
                              onOpenArtifact={onOpenArtifact}
                            />
                          </span>
                        </span>
                        <GroupCountLabel done={count.done} total={count.total} />
                      </button>
                    ) : (
                      <div
                        className={
                          isLevel4
                            ? 'flex items-center justify-between gap-2'
                            : `flex items-center justify-between gap-2 border-b pb-1.5 ${
                                isGateGroup
                                  ? 'rounded-md border-amber-500/25 bg-kumo-warning-tint/35 px-2.5 py-1'
                                  : 'border-kumo-hairline/70'
                              }`
                        }
                      >
                        <span
                          className={
                            isLevel4
                              ? 'min-w-0 break-words text-xs font-medium text-kumo-default'
                              : 'min-w-0 break-words text-xs font-semibold text-kumo-strong'
                          }
                        >
                          <InlineMarkdown
                            text={group.title}
                            className="zest-inline-md"
                            onOpenDocTab={onOpenDocTab}
                            onOpenArtifact={onOpenArtifact}
                          />
                        </span>
                        <GroupCountLabel done={count.done} total={count.total} />
                      </div>
                    )
                  )}

                  {isGroupExpanded && group.description.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {group.description.map((desc, descIndex) => (
                        <p
                          key={descIndex}
                          className="m-0 break-words text-xs leading-relaxed text-kumo-subtle"
                        >
                          <InlineMarkdown
                            text={desc}
                            className="zest-inline-md"
                            onOpenDocTab={onOpenDocTab}
                            onOpenArtifact={onOpenArtifact}
                          />
                        </p>
                      ))}
                    </div>
                  )}

                  {isGroupExpanded && group.items.length > 0 && (
                    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                      {group.items.map((item, itemIndex) => (
                        <ChecklistRow
                          key={itemIndex}
                          item={item}
                          disableSpecialItems={disableSpecialItems}
                          onOpenDocTab={onOpenDocTab}
                          onOpenArtifact={onOpenArtifact}
                        />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        </Collapsible.Panel>
      </Collapsible.Root>
    </Surface>
  );
}
