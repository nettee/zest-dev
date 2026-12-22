import { Badge } from '@cloudflare/kumo/components/badge';
import { Empty } from '@cloudflare/kumo/components/empty';
import { Loader } from '@cloudflare/kumo/components/loader';
import { Surface } from '@cloudflare/kumo/components/surface';
import { useKumoToastManager } from '@cloudflare/kumo/components/toast';
import { ArchiveIcon, CaretDownIcon, FolderSimpleDashedIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { useViewMode } from '../../hooks/useViewMode';
import {
  fetchOverview,
  fetchProjectDetail,
  fetchWorkItemDetail,
  postArchiveAction
} from '../../lib/api';
import {
  ALL_PROJECTS_VALUE,
  filterProjects,
  filterTasksTimeline,
  summarizeHitlTasks,
  type TimeGroupBlock
} from '../../lib/filters';
import { projectKey } from '../../lib/routes';
import {
  isRoutineItem,
  type ArchiveAction,
  type ArchiveScopeFilter,
  type DocumentTabKey,
  type ProjectItem,
  type TaskSortOption,
  type TaskStatusFilter,
  type WorkItem,
  type WorkItemKind,
  type WorkItemKindFilter,
  type WorkspaceOverview
} from '../../types/dashboard';
import { WarningsBanner } from '../WarningsBanner';
import { DetailDrawer, type DrawerState } from './DetailDrawer';
import { FilterToolbar } from './FilterToolbar';
import { OverviewHeader } from './OverviewHeader';
import { ProjectCard } from './ProjectCard';
import { TimeGroupCard } from './TimeGroupCard';

interface ArchiveActionParams {
  action: ArchiveAction;
  type: 'project' | 'task' | 'routine';
  projectSlug: string;
  taskSlug?: string;
  projectArchived?: boolean;
  label: string;
}

export function OverviewPage({
  isDark,
  onToggleTheme
}: {
  isDark: boolean;
  onToggleTheme: () => void;
}) {
  const toasts = useKumoToastManager();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const { viewMode, setViewMode } = useViewMode();

  const [overview, setOverview] = useState<WorkspaceOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedProject, setSelectedProject] = useState(ALL_PROJECTS_VALUE);
  const [itemKindFilter, setItemKindFilter] = useState<WorkItemKindFilter>('all');
  const [archiveScope, setArchiveScope] = useState<ArchiveScopeFilter>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('all');
  const [hitlOnly, setHitlOnly] = useState(false);
  const [sortOption, setSortOption] = useState<TaskSortOption>('default');

  const [collapsedActive, setCollapsedActive] = useState<Set<string>>(() => new Set());
  const [expandedArchivedProjects, setExpandedArchivedProjects] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedArchivedTasks, setExpandedArchivedTasks] = useState<Set<string>>(
    () => new Set()
  );
  const [archivedSectionExpanded, setArchivedSectionExpanded] = useState(false);
  const [collapsedTimeGroups, setCollapsedTimeGroups] = useState<Set<string>>(() => new Set());
  const [archivedTimelineExpanded, setArchivedTimelineExpanded] = useState(false);

  const [drawerState, setDrawerState] = useState<DrawerState>({ kind: 'closed' });
  const [activeDocTab, setActiveDocTab] = useState<DocumentTabKey>('progress');
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set());

  const drawerRef = useRef<DrawerState>(drawerState);
  useEffect(() => {
    drawerRef.current = drawerState;
  }, [drawerState]);

  const applyOverview = useCallback((data: WorkspaceOverview) => {
    setOverview(data);
    const validKeys = new Set(data.projects.map(projectKey));
    setSelectedProject(prev =>
      prev === ALL_PROJECTS_VALUE || validKeys.has(prev) ? prev : ALL_PROJECTS_VALUE
    );
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await fetchOverview();
      applyOverview(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Failed to scan workspace');
    } finally {
      setLoading(false);
    }
  }, [applyOverview]);

  useEffect(() => {
    document.title = 'Zest Dev Dashboard';
    let cancelled = false;
    fetchOverview()
      .then(data => {
        if (!cancelled) {
          applyOverview(data);
        }
      })
      .catch(error => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : 'Failed to scan workspace');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [applyOverview]);

  const focusSearch = useCallback(() => {
    searchInputRef.current?.focus();
  }, []);

  useKeyboardShortcuts({
    onSearch: focusSearch,
    onRefresh: () => {
      void loadWorkspace();
    }
  });

  const openTaskDrawer = useCallback(
    async (
      itemKind: WorkItemKind,
      projectSlug: string,
      taskSlug: string,
      archived: boolean,
      projectArchived: boolean,
      { keepOpen = false } = {}
    ) => {
      if (!keepOpen) {
        setActiveDocTab(itemKind === 'routine' ? 'sop' : 'progress');
        setDrawerState({
          kind: 'task',
          itemKind,
          projectSlug,
          taskSlug,
          archived,
          projectArchived,
          loading: true,
          error: null,
          detail: null
        });
      }

      try {
        const detail = await fetchWorkItemDetail({
          kind: itemKind,
          project: projectSlug,
          slug: taskSlug,
          archived,
          projectArchived
        });
        setDrawerState({
          kind: 'task',
          itemKind: detail.kind,
          projectSlug: detail.project.slug,
          taskSlug: detail.item.slug,
          archived: Boolean(detail.item.archived),
          projectArchived: Boolean(detail.project.archived),
          loading: false,
          error: null,
          detail
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : `Failed to load ${itemKind}`;
        setDrawerState(prev =>
          prev.kind === 'task' &&
          prev.itemKind === itemKind &&
          prev.taskSlug === taskSlug &&
          prev.projectSlug === projectSlug
            ? { ...prev, loading: false, error: message }
            : prev
        );
      }
    },
    []
  );

  const openProjectDrawer = useCallback(
    async (projectSlug: string, archived: boolean, canArchive: boolean, { keepOpen = false } = {}) => {
      if (!keepOpen) {
        setDrawerState({
          kind: 'project',
          projectSlug,
          archived,
          canArchive,
          loading: true,
          error: null,
          detail: null
        });
      }

      try {
        const detail = await fetchProjectDetail({ project: projectSlug, archived });
        const resolvedArchived =
          detail.project.archived !== undefined ? Boolean(detail.project.archived) : archived;
        const resolvedCanArchive =
          detail.project.canArchive !== undefined ? detail.project.canArchive !== false : canArchive;
        setDrawerState({
          kind: 'project',
          projectSlug: detail.project.slug,
          archived: resolvedArchived,
          canArchive: resolvedCanArchive,
          loading: false,
          error: null,
          detail
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to load AGENTS.md';
        setDrawerState(prev =>
          prev.kind === 'project' && prev.projectSlug === projectSlug
            ? { ...prev, loading: false, error: message }
            : prev
        );
      }
    },
    []
  );

  const performArchiveRef = useRef<((params: ArchiveActionParams) => Promise<void>) | null>(null);

  const performArchive = useCallback(
    async ({
      action,
      type,
      projectSlug,
      taskSlug,
      projectArchived = false,
      label
    }: ArchiveActionParams) => {
      const busyKey =
        type === 'project'
          ? `project:${projectSlug}:${action === 'archive' ? 0 : 1}`
          : `${type}:${projectSlug}:${projectArchived ? 1 : 0}:${taskSlug ?? ''}`;

      setBusyKeys(prev => {
        const next = new Set(prev);
        next.add(busyKey);
        return next;
      });

      const payload =
        type === 'project'
          ? ({ type: 'project', project: projectSlug } as const)
          : type === 'routine'
            ? ({
                type: 'routine',
                project: projectSlug,
                routine: taskSlug ?? '',
                projectArchived: Boolean(projectArchived)
              } as const)
            : ({
                type: 'task',
                project: projectSlug,
                task: taskSlug ?? '',
                projectArchived: Boolean(projectArchived)
              } as const);

      try {
        const result = await postArchiveAction(action, payload);
        await loadWorkspace();
        const linkCount = result.updatedLinks ?? 0;
        const fileCount = result.updatedFiles?.length ?? 0;
        const linkDescription =
          linkCount > 0
            ? `Updated ${linkCount} relative ${linkCount === 1 ? 'link' : 'links'} in ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`
            : undefined;

        const currentDrawer = drawerRef.current;
        if (currentDrawer.kind === 'task') {
          if (
            type === currentDrawer.itemKind &&
            currentDrawer.projectSlug === projectSlug &&
            currentDrawer.taskSlug === taskSlug &&
            currentDrawer.projectArchived === Boolean(projectArchived)
          ) {
            await openTaskDrawer(
              currentDrawer.itemKind,
              projectSlug,
              taskSlug ?? '',
              action === 'archive',
              projectArchived,
              { keepOpen: true }
            );
          } else if (type === 'project' && currentDrawer.projectSlug === projectSlug) {
            await openTaskDrawer(
              currentDrawer.itemKind,
              projectSlug,
              currentDrawer.taskSlug,
              currentDrawer.archived,
              action === 'archive',
              { keepOpen: true }
            );
          }
        } else if (
          currentDrawer.kind === 'project' &&
          type === 'project' &&
          currentDrawer.projectSlug === projectSlug
        ) {
          await openProjectDrawer(projectSlug, action === 'archive', currentDrawer.canArchive, {
            keepOpen: true
          });
        }

        if (action === 'archive') {
          const toastId = toasts.add({
            title: `Archived ${type} "${label}"`,
            ...(linkDescription ? { description: linkDescription } : {}),
            variant: 'default',
            timeout: 6500,
            actions: [
              {
                children: 'Undo',
                size: 'xs',
                variant: 'secondary',
                onClick: () => {
                  toasts.close(toastId);
                  void performArchiveRef.current?.({
                    action: 'unarchive',
                    type,
                    projectSlug,
                    taskSlug,
                    projectArchived,
                    label
                  });
                }
              }
            ]
          });
        } else {
          toasts.add({
            title: `Restored ${type} "${label}"`,
            ...(linkDescription ? { description: linkDescription } : {}),
            variant: 'success',
            timeout: 4500
          });
        }
      } catch (error) {
        toasts.add({
          title: error instanceof Error ? error.message : `Failed to ${action} ${type}`,
          variant: 'error',
          timeout: 6500
        });
      } finally {
        setBusyKeys(prev => {
          const next = new Set(prev);
          next.delete(busyKey);
          return next;
        });
      }
    },
    [loadWorkspace, openProjectDrawer, openTaskDrawer, toasts]
  );

  useEffect(() => {
    performArchiveRef.current = performArchive;
  }, [performArchive]);

  const handleResetFilters = useCallback(() => {
    setSearch('');
    setSelectedProject(ALL_PROJECTS_VALUE);
    setItemKindFilter('all');
    setArchiveScope('all');
    setStatusFilter('all');
    setHitlOnly(false);
    setSortOption('default');
  }, []);

  const generatedAt = overview?.generatedAt;
  const referenceNow = useMemo(() => {
    if (!generatedAt) return undefined;
    const parsed = new Date(generatedAt);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
  }, [generatedAt]);

  const filtered = useMemo(() => {
    if (!overview || viewMode !== 'projects') return null;
    return filterProjects(overview.projects, {
      search,
      project: selectedProject,
      kind: itemKindFilter,
      archive: archiveScope,
      status: statusFilter,
      sort: sortOption,
      hitlOnly
    });
  }, [
    overview,
    viewMode,
    search,
    selectedProject,
    itemKindFilter,
    archiveScope,
    statusFilter,
    sortOption,
    hitlOnly
  ]);

  const timeline = useMemo(() => {
    if (!overview || viewMode !== 'timeline') return null;
    return filterTasksTimeline(
      overview.projects,
      {
        search,
        project: selectedProject,
        kind: itemKindFilter,
        archive: archiveScope,
        status: statusFilter,
        sort: sortOption,
        hitlOnly
      },
      referenceNow
    );
  }, [
    overview,
    viewMode,
    search,
    selectedProject,
    itemKindFilter,
    archiveScope,
    statusFilter,
    sortOption,
    hitlOnly,
    referenceNow
  ]);

  const hitlSummary = useMemo(() => {
    if (!overview) {
      return { taskCount: 0, decisionCount: 0, actionCount: 0, totalCount: 0 };
    }
    return summarizeHitlTasks(overview.projects, {
      search,
      project: selectedProject,
      kind: itemKindFilter,
      archive: archiveScope,
      status: statusFilter
    });
  }, [overview, search, selectedProject, itemKindFilter, archiveScope, statusFilter]);

  const isDrawerArchiveBusy = useMemo(() => {
    if (drawerState.kind === 'closed') return false;
    if (drawerState.kind === 'project') {
      return busyKeys.has(`project:${drawerState.projectSlug}:${drawerState.archived ? 1 : 0}`);
    }
    return busyKeys.has(
      `${drawerState.itemKind}:${drawerState.projectSlug}:${drawerState.projectArchived ? 1 : 0}:${drawerState.taskSlug}`
    );
  }, [drawerState, busyKeys]);

  const toggleProjectCollapse = useCallback((project: ProjectItem) => {
    const key = projectKey(project);
    if (project.archived) {
      setExpandedArchivedProjects(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    } else {
      setCollapsedActive(prev => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    }
  }, []);

  const toggleArchivedTasks = useCallback((key: string) => {
    setExpandedArchivedTasks(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const toggleTimeGroupCollapse = useCallback((key: string) => {
    setCollapsedTimeGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const renderTimeGroup = (group: TimeGroupBlock, sectionPrefix: 'active' | 'archived') => {
    const isArchivedGroup = sectionPrefix === 'archived' || archiveScope === 'archived';
    const collapseKey = `${sectionPrefix}:${group.key}`;
    const isCollapsed = collapsedTimeGroups.has(collapseKey) && !group.forceExpand;

    return (
      <TimeGroupCard
        key={collapseKey}
        group={group}
        isCollapsed={isCollapsed}
        archived={isArchivedGroup}
        defaultHitlExpanded={hitlOnly}
        now={referenceNow}
        busyKeys={busyKeys}
        onToggleCollapse={() => toggleTimeGroupCollapse(collapseKey)}
        onSelectTask={(project: ProjectItem, task: WorkItem) =>
          void openTaskDrawer(
            task.kind ?? 'task',
            project.slug,
            task.slug,
            Boolean(task.archived),
            Boolean(project.archived)
          )
        }
        onToggleTaskArchive={(project: ProjectItem, task: WorkItem) =>
          void performArchive({
            action: task.archived ? 'unarchive' : 'archive',
            type: task.kind ?? 'task',
            projectSlug: project.slug,
            taskSlug: task.slug,
            projectArchived: Boolean(project.archived),
            label: task.title
          })
        }
      />
    );
  };

  const renderBlock = (block: NonNullable<typeof filtered>['activeBlocks'][number]) => {
    const { project, key, activeTasks, archivedTasks, forceExpandCard, forceExpandArchivedTasks } =
      block;
    const isCollapsed = project.archived
      ? !expandedArchivedProjects.has(key) && !forceExpandCard
      : collapsedActive.has(key) && !forceExpandCard;
    const isArchivedTasksOpen =
      forceExpandArchivedTasks || expandedArchivedTasks.has(key);

    return (
      <ProjectCard
        key={key}
        project={project}
        activeTasks={activeTasks}
        archivedTasks={archivedTasks}
        isCollapsed={isCollapsed}
        isArchivedTasksExpanded={isArchivedTasksOpen}
        defaultHitlExpanded={hitlOnly}
        now={referenceNow}
        busyKeys={busyKeys}
        onToggleCollapse={() => toggleProjectCollapse(project)}
        onToggleArchivedTasks={() => toggleArchivedTasks(key)}
        onOpenAgents={() =>
          void openProjectDrawer(project.slug, Boolean(project.archived), project.canArchive !== false)
        }
        onToggleProjectArchive={() =>
          void performArchive({
            action: project.archived ? 'unarchive' : 'archive',
            type: 'project',
            projectSlug: project.slug,
            label: project.name
          })
        }
        onSelectTask={(task: WorkItem) =>
          void openTaskDrawer(
            task.kind ?? 'task',
            project.slug,
            task.slug,
            Boolean(task.archived),
            Boolean(project.archived)
          )
        }
        onToggleTaskArchive={(task: WorkItem) =>
          void performArchive({
            action: task.archived ? 'unarchive' : 'archive',
            type: task.kind ?? 'task',
            projectSlug: project.slug,
            taskSlug: task.slug,
            projectArchived: Boolean(project.archived),
            label: task.title
          })
        }
      />
    );
  };

  const showArchivedSection =
    filtered && filtered.archivedBlocks.length > 0;
  const isArchivedSectionOpen = Boolean(
    filtered && (filtered.autoExpandArchivedSection || archivedSectionExpanded)
  );

  const showArchivedTimelineSection =
    timeline && timeline.archivedGroups.length > 0;
  const isArchivedTimelineOpen = Boolean(
    timeline && (timeline.autoExpandArchivedSection || archivedTimelineExpanded)
  );

  const hasNoMatches =
    viewMode === 'projects'
      ? Boolean(filtered && !filtered.hasAnyMatch)
      : Boolean(timeline && !timeline.hasAnyMatch);

  const emptyStateTitle =
    itemKindFilter === 'routine'
      ? viewMode === 'timeline'
        ? 'No matching routines'
        : 'No matching projects or routines'
      : viewMode === 'timeline'
        ? 'No matching tasks'
        : 'No matching projects or tasks';

  const archivedTimelineLabel = useMemo(() => {
    if (!timeline) return 'Archived Tasks';
    const archivedEntries = timeline.archivedGroups.flatMap(g => g.entries);
    if (
      itemKindFilter === 'routine' ||
      (archivedEntries.length > 0 && archivedEntries.every(e => isRoutineItem(e.task)))
    ) {
      return 'Archived Routines';
    }
    if (archivedEntries.some(e => isRoutineItem(e.task))) {
      return 'Archived Items';
    }
    return 'Archived Tasks';
  }, [timeline, itemKindFilter]);

  return (
    <div className="mx-auto max-w-[1280px] px-4 pt-5 pb-16 sm:px-6 sm:pt-7">
      <OverviewHeader
        roots={overview?.roots ?? []}
        generatedAt={overview?.generatedAt ?? null}
        loading={loading}
        isDark={isDark}
        onRefresh={() => void loadWorkspace()}
        onToggleTheme={onToggleTheme}
      />

      {overview && (
        <FilterToolbar
          searchInputRef={searchInputRef}
          projects={overview.projects}
          viewMode={viewMode}
          search={search}
          selectedProject={selectedProject}
          itemKindFilter={itemKindFilter}
          archiveScope={archiveScope}
          statusFilter={statusFilter}
          hitlOnly={hitlOnly}
          hitlSummary={hitlSummary}
          sortOption={sortOption}
          onViewModeChange={setViewMode}
          onSearchChange={setSearch}
          onProjectChange={setSelectedProject}
          onItemKindChange={setItemKindFilter}
          onArchiveChange={setArchiveScope}
          onStatusChange={setStatusFilter}
          onHitlOnlyChange={setHitlOnly}
          onSortChange={setSortOption}
          onReset={handleResetFilters}
        />
      )}

      <main className="flex flex-col gap-3.5">
        {loading && !overview ? (
          <Surface className="flex items-center justify-center gap-2.5 rounded-xl border border-kumo-line bg-kumo-base py-16 text-sm text-kumo-subtle">
            <Loader size="sm" />
            <span>Scanning workspace…</span>
          </Surface>
        ) : loadError && !overview ? (
          <WarningsBanner title="Failed to scan workspace" warnings={[loadError]} />
        ) : hasNoMatches ? (
          <Surface className="rounded-xl border border-dashed border-kumo-interact bg-kumo-base py-12">
            <Empty
              size="sm"
              icon={<FolderSimpleDashedIcon size={36} className="text-kumo-subtle" />}
              title={emptyStateTitle}
              description="Try adjusting your search query or clearing the active filters."
            />
          </Surface>
        ) : viewMode === 'projects' ? (
          filtered && (
            <>
              {filtered.activeBlocks.map(renderBlock)}

              {showArchivedSection && (
                <section className="mt-2 flex flex-col gap-3">
                  <button
                    type="button"
                    aria-expanded={isArchivedSectionOpen}
                    onClick={() => setArchivedSectionExpanded(prev => !prev)}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-kumo-line bg-kumo-base px-4 py-3 text-left text-[13px] font-semibold text-kumo-subtle shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-kumo-recessed hover:text-kumo-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
                  >
                    <CaretDownIcon
                      size={13}
                      weight="bold"
                      className={`shrink-0 transition-transform duration-150 ${
                        isArchivedSectionOpen ? '' : '-rotate-90'
                      }`}
                      aria-hidden="true"
                    />
                    <ArchiveIcon size={15} aria-hidden="true" />
                    <span>Archived Projects</span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[11px] tabular-nums">
                      {filtered.archivedBlocks.length}
                    </Badge>
                  </button>

                  {isArchivedSectionOpen && (
                    <div className="flex flex-col gap-3">
                      {filtered.archivedBlocks.map(renderBlock)}
                    </div>
                  )}
                </section>
              )}
            </>
          )
        ) : (
          timeline && (
            <>
              {timeline.activeGroups.map(group => renderTimeGroup(group, 'active'))}

              {showArchivedTimelineSection && (
                <section className="mt-2 flex flex-col gap-3">
                  <button
                    type="button"
                    aria-expanded={isArchivedTimelineOpen}
                    onClick={() => setArchivedTimelineExpanded(prev => !prev)}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-kumo-line bg-kumo-base px-4 py-3 text-left text-[13px] font-semibold text-kumo-subtle shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-colors hover:bg-kumo-recessed hover:text-kumo-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
                  >
                    <CaretDownIcon
                      size={13}
                      weight="bold"
                      className={`shrink-0 transition-transform duration-150 ${
                        isArchivedTimelineOpen ? '' : '-rotate-90'
                      }`}
                      aria-hidden="true"
                    />
                    <ArchiveIcon size={15} aria-hidden="true" />
                    <span>{archivedTimelineLabel}</span>
                    <Badge variant="secondary" className="px-1.5 py-0 text-[11px] tabular-nums">
                      {timeline.archivedTaskCount}
                    </Badge>
                  </button>

                  {isArchivedTimelineOpen && (
                    <div className="flex flex-col gap-3">
                      {timeline.archivedGroups.map(group => renderTimeGroup(group, 'archived'))}
                    </div>
                  )}
                </section>
              )}
            </>
          )
        )}
      </main>

      <DetailDrawer
        state={drawerState}
        activeDocTab={activeDocTab}
        archiveBusy={isDrawerArchiveBusy}
        onDocTabChange={setActiveDocTab}
        onClose={() => setDrawerState({ kind: 'closed' })}
        onToggleArchive={() => {
          if (drawerState.kind === 'task') {
            void performArchive({
              action: drawerState.archived ? 'unarchive' : 'archive',
              type: drawerState.itemKind,
              projectSlug: drawerState.projectSlug,
              taskSlug: drawerState.taskSlug,
              projectArchived: drawerState.projectArchived,
              label: drawerState.detail?.item.title ?? drawerState.taskSlug
            });
          } else if (drawerState.kind === 'project') {
            void performArchive({
              action: drawerState.archived ? 'unarchive' : 'archive',
              type: 'project',
              projectSlug: drawerState.projectSlug,
              label: drawerState.detail?.project.name ?? drawerState.projectSlug
            });
          }
        }}
      />
    </div>
  );
}
