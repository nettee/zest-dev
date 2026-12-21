import { Badge } from '@cloudflare/kumo/components/badge';
import { Breadcrumbs } from '@cloudflare/kumo/components/breadcrumbs';
import { Button } from '@cloudflare/kumo/components/button';
import { Loader } from '@cloudflare/kumo/components/loader';
import { Surface } from '@cloudflare/kumo/components/surface';
import { useKumoToastManager } from '@cloudflare/kumo/components/toast';
import {
  ArrowLeftIcon,
  ArrowsClockwiseIcon
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { fetchWorkItemDetail, postArchiveAction } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { buildItemUrl } from '../../lib/routes';
import {
  isRoutineItem,
  type ArchiveAction,
  type DetailRoute,
  type DocumentTabKey,
  type TaskRoute,
  type WorkItemDetail
} from '../../types/dashboard';
import { ArchiveActionMenu } from '../ArchiveButton';
import { BrandMark } from '../BrandMark';
import { TaskDetailContent } from '../TaskDetailContent';
import { ThemeToggle } from '../ThemeToggle';
import { WarningsBanner } from '../WarningsBanner';

const POLL_INTERVAL_MS = 30000;

function normalizeRoute(route: DetailRoute | TaskRoute): DetailRoute {
  if ('kind' in route) return route;
  return {
    kind: 'task',
    project: route.project,
    slug: route.task,
    archived: route.archived,
    projectArchived: route.projectArchived
  };
}

export function StandaloneTaskPage({
  initialRoute: rawInitialRoute,
  isDark,
  onToggleTheme,
  onNavigate
}: {
  initialRoute: DetailRoute | TaskRoute;
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (path: string) => void;
}) {
  const toasts = useKumoToastManager();
  const rawKind = 'kind' in rawInitialRoute ? rawInitialRoute.kind : 'task';
  const rawSlug = 'kind' in rawInitialRoute ? rawInitialRoute.slug : rawInitialRoute.task;
  const rawProject = rawInitialRoute.project;
  const rawArchived = rawInitialRoute.archived;
  const rawProjectArchived = rawInitialRoute.projectArchived;
  const initialRoute = useMemo<DetailRoute>(
    () =>
      normalizeRoute({
        kind: rawKind,
        project: rawProject,
        slug: rawSlug,
        archived: rawArchived,
        projectArchived: rawProjectArchived
      }),
    [rawKind, rawProject, rawSlug, rawArchived, rawProjectArchived]
  );

  const [route, setRoute] = useState<DetailRoute>(initialRoute);
  const [detail, setDetail] = useState<WorkItemDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(true);
  const [archiving, setArchiving] = useState(false);
  const [activeDocTab, setActiveDocTab] = useState<DocumentTabKey>(
    initialRoute.kind === 'routine' ? 'status' : 'progress'
  );

  const routeRef = useRef<DetailRoute>(route);
  const loadingRef = useRef(false);
  const handleToggleArchiveRef = useRef<((explicitAction?: ArchiveAction) => Promise<void>) | null>(
    null
  );

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  const applyDetail = useCallback((data: WorkItemDetail) => {
    setDetail(data);
    const nextRoute: DetailRoute = {
      kind: data.kind,
      project: data.project.slug,
      slug: data.item.slug,
      archived: Boolean(data.item.archived),
      projectArchived: Boolean(data.project.archived)
    };
    routeRef.current = nextRoute;
    setRoute(nextRoute);
    document.title = `${data.item.title} — ${data.project.slug} · Zest Dev`;
  }, []);

  const loadItem = useCallback(
    async (overrideRoute?: DetailRoute) => {
      const target = overrideRoute ?? routeRef.current;
      if (loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      setError(null);
      try {
        const data = await fetchWorkItemDetail(target);
        applyDetail(data);
      } catch (err) {
        const label = target.kind === 'routine' ? 'routine' : 'task';
        setError(err instanceof Error ? err.message : `Failed to load ${label}`);
        document.title = `${target.kind === 'routine' ? 'Routine' : 'Task'} Unavailable · Zest Dev`;
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [applyDetail]
  );

  useEffect(() => {
    let cancelled = false;
    routeRef.current = initialRoute;
    loadingRef.current = true;
    fetchWorkItemDetail(initialRoute)
      .then(data => {
        if (!cancelled) {
          applyDetail(data);
        }
      })
      .catch(err => {
        if (!cancelled) {
          const label = initialRoute.kind === 'routine' ? 'routine' : 'task';
          setError(err instanceof Error ? err.message : `Failed to load ${label}`);
          document.title = `${initialRoute.kind === 'routine' ? 'Routine' : 'Task'} Unavailable · Zest Dev`;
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
  }, [initialRoute, applyDetail]);

  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadItem();
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [live, loadItem]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (live && document.visibilityState === 'visible') {
        void loadItem();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [live, loadItem]);

  useKeyboardShortcuts({
    onRefresh: () => {
      void loadItem();
    }
  });

  const handleToggleArchive = useCallback(
    async (explicitAction?: ArchiveAction) => {
      if (archiving) return;
      const current = routeRef.current;
      const action: ArchiveAction =
        explicitAction ?? (current.archived ? 'unarchive' : 'archive');
      const label = detail?.item.title || current.slug;
      const kind = current.kind;

      setArchiving(true);
      try {
        const payload =
          kind === 'routine'
            ? ({
                type: 'routine',
                project: current.project,
                routine: current.slug,
                projectArchived: current.projectArchived
              } as const)
            : ({
                type: 'task',
                project: current.project,
                task: current.slug,
                projectArchived: current.projectArchived
              } as const);
        const result = await postArchiveAction(action, payload);
        const linkCount = result.updatedLinks ?? 0;
        const fileCount = result.updatedFiles?.length ?? 0;
        const linkDescription =
          linkCount > 0
            ? `Updated ${linkCount} relative ${linkCount === 1 ? 'link' : 'links'} in ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`
            : undefined;
        const nextRoute: DetailRoute = {
          ...current,
          archived: action === 'archive'
        };
        routeRef.current = nextRoute;
        setRoute(nextRoute);
        window.history.replaceState(
          null,
          '',
          buildItemUrl(
            nextRoute.kind,
            nextRoute.project,
            nextRoute.slug,
            nextRoute.archived,
            nextRoute.projectArchived
          )
        );
        await loadItem(nextRoute);

        if (action === 'archive') {
          const toastId = toasts.add({
            title: `Archived ${kind} "${label}"`,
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
                  void handleToggleArchiveRef.current?.('unarchive');
                }
              }
            ]
          });
        } else {
          toasts.add({
            title: `Restored ${kind} "${label}"`,
            ...(linkDescription ? { description: linkDescription } : {}),
            variant: 'success',
            timeout: 4500
          });
        }
      } catch (err) {
        toasts.add({
          title: err instanceof Error ? err.message : `Failed to ${action} ${kind}`,
          variant: 'error',
          timeout: 6500
        });
      } finally {
        setArchiving(false);
      }
    },
    [archiving, detail, loadItem, toasts]
  );

  useEffect(() => {
    handleToggleArchiveRef.current = handleToggleArchive;
  }, [handleToggleArchive]);

  const item = detail?.item ?? null;
  const project = detail?.project ?? null;
  const isRoutine = item ? isRoutineItem(item) : route.kind === 'routine';
  const entityLabel = isRoutine ? 'Routine' : 'Task';
  const isItemArchived = Boolean(item?.archived ?? route.archived);
  const isProjectArchived = Boolean(project?.archived ?? route.projectArchived);
  const isDone = Boolean(item && !isRoutine && !isItemArchived && item.progress === 100);
  const isPaused = Boolean(item && isRoutineItem(item) && item.status === 'paused');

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
                  {isItemArchived ? `archived/${item?.slug ?? route.slug}` : (item?.slug ?? route.slug)}
                </span>
              </Breadcrumbs.Current>
            </Breadcrumbs>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {item && (
            <ArchiveActionMenu
              archived={isItemArchived}
              entityType={route.kind}
              busy={archiving}
              variant="secondary"
              size="sm"
              onToggle={() => void handleToggleArchive()}
            />
          )}
          <ThemeToggle isDark={isDark} onToggle={onToggleTheme} size="sm" />
        </div>
      </header>

      {/* Title & Sync Bar */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="m-0 min-w-0 break-words text-xl font-bold tracking-tight text-kumo-strong sm:text-2xl">
            {error && !item ? `${entityLabel} Unavailable` : (item?.title ?? 'Loading…')}
          </h1>
          {isRoutine && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-300/80 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-800 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-200">
              <ArrowsClockwiseIcon size={11} weight="bold" aria-hidden="true" />
              Routine
            </span>
          )}
          {isPaused && (
            <Badge variant="secondary" className="px-2 py-0.5 text-[11px]">
              Paused
            </Badge>
          )}
          {isItemArchived && (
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
          {item && (
            <span className="text-xs text-kumo-subtle tabular-nums">
              Updated {formatDateTime(item.updatedAt)}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setLive(prev => {
                  const next = !prev;
                  if (next) void loadItem();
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

            <Button
              type="button"
              variant="ghost"
              shape="square"
              size="sm"
              disabled={loading}
              onClick={() => void loadItem()}
              title="Refresh (r)"
              aria-label={isRoutine ? 'Refresh routine' : 'Refresh task'}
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

      {loading && !detail ? (
        <Surface className="flex items-center justify-center gap-2 rounded-xl border border-kumo-line bg-kumo-base py-12 text-sm text-kumo-subtle">
          <Loader size="sm" />
          <span>{isRoutine ? 'Loading routine…' : 'Loading task…'}</span>
        </Surface>
      ) : detail ? (
        <main>
          <TaskDetailContent
            detail={detail}
            hitlLayout="adaptive"
            activeDocTab={activeDocTab}
            onDocTabChange={setActiveDocTab}
          />
        </main>
      ) : null}
    </div>
  );
}
