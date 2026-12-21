const fs = require('fs');
const path = require('path');
const { expandHome, resolveDashboardOptions } = require('./config');
const { isProjectDir, scanWorkspace } = require('./dashboard-scanner');
const { planArchiveLinkUpdates, applyArchiveLinkUpdates } = require('./archive-links');

const STATUS_CODES = {
  INVALID_INPUT: 400,
  ALREADY_ARCHIVED: 400,
  NOT_ARCHIVED: 400,
  ROOT_ARCHIVE_FORBIDDEN: 400,
  AMBIGUOUS: 400,
  NOT_FOUND: 404,
  CONFLICT: 409
};

class ArchiveError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ArchiveError';
    this.code = code;
    this.statusCode = STATUS_CODES[code];
  }
}

function invalid(message) {
  throw new ArchiveError('INVALID_INPUT', message);
}

function wrongState(action, name) {
  if (action === 'archive') {
    throw new ArchiveError('ALREADY_ARCHIVED', `${name} is already archived`);
  }
  throw new ArchiveError('NOT_ARCHIVED', `${name} is not archived`);
}

function requireDirectory(dir) {
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (!stat) throw new ArchiveError('NOT_FOUND', `Directory not found: ${dir}`);
  if (!stat.isDirectory()) invalid(`Expected a directory, not a file or symbolic link: ${dir}`);
}

function movePath(action, targetPath, { type, dryRun } = {}) {
  if (typeof targetPath !== 'string' || !targetPath.trim()) invalid('Missing target path');
  const from = path.resolve(expandHome(targetPath));
  const slug = path.basename(from);
  if (!slug || slug === 'archived') invalid(`Invalid archive target: ${from}`);
  requireDirectory(from);

  const parent = path.dirname(from);
  const archived = path.basename(parent) === 'archived';
  if (archived !== (action === 'unarchive')) wrongState(action, from);
  const base = archived ? path.dirname(parent) : parent;
  const archivedDir = path.join(base, 'archived');
  const projectDir = path.dirname(base);
  const inTasks = path.basename(base) === 'tasks' && isProjectDir(projectDir);
  const inRoutines = path.basename(base) === 'routines' && isProjectDir(projectDir);
  const detected = type === undefined ? (inTasks ? 'task' : inRoutines ? 'routine' : 'project') : type;
  const isTask = detected === 'task';
  const isRoutine = detected === 'routine';
  if (
    isTask
      ? !inTasks
      : isRoutine
        ? !inRoutines
        : detected !== 'project' || !isProjectDir(from)
  ) {
    invalid(`Expected a ${type || 'project, task, or routine'} directory: ${from}`);
  }

  // A symlink in the move path could redirect a workspace write outside its root.
  if (isTask || isRoutine) requireDirectory(base);
  const container = fs.lstatSync(archivedDir, { throwIfNoEntry: false });
  if (container && !container.isDirectory()) invalid(`Expected a directory: ${archivedDir}`);
  const to = path.join(archived ? base : archivedDir, slug);
  if (fs.lstatSync(to, { throwIfNoEntry: false })) {
    throw new ArchiveError('CONFLICT', `Destination already exists: ${to}`);
  }
  const linkPlan = planArchiveLinkUpdates({
    type: detected,
    from,
    to,
    base,
    projectDir
  });
  if (!dryRun) {
    const createdArchivedDir = !container;
    if (createdArchivedDir) fs.mkdirSync(archivedDir, { recursive: true });
    fs.renameSync(from, to);
    try {
      applyArchiveLinkUpdates(linkPlan.updates);
    } catch (error) {
      try {
        fs.renameSync(to, from);
      } catch {
        // Best-effort rollback of the moved directory.
      }
      if (createdArchivedDir) {
        try {
          fs.rmdirSync(archivedDir);
        } catch {
          // Best-effort cleanup of newly created archived/ directory.
        }
      }
      throw error;
    }
  }

  return {
    ok: true, action, type: detected, slug,
    project: (isTask || isRoutine) ? path.basename(projectDir) : slug,
    task: isTask ? slug : null,
    ...(isRoutine ? { routine: slug } : {}),
    from, to, dryRun: Boolean(dryRun),
    updatedFiles: linkPlan.updatedFiles,
    updatedLinks: linkPlan.updatedLinks
  };
}

function archivePath(targetPath, options) {
  return movePath('archive', targetPath, options);
}

function unarchivePath(targetPath, options) {
  return movePath('unarchive', targetPath, options);
}

function unique(matches, name) {
  if (matches.length > 1) {
    throw new ArchiveError('AMBIGUOUS', `Ambiguous target: ${name}. Specify a path or a single workspace root.`);
  }
  return matches[0];
}

function findSource(entries, slug, action) {
  const matches = entries.filter(entry => entry.slug === slug);
  const source = unique(matches.filter(entry => entry.archived === (action === 'unarchive')), slug);
  if (!source && matches.length) wrongState(action, slug);
  if (!source) throw new ArchiveError('NOT_FOUND', `Target not found: ${slug}`);
  return source;
}

function findParentProject(projects, slug, archived) {
  const matches = projects.filter(p => p.slug === slug);
  const state = typeof archived === 'boolean' ? archived : !matches.some(p => !p.archived);
  const project = unique(matches.filter(p => p.archived === state), slug);
  if (!project) throw new ArchiveError('NOT_FOUND', `Project not found: ${slug}`);
  return project;
}

function moveInWorkspace(action, roots, { type, project, task, routine, projectArchived }) {
  const { projects } = scanWorkspace(roots);
  if (type === 'project') {
    const source = findSource(projects, project, action);
    if (!source.canArchive) {
      throw new ArchiveError('ROOT_ARCHIVE_FORBIDDEN', 'Cannot move a workspace root directly');
    }
    return movePath(action, source.path, { type });
  }
  if (type !== 'task' && type !== 'routine') invalid('Expected type project, task, or routine');
  const parent = findParentProject(projects, project, projectArchived);
  if (parent.canArchive) {
    requireDirectory(parent.path);
    if (parent.archived) requireDirectory(path.dirname(parent.path));
  }
  const pool = type === 'routine' ? parent.routines : parent.tasks;
  const targetSlug = type === 'routine' ? routine : task;
  const source = findSource(pool, targetSlug, action);
  return movePath(action, source.path, { type });
}

function archiveInWorkspace(roots, options) {
  return moveInWorkspace('archive', roots, options);
}

function unarchiveInWorkspace(roots, options) {
  return moveInWorkspace('unarchive', roots, options);
}

function resolveAndArchiveCli({ target, extra, type, project, roots, dryRun, action }) {
  if (action !== 'archive' && action !== 'unarchive') invalid('Expected archive or unarchive');
  if (type !== undefined && type !== 'project' && type !== 'task' && type !== 'routine') {
    invalid('Expected type project, task, or routine');
  }
  if (extra !== undefined) {
    const keyword = target === 'project' || target === 'task' || target === 'routine';
    const implied = keyword ? target : undefined;
    if (type && implied && implied !== type) invalid('Conflicting target types');
    if (!keyword) {
      if (project !== undefined) invalid('Project specified twice');
      project = target;
    } else {
      type = implied;
    }
    target = extra;
  }
  if (typeof target !== 'string' || !target.trim()) invalid('Missing target');
  if (project !== undefined && (!project.trim() || type === 'project')) invalid('Invalid --project option');

  const hasPathSyntax = value => path.isAbsolute(value) || value === '.' || value === '..' ||
    value === '~' || /[\\/]/.test(value);
  if (project === undefined && hasPathSyntax(target)) {
    const pair = target.split('/');
    const isPair = type !== 'project' && pair.length === 2 && pair[0] && pair[1] && !hasPathSyntax(pair[0]);
    if (!isPair || fs.statSync(target, { throwIfNoEntry: false })?.isDirectory()) {
      return movePath(action, target, { type, dryRun });
    }
    [project, target] = pair;
  }

  function workspaceProjects(slug) {
    const options = resolveDashboardOptions({ cliRoots: roots });
    // A local directory is also a candidate. Deduplicate it against configured
    // roots before deciding whether a bare slug is ambiguous.
    const local = path.resolve(slug);
    if (isProjectDir(local)) options.roots.push(local);
    return scanWorkspace(options.roots).projects;
  }

  if (project !== undefined) {
    let parent;
    if (hasPathSyntax(project)) {
      const projectPath = path.resolve(expandHome(project));
      requireDirectory(projectPath);
      if (!isProjectDir(projectPath)) invalid(`Expected a project directory: ${projectPath}`);
      parent = scanWorkspace([projectPath]).projects[0];
    } else {
      parent = findParentProject(workspaceProjects(project), project);
    }
    const candidates = type === 'task'
      ? parent.tasks
      : type === 'routine'
        ? parent.routines
        : [...parent.tasks, ...parent.routines];
    const source = findSource(candidates, target, action);
    return movePath(action, source.path, { type: source.kind || type || 'task', dryRun });
  }

  const cwd = process.cwd();
  if (['tasks', 'routines', 'archived'].includes(path.basename(cwd)) && fs.statSync(target, { throwIfNoEntry: false })?.isDirectory()) {
    return movePath(action, target, { type, dryRun });
  }
  const cwdProject = (type !== 'project' && isProjectDir(cwd))
    ? scanWorkspace([cwd]).projects[0]
    : null;
  const cwdTasks = cwdProject && type !== 'routine' ? cwdProject.tasks : [];
  const cwdRoutines = cwdProject && type !== 'task' ? cwdProject.routines : [];
  const projects = (type === 'task' || type === 'routine') ? [] : workspaceProjects(target);
  const source = findSource([...cwdTasks, ...cwdRoutines, ...projects], target, action);
  return movePath(action, source.path, { type: type || source.kind || 'project', dryRun });
}

module.exports = {
  ArchiveError,
  archivePath,
  unarchivePath,
  archiveInWorkspace,
  unarchiveInWorkspace,
  resolveAndArchiveCli
};
