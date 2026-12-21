import { Badge } from '@cloudflare/kumo/components/badge';
import { Button } from '@cloudflare/kumo/components/button';
import { InlineCopyText } from '@cloudflare/kumo/components/inline-copy-text';
import { Loader } from '@cloudflare/kumo/components/loader';
import { Dialog } from '@cloudflare/kumo/primitives/dialog';
import { ArrowsClockwiseIcon, ArrowSquareOutIcon, XIcon } from '@phosphor-icons/react';
import { formatDateTime, shortenPath } from '../../lib/format';
import { buildItemUrl } from '../../lib/routes';
import type {
  DocumentTabKey,
  ProjectDetailResponse,
  WorkItemDetail,
  WorkItemKind
} from '../../types/dashboard';
import { ArchiveActionMenu } from '../ArchiveButton';
import { MarkdownView } from '../MarkdownView';
import { TaskDetailContent } from '../TaskDetailContent';
import { WarningsBanner } from '../WarningsBanner';

export type DrawerState =
  | { kind: 'closed' }
  | {
      kind: 'task';
      itemKind: WorkItemKind;
      projectSlug: string;
      taskSlug: string;
      archived: boolean;
      projectArchived: boolean;
      loading: boolean;
      error: string | null;
      detail: WorkItemDetail | null;
    }
  | {
      kind: 'project';
      projectSlug: string;
      archived: boolean;
      canArchive: boolean;
      loading: boolean;
      error: string | null;
      detail: ProjectDetailResponse | null;
    };

export function DetailDrawer({
  state,
  activeDocTab,
  archiveBusy,
  onDocTabChange,
  onClose,
  onToggleArchive
}: {
  state: DrawerState;
  activeDocTab: DocumentTabKey;
  archiveBusy: boolean;
  onDocTabChange: (tab: DocumentTabKey) => void;
  onClose: () => void;
  onToggleArchive: () => void;
}) {
  const isOpen = state.kind !== 'closed';

  let kicker = '';
  let title = '';
  let isArchived = false;
  let canShowArchive = false;
  let fullPath = '';
  let updatedAt: string | null = null;
  let standaloneHref: string | null = null;

  if (state.kind === 'task') {
    const projectName = state.detail?.project.name ?? state.projectSlug;
    const item = state.detail?.item;
    const itemKind = state.itemKind;
    isArchived = item ? Boolean(item.archived) : state.archived;
    const isProjArchived = state.detail ? Boolean(state.detail.project.archived) : state.projectArchived;
    const seg = itemKind === 'routine' ? 'routines' : 'tasks';
    kicker = `${isProjArchived ? `archived/${projectName}` : projectName} / ${seg} / ${
      isArchived ? 'archived/' : ''
    }${state.taskSlug}`;
    title = item?.title ?? state.taskSlug;
    canShowArchive = Boolean(state.detail);
    fullPath = item?.path ?? '';
    updatedAt = item?.updatedAt ?? null;
    standaloneHref = buildItemUrl(
      itemKind,
      state.detail?.project.slug ?? state.projectSlug,
      item?.slug ?? state.taskSlug,
      isArchived,
      isProjArchived
    );
  } else if (state.kind === 'project') {
    const project = state.detail?.project;
    isArchived = project ? Boolean(project.archived) : state.archived;
    kicker = isArchived ? `archived/${state.projectSlug}` : state.projectSlug;
    title = project?.name ?? 'AGENTS.md';
    canShowArchive = Boolean(state.detail) && state.canArchive;
    fullPath = project?.path ?? '';
  }

  return (
    <Dialog.Root
      open={isOpen}
      onOpenChange={open => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px] transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0 dark:bg-black/60" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-kumo-line bg-kumo-base shadow-2xl outline-none transition-transform duration-200 ease-out data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full sm:w-[min(780px,92vw)]">
          {/* Sticky Drawer Header */}
          <div className="flex items-start justify-between gap-3 border-b border-kumo-line bg-kumo-base px-4 py-4 sm:px-6">
            <div className="min-w-0 flex-1">
              <div className="truncate font-mono text-xs font-medium text-kumo-brand">
                {kicker}
              </div>
              <Dialog.Title className="m-0 mt-1 break-words text-lg font-bold tracking-tight text-kumo-strong sm:text-xl">
                {title}
              </Dialog.Title>
              <Dialog.Description
                render={
                  <div className="m-0 mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-kumo-subtle" />
                }
              >
                {state.kind !== 'closed' && (state.loading ? <span>Loading…</span> : null)}
                {state.kind === 'task' && state.itemKind === 'routine' && (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-300/80 bg-violet-50 px-1.5 py-0 text-[10.5px] font-semibold text-violet-800 dark:border-violet-500/35 dark:bg-violet-500/15 dark:text-violet-200">
                    <ArrowsClockwiseIcon size={10} weight="bold" aria-hidden="true" />
                    Routine
                  </span>
                )}
                {!isOpen ? null : isArchived && (
                  <Badge variant="secondary" className="px-1.5 py-0 text-[11px]">
                    Archived
                  </Badge>
                )}
                {updatedAt && (
                  <span className="tabular-nums">Updated {formatDateTime(updatedAt)}</span>
                )}
                {standaloneHref && (
                  <a
                    href={standaloneHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-kumo-link hover:underline"
                  >
                    Standalone View
                    <ArrowSquareOutIcon size={12} aria-hidden="true" />
                  </a>
                )}
                {fullPath && (
                  <span title={fullPath} className="inline-flex max-w-full min-w-0">
                    <InlineCopyText
                      value={fullPath}
                      variant="mono-secondary"
                      truncate
                      className="max-w-full text-[11px]"
                    >
                      {shortenPath(fullPath)}
                    </InlineCopyText>
                  </span>
                )}
              </Dialog.Description>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {canShowArchive && state.kind !== 'closed' && (
                <ArchiveActionMenu
                  archived={isArchived}
                  entityType={state.kind === 'project' ? 'project' : state.itemKind}
                  busy={archiveBusy}
                  variant="ghost"
                  size="sm"
                  onToggle={onToggleArchive}
                />
              )}
              <Dialog.Close
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    shape="square"
                    size="sm"
                    aria-label="Close drawer (Esc)"
                    title="Close (Esc)"
                    icon={<XIcon size={16} />}
                  />
                }
              />
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto px-4 py-5 pb-10 sm:px-6">
            {state.kind === 'closed' ? null : state.loading && !state.detail ? (
              <div className="flex items-center gap-2 py-8 text-sm text-kumo-subtle">
                <Loader size="sm" />
                <span>Loading details…</span>
              </div>
            ) : state.error ? (
              <WarningsBanner title="Failed to load" warnings={[state.error]} />
            ) : state.kind === 'task' && state.detail ? (
              <TaskDetailContent
                detail={state.detail}
                hitlLayout="stacked"
                activeDocTab={activeDocTab}
                onDocTabChange={onDocTabChange}
              />
            ) : state.kind === 'project' && state.detail ? (
              <MarkdownView content={state.detail.agentsMd} />
            ) : null}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
