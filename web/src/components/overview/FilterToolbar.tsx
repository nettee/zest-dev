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
  XIcon
} from '@phosphor-icons/react';
import { useMemo, type RefObject } from 'react';
import { ALL_PROJECTS_VALUE } from '../../lib/filters';
import { projectKey } from '../../lib/routes';
import type {
  ArchiveScopeFilter,
  OverviewViewMode,
  ProjectItem,
  TaskSortOption,
  TaskStatusFilter
} from '../../types/dashboard';

const VIEW_MODE_TABS = [
  {
    value: 'projects',
    label: (
      <span className="inline-flex items-center gap-1.5">
        <FoldersIcon size={14} aria-hidden="true" />
        <span>By Project</span>
      </span>
    )
  },
  {
    value: 'timeline',
    label: (
      <span className="inline-flex items-center gap-1.5">
        <ClockCounterClockwiseIcon size={14} aria-hidden="true" />
        <span>By Time</span>
      </span>
    )
  }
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
  { value: 'warning', label: 'Needs Alignment' }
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
  archiveScope,
  statusFilter,
  sortOption,
  onViewModeChange,
  onSearchChange,
  onProjectChange,
  onArchiveChange,
  onStatusChange,
  onSortChange,
  onReset
}: {
  searchInputRef: RefObject<HTMLInputElement | null>;
  projects: ProjectItem[];
  viewMode: OverviewViewMode;
  search: string;
  selectedProject: string;
  archiveScope: ArchiveScopeFilter;
  statusFilter: TaskStatusFilter;
  sortOption: TaskSortOption;
  onViewModeChange: (mode: OverviewViewMode) => void;
  onSearchChange: (value: string) => void;
  onProjectChange: (value: string) => void;
  onArchiveChange: (value: ArchiveScopeFilter) => void;
  onStatusChange: (value: TaskStatusFilter) => void;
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
    archiveScope !== 'all' ||
    statusFilter !== 'all' ||
    sortOption !== 'default';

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
              placeholder="Search projects, tasks, milestones, repos…"
              aria-label="Search projects, tasks, milestones, repos"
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

        <div className="no-scrollbar -mx-0.5 shrink-0 overflow-x-auto px-0.5">
          <Tabs
            variant="segmented"
            size="sm"
            aria-label="View mode"
            tabs={VIEW_MODE_TABS}
            value={viewMode}
            onValueChange={val => onViewModeChange(val as OverviewViewMode)}
            className="w-max"
          />
        </div>
      </div>

      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="no-scrollbar -mx-0.5 overflow-x-auto px-0.5">
            <Tabs
              variant="segmented"
              size="sm"
              aria-label="Archive scope"
              tabs={ARCHIVE_TABS}
              value={archiveScope}
              onValueChange={val => onArchiveChange(val as ArchiveScopeFilter)}
              className="w-max"
            />
          </div>
          <span className="hidden h-4 w-px shrink-0 bg-kumo-line sm:block" aria-hidden="true" />
          <div className="no-scrollbar -mx-0.5 overflow-x-auto px-0.5">
            <Tabs
              variant="segmented"
              size="sm"
              aria-label="Task status"
              tabs={STATUS_TABS}
              value={statusFilter}
              onValueChange={val => onStatusChange(val as TaskStatusFilter)}
              className="w-max"
            />
          </div>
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
            className="min-w-0 sm:w-44"
          >
            <Select.Option value={ALL_PROJECTS_VALUE}>All Projects</Select.Option>
            {activeProjects.length > 0 && (
              <Select.Group>
                <Select.GroupLabel>Active</Select.GroupLabel>
                {activeProjects.map(project => (
                  <Select.Option key={projectKey(project)} value={projectKey(project)}>
                    <span className="truncate">
                      {project.name} ({project.tasks.length})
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
                        {project.name} ({project.tasks.length})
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
            className="min-w-0 sm:w-40"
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
