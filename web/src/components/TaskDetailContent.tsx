import { useState } from 'react';
import {
  isRoutineItem,
  type DocumentTabKey,
  type TaskDetailResponse,
  type WorkItemDetail
} from '../types/dashboard';
import { ChecklistCard } from './ChecklistCard';
import { HumanInTheLoopCard } from './HumanInTheLoopCard';
import { ProgressMilestonesCard } from './ProgressMilestonesCard';
import { RoutineStatusBoard } from './RoutineStatusBoard';
import { RoutineSummaryCard } from './RoutineSummaryCard';
import { TaskDocumentsCard } from './TaskDocumentsCard';
import { WarningsBanner } from './WarningsBanner';

function normalizeDetail(detail: WorkItemDetail | TaskDetailResponse): WorkItemDetail {
  if ('item' in detail) return detail;
  return {
    kind: 'task',
    project: detail.project,
    item: detail.task,
    documents: detail.documents,
    artifacts: detail.artifacts
  };
}

function TaskDetailContentInner({
  detail,
  hitlLayout,
  activeDocTab,
  onDocTabChange
}: {
  detail: WorkItemDetail;
  hitlLayout: 'adaptive' | 'stacked';
  activeDocTab: DocumentTabKey;
  onDocTabChange: (tab: DocumentTabKey) => void;
}) {
  const [docsOpen, setDocsOpen] = useState(false);
  const [selectedArtifact, setSelectedArtifact] = useState<string | null>(null);
  const { project, item, documents, artifacts, kind } = detail;
  const isRoutine = isRoutineItem(item);

  const handleOpenDocTab = (tab: DocumentTabKey) => {
    if (isRoutine && tab === 'status') {
      setSelectedArtifact(null);
      return;
    }
    setDocsOpen(true);
    setSelectedArtifact(null);
    onDocTabChange(tab);
  };

  const handleOpenArtifact = (relativePath: string) => {
    setDocsOpen(true);
    setSelectedArtifact(relativePath);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <WarningsBanner warnings={item.warnings} />

      {isRoutine ? (
        <RoutineSummaryCard
          routine={item}
          onOpenDocTab={handleOpenDocTab}
          onOpenArtifact={handleOpenArtifact}
        />
      ) : (
        <ProgressMilestonesCard
          progress={item.progress}
          milestones={item.milestones}
        />
      )}

      <HumanInTheLoopCard
        humanInTheLoop={item.humanInTheLoop}
        layout={hitlLayout}
        onOpenDocTab={handleOpenDocTab}
        onOpenArtifact={handleOpenArtifact}
      />

      {isRoutine ? (
        <RoutineStatusBoard
          statusMarkdown={documents.status}
          onOpenDocTab={handleOpenDocTab}
          onOpenArtifact={handleOpenArtifact}
        />
      ) : (
        <ChecklistCard
          progressMarkdown={documents.progress}
          onOpenDocTab={handleOpenDocTab}
          onOpenArtifact={handleOpenArtifact}
        />
      )}

      <TaskDocumentsCard
        kind={kind}
        documents={documents}
        artifacts={artifacts}
        artifactContext={{
          kind,
          project: project.slug,
          slug: item.slug,
          archived: Boolean(item.archived),
          projectArchived: Boolean(project.archived)
        }}
        selectedArtifact={selectedArtifact}
        onSelectArtifact={setSelectedArtifact}
        activeTab={activeDocTab}
        onTabChange={onDocTabChange}
        open={docsOpen}
        onOpenChange={setDocsOpen}
        onOpenDocTab={handleOpenDocTab}
        onOpenArtifact={handleOpenArtifact}
      />
    </div>
  );
}

export function TaskDetailContent({
  detail,
  hitlLayout = 'adaptive',
  activeDocTab,
  onDocTabChange
}: {
  detail: WorkItemDetail | TaskDetailResponse;
  hitlLayout?: 'adaptive' | 'stacked';
  activeDocTab: DocumentTabKey;
  onDocTabChange: (tab: DocumentTabKey) => void;
}) {
  const normalized = normalizeDetail(detail);
  const { project, item, kind } = normalized;
  const taskKey = `${kind}:${project.slug}:${project.archived ? 1 : 0}:${item.slug}:${item.archived ? 1 : 0}`;

  return (
    <TaskDetailContentInner
      key={taskKey}
      detail={normalized}
      hitlLayout={hitlLayout}
      activeDocTab={activeDocTab}
      onDocTabChange={onDocTabChange}
    />
  );
}
