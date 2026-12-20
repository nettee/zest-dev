import { Badge } from '@cloudflare/kumo/components/badge';
import { Collapsible } from '@cloudflare/kumo/components/collapsible';
import { Surface } from '@cloudflare/kumo/components/surface';
import { Tabs } from '@cloudflare/kumo/components/tabs';
import { CaretDownIcon, FileTextIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import type { DocumentTabKey, TaskArtifact, TaskDocuments } from '../types/dashboard';
import { MarkdownView } from './MarkdownView';

const DOC_KEYS: DocumentTabKey[] = ['progress', 'plan', 'req'];

export function TaskDocumentsCard({
  documents,
  artifacts = [],
  activeTab,
  onTabChange,
  open: controlledOpen,
  onOpenChange,
  onOpenDocTab,
  defaultOpen = false
}: {
  documents: TaskDocuments;
  artifacts?: TaskArtifact[];
  activeTab: DocumentTabKey;
  onTabChange: (tab: DocumentTabKey) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onOpenDocTab?: (tab: DocumentTabKey) => void;
  defaultOpen?: boolean;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
    } else {
      setInternalOpen(next);
    }
  };
  const availableTabs = DOC_KEYS.filter(key => documents[key] !== null);
  const hasDocs = availableTabs.length > 0;
  const hasArtifacts = artifacts.length > 0;

  if (!hasDocs && !hasArtifacts) {
    return null;
  }

  const resolvedTab: DocumentTabKey = availableTabs.includes(activeTab)
    ? activeTab
    : (availableTabs[0] ?? 'progress');
  const badgeCount = hasDocs ? availableTabs.length : artifacts.length;

  return (
    <Surface
      data-widget="documents"
      className="overflow-hidden rounded-xl border border-kumo-line bg-kumo-base shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
    >
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <Collapsible.Trigger className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-kumo-recessed/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kumo-brand sm:px-5">
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-kumo-subtle">
            <FileTextIcon size={14} aria-hidden="true" />
            <span>Documents</span>
            <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[11px] normal-case tabular-nums">
              {badgeCount}
            </Badge>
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
                aria-label="Task documents"
                tabs={DOC_KEYS.map(key => ({
                  value: key,
                  label: <span className="font-mono">{key}.md</span>,
                  disabled: documents[key] === null
                }))}
                value={resolvedTab}
                onValueChange={val => onTabChange(val as DocumentTabKey)}
                className="mb-3"
              />
              <MarkdownView
                content={documents[resolvedTab]}
                onOpenDocTab={onOpenDocTab}
              />
            </>
          )}

          {hasArtifacts && (
            <section className={hasDocs ? 'mt-4 border-t border-kumo-hairline pt-3' : undefined}>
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
        </Collapsible.Panel>
      </Collapsible.Root>
    </Surface>
  );
}
