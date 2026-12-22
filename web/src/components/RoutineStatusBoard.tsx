import { Badge } from '@cloudflare/kumo/components/badge';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Surface } from '@cloudflare/kumo/components/surface';
import {
  ArticleIcon,
  CaretDownIcon,
  ChartBarIcon,
  CheckCircleIcon,
  ClockCounterClockwiseIcon,
  ListBulletsIcon,
  SparkleIcon
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import {
  parseRoutineStatus,
  type RoutineSectionKind,
  type RoutineStatusSection
} from '../lib/routineStatus';
import type { DocumentTabKey } from '../types/dashboard';
import { InlineMarkdown, MarkdownView } from './MarkdownView';

function formatCountLabel(count: number, unit: RoutineStatusSection['itemUnit']): string | null {
  if (count <= 0 || !unit) return null;
  if (unit === 'rows') return `${count} ${count === 1 ? 'row' : 'rows'}`;
  if (unit === 'items') return `${count} ${count === 1 ? 'item' : 'items'}`;
  return `${count} ${count === 1 ? 'section' : 'sections'}`;
}

function SectionIcon({ kind }: { kind: RoutineSectionKind }) {
  switch (kind) {
    case 'metrics':
      return (
        <ChartBarIcon
          size={15}
          weight="duotone"
          className="shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
      );
    case 'queue':
      return (
        <ListBulletsIcon
          size={15}
          weight="duotone"
          className="shrink-0 text-blue-600 dark:text-blue-400"
          aria-hidden="true"
        />
      );
    case 'latest':
      return (
        <SparkleIcon
          size={15}
          weight="duotone"
          className="shrink-0 text-violet-600 dark:text-violet-400"
          aria-hidden="true"
        />
      );
    case 'completed':
      return (
        <CheckCircleIcon
          size={15}
          weight="fill"
          className="shrink-0 text-emerald-500 dark:text-emerald-400"
          aria-hidden="true"
        />
      );
    case 'history':
      return (
        <ClockCounterClockwiseIcon
          size={15}
          weight="duotone"
          className="shrink-0 text-kumo-subtle"
          aria-hidden="true"
        />
      );
    default:
      return (
        <ArticleIcon
          size={15}
          weight="duotone"
          className="shrink-0 text-kumo-subtle"
          aria-hidden="true"
        />
      );
  }
}

function RoutineSectionCard({
  section,
  onOpenDocTab,
  onOpenArtifact
}: {
  section: RoutineStatusSection;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  const [open, setOpen] = useState(!section.defaultCollapsed);
  const isArchivedSection = section.defaultCollapsed;
  const countLabel = formatCountLabel(section.itemCount, section.itemUnit);

  return (
    <Surface
      data-widget="routine-status-section"
      data-section-kind={section.kind}
      className={`overflow-hidden rounded-xl border bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
        isArchivedSection && !open
          ? 'border-kumo-line/85'
          : 'border-kumo-line'
      }`}
    >
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger
          className={`flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5 ${
            isArchivedSection && !open
              ? 'bg-kumo-recessed/45 hover:bg-kumo-recessed/80'
              : 'bg-kumo-base hover:bg-kumo-recessed/65'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <SectionIcon kind={section.kind} />
            <span
              className={`min-w-0 break-words text-[13px] ${
                isArchivedSection
                  ? 'font-medium text-kumo-subtle'
                  : 'font-semibold text-kumo-strong'
              }`}
            >
              <InlineMarkdown
                text={section.title}
                className="zest-inline-md"
                onOpenDocTab={onOpenDocTab}
                onOpenArtifact={onOpenArtifact}
              />
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {countLabel && (
              <Badge
                variant="secondary"
                className="px-1.5 py-0 font-mono text-[11px] normal-case tabular-nums"
              >
                {countLabel}
              </Badge>
            )}
            <CaretDownIcon
              size={13}
              weight="bold"
              className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
                open ? '' : '-rotate-90'
              }`}
              aria-hidden="true"
            />
          </span>
        </Collapsible.Trigger>

        <Collapsible.Panel className="border-t border-kumo-hairline px-4 pt-3.5 pb-4 sm:px-5">
          {section.content ? (
            <MarkdownView
              content={section.content}
              onOpenDocTab={onOpenDocTab}
              onOpenArtifact={onOpenArtifact}
            />
          ) : (
            <p className="m-0 text-xs text-kumo-subtle">No content.</p>
          )}
        </Collapsible.Panel>
      </Collapsible.Root>
    </Surface>
  );
}

export function RoutineStatusBoard({
  statusMarkdown,
  onOpenDocTab,
  onOpenArtifact
}: {
  statusMarkdown: string | null | undefined;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
}) {
  const parsed = useMemo(() => parseRoutineStatus(statusMarkdown), [statusMarkdown]);

  if (!parsed.prelude && parsed.sections.length === 0) {
    return (
      <Surface
        data-widget="routine-status"
        className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      >
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
          <ArticleIcon
            size={15}
            weight="duotone"
            className="shrink-0 text-kumo-subtle"
            aria-hidden="true"
          />
          <span className="text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
            Status
          </span>
          <span className="text-xs text-kumo-inactive" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-kumo-subtle">No status details recorded</span>
        </div>
      </Surface>
    );
  }

  if (parsed.sections.length === 0 && parsed.prelude) {
    return (
      <div data-widget="routine-status" className="flex flex-col gap-3.5">
        <RoutineSectionCard
          section={{
            id: 'status-only',
            title: 'Status',
            kind: 'general',
            defaultCollapsed: false,
            content: parsed.prelude,
            itemCount: 0,
            itemUnit: null
          }}
          onOpenDocTab={onOpenDocTab}
          onOpenArtifact={onOpenArtifact}
        />
      </div>
    );
  }

  return (
    <div data-widget="routine-status" className="flex flex-col gap-3.5">
      {parsed.prelude && (
        <Surface
          data-widget="routine-status-prelude"
          className="rounded-xl border border-kumo-hairline bg-kumo-recessed/40 px-4 py-2.5 sm:px-5"
        >
          <MarkdownView
            content={parsed.prelude}
            compact
            onOpenDocTab={onOpenDocTab}
            onOpenArtifact={onOpenArtifact}
          />
        </Surface>
      )}
      {parsed.sections.map(section => (
        <RoutineSectionCard
          key={section.id}
          section={section}
          onOpenDocTab={onOpenDocTab}
          onOpenArtifact={onOpenArtifact}
        />
      ))}
    </div>
  );
}
