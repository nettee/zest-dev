import type { DetailRoute, ProjectItem, TaskRoute, WorkItemKind } from '../types/dashboard';

export function projectKey(project: Pick<ProjectItem, 'slug' | 'archived'>): string {
  return `${project.archived ? 'archived' : 'active'}:${project.slug}`;
}

export function buildItemUrl(
  kind: WorkItemKind,
  projectSlug: string,
  slug: string,
  archived: boolean,
  projectArchived = false
): string {
  const projPart = projectArchived
    ? `archived/${encodeURIComponent(projectSlug)}`
    : encodeURIComponent(projectSlug);
  const itemPart = archived
    ? `archived/${encodeURIComponent(slug)}`
    : encodeURIComponent(slug);
  const segment = kind === 'routine' ? 'routines' : 'tasks';
  return `/projects/${projPart}/${segment}/${itemPart}`;
}

export function buildTaskUrl(
  projectSlug: string,
  taskSlug: string,
  taskArchived: boolean,
  projectArchived = false
): string {
  return buildItemUrl('task', projectSlug, taskSlug, taskArchived, projectArchived);
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function parseDetailRoute(pathname: string): DetailRoute | null {
  const archivedProjArchivedItem = pathname.match(
    /^\/projects\/archived\/([^/]+)\/(tasks|routines)\/archived\/([^/]+)\/?$/
  );
  if (archivedProjArchivedItem) {
    const project = safeDecode(archivedProjArchivedItem[1]);
    const slug = safeDecode(archivedProjArchivedItem[3]);
    if (!project || !slug) return null;
    const kind: WorkItemKind = archivedProjArchivedItem[2] === 'routines' ? 'routine' : 'task';
    return { kind, project, slug, archived: true, projectArchived: true };
  }

  const archivedProjActiveItem = pathname.match(
    /^\/projects\/archived\/([^/]+)\/(tasks|routines)\/([^/]+)\/?$/
  );
  if (archivedProjActiveItem && archivedProjActiveItem[3] !== 'archived') {
    const project = safeDecode(archivedProjActiveItem[1]);
    const slug = safeDecode(archivedProjActiveItem[3]);
    if (!project || !slug) return null;
    const kind: WorkItemKind = archivedProjActiveItem[2] === 'routines' ? 'routine' : 'task';
    return { kind, project, slug, archived: false, projectArchived: true };
  }

  const activeProjArchivedItem = pathname.match(
    /^\/projects\/([^/]+)\/(tasks|routines)\/archived\/([^/]+)\/?$/
  );
  if (activeProjArchivedItem && activeProjArchivedItem[1] !== 'archived') {
    const project = safeDecode(activeProjArchivedItem[1]);
    const slug = safeDecode(activeProjArchivedItem[3]);
    if (!project || !slug) return null;
    const kind: WorkItemKind = activeProjArchivedItem[2] === 'routines' ? 'routine' : 'task';
    return { kind, project, slug, archived: true, projectArchived: false };
  }

  const activeProjActiveItem = pathname.match(
    /^\/projects\/([^/]+)\/(tasks|routines)\/([^/]+)\/?$/
  );
  if (
    activeProjActiveItem &&
    activeProjActiveItem[1] !== 'archived' &&
    activeProjActiveItem[3] !== 'archived'
  ) {
    const project = safeDecode(activeProjActiveItem[1]);
    const slug = safeDecode(activeProjActiveItem[3]);
    if (!project || !slug) return null;
    const kind: WorkItemKind = activeProjActiveItem[2] === 'routines' ? 'routine' : 'task';
    return { kind, project, slug, archived: false, projectArchived: false };
  }

  return null;
}

export function parseTaskRoute(pathname: string): TaskRoute | null {
  const parsed = parseDetailRoute(pathname);
  if (!parsed || parsed.kind !== 'task') return null;
  return {
    project: parsed.project,
    task: parsed.slug,
    archived: parsed.archived,
    projectArchived: parsed.projectArchived
  };
}

export function isOverviewRoute(pathname: string): boolean {
  return pathname === '/' || pathname === '/index.html';
}
