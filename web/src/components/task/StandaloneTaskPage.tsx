import { Badge } from '@cloudflare/kumo/components/badge';
import { Breadcrumbs } from '@cloudflare/kumo/components/breadcrumbs';
import { Button } from '@cloudflare/kumo/components/button';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Loader } from '@cloudflare/kumo/components/loader';
import { Surface } from '@cloudflare/kumo/components/surface';
import { Tabs } from '@cloudflare/kumo/components/tabs';
import { useKumoToastManager } from '@cloudflare/kumo/components/toast';
import {
  ArrowLeftIcon,
  ArrowsClockwiseIcon,
  CaretDownIcon,
  FileTextIcon
} from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { fetchTaskDetail, postArchiveAction } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { buildTaskUrl } from '../../lib/routes';
import type {
  ArchiveAction,
  DocumentTabKey,
  TaskDetailResponse,
  TaskRoute
} from '../../types/dashboard';
import { ArchiveIconButton } from '../ArchiveButton';
import { BrandMark } from '../BrandMark';
import { MarkdownView } from '../MarkdownView';
import { MilestoneList } from '../MilestoneList';
import { ProgressBar } from '../ProgressBar';
import { ThemeToggle } from '../ThemeToggle';
import { WarningsBanner } from '../WarningsBanner';

const POLL_INTERVAL_MS = 30000;
const DOC_KEYS: DocumentTabKey[] = ['progress', 'plan', 'req'];

export function StandaloneTaskPage({
  initialRoute,
  isDark,
  onToggleTheme,
  onNavigate
}: {
  initialRoute: TaskRoute;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}) {
  const toasts = useKumoToastManager();

  const [route, setRoute] = useState<TaskRoute>(initialRoute);
  const [detail, setDetail] = useState<TaskDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const [archiving, setArchiving] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [activeDocTab, setActiveDocTab] = useState<DocumentTabKey>('progress');

  const routeRef = useRef<TaskRoute>(route);
  const loadingRef = useRef(false);
  const handleToggleArchiveRef = useRef<((explicitAction?: ArchiveAction) => Promise<void>) | null>(
    null
  );

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  const applyTaskDetail = useCallback((data: TaskDetailResponse) => {
    setDetail(data);
    const nextRoute: TaskRoute = {
      project: data.project.slug,
      task: data.task.slug,
      archived: Boolean(data.task.archived),
      projectArchived: Boolean(data.project.archived)
    };
    routeRef.current = nextRoute;
    setRoute(nextRoute);
    document.title = `${data.task.title} — ${data.project.slug} · Zest Dev`;
  }, []);

  const loadTask = useCallback(
    async (overrideRoute?: TaskRoute) => {
      const target = overrideRoute ?? routeRef.current;
      if (loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      setError(null);
      try {
        const data = await fetchTaskDetail(target);
        applyTaskDetail(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load task');
        document.title = 'Task Unavailable · Zest Dev';
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [applyTaskDetail]
  );

  useEffect(() => {
    let cancelled = false;
    routeRef.current = initialRoute;
    loadingRef.current = true;
    fetchTaskDetail(initialRoute)
      .then(data => {
        if (!cancelled) {
          applyTaskDetail(data);
        }
      })
      .catch(err => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load task');
          document.title = 'Task Unavailable · Zest Dev';
        }
      })
      .finally(() => {
        if (!cancelled) {
          loadingRef.current = false;
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
      loadingRef.current = false;
    };
  }, [initialRoute, applyTaskDetail]);

  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadTask();
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [live, loadTask]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (live && document.visibilityState === 'visible') {
        void loadTask();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [live, loadTask]);

  useKeyboardShortcuts({
    onRefresh: () => {
      void loadTask();
    }
  });

  const handleToggleArchive = useCallback(
    async (explicitAction?: ArchiveAction) => {
      if (archiving) return;
      const current = routeRef.current;
      const action: ArchiveAction =
        explicitAction ?? (current.archived ? 'unarchive' : 'archive');
      const label = detail?.task.title || current.task;

      setArchiving(true);
      try {
        await postArchiveAction(action, {
          type: 'task',
          project: current.project,
          task: current.task,
          projectArchived: current.projectArchived
        });
        const nextRoute: TaskRoute = {
          ...current,
          archived: action === 'archive'
        };
        routeRef.current = nextRoute;
        setRoute(nextRoute);
        window.history.replaceState(
          null,
          '',
          buildTaskUrl(
            nextRoute.project,
            nextRoute.task,
            nextRoute.archived,
            nextRoute.projectArchived
          )
        );
        await loadTask(nextRoute);

        if (action === 'archive') {
          const toastId = toasts.add({
            title: `Archived task "${label}"`,
            variant: 'default',
            timeout: 6500,
            actions: [
              {
                children: 'Undo',
                size: 'xs',
                variant: 'secondary',
                onClick: () => {
                  toasts.close(toastId);
                  void handleToggleArchiveRef.current?.('unarchive');
                }
              }
            ]
          });
        } else {
          toasts.add({
            title: `Restored task "${label}"`,
            variant: 'success',
            timeout: 4500
          });
        }
      } catch (err) {
        toasts.add({
          title: err instanceof Error ? err.message : `Failed to ${action} task`,
          variant: 'error',
          timeout: 6500
        });
      } finally {
        setArchiving(false);
      }
    },
    [archiving, detail, loadTask, toasts]
  );

  useEffect(() => {
    handleToggleArchiveRef.current = handleToggleArchive;
  }, [handleToggleArchive]);

  const task = detail?.task ?? null;
  const project = detail?.project ?? null;
  const milestones = task?.milestones ?? [];
  const msDone = milestones.filter(m => m.done).length;
  const msTotal = milestones.length;
  const isTaskArchived = Boolean(task?.archived ?? route.archived);
  const isProjectArchived = Boolean(project?.archived ?? route.projectArchived);
  const isDone = Boolean(task && !isTaskArchived && task.progress === 100);

  const availableTabs = detail
    ? DOC_KEYS.filter(key => detail.documents[key] !== null)
    : [];
  const resolvedTab: DocumentTabKey = availableTabs.includes(activeDocTab)
    ? activeDocTab
    : (availableTabs[0] ?? 'progress');

  return (
    <div className="mx-auto flex max-w-[920px] flex-col gap-4 px-4 pt-4 pb-12 sm:px-6 sm:pt-6">
      {/* Compact Sticky-Ready Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <a
            href="/"
            onClick={event => {
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
                event.preventDefault();
                onNavigate('/');
              }
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-kumo-line bg-kumo-base px-2.5 py-1 text-xs font-medium text-kumo-default transition-colors hover:bg-kumo-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand"
          >
            <ArrowLeftIcon size={12} weight="bold" aria-hidden="true" />
            <span>All</span>
          </a>

          <a
            href="/"
            onClick={event => {
              if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
                event.preventDefault();
                onNavigate('/');
              }
            }}
            className="hidden shrink-0 sm:inline-flex"
            aria-label="Zest Dev Dashboard"
          >
            <BrandMark className="h-5 w-5" />
          </a>

          <div className="min-w-0 flex-1">
            <Breadcrumbs size="sm" className="h-auto min-w-0 flex-wrap font-mono text-xs">
              <span className="truncate text-kumo-subtle">
                {isProjectArchived ? `archived/${project?.slug ?? route.project}` : (project?.slug ?? route.project)}
              </span>
              <Breadcrumbs.Separator />
              <Breadcrumbs.Current>
                <span className="truncate font-mono text-xs text-kumo-default">
                  {isTaskArchived ? `archived/${task?.slug ?? route.task}` : (task?.slug ?? route.task)}
                </span>
              </Breadcrumbs.Current>
            </Breadcrumbs>
          </div>
        </div>

        <ThemeToggle isDark={isDark} onToggle={onToggleTheme} size="sm" />
      </header>

      {/* Title & Sync Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="m-0 min-w-0 break-words text-xl font-bold tracking-tight text-kumo-strong sm:text-2xl">
            {error && !task ? 'Task Unavailable' : (task?.title ?? 'Loading…')}
          </h1>
          {isTaskArchived && (
            <Badge variant="secondary" className="px-2 py-0.5 text-[11px]">
              Archived
            </Badge>
          )}
          {isDone && (
            <Badge variant="success" className="px-2 py-0.5 text-[11px]">
              Done
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {task && (
            <span className="text-xs text-kumo-subtle tabular-nums">
              Updated {formatDateTime(task.updatedAt)}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLive(prev => {
                  const next = !prev;
                  if (next) void loadTask();
                  return next;
                });
              }}
              title="Toggle 30s auto-refresh"
              aria-pressed={live}
              className={`inline-flex h-6.5 cursor-pointer items-center gap-1.5 rounded-md border px-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand ${
                live
                  ? 'border-emerald-500/35 bg-kumo-success-tint text-kumo-success'
                  : 'border-kumo-line bg-kumo-base text-kumo-subtle hover:bg-kumo-tint'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full bg-current ${live ? 'zest-live-pulse' : 'opacity-60'}`}
              />
              Live
            </button>

            {task && (
              <ArchiveIconButton
                archived={isTaskArchived}
                label={`task ${task.title}`}
                busy={archiving}
                size="sm"
                onClick={() => void handleToggleArchive()}
              />
            )}

            <Button
              type="button"
              variant="ghost"
              shape="square"
              size="sm"
              disabled={loading}
              onClick={() => void loadTask()}
              title="Refresh (r)"
              aria-label="Refresh task"
              className="text-kumo-subtle hover:text-kumo-strong"
              icon={
                <ArrowsClockwiseIcon
                  size={15}
                  className={loading ? 'animate-spin' : undefined}
                />
              }
            />
          </div>
        </div>
      </div>

      {error && <WarningsBanner title="Error" warnings={[error]} />}
      {task && <WarningsBanner warnings={task.warnings} />}

      {loading && !task ? (
        <Surface className="flex items-center justify-center gap-2 rounded-xl border border-kumo-line bg-kumo-base py-12 text-sm text-kumo-subtle">
          <Loader size="sm" />
          <span>Loading task…</span>
        </Surface>
      ) : task ? (
        <>
          <main className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
            <Surface
              data-widget="progress"
              className="flex flex-col justify-between gap-3 rounded-xl border border-kumo-line bg-kumo-base p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 md:col-span-5"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
                  Progress
                </h2>
                <strong className="text-3xl font-bold leading-none tracking-tight text-kumo-strong tabular-nums">
                  {task.progress !== null ? `${task.progress}%` : '—'}
                </strong>
              </div>
              <ProgressBar value={task.progress} size="md" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-kumo-subtle tabular-nums">
                <span>
                  {msTotal > 0 ? `${msDone} of ${msTotal} milestones` : 'No milestones'}
                </span>
                {task.checklist.total > 0 && (
                  <span>
                    Checklist {task.checklist.done}/{task.checklist.total}
                  </span>
                )}
              </div>
            </Surface>

            <Surface
              data-widget="milestones"
              className="flex flex-col gap-3 rounded-xl border border-kumo-line bg-kumo-base p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] sm:p-5 md:col-span-7"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="m-0 text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
                  Milestones
                </h2>
                <Badge variant="secondary" className="px-2 py-0 text-xs tabular-nums">
                  {msDone} / {msTotal}
                </Badge>
              </div>
              <MilestoneList milestones={milestones} />
            </Surface>
          </main>

          {availableTabs.length > 0 && (
            <Surface className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
              <Collapsible.Root open={docsOpen} onOpenChange={setDocsOpen}>
                <Collapsible.Trigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
                    <FileTextIcon size={14} aria-hidden="true" />
                    Documents
                    <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[11px] normal-case">
                      {availableTabs.length}
                    </Badge>
                  </span>
                  <CaretDownIcon
                    size={13}
                    weight="bold"
                    className={`shrink-0 text-kumo-subtle transition-transform duration-150 ${
                      docsOpen ? '' : '-rotate-90'
                    }`}
                    aria-hidden="true"
                  />
                </Collapsible.Trigger>
                <Collapsible.Panel className="border-t border-kumo-line px-4 pt-3 pb-5 sm:px-5">
                  <Tabs
                    variant="underline"
                    size="sm"
                    aria-label="Task documents"
                    tabs={DOC_KEYS.map(key => ({
                      value: key,
                      label: <span className="font-mono">{key}.md</span>,
                      disabled: detail?.documents[key] === null
                    }))}
                    value={resolvedTab}
                    onValueChange={val => setActiveDocTab(val as DocumentTabKey)}
                    className="mb-3"
                  />
                  <MarkdownView content={detail?.documents[resolvedTab]} />
                </Collapsible.Panel>
              </Collapsible.Root>
            </Surface>
          )}
        </>
      ) : null}
    </div>
  );
}
