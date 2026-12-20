import { useState } from 'react';
import type { DocumentTabKey, TaskDetailResponse } from '../types/dashboard';
import { ChecklistCard } from './ChecklistCard';
import { HumanInTheLoopCard } from './HumanInTheLoopCard';
import { ProgressMilestonesCard } from './ProgressMilestonesCard';
import { TaskDocumentsCard } from './TaskDocumentsCard';
import { WarningsBanner } from './WarningsBanner';

function TaskDetailContentInner({
  detail,
  hitlLayout,
  activeDocTab,
  onDocTabChange
}: {
  detail: TaskDetailResponse;
  hitlLayout: 'adaptive' | 'stacked';
  activeDocTab: DocumentTabKey;
  onDocTabChange: (tab: DocumentTabKey) => void;
}) {
  const [docsOpen, setDocsOpen] = useState(false);
  const { task, documents, artifacts } = detail;

  const handleOpenDocTab = (tab: DocumentTabKey) => {
    setDocsOpen(true);
    onDocTabChange(tab);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <WarningsBanner warnings={task.warnings} />

      <ProgressMilestonesCard
        progress={task.progress}
        milestones={task.milestones}
      />

      <HumanInTheLoopCard
        humanInTheLoop={task.humanInTheLoop}
        layout={hitlLayout}
        onOpenDocTab={handleOpenDocTab}
      />

      <ChecklistCard
        progressMarkdown={documents.progress}
        onOpenDocTab={handleOpenDocTab}
      />

      <TaskDocumentsCard
        documents={documents}
        artifacts={artifacts}
        activeTab={activeDocTab}
        onTabChange={onDocTabChange}
        open={docsOpen}
        onOpenChange={setDocsOpen}
        onOpenDocTab={handleOpenDocTab}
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
  detail: TaskDetailResponse;
  hitlLayout?: 'adaptive' | 'stacked';
  activeDocTab: DocumentTabKey;
  onDocTabChange: (tab: DocumentTabKey) => void;
}) {
  const { project, task } = detail;
  const taskKey = `${project.slug}:${project.archived ? 1 : 0}:${task.slug}:${task.archived ? 1 : 0}`;

  return (
    <TaskDetailContentInner
      key={taskKey}
      detail={detail}
      hitlLayout={hitlLayout}
      activeDocTab={activeDocTab}
      onDocTabChange={onDocTabChange}
    />
  );
}
