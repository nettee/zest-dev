import { Surface } from '@cloudflare/kumo/components/surface';
import {
  CheckSquareOffsetIcon,
  FolderOpenIcon,
  GaugeIcon,
  ListChecksIcon
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { WorkspaceSummary } from '../../types/dashboard';
import { ProgressBar } from '../ProgressBar';

function MetricCard({
  label,
  value,
  icon,
  footer
}: {
  label: string;
  value: string;
  icon: ReactNode;
  footer: ReactNode;
}) {
  return (
    <Surface className="flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-kumo-line bg-kumo-base p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-kumo-subtle">{label}</span>
        <span className="inline-grid h-6 w-6 shrink-0 place-items-center rounded-md bg-kumo-tint text-kumo-subtle">
          {icon}
        </span>
      </div>
      <div className="text-2xl font-bold leading-none tracking-tight text-kumo-strong tabular-nums sm:text-[28px]">
        {value}
      </div>
      <div className="min-w-0 text-xs text-kumo-subtle">{footer}</div>
    </Surface>
  );
}

export function SummaryMetrics({
  summary,
  projectsWithTasks
}: {
  summary: WorkspaceSummary;
  projectsWithTasks: number;
}) {
  const archivedProjectCount = summary.archivedProjectCount ?? 0;
  const avg = summary.averageProgress;
  const msPct =
    summary.milestonesTotal > 0
      ? Math.round((summary.milestonesDone / summary.milestonesTotal) * 100)
      : 0;

  return (
    <section
      aria-label="Workspace summary"
      className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4"
    >
      <MetricCard
        label="Projects"
        value={String(summary.projectCount)}
        icon={<FolderOpenIcon size={14} weight="duotone" aria-hidden="true" />}
        footer={
          <span className="block truncate">
            {archivedProjectCount > 0
              ? `${projectsWithTasks} with tasks · ${archivedProjectCount} archived`
              : `${projectsWithTasks} with tasks`}
          </span>
        }
      />

      <MetricCard
        label="Active Tasks"
        value={String(summary.activeTaskCount)}
        icon={<ListChecksIcon size={14} weight="duotone" aria-hidden="true" />}
        footer={
          <span className="block truncate">
            {summary.completedTaskCount} done · {summary.inProgressTaskCount} active
            {summary.archivedTaskCount > 0 ? ` · ${summary.archivedTaskCount} archived` : ''}
          </span>
        }
      />

      <MetricCard
        label="Average Progress"
        value={avg !== null ? `${avg}%` : '—'}
        icon={<GaugeIcon size={14} weight="duotone" aria-hidden="true" />}
        footer={
          <div className="flex items-center gap-2 pt-0.5">
            <ProgressBar value={avg} size="xs" />
          </div>
        }
      />

      <MetricCard
        label="Milestones Done"
        value={`${summary.milestonesDone} / ${summary.milestonesTotal}`}
        icon={<CheckSquareOffsetIcon size={14} weight="duotone" aria-hidden="true" />}
        footer={<span className="block truncate">{msPct}% across active tasks</span>}
      />
    </section>
  );
}
