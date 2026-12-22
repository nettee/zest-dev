import { Badge } from '@cloudflare/kumo/components/badge';
import { Button } from '@cloudflare/kumo/components/button';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Loader } from '@cloudflare/kumo/components/loader';
import { Surface } from '@cloudflare/kumo/components/surface';
import { Tabs } from '@cloudflare/kumo/components/tabs';
import { CaretDownIcon, FileTextIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { fetchArtifactContent } from '../lib/api';
import type {
  DocumentTabKey,
  TaskArtifact,
  TaskDocuments,
  WorkItemKind
} from '../types/dashboard';
import { MarkdownView } from './MarkdownView';
import { WarningsBanner } from './WarningsBanner';

const TASK_DOC_KEYS: DocumentTabKey[] = ['progress', 'plan', 'req'];
const ROUTINE_DOC_KEYS: DocumentTabKey[] = ['sop', 'req'];

export interface ArtifactContext {
  kind: WorkItemKind;
  project: string;
  slug: string;
  archived: boolean;
  projectArchived: boolean;
}

export function TaskDocumentsCard({
  kind = 'task',
  documents,
  artifacts = [],
  artifactContext,
  selectedArtifact: controlledArtifact,
  onSelectArtifact,
  activeTab,
  onTabChange,
  open: controlledOpen,
  onOpenChange,
  onOpenDocTab,
  onOpenArtifact,
  defaultOpen = false
}: {
  kind?: WorkItemKind;
  documents: TaskDocuments;
  artifacts?: TaskArtifact[];
  artifactContext?: ArtifactContext;
  selectedArtifact?: string | null;
  onSelectArtifact?: (relativePath: string | null) => void;
  activeTab: DocumentTabKey;
  onTabChange: (tab: DocumentTabKey) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  onOpenArtifact?: (relativePath: string) => void;
  defaultOpen?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const [internalArtifact, setInternalArtifact] = useState<string | null>(null);
  const [artifactState, setArtifactState] = useState<{
    requestKey: string | null;
    error: string | null;
    content: string | null;
  }>({ requestKey: null, error: null, content: null });

  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };
  const selectedArtifact =
    controlledArtifact !== undefined ? controlledArtifact : internalArtifact;
  const setSelectedArtifact = (next: string | null) => {
    if (onSelectArtifact) {
      onSelectArtifact(next);
    } else {
      setInternalArtifact(next);
    }
  };

  const artifactKind = artifactContext?.kind ?? null;
  const artifactProject = artifactContext?.project ?? null;
  const artifactSlug = artifactContext?.slug ?? null;
  const artifactArchived = Boolean(artifactContext?.archived);
  const artifactProjectArchived = Boolean(artifactContext?.projectArchived);
  const requestKey =
    selectedArtifact && artifactKind && artifactProject && artifactSlug
      ? `${artifactKind}:${artifactProject}:${artifactProjectArchived ? 1 : 0}:${artifactSlug}:${artifactArchived ? 1 : 0}:${selectedArtifact}`
      : null;

  useEffect(() => {
    if (!selectedArtifact || !artifactKind || !artifactProject || !artifactSlug || !requestKey) {
      return;
    }
    let cancelled = false;
    fetchArtifactContent({
      kind: artifactKind,
      project: artifactProject,
      slug: artifactSlug,
      archived: artifactArchived,
      projectArchived: artifactProjectArchived,
      path: selectedArtifact
    })
      .then(result => {
        if (!cancelled) {
          setArtifactState({
            requestKey,
            error: null,
            content: result.content
          });
        }
      })
      .catch(error => {
        if (!cancelled) {
          setArtifactState({
            requestKey,
            error: error instanceof Error ? error.message : 'Failed to load artifact',
            content: null
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [
    selectedArtifact,
    artifactKind,
    artifactProject,
    artifactSlug,
    artifactArchived,
    artifactProjectArchived,
    requestKey
  ]);

  const isArtifactLoading = Boolean(requestKey) && artifactState.requestKey !== requestKey;
  const activeArtifactError =
    requestKey && artifactState.requestKey === requestKey ? artifactState.error : null;
  const activeArtifactContent =
    requestKey && artifactState.requestKey === requestKey ? artifactState.content : null;

  const docKeys = kind === 'routine' ? ROUTINE_DOC_KEYS : TASK_DOC_KEYS;
  const availableTabs = docKeys.filter(key => documents[key] !== null && documents[key] !== undefined);
  const hasDocs = availableTabs.length > 0;
  const hasArtifacts = artifacts.length > 0;

  if (!hasDocs && !hasArtifacts) {
    return null;
  }

  const runLogArtifacts: TaskArtifact[] = [];
  const otherArtifacts: TaskArtifact[] = [];
  for (const artifact of artifacts) {
    if (
      kind === 'routine' &&
      artifact.type === 'directory' &&
      artifact.name === 'runs' &&
      artifact.children &&
      artifact.children.length > 0
    ) {
      runLogArtifacts.push(...artifact.children);
    } else {
      otherArtifacts.push(artifact);
    }
  }

  const resolvedTab: DocumentTabKey = availableTabs.includes(activeTab)
    ? activeTab
    : (availableTabs[0] ?? (kind === 'routine' ? 'sop' : 'progress'));
  const badgeCount =
    kind === 'routine'
      ? availableTabs.length + runLogArtifacts.length
      : hasDocs
        ? availableTabs.length
        : artifacts.length;
  const cardTitle = kind === 'routine' ? 'Reference & Run Logs' : 'Documents';
  const handleArtifactClick = (name: string) => {
    if (onOpenArtifact) {
      onOpenArtifact(name);
    } else {
      setSelectedArtifact(name);
    }
  };

  const renderArtifactChip = (artifact: TaskArtifact, displayName?: string) => {
    const isPreviewable =
      Boolean(artifactContext) &&
      artifact.type === 'file' &&
      /\.md$/i.test(artifact.name);
    const isActive = selectedArtifact === artifact.name;
    const label = displayName ?? artifact.name;
    if (isPreviewable) {
      return (
        <button
          key={artifact.name}
          type="button"
          onClick={() => handleArtifactClick(artifact.name)}
          title={artifact.name}
          className={`cursor-pointer rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kumo-brand ${
            isActive
              ? 'border-kumo-brand bg-kumo-info-tint font-semibold text-kumo-link'
              : 'border-kumo-line bg-kumo-recessed text-kumo-link hover:border-kumo-brand hover:bg-kumo-info-tint/60'
          }`}
        >
          {label}
        </button>
      );
    }
    return (
      <span
        key={artifact.name}
        className="rounded-md border border-kumo-line bg-kumo-recessed px-2 py-0.5 font-mono text-[11px] text-kumo-subtle"
      >
        {label}
        {artifact.type === 'directory' ? '/' : ''}
      </span>
    );
  };

  return (
    <Surface
      data-widget="documents"
      className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5">
          <span className="inline-flex min-w-0 flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
            <FileTextIcon size={14} aria-hidden="true" />
            <span>{cardTitle}</span>
            <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[11px] normal-case tabular-nums">
              {badgeCount}
            </Badge>
            {kind === 'routine' && runLogArtifacts.length > 0 && (
              <span className="font-normal normal-case tracking-normal text-kumo-subtle tabular-nums">
                · {runLogArtifacts.length} {runLogArtifacts.length === 1 ? 'run log' : 'run logs'}
              </span>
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

        <Collapsible.Panel className="border-t border-kumo-line px-4 pt-3 pb-5 sm:px-5">
          {hasDocs && (
            <>
              <Tabs
                variant="underline"
                size="sm"
                aria-label={kind === 'routine' ? 'Reference documents' : 'Task documents'}
                tabs={docKeys.map(key => ({
                  value: key,
                  label: <span className="font-mono">{key}.md</span>,
                  disabled: documents[key] === null || documents[key] === undefined
                }))}
                value={resolvedTab}
                onValueChange={val => {
                  setSelectedArtifact(null);
                  onTabChange(val as DocumentTabKey);
                }}
                className="mb-3"
              />
              {!selectedArtifact && (
                <MarkdownView
                  content={documents[resolvedTab]}
                  onOpenDocTab={onOpenDocTab}
                  onOpenArtifact={artifactContext ? handleArtifactClick : undefined}
                />
              )}
            </>
          )}

          {selectedArtifact && (
            <div className="rounded-lg border border-kumo-line bg-kumo-recessed/35 p-3">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-kumo-hairline pb-2">
                <span className="min-w-0 truncate font-mono text-xs font-semibold text-kumo-strong">
                  {selectedArtifact}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  shape="square"
                  aria-label="Close artifact preview"
                  title="Back to documents"
                  icon={<XIcon size={13} />}
                  onClick={() => setSelectedArtifact(null)}
                />
              </div>
              {isArtifactLoading ? (
                <div className="flex items-center gap-2 py-4 text-xs text-kumo-subtle">
                  <Loader size="sm" />
                  <span>Loading {selectedArtifact}…</span>
                </div>
              ) : activeArtifactError ? (
                <WarningsBanner title="Failed to load artifact" warnings={[activeArtifactError]} />
              ) : (
                <MarkdownView
                  content={activeArtifactContent}
                  onOpenDocTab={onOpenDocTab}
                  onOpenArtifact={artifactContext ? handleArtifactClick : undefined}
                />
              )}
            </div>
          )}

          {runLogArtifacts.length > 0 && (
            <section className={hasDocs || selectedArtifact ? 'mt-4 border-t border-kumo-hairline pt-3' : undefined}>
              <h3 className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                Run Logs
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {runLogArtifacts.map(child =>
                  renderArtifactChip(child, child.name.replace(/^runs\//, ''))
                )}
              </div>
            </section>
          )}

          {otherArtifacts.length > 0 && (
            <section
              className={
                hasDocs || selectedArtifact || runLogArtifacts.length > 0
                  ? 'mt-4 border-t border-kumo-hairline pt-3'
                  : undefined
              }
            >
              <h3 className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-wider text-kumo-subtle">
                Sibling Artifacts
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {otherArtifacts.flatMap(artifact => {
                  if (artifact.type === 'directory' && artifact.children && artifact.children.length > 0) {
                    return artifact.children.map(child => renderArtifactChip(child));
                  }
                  return [renderArtifactChip(artifact)];
                })}
              </div>
            </section>
          )}
        </Collapsible.Panel>
      </Collapsible.Root>
    </Surface>
  );
}
