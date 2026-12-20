import type {
  ArchiveAction,
  ArchiveRequest,
  ArchiveResponse,
  ProjectDetailResponse,
  TaskDetailResponse,
  WorkspaceOverview
} from '../types/dashboard';

async function parseErrorMessage(res: Response): Promise<string> {
  try {
    const payload = (await res.json()) as { error?: string };
    if (payload && typeof payload.error === 'string' && payload.error.trim()) {
      return payload.error;
    }
  } catch {
    // ignore invalid JSON error payloads
  }
  return `HTTP ${res.status}`;
}

export async function fetchOverview(): Promise<WorkspaceOverview> {
  const res = await fetch('/api/overview', { cache: 'no-store' });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as WorkspaceOverview;
}

export async function fetchTaskDetail(params: {
  project: string;
  task: string;
  archived: boolean;
  projectArchived: boolean;
}): Promise<TaskDetailResponse> {
  const qs = new URLSearchParams({
    project: params.project,
    task: params.task,
    archived: params.archived ? '1' : '0',
    projectArchived: params.projectArchived ? '1' : '0'
  });
  const res = await fetch(`/api/task?${qs.toString()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as TaskDetailResponse;
}

export async function fetchProjectDetail(params: {
  project: string;
  archived: boolean;
}): Promise<ProjectDetailResponse> {
  const qs = new URLSearchParams({
    project: params.project,
    archived: params.archived ? '1' : '0'
  });
  const res = await fetch(`/api/project?${qs.toString()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as ProjectDetailResponse;
}

export async function postArchiveAction(
  action: ArchiveAction,
  payload: ArchiveRequest
): Promise<ArchiveResponse> {
  const endpoint = action === 'archive' ? '/api/archive' : '/api/unarchive';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(await parseErrorMessage(res));
  return (await res.json()) as ArchiveResponse;
}
