import { Button } from '@cloudflare/kumo/components/button';
import { InputGroup } from '@cloudflare/kumo/components/input-group';
import { Select } from '@cloudflare/kumo/components/select';
import { Surface } from '@cloudflare/kumo/components/surface';
import { Tabs } from '@cloudflare/kumo/components/tabs';
import {
  ArrowCounterClockwiseIcon,
  ClockCounterClockwiseIcon,
  FoldersIcon,
  MagnifyingGlassIcon,
  UserCheckIcon,
  XIcon
} from '@phosphor-icons/react';
import { useMemo, type RefObject } from 'react';
import { ALL_PROJECTS_VALUE, type HitlFilterSummary } from '../../lib/filters';
import { projectKey } from '../../lib/routes';
import type {
  ArchiveScopeFilter,
  OverviewViewMode,
  ProjectItem,
  TaskSortOption,
  TaskStatusFilter,
  WorkItemKindFilter
} from '../../types/dashboard';

const VIEW_MODE_TABS = [
  {
    value: 'projects',
    label: (
      <span className="inline-flex items-center gap-1.5 text-[13px]">
        <FoldersIcon size={14} aria-hidden="true" />
        <span>By Project</span>
      </span>
    )
  },
  {
    value: 'timeline',
    label: (
      <span className="inline-flex items-center gap-1.5 text-[13px]">
        <ClockCounterClockwiseIcon size={14} aria-hidden="true" />
        <span>By Time</span>
      </span>
    )
  }
];

const KIND_TABS = [
  { value: 'all', label: 'All' },
  { value: 'task', label: 'Task' },
  { value: 'routine', label: 'Routine' }
];

const ARCHIVE_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' }
];

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'in-progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'not-started', label: 'Not Started' },
  { value: 'warning', label: 'Warnings' }
];

const SORT_ITEMS: Array<{ value: TaskSortOption; label: string }> = [
  { value: 'default', label: 'Sort: Default' },
  { value: 'progress-desc', label: 'Progress ↓' },
  { value: 'progress-asc', label: 'Progress ↑' },
  { value: 'updated-desc', label: 'Recently Updated' },
  { value: 'name-asc', label: 'Name (A–Z)' }
];

export function FilterToolbar({
  searchInputRef,
  projects,
  viewMode,
  search,
  selectedProject,
  itemKindFilter,
  archiveScope,
  statusFilter,
  hitlOnly,
  hitlSummary,
  sortOption,
  onViewModeChange,
  onSearchChange,
  onProjectChange,
  onItemKindChange,
  onArchiveChange,
  onStatusChange,
  onHitlOnlyChange,
  onSortChange,
  onReset
}: {
  searchInputRef: RefObject<HTMLInputElement | null>;
  projects: ProjectItem[];
  viewMode: OverviewViewMode;
  search: string;
  selectedProject: string;
  itemKindFilter: WorkItemKindFilter;
  archiveScope: ArchiveScopeFilter;
  statusFilter: TaskStatusFilter;
  hitlOnly: boolean;
  hitlSummary: HitlFilterSummary;
  sortOption: TaskSortOption;
  onViewModeChange: (mode: OverviewViewMode) => void;
  onSearchChange: (value: string) => void;
  onProjectChange: (value: string) => void;
  onItemKindChange: (value: WorkItemKindFilter) => void;
  onArchiveChange: (value: ArchiveScopeFilter) => void;
  onStatusChange: (value: TaskStatusFilter) => void;
  onHitlOnlyChange: (value: boolean) => void;
  onSortChange: (value: TaskSortOption) => void;
  onReset: () => void;
}) {
  const activeProjects = useMemo(
    () => projects.filter(p => !p.archived),
    [projects]
  );
  const archivedProjects = useMemo(
    () => projects.filter(p => p.archived),
    [projects]
  );

  const projectLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    map.set(ALL_PROJECTS_VALUE, 'All Projects');
    for (const p of projects) {
      map.set(projectKey(p), p.archived ? `${p.name} (Archived)` : p.name);
    }
    return map;
  }, [projects]);

  const sortLabelByValue = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of SORT_ITEMS) {
      map.set(item.value, item.label);
    }
    return map;
  }, []);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    selectedProject !== ALL_PROJECTS_VALUE ||
    itemKindFilter !== 'all' ||
    archiveScope !== 'all' ||
    statusFilter !== 'all' ||
    hitlOnly ||
    sortOption !== 'default';

  const hitlTone =
    hitlSummary.decisionCount > 0
      ? 'warning'
      : hitlSummary.actionCount > 0
        ? 'info'
        : 'clear';

  const routineCount = hitlSummary.routineCount ?? 0;
  const onlyRoutines = routineCount > 0 && routineCount === hitlSummary.taskCount;
  const mixedHitl = routineCount > 0 && routineCount < hitlSummary.taskCount;
  const hitlUnit = onlyRoutines
    ? hitlSummary.taskCount === 1
      ? 'routine'
      : 'routines'
    : mixedHitl
      ? hitlSummary.taskCount === 1
        ? 'item'
        : 'items'
      : hitlSummary.taskCount === 1
        ? 'task'
        : 'tasks';

  const emptyHitlUnit =
    itemKindFilter === 'routine'
      ? 'routines'
      : itemKindFilter === 'task'
        ? 'tasks'
        : 'items';

  const hitlTitle =
    hitlSummary.taskCount === 0
      ? `No ${emptyHitlUnit} with pending Human in the Loop in current scope`
      : `${hitlSummary.taskCount} ${hitlUnit} with ${hitlSummary.decisionCount} pending ${hitlSummary.decisionCount === 1 ? 'decision' : 'decisions'} and ${hitlSummary.actionCount} pending ${hitlSummary.actionCount === 1 ? 'action' : 'actions'}`;

  const hitlCountLabel =
    hitlSummary.taskCount === 0
      ? '0'
      : `${hitlSummary.taskCount} ${hitlUnit}`;

  const hitlButtonClass = hitlOnly
    ? hitlTone === 'warning'
      ? 'border-amber-600 bg-amber-600 text-white hover:bg-amber-700 dark:border-amber-500 dark:bg-amber-500 dark:text-amber-950 dark:hover:bg-amber-400'
      : hitlTone === 'info'
        ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700 dark:border-blue-500 dark:bg-blue-500 dark:text-blue-950 dark:hover:bg-blue-400'
        : 'border-kumo-strong bg-kumo-strong text-kumo-base'
    : hitlTone === 'warning'
      ? 'border-amber-300/90 bg-amber-50 text-amber-900 hover:bg-amber-100/90 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25'
      : hitlTone === 'info'
        ? 'border-blue-300/90 bg-blue-50 text-blue-900 hover:bg-blue-100/90 dark:border-blue-500/40 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25'
        : 'border-kumo-line bg-kumo-recessed/70 text-kumo-subtle hover:bg-kumo-recessed hover:text-kumo-strong';

  const hitlPillClass = hitlOnly
    ? 'bg-white/20 text-current dark:bg-black/15'
    : hitlTone === 'warning'
      ? 'bg-amber-500/15 text-amber-900 dark:bg-amber-400/20 dark:text-amber-100'
      : hitlTone === 'info'
        ? 'bg-blue-500/15 text-blue-900 dark:bg-blue-400/20 dark:text-blue-100'
        : 'bg-kumo-base/90 text-kumo-subtle';

  return (
    <Surface className="mb-5 flex flex-col gap-3 rounded-xl border border-kumo-line bg-kumo-base p-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <InputGroup size="base" className="min-w-0 flex-1 bg-kumo-recessed/60">
            <InputGroup.Addon>
              <MagnifyingGlassIcon size={15} className="text-kumo-subtle" aria-hidden="true" />
            </InputGroup.Addon>
            <InputGroup.Input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={event => onSearchChange(event.target.value)}
              placeholder="Search projects, tasks, routines, milestones, repos…"
              aria-label="Search projects, tasks, routines, milestones, repos"
              autoComplete="off"
            />
            <InputGroup.Addon align="end">
              {search ? (
                <InputGroup.Button
                  type="button"
                  variant="ghost"
                  shape="square"
                  size="xs"
                  aria-label="Clear search"
                  onClick={() => {
                    onSearchChange('');
                    searchInputRef.current?.focus();
                  }}
                  icon={<XIcon size={13} />}
                />
              ) : (
                <kbd className="hidden rounded border border-kumo-line bg-kumo-base px-1.5 py-0.5 text-[11px] font-medium text-kumo-subtle sm:inline-block">
                  /
                </kbd>
              )}
            </InputGroup.Addon>
          </InputGroup>

          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onReset}
              className="shrink-0 text-kumo-subtle hover:text-kumo-strong"
              icon={<ArrowCounterClockwiseIcon size={13} />}
            >
              <span className="hidden sm:inline">Reset</span>
            </Button>
          )}
        </div>

        <Tabs
          variant="segmented"
          size="base"
          aria-label="View mode"
          tabs={VIEW_MODE_TABS}
          value={viewMode}
          onValueChange={val => onViewModeChange(val as OverviewViewMode)}
          className="w-fit max-w-full shrink-0"
        />
      </div>

      <div className="flex flex-col gap-2.5 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Tabs
            variant="segmented"
            size="sm"
            aria-label="Item type"
            tabs={KIND_TABS}
            value={itemKindFilter}
            onValueChange={val => onItemKindChange(val as WorkItemKindFilter)}
            className="w-fit max-w-full"
          />
          <span className="hidden h-4 w-px shrink-0 bg-kumo-line sm:block" aria-hidden="true" />
          <Tabs
            variant="segmented"
            size="sm"
            aria-label="Archive scope"
            tabs={ARCHIVE_TABS}
            value={archiveScope}
            onValueChange={val => onArchiveChange(val as ArchiveScopeFilter)}
            className="w-fit max-w-full"
          />
          <span className="hidden h-4 w-px shrink-0 bg-kumo-line sm:block" aria-hidden="true" />
          <Tabs
            variant="segmented"
            size="sm"
            aria-label="Task status"
            tabs={STATUS_TABS}
            value={statusFilter}
            onValueChange={val => onStatusChange(val as TaskStatusFilter)}
            className="w-fit max-w-full"
          />
          <span className="hidden h-4 w-px shrink-0 bg-kumo-line sm:block" aria-hidden="true" />
          <button
            type="button"
            aria-pressed={hitlOnly}
            data-filter="hitl"
            data-tone={hitlTone}
            title={hitlTitle}
            onClick={() => onHitlOnlyChange(!hitlOnly)}
            className={`inline-flex h-6 w-fit shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand ${hitlButtonClass}`}
          >
            <UserCheckIcon size={13} weight="bold" aria-hidden="true" className="shrink-0" />
            <span>HITL</span>
            <span
              className={`rounded-full px-1.5 py-0 text-[10.5px] font-semibold leading-tight tabular-nums ${hitlPillClass}`}
            >
              {hitlCountLabel}
            </span>
          </button>
        </div>

        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
          <Select
            aria-label="Filter by project"
            size="sm"
            value={selectedProject}
            onValueChange={value => onProjectChange(value ?? ALL_PROJECTS_VALUE)}
            renderValue={val => (
              <span className="truncate">
                {projectLabelByKey.get(String(val)) ?? 'All Projects'}
              </span>
            )}
            className="w-full min-w-0 sm:w-44"
          >
            <Select.Option value={ALL_PROJECTS_VALUE}>All Projects</Select.Option>
            {activeProjects.length > 0 && (
              <Select.Group>
                <Select.GroupLabel>Active</Select.GroupLabel>
                {activeProjects.map(project => (
                  <Select.Option key={projectKey(project)} value={projectKey(project)}>
                    <span className="truncate">
                      {project.name} ({project.tasks.length + (project.routines?.length ?? 0)})
                    </span>
                  </Select.Option>
                ))}
              </Select.Group>
            )}
            {archivedProjects.length > 0 && (
              <>
                <Select.Separator />
                <Select.Group>
                  <Select.GroupLabel>Archived Projects</Select.GroupLabel>
                  {archivedProjects.map(project => (
                    <Select.Option key={projectKey(project)} value={projectKey(project)}>
                      <span className="truncate">
                        {project.name} ({project.tasks.length + (project.routines?.length ?? 0)})
                      </span>
                    </Select.Option>
                  ))}
                </Select.Group>
              </>
            )}
          </Select>

          <Select
            aria-label="Sort tasks"
            size="sm"
            value={sortOption}
            onValueChange={value => onSortChange((value ?? 'default') as TaskSortOption)}
            renderValue={val => (
              <span className="truncate">
                {sortLabelByValue.get(String(val)) ?? 'Sort: Default'}
              </span>
            )}
            className="w-full min-w-0 sm:w-40"
          >
            {SORT_ITEMS.map(item => (
              <Select.Option key={item.value} value={item.value}>
                {item.label}
              </Select.Option>
            ))}
          </Select>
        </div>
      </div>
    </Surface>
  );
}
