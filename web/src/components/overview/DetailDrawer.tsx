import { Badge } from '@cloudflare/kumo/components/badge';
import { Button } from '@cloudflare/kumo/components/button';
import { InlineCopyText } from '@cloudflare/kumo/components/inline-copy-text';
import { Loader } from '@cloudflare/kumo/components/loader';
import { Tabs } from '@cloudflare/kumo/components/tabs';
import { Dialog } from '@cloudflare/kumo/primitives/dialog';
import { ArrowSquareOutIcon, XIcon } from '@phosphor-icons/react';
import { formatDateTime, shortenPath } from '../../lib/format';
import { buildTaskUrl } from '../../lib/routes';
import type {
  DocumentTabKey,
  ProjectDetailResponse,
  TaskDetailResponse
} from '../../types/dashboard';
import { ArchiveIconButton } from '../ArchiveButton';
import { MarkdownView } from '../MarkdownView';
import { MilestoneList } from '../MilestoneList';
import { ProgressBar } from '../ProgressBar';
import { WarningsBanner } from '../WarningsBanner';

export type DrawerState =
  | { kind: 'closed' }
  | {
      kind: 'task';
      projectSlug: string;
      taskSlug: string;
      archived: boolean;
      projectArchived: boolean;
      loading: boolean;
      error: string | null;
      detail: TaskDetailResponse | null;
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

const DOC_KEYS: DocumentTabKey[] = ['progress', 'plan', 'req'];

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
  let archiveLabel = '';
  let fullPath = '';
  let updatedAt: string | null = null;
  let standaloneHref: string | null = null;

  if (state.kind === 'task') {
    const projectName = state.detail?.project.name ?? state.projectSlug;
    const task = state.detail?.task;
    isArchived = task ? Boolean(task.archived) : state.archived;
    const isProjArchived = state.detail ? Boolean(state.detail.project.archived) : state.projectArchived;
    kicker = `${isProjArchived ? `archived/${projectName}` : projectName} / ${
      isArchived ? 'archived/' : ''
    }${state.taskSlug}`;
    title = task?.title ?? state.taskSlug;
    canShowArchive = Boolean(state.detail);
    archiveLabel = `task ${title}`;
    fullPath = task?.path ?? '';
    updatedAt = task?.updatedAt ?? null;
    standaloneHref = buildTaskUrl(
      state.detail?.project.slug ?? state.projectSlug,
      task?.slug ?? state.taskSlug,
      isArchived,
      isProjArchived
    );
  } else if (state.kind === 'project') {
    const project = state.detail?.project;
    isArchived = project ? Boolean(project.archived) : state.archived;
    kicker = isArchived ? `archived/${state.projectSlug}` : state.projectSlug;
    title = project?.name ?? 'AGENTS.md';
    canShowArchive = Boolean(state.detail) && state.canArchive;
    archiveLabel = `project ${title}`;
    fullPath = project?.path ?? '';
  }

  const renderTaskBody = (detail: TaskDetailResponse) => {
    const { task, documents, artifacts } = detail;
    const msDone = task.milestones.filter(m => m.done).length;
    const msTotal = task.milestones.length;
    const availableTabs = DOC_KEYS.filter(key => documents[key] !== null);
    const resolvedTab: DocumentTabKey = availableTabs.includes(activeDocTab)
      ? activeDocTab
      : (availableTabs[0] ?? 'progress');

    return (
      <div className="flex flex-col gap-5">
        <WarningsBanner warnings={task.warnings} />

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg border border-kumo-hairline bg-kumo-recessed/75 p-3">
            <span className="block text-[11px] font-medium text-kumo-subtle">Progress</span>
            <strong className="mt-0.5 block text-lg font-bold text-kumo-strong tabular-nums sm:text-xl">
              {task.progress !== null ? `${task.progress}%` : '—'}
            </strong>
            <div className="mt-1.5">
              <ProgressBar value={task.progress} size="xs" />
            </div>
          </div>

          <div className="rounded-lg border border-kumo-hairline bg-kumo-recessed/75 p-3">
            <span className="block text-[11px] font-medium text-kumo-subtle">Milestones</span>
            <strong className="mt-0.5 block text-lg font-bold text-kumo-strong tabular-nums sm:text-xl">
              {msDone} / {msTotal}
            </strong>
          </div>

          <div className="rounded-lg border border-kumo-hairline bg-kumo-recessed/75 p-3">
            <span className="block text-[11px] font-medium text-kumo-subtle">Checklist</span>
            <strong className="mt-0.5 block text-lg font-bold text-kumo-strong tabular-nums sm:text-xl">
              {task.checklist.done} / {task.checklist.total}
            </strong>
          </div>
        </div>

        <section>
          <h3 className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
            Milestones
          </h3>
          <MilestoneList milestones={task.milestones} />
        </section>

        {artifacts.length > 0 && (
          <section>
            <h3 className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
              Sibling Artifacts
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {artifacts.map(artifact => (
                <span
                  key={artifact.name}
                  className="rounded-md border border-kumo-line bg-kumo-recessed px-2 py-0.5 font-mono text-[11px] text-kumo-subtle"
                >
                  {artifact.name}
                  {artifact.type === 'directory' ? '/' : ''}
                </span>
              ))}
            </div>
          </section>
        )}

        <section>
          <Tabs
            variant="underline"
            size="sm"
            aria-label="Task documents"
            tabs={DOC_KEYS.map(key => ({
              value: key,
              label: <span className="font-mono">{key}.md</span>,
              disabled: documents[key] === null
            }))}
            value={resolvedTab}
            onValueChange={val => onDocTabChange(val as DocumentTabKey)}
            className="mb-3"
          />
          <MarkdownView content={documents[resolvedTab]} />
        </section>
      </div>
    );
  };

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
              {canShowArchive && (
                <ArchiveIconButton
                  archived={isArchived}
                  label={archiveLabel}
                  busy={archiveBusy}
                  size="sm"
                  onClick={onToggleArchive}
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
              renderTaskBody(state.detail)
            ) : state.kind === 'project' && state.detail ? (
              <MarkdownView content={state.detail.agentsMd} />
            ) : null}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
