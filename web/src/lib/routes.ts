import type { ProjectItem, TaskRoute } from '../types/dashboard';

export function projectKey(project: Pick<ProjectItem, 'slug' | 'archived'>): string {
  return `${project.archived ? 'archived' : 'active'}:${project.slug}`;
}

export function buildTaskUrl(
  projectSlug: string,
  taskSlug: string,
  taskArchived: boolean,
  projectArchived = false
): string {
  const projPart = projectArchived
    ? `archived/${encodeURIComponent(projectSlug)}`
    : encodeURIComponent(projectSlug);
  const taskPart = taskArchived
    ? `archived/${encodeURIComponent(taskSlug)}`
    : encodeURIComponent(taskSlug);
  return `/projects/${projPart}/tasks/${taskPart}`;
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function parseTaskRoute(pathname: string): TaskRoute | null {
  const archivedProjArchivedTask = pathname.match(
    /^\/projects\/archived\/([^/]+)\/tasks\/archived\/([^/]+)\/?$/
  );
  if (archivedProjArchivedTask) {
    const project = safeDecode(archivedProjArchivedTask[1]);
    const task = safeDecode(archivedProjArchivedTask[2]);
    if (!project || !task) return null;
    return { project, task, archived: true, projectArchived: true };
  }

  const archivedProjActiveTask = pathname.match(
    /^\/projects\/archived\/([^/]+)\/tasks\/([^/]+)\/?$/
  );
  if (archivedProjActiveTask && archivedProjActiveTask[2] !== 'archived') {
    const project = safeDecode(archivedProjActiveTask[1]);
    const task = safeDecode(archivedProjActiveTask[2]);
    if (!project || !task) return null;
    return { project, task, archived: false, projectArchived: true };
  }

  const activeProjArchivedTask = pathname.match(
    /^\/projects\/([^/]+)\/tasks\/archived\/([^/]+)\/?$/
  );
  if (activeProjArchivedTask && activeProjArchivedTask[1] !== 'archived') {
    const project = safeDecode(activeProjArchivedTask[1]);
    const task = safeDecode(activeProjArchivedTask[2]);
    if (!project || !task) return null;
    return { project, task, archived: true, projectArchived: false };
  }

  const activeProjActiveTask = pathname.match(
    /^\/projects\/([^/]+)\/tasks\/([^/]+)\/?$/
  );
  if (
    activeProjActiveTask &&
    activeProjActiveTask[1] !== 'archived' &&
    activeProjActiveTask[2] !== 'archived'
  ) {
    const project = safeDecode(activeProjActiveTask[1]);
    const task = safeDecode(activeProjActiveTask[2]);
    if (!project || !task) return null;
    return { project, task, archived: false, projectArchived: false };
  }

  return null;
}

export function isOverviewRoute(pathname: string): boolean {
  return pathname === '/' || pathname === '/index.html';
}
